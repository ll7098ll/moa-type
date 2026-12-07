use crate::models::{Contour, StrokeData};
use std::f64::consts::PI;

/// Pure Rust variable-pressure calligraphy ribbon generator (inspired by perfect-freehand).
/// Converts `[x, y, pressure]` polyline points into a closed polygon contour in 0..1000 canvas space.
pub fn stroke_to_contour(stroke: &StrokeData, weight_delta: f64) -> Contour {
    let base_radius = ((stroke.size + weight_delta) * 0.5).clamp(4.0, 95.0);
    if stroke.points.is_empty() {
        return Vec::new();
    }

    // Single dot / tap -> smooth circle
    if stroke.points.len() == 1 {
        let [cx, cy, p] = stroke.points[0];
        let r = base_radius * (0.65 + 0.5 * p.clamp(0.1, 1.0));
        return make_circle(cx, cy, r, 12);
    }

    // 1. Streamline / smooth raw points
    let alpha = (1.0 - stroke.streamline.clamp(0.0, 0.85) * 0.65).clamp(0.25, 1.0);
    let mut pts: Vec<[f64; 3]> = Vec::with_capacity(stroke.points.len());
    pts.push(stroke.points[0]);
    for &p in stroke.points.iter().skip(1) {
        let prev = *pts.last().unwrap();
        let nx = prev[0] + (p[0] - prev[0]) * alpha;
        let ny = prev[1] + (p[1] - prev[1]) * alpha;
        let np = prev[2] + (p[2] - prev[2]) * 0.5;
        let dist = ((nx - prev[0]).powi(2) + (ny - prev[1]).powi(2)).sqrt();
        if dist >= 1.5 {
            pts.push([nx, ny, np]);
        }
    }
    if pts.len() == 1 {
        let [cx, cy, p] = pts[0];
        let r = base_radius * (0.65 + 0.5 * p.clamp(0.1, 1.0));
        return make_circle(cx, cy, r, 12);
    }

    // Ensure final endpoint matches actual pen-up point
    if let Some(&last_raw) = stroke.points.last() {
        let last = *pts.last().unwrap();
        if ((last_raw[0] - last[0]).powi(2) + (last_raw[1] - last[1]).powi(2)).sqrt() > 1.0 {
            pts.push(last_raw);
        }
    }

    let n = pts.len();
    let thinning = stroke.thinning.clamp(0.0, 0.85);
    let mut left: Vec<[f64; 2]> = Vec::with_capacity(n);
    let mut right: Vec<[f64; 2]> = Vec::with_capacity(n);
    let mut radii: Vec<f64> = Vec::with_capacity(n);

    for i in 0..n {
        let prev = pts[i.saturating_sub(1)];
        let next = pts[(i + 1).min(n - 1)];
        let dx = next[0] - prev[0];
        let dy = next[1] - prev[1];
        let len = (dx * dx + dy * dy).sqrt().max(1e-6);
        let nx = -dy / len;
        let ny = dx / len;

        // Pressure + gentle start/end taper
        let t = i as f64 / (n - 1).max(1) as f64;
        let taper = if t < 0.08 {
            0.72 + 0.28 * (t / 0.08)
        } else if t > 0.90 {
            0.68 + 0.32 * ((1.0 - t) / 0.10)
        } else {
            1.0
        };
        let pressure = pts[i][2].clamp(0.15, 1.0);
        let r = base_radius * (1.0 - thinning * (1.0 - pressure)) * taper;
        radii.push(r.max(3.5));

        left.push([pts[i][0] + nx * r, pts[i][1] + ny * r]);
        right.push([pts[i][0] - nx * r, pts[i][1] - ny * r]);
    }

    // Assemble closed ribbon with rounded start & end caps
    let mut poly: Contour = Vec::with_capacity(n * 2 + 12);

    // Start cap (semicircle from right[0] around pts[0] to left[0])
    let start_angle = (left[0][1] - pts[0][1]).atan2(left[0][0] - pts[0][0]);
    for step in 1..=5 {
        let a = start_angle + PI + (PI * step as f64 / 6.0);
        poly.push([
            pts[0][0] + radii[0] * a.cos(),
            pts[0][1] + radii[0] * a.sin(),
        ]);
    }

    // Left edge forward
    poly.extend_from_slice(&left);

    // End cap (semicircle from left[n-1] around pts[n-1] to right[n-1])
    let end_angle = (left[n - 1][1] - pts[n - 1][1]).atan2(left[n - 1][0] - pts[n - 1][0]);
    for step in 1..=5 {
        let a = end_angle - (PI * step as f64 / 6.0);
        poly.push([
            pts[n - 1][0] + radii[n - 1] * a.cos(),
            pts[n - 1][1] + radii[n - 1] * a.sin(),
        ]);
    }

    // Right edge backward
    for p in right.into_iter().rev() {
        poly.push(p);
    }

    simplify_contour(&poly, 2.2)
}

pub fn make_circle(cx: f64, cy: f64, r: f64, steps: usize) -> Contour {
    (0..steps)
        .map(|i| {
            let a = 2.0 * PI * (i as f64) / (steps as f64);
            [cx + r * a.cos(), cy + r * a.sin()]
        })
        .collect()
}

/// Light Ramer-Douglas-Peucker simplification to keep TTF glyph byte size compact & smooth.
pub fn simplify_contour(pts: &[[f64; 2]], eps: f64) -> Contour {
    if pts.len() <= 4 {
        return pts.to_vec();
    }
    let mut out = Vec::with_capacity(pts.len());
    rdp(pts, eps, &mut out);
    if out.len() < 3 {
        return pts.to_vec();
    }
    out
}

fn rdp(pts: &[[f64; 2]], eps: f64, out: &mut Vec<[f64; 2]>) {
    if pts.len() <= 2 {
        out.push(pts[0]);
        return;
    }
    let start = pts[0];
    let end = pts[pts.len() - 1];
    let mut max_d = 0.0;
    let mut idx = 0;
    for (i, &p) in pts.iter().enumerate().skip(1).take(pts.len() - 2) {
        let d = point_line_dist(p, start, end);
        if d > max_d {
            max_d = d;
            idx = i;
        }
    }
    if max_d > eps {
        rdp(&pts[..=idx], eps, out);
        rdp(&pts[idx..], eps, out);
    } else {
        out.push(start);
    }
}

fn point_line_dist(p: [f64; 2], a: [f64; 2], b: [f64; 2]) -> f64 {
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    let len2 = dx * dx + dy * dy;
    if len2 < 1e-9 {
        return ((p[0] - a[0]).powi(2) + (p[1] - a[1]).powi(2)).sqrt();
    }
    ((dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]).abs()) / len2.sqrt()
}
