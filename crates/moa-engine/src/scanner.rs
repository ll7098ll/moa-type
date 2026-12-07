use crate::freehand::simplify_contour;
use crate::models::Contour;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScannedCellResult {
    pub index: usize,
    pub key: String,
    pub label: String,
    pub has_ink: bool,
    pub ink_ratio: f64,
    pub contours: Vec<Contour>,
}

/// Solve an 8x8 linear system Ax = b via Gaussian elimination with partial pivoting
/// to obtain the 3x3 perspective homography mapping destination `(u, v)` -> source `(x, y)`.
fn compute_homography(dst: [[f64; 2]; 4], src: [[f64; 2]; 4]) -> Option<[f64; 9]> {
    let mut a = [[0.0f64; 9]; 8];
    for i in 0..4 {
        let [u, v] = dst[i];
        let [x, y] = src[i];
        a[i * 2] = [u, v, 1.0, 0.0, 0.0, 0.0, -x * u, -x * v, x];
        a[i * 2 + 1] = [0.0, 0.0, 0.0, u, v, 1.0, -y * u, -y * v, y];
    }

    for col in 0..8 {
        let mut pivot = col;
        for row in (col + 1)..8 {
            if a[row][col].abs() > a[pivot][col].abs() {
                pivot = row;
            }
        }
        if a[pivot][col].abs() < 1e-10 {
            return None;
        }
        a.swap(col, pivot);
        let div = a[col][col];
        for c in col..9 {
            a[col][c] /= div;
        }
        for row in 0..8 {
            if row != col {
                let factor = a[row][col];
                for c in col..9 {
                    a[row][c] -= factor * a[col][c];
                }
            }
        }
    }
    Some([
        a[0][8], a[1][8], a[2][8], a[3][8], a[4][8], a[5][8], a[6][8], a[7][8], 1.0,
    ])
}

/// Pure Rust paper grid scanner:
/// 1. Warps the RGBA photo using the 4 corner points (TL, TR, BR, BL in normalized 0..1 coordinates)
/// 2. Removes uneven lighting/shadows via local block mean adaptive thresholding (suppressing cyan guides)
/// 3. Slices the grid into `rows x cols` cells and traces smooth vector contours in 0..1000 space.
pub fn scan_rgba_grid(
    rgba: &[u8],
    width: usize,
    height: usize,
    corners_norm: [[f64; 2]; 4],
    cols: usize,
    rows: usize,
    cell_keys: &[(String, String)],
    threshold_bias: i32,
) -> Vec<ScannedCellResult> {
    if width == 0 || height == 0 || rgba.len() < width * height * 4 || cols == 0 || rows == 0 {
        return Vec::new();
    }

    let cell_px = 72usize;
    let warp_w = cols * cell_px;
    let warp_h = rows * cell_px;

    let src = [
        [corners_norm[0][0] * width as f64, corners_norm[0][1] * height as f64],
        [corners_norm[1][0] * width as f64, corners_norm[1][1] * height as f64],
        [corners_norm[2][0] * width as f64, corners_norm[2][1] * height as f64],
        [corners_norm[3][0] * width as f64, corners_norm[3][1] * height as f64],
    ];
    let dst = [
        [0.0, 0.0],
        [warp_w as f64, 0.0],
        [warp_w as f64, warp_h as f64],
        [0.0, warp_h as f64],
    ];
    let Some(h) = compute_homography(dst, src) else {
        return Vec::new();
    };

    // Warp into red-weighted luminance (red channel suppresses light-blue/cyan template guidelines!)
    let mut gray = vec![255u8; warp_w * warp_h];
    for wy in 0..warp_h {
        for wx in 0..warp_w {
            let u = wx as f64 + 0.5;
            let v = wy as f64 + 0.5;
            let denom = h[6] * u + h[7] * v + h[8];
            if denom.abs() < 1e-8 {
                continue;
            }
            let sx = ((h[0] * u + h[1] * v + h[2]) / denom).round() as isize;
            let sy = ((h[3] * u + h[4] * v + h[5]) / denom).round() as isize;
            if sx >= 0 && sx < width as isize && sy >= 0 && sy < height as isize {
                let idx = (sy as usize * width + sx as usize) * 4;
                let r = rgba[idx] as f64;
                let g = rgba[idx + 1] as f64;
                let b = rgba[idx + 2] as f64;
                // Emphasize red+green so cyan gridlines stay bright while black ink stays dark
                let lum = (0.62 * r + 0.30 * g + 0.08 * b).clamp(0.0, 255.0) as u8;
                gray[wy * warp_w + wx] = lum;
            }
        }
    }

    let mut results = Vec::with_capacity(cell_keys.len());
    let margin = 8usize;
    let inner = cell_px.saturating_sub(margin * 2).max(16);

    for (idx, (key, label)) in cell_keys.iter().enumerate() {
        let r = idx / cols;
        let c = idx % cols;
        if r >= rows {
            break;
        }
        let x0 = c * cell_px + margin;
        let y0 = r * cell_px + margin;

        // Compute cell local background brightness (75th percentile approx via mean of bright pixels)
        let mut sum = 0u64;
        for dy in 0..inner {
            for dx in 0..inner {
                sum += gray[(y0 + dy) * warp_w + (x0 + dx)] as u64;
            }
        }
        let mean = (sum / (inner * inner) as u64) as i32;
        let thresh = (mean - 28 - threshold_bias).clamp(25, 225) as u8;

        let mut bin = vec![false; inner * inner];
        let mut ink_count = 0usize;
        for dy in 0..inner {
            for dx in 0..inner {
                let is_ink = gray[(y0 + dy) * warp_w + (x0 + dx)] < thresh;
                bin[dy * inner + dx] = is_ink;
                if is_ink {
                    ink_count += 1;
                }
            }
        }

        let ink_ratio = ink_count as f64 / (inner * inner) as f64;
        let has_ink = ink_ratio > 0.008 && ink_ratio < 0.72;
        let contours = if has_ink {
            trace_binary_contours(&bin, inner, inner)
        } else {
            Vec::new()
        };

        results.push(ScannedCellResult {
            index: idx,
            key: key.clone(),
            label: label.clone(),
            has_ink: has_ink && !contours.is_empty(),
            ink_ratio: (ink_ratio * 1000.0).round() / 1000.0,
            contours,
        });
    }

    results
}

/// Trace connected ink boundaries via directed pixel-edge chaining and scale into 0..1000 canvas space.
fn trace_binary_contours(bin: &[bool], w: usize, h: usize) -> Vec<Contour> {
    use std::collections::HashMap;
    let mut next_edges: HashMap<(usize, usize), Vec<(usize, usize)>> = HashMap::new();

    let at = |x: isize, y: isize| -> bool {
        if x < 0 || y < 0 || x >= w as isize || y >= h as isize {
            false
        } else {
            bin[y as usize * w + x as usize]
        }
    };

    for y in 0..h {
        for x in 0..w {
            if !bin[y * w + x] {
                continue;
            }
            let xi = x as isize;
            let yi = y as isize;
            // Emit CW boundary edges around filled pixel (x, y)
            if !at(xi, yi - 1) {
                next_edges.entry((x, y)).or_default().push((x + 1, y));
            }
            if !at(xi + 1, yi) {
                next_edges.entry((x + 1, y)).or_default().push((x + 1, y + 1));
            }
            if !at(xi, yi + 1) {
                next_edges.entry((x + 1, y + 1)).or_default().push((x, y + 1));
            }
            if !at(xi - 1, yi) {
                next_edges.entry((x, y + 1)).or_default().push((x, y));
            }
        }
    }

    let scale_x = 840.0 / w as f64;
    let scale_y = 840.0 / h as f64;
    let mut contours = Vec::new();

    while let Some((&start, _)) = next_edges.iter().find(|(_, v)| !v.is_empty()) {
        let mut loop_pts: Vec<[f64; 2]> = Vec::new();
        let mut curr = start;
        loop {
            loop_pts.push([80.0 + curr.0 as f64 * scale_x, 80.0 + curr.1 as f64 * scale_y]);
            let next = match next_edges.get_mut(&curr) {
                Some(v) if !v.is_empty() => v.pop().unwrap(),
                _ => break,
            };
            curr = next;
            if curr == start || loop_pts.len() > w * h * 4 {
                break;
            }
        }
        if loop_pts.len() >= 6 {
            let simplified = simplify_contour(&loop_pts, 6.0);
            if simplified.len() >= 3 {
                contours.push(simplified);
            }
        }
    }

    contours
}
