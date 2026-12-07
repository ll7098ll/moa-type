use crate::composer::HangulComposer;
use crate::freehand::simplify_contour;
use crate::hangul::{
    ascii_catalog, decompose_syllable, golden_5line_presets, pro_jamo_catalog, quick_jamo_catalog,
    SlotBox, CHOSEONG, JONGSEONG, JUNGSEONG,
};
use crate::models::{Contour, GlyphCategory, GlyphRecord};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet, HashMap};

/// Standard ISO A4 dimensions in PDF points (72 pt = 1 inch).
pub const A4_WIDTH_PT: f64 = 595.28;
pub const A4_HEIGHT_PT: f64 = 841.89;
/// Outer size of each 7x7 concentric square corner finder marker in PDF points.
pub const MARKER_SIZE_PT: f64 = 38.0;
/// Distance from page edge to the outer edge of each corner marker in PDF points.
pub const MARKER_MARGIN_PT: f64 = 24.0;

/// Canonical warped frame pixel size (matches exact A4 4-marker inner frame aspect ratio ~0.6737).
pub const WARP_WIDTH: usize = 1200;
pub const WARP_HEIGHT: usize = 1780;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TemplateType {
    QuickJamo,
    Golden5Line,
    Ascii,
    ProJamo,
}

impl TemplateType {
    pub fn id(&self) -> &'static str {
        match self {
            Self::QuickJamo => "quick_jamo",
            Self::Golden5Line => "golden_5line",
            Self::Ascii => "ascii",
            Self::ProJamo => "pro_jamo",
        }
    }

    pub fn from_id(s: &str) -> Self {
        match s {
            "golden_5line" => Self::Golden5Line,
            "ascii" => Self::Ascii,
            "pro_jamo" => Self::ProJamo,
            _ => Self::QuickJamo,
        }
    }

    pub fn label(&self) -> &'static str {
        match self {
            Self::QuickJamo => "Quick 자소 (67개)",
            Self::Golden5Line => "골든 5줄 풀세트 (110자)",
            Self::Ascii => "영문·숫자·기호 (108개)",
            Self::ProJamo => "Pro 8벌식 자소 (344개)",
        }
    }

    pub fn pdf_title(&self) -> &'static str {
        match self {
            Self::QuickJamo => "Quick 자소 템플릿 (초성19·중성21·종성27)",
            Self::Golden5Line => "골든 5줄 풀세트 템플릿 (한글·영문·숫자·기호)",
            Self::Ascii => "영문·숫자·기호 템플릿 (ASCII + 한국어 부호)",
            Self::ProJamo => "Pro 8벌식 자소 템플릿 (문맥별 344자소)",
        }
    }

    pub fn description(&self) -> &'static str {
        match self {
            Self::QuickJamo => "초성 19 + 중성 21 + 종성 27 (A4 2장) · 가장 정확하게 11,172자 완성",
            Self::Golden5Line => "한글 2줄 + 영문 대·소 + 숫자·기호 (A4 4장) · 글자 반영 + 자소 자동 분리",
            Self::Ascii => "영문 대·소문자 + 숫자 + 한국어 문장부호 (A4 4장)",
            Self::ProJamo => "문맥별 8벌식 초·중·종성 정밀 제작 (A4 10장)",
        }
    }

    pub fn filename_stem(&self) -> &'static str {
        match self {
            Self::QuickJamo => "Quick67",
            Self::Golden5Line => "Golden5Line",
            Self::Ascii => "AsciiPunct",
            Self::ProJamo => "Pro344",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplateInfo {
    pub template_type: TemplateType,
    pub id: String,
    pub label: String,
    pub description: String,
    pub total_items: usize,
    pub total_pages: usize,
    pub cols: usize,
    pub rows: usize,
    pub recommended: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplateCellSpec {
    pub index: usize,
    pub row: usize,
    pub col: usize,
    pub key: String,
    pub label: String,
    pub category: GlyphCategory,
    pub hint: String,
    /// Full cell box `[x0, y0, x1, y1]` in normalized 0..1 coordinates inside the 4-marker frame.
    pub cell_box: [f64; 4],
    /// Writing box `[x0, y0, x1, y1]` (below header strip) inside the 4-marker frame.
    pub write_box: [f64; 4],
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplateLayout {
    pub template_type: TemplateType,
    pub page_index: usize,
    pub total_pages: usize,
    pub total_items: usize,
    pub cols: usize,
    pub rows: usize,
    pub cells: Vec<TemplateCellSpec>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScannedCellResult {
    pub index: usize,
    pub key: String,
    pub label: String,
    pub category: GlyphCategory,
    pub has_ink: bool,
    pub ink_ratio: f64,
    pub write_box: [f64; 4],
    pub contours: Vec<Contour>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplateScanOutput {
    pub template_type: TemplateType,
    pub page_index: usize,
    pub total_pages: usize,
    pub auto_detected: bool,
    pub needs_manual_corners: bool,
    pub corners_norm: Option<[[f64; 2]; 4]>,
    pub extracted_count: usize,
    pub cells: Vec<ScannedCellResult>,
}

/// Normalized (0..1, top-left origin) centers of the 4 corner finder markers on an A4 page:
/// `[TL, TR, BR, BL]`.
pub fn marker_centers_norm_page() -> [[f64; 2]; 4] {
    let cx = (MARKER_MARGIN_PT + MARKER_SIZE_PT * 0.5) / A4_WIDTH_PT;
    let cy = (MARKER_MARGIN_PT + MARKER_SIZE_PT * 0.5) / A4_HEIGHT_PT;
    [
        [cx, cy],
        [1.0 - cx, cy],
        [1.0 - cx, 1.0 - cy],
        [cx, 1.0 - cy],
    ]
}

/// Normalized (0..1, top-left origin) size `(w, h)` of a corner finder marker on an A4 page.
pub fn marker_size_norm_page() -> (f64, f64) {
    (MARKER_SIZE_PT / A4_WIDTH_PT, MARKER_SIZE_PT / A4_HEIGHT_PT)
}

/// Convert normalized `(fx, fy)` inside the 4-marker frame into normalized `(px, py)` on the full A4 page.
pub fn frame_norm_to_page_norm(fx: f64, fy: f64) -> (f64, f64) {
    let m = marker_centers_norm_page();
    let tl_x = m[0][0];
    let tl_y = m[0][1];
    let fw = m[1][0] - m[0][0];
    let fh = m[3][1] - m[0][1];
    (tl_x + fx * fw, tl_y + fy * fh)
}

struct RawTemplateItem {
    key: String,
    label: String,
    category: GlyphCategory,
    hint: String,
}

fn template_items(template_type: TemplateType) -> Vec<RawTemplateItem> {
    match template_type {
        TemplateType::QuickJamo => quick_jamo_catalog()
            .into_iter()
            .map(|it| RawTemplateItem {
                key: it.key,
                label: it.label,
                category: it.category,
                hint: it.hint,
            })
            .collect(),
        TemplateType::ProJamo => pro_jamo_catalog()
            .into_iter()
            .map(|it| RawTemplateItem {
                key: it.key,
                label: it.label,
                category: it.category,
                hint: it.hint,
            })
            .collect(),
        TemplateType::Ascii => ascii_catalog()
            .into_iter()
            .map(|it| RawTemplateItem {
                key: it.key,
                label: it.label,
                category: it.category,
                hint: it.hint,
            })
            .collect(),
        TemplateType::Golden5Line => {
            let mut items = Vec::new();
            let mut seen = BTreeSet::new();
            if let Some(preset) = golden_5line_presets().into_iter().next() {
                for line in preset.lines {
                    for ch in line.text.chars() {
                        if ch.is_whitespace() || !seen.insert(ch) {
                            continue;
                        }
                        let category = if decompose_syllable(ch).is_some() {
                            GlyphCategory::HangulOverride
                        } else if (ch as u32) < 128 {
                            GlyphCategory::Ascii
                        } else {
                            GlyphCategory::Punct
                        };
                        items.push(RawTemplateItem {
                            key: format!("char:{ch}"),
                            label: ch.to_string(),
                            category,
                            hint: format!("{}줄", line.step),
                        });
                    }
                }
            }
            items
        }
    }
}

pub fn template_catalog() -> Vec<TemplateInfo> {
    let types = [
        (TemplateType::QuickJamo, true),
        (TemplateType::Golden5Line, false),
        (TemplateType::Ascii, false),
        (TemplateType::ProJamo, false),
    ];
    types
        .into_iter()
        .map(|(tt, recommended)| {
            let layout = get_template_layout(tt, 0);
            TemplateInfo {
                template_type: tt,
                id: tt.id().to_string(),
                label: tt.label().to_string(),
                description: tt.description().to_string(),
                total_items: layout.total_items,
                total_pages: layout.total_pages,
                cols: layout.cols,
                rows: layout.rows,
                recommended,
            }
        })
        .collect()
}

/// Compute exact normalized cell boxes (0..1 inside the 4-corner-marker frame) for a given template page.
pub fn get_template_layout(template_type: TemplateType, page_index: usize) -> TemplateLayout {
    let items = template_items(template_type);
    let cols = 5usize;
    let rows = 7usize;
    let per_page = cols * rows;
    let total_items = items.len();
    let total_pages = total_items.div_ceil(per_page).max(1);
    let safe_page = page_index.min(total_pages - 1);

    let start = safe_page * per_page;
    let end = (start + per_page).min(total_items);

    // Grid region inside the 4-marker frame (normalized 0..1, top-left origin)
    let grid_left = 0.035;
    let grid_right = 0.965;
    let grid_top = 0.082;
    let grid_bottom = 0.946;

    let cell_w = (grid_right - grid_left) / cols as f64;
    let cell_h = (grid_bottom - grid_top) / rows as f64;
    let header_frac = 0.21;

    let mut cells = Vec::with_capacity(end.saturating_sub(start));
    for (local_idx, item) in items[start..end].iter().enumerate() {
        let r = local_idx / cols;
        let c = local_idx % cols;
        let x0 = grid_left + c as f64 * cell_w;
        let y0 = grid_top + r as f64 * cell_h;
        let x1 = x0 + cell_w;
        let y1 = y0 + cell_h;

        let pad_x = cell_w * 0.055;
        let pad_y = cell_h * 0.04;
        let wx0 = x0 + pad_x;
        let wy0 = y0 + cell_h * header_frac + pad_y * 0.4;
        let wx1 = x1 - pad_x;
        let wy1 = y1 - pad_y;

        cells.push(TemplateCellSpec {
            index: start + local_idx,
            row: r,
            col: c,
            key: item.key.clone(),
            label: item.label.clone(),
            category: item.category.clone(),
            hint: item.hint.clone(),
            cell_box: [x0, y0, x1, y1],
            write_box: [wx0, wy0, wx1, wy1],
        });
    }

    TemplateLayout {
        template_type,
        page_index: safe_page,
        total_pages,
        total_items,
        cols,
        rows,
        cells,
    }
}

/// Package one or more A4-proportioned JPEG images into a spec-compliant multi-page PDF 1.4 binary.
/// Each tuple is `(jpeg_bytes, pixel_width, pixel_height)`.
pub fn build_a4_pdf_from_jpegs(pages: &[(&[u8], u32, u32)]) -> Vec<u8> {
    let mut out = Vec::with_capacity(pages.iter().map(|p| p.0.len() + 512).sum::<usize>() + 1024);
    out.extend_from_slice(b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

    let n = pages.len();
    let total_objs = 2 + n * 3;
    let mut offsets: Vec<usize> = vec![0; total_objs + 1];

    // Obj 1: Catalog
    offsets[1] = out.len();
    out.extend_from_slice(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    // Obj 2: Pages
    offsets[2] = out.len();
    let mut kids = String::new();
    for i in 0..n {
        if i > 0 {
            kids.push(' ');
        }
        let page_obj = 3 + i * 3;
        kids.push_str(&format!("{page_obj} 0 R"));
    }
    out.extend_from_slice(
        format!("2 0 obj\n<< /Type /Pages /Kids [{kids}] /Count {n} >>\nendobj\n").as_bytes(),
    );

    let content_stream = format!("q\n{A4_WIDTH_PT:.2} 0 0 {A4_HEIGHT_PT:.2} 0 0 cm\n/Im0 Do\nQ\n");

    for (i, &(jpeg, img_w, img_h)) in pages.iter().enumerate() {
        let page_obj = 3 + i * 3;
        let img_obj = page_obj + 1;
        let cont_obj = page_obj + 2;

        // Page object
        offsets[page_obj] = out.len();
        out.extend_from_slice(
            format!(
                "{page_obj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {A4_WIDTH_PT:.2} {A4_HEIGHT_PT:.2}] \
                 /Resources << /XObject << /Im0 {img_obj} 0 R >> >> /Contents {cont_obj} 0 R >>\nendobj\n"
            )
            .as_bytes(),
        );

        // Image XObject (DCTDecode raw JPEG stream)
        offsets[img_obj] = out.len();
        out.extend_from_slice(
            format!(
                "{img_obj} 0 obj\n<< /Type /XObject /Subtype /Image /Width {img_w} /Height {img_h} \
                 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {} >>\nstream\n",
                jpeg.len()
            )
            .as_bytes(),
        );
        out.extend_from_slice(jpeg);
        out.extend_from_slice(b"\nendstream\nendobj\n");

        // Content stream object
        offsets[cont_obj] = out.len();
        out.extend_from_slice(
            format!(
                "{cont_obj} 0 obj\n<< /Length {} >>\nstream\n{}endstream\nendobj\n",
                content_stream.len(),
                content_stream
            )
            .as_bytes(),
        );
    }

    let xref_offset = out.len();
    out.extend_from_slice(format!("xref\n0 {}\n", total_objs + 1).as_bytes());
    out.extend_from_slice(b"0000000000 65535 f \n");
    for &off in offsets.iter().skip(1) {
        out.extend_from_slice(format!("{off:010} 00000 n \n").as_bytes());
    }
    out.extend_from_slice(
        format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n",
            total_objs + 1
        )
        .as_bytes(),
    );
    out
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

/// Build an integral image `(w+1) x (h+1)` for O(1) box mean adaptive thresholding.
fn build_integral(gray: &[u8], w: usize, h: usize) -> Vec<u64> {
    let stride = w + 1;
    let mut sat = vec![0u64; stride * (h + 1)];
    for y in 0..h {
        let mut row_sum = 0u64;
        for x in 0..w {
            row_sum += gray[y * w + x] as u64;
            sat[(y + 1) * stride + (x + 1)] = sat[y * stride + (x + 1)] + row_sum;
        }
    }
    sat
}

#[inline]
fn box_mean(sat: &[u64], w: usize, h: usize, cx: usize, cy: usize, rad: usize) -> u8 {
    let stride = w + 1;
    let x0 = cx.saturating_sub(rad);
    let y0 = cy.saturating_sub(rad);
    let x1 = (cx + rad + 1).min(w);
    let y1 = (cy + rad + 1).min(h);
    let area = ((x1 - x0) * (y1 - y0)).max(1) as u64;
    let sum = sat[y1 * stride + x1] + sat[y0 * stride + x0]
        - sat[y0 * stride + x1]
        - sat[y1 * stride + x0];
    (sum / area) as u8
}

#[inline]
fn matches_11311(r: [usize; 5], min_total: usize, max_total: usize) -> bool {
    let total = r[0] + r[1] + r[2] + r[3] + r[4];
    if total < min_total || total > max_total {
        return false;
    }
    let unit = total as f64 / 7.0;
    let max_var = unit * 0.62;
    (r[0] as f64 - unit).abs() <= max_var
        && (r[1] as f64 - unit).abs() <= max_var
        && (r[2] as f64 - 3.0 * unit).abs() <= max_var * 2.1
        && (r[3] as f64 - unit).abs() <= max_var
        && (r[4] as f64 - unit).abs() <= max_var
}

/// Verify vertical `1:1:3:1:1` dark-light-dark-light-dark pattern around `(cx, cy)`.
fn verify_vertical_11311(
    dark: &[bool],
    w: usize,
    h: usize,
    cx: usize,
    cy: usize,
    expected_total: usize,
) -> Option<(f64, usize)> {
    if cx >= w || cy >= h || !dark[cy * w + cx] {
        return None;
    }
    let max_run = (expected_total / 2).max(8);

    // Count center dark run upward & downward
    let mut y_up = cy;
    while y_up > 0 && dark[(y_up - 1) * w + cx] && (cy - y_up) < max_run {
        y_up -= 1;
    }
    let mut y_dn = cy;
    while y_dn + 1 < h && dark[(y_dn + 1) * w + cx] && (y_dn - cy) < max_run {
        y_dn += 1;
    }
    let r2 = y_dn - y_up + 1;

    // Upward light (r1) then outer dark (r0)
    let mut y = y_up;
    let mut r1 = 0usize;
    while y > 0 && !dark[(y - 1) * w + cx] && r1 < max_run {
        y -= 1;
        r1 += 1;
    }
    let mut r0 = 0usize;
    while y > 0 && dark[(y - 1) * w + cx] && r0 < max_run {
        y -= 1;
        r0 += 1;
    }

    // Downward light (r3) then outer dark (r4)
    let mut yd = y_dn;
    let mut r3 = 0usize;
    while yd + 1 < h && !dark[(yd + 1) * w + cx] && r3 < max_run {
        yd += 1;
        r3 += 1;
    }
    let mut r4 = 0usize;
    while yd + 1 < h && dark[(yd + 1) * w + cx] && r4 < max_run {
        yd += 1;
        r4 += 1;
    }

    if r0 == 0 || r1 == 0 || r3 == 0 || r4 == 0 {
        return None;
    }
    let total_v = r0 + r1 + r2 + r3 + r4;
    let min_t = (expected_total as f64 * 0.58) as usize;
    let max_t = (expected_total as f64 * 1.55) as usize;
    if !matches_11311([r0, r1, r2, r3, r4], min_t.max(10), max_t.max(18)) {
        return None;
    }
    let center_y = (y_up + y_dn) as f64 * 0.5;
    Some((center_y, total_v))
}

/// Automatically detect the 4 corner concentric-square (`1:1:3:1:1`) finder markers on an uploaded
/// photo or scan of an MOA Type A4 PDF template.
/// Returns normalized `[[x, y]; 4]` in `[TL, TR, BR, BL]` order if all 4 corners are found reliably.
pub fn detect_corner_markers(rgba: &[u8], width: usize, height: usize) -> Option<[[f64; 2]; 4]> {
    if width < 80 || height < 80 || rgba.len() < width * height * 4 {
        return None;
    }

    // Convert to standard luminance grayscale
    let mut gray = vec![255u8; width * height];
    for i in 0..(width * height) {
        let p = i * 4;
        let l = 0.299 * rgba[p] as f64 + 0.587 * rgba[p + 1] as f64 + 0.114 * rgba[p + 2] as f64;
        gray[i] = l.clamp(0.0, 255.0) as u8;
    }

    let sat = build_integral(&gray, width, height);
    let rad = (width.min(height) / 28).clamp(10, 42);
    let mut dark = vec![false; width * height];
    for y in 0..height {
        for x in 0..width {
            let local_mean = box_mean(&sat, width, height, x, y, rad);
            let g = gray[y * width + x];
            dark[y * width + x] = (g as u16) + 22 < (local_mean as u16) && g < 185;
        }
    }

    let min_marker = (width.min(height) / 42).max(12);
    let max_marker = (width.min(height) / 5).max(32);

    #[derive(Clone)]
    struct Cluster {
        sum_x: f64,
        sum_y: f64,
        sum_sz: f64,
        count: usize,
    }
    let mut clusters: Vec<Cluster> = Vec::new();

    let step_y = if height > 600 { 2 } else { 1 };
    for y in (4..height.saturating_sub(4)).step_by(step_y) {
        let mut runs: Vec<(bool, usize, usize)> = Vec::new(); // (is_dark, start_x, len)
        let mut cur = dark[y * width];
        let mut start = 0usize;
        for x in 1..width {
            let d = dark[y * width + x];
            if d != cur {
                runs.push((cur, start, x - start));
                cur = d;
                start = x;
            }
        }
        runs.push((cur, start, width - start));

        if runs.len() < 5 {
            continue;
        }
        for i in 0..=(runs.len() - 5) {
            if !runs[i].0 {
                continue; // must start on dark
            }
            let r = [
                runs[i].2,
                runs[i + 1].2,
                runs[i + 2].2,
                runs[i + 3].2,
                runs[i + 4].2,
            ];
            if !matches_11311(r, min_marker, max_marker) {
                continue;
            }
            let total_h = r[0] + r[1] + r[2] + r[3] + r[4];
            let cx = runs[i + 2].1 as f64 + r[2] as f64 * 0.5;
            let cx_u = (cx.round() as usize).min(width - 1);
            if let Some((cy, total_v)) = verify_vertical_11311(&dark, width, height, cx_u, y, total_h)
            {
                let sz = (total_h + total_v) as f64 * 0.5;
                let merge_dist = (sz * 0.65).max(12.0);
                let mut merged = false;
                for cl in &mut clusters {
                    let clx = cl.sum_x / cl.count as f64;
                    let cly = cl.sum_y / cl.count as f64;
                    if (clx - cx).hypot(cly - cy) <= merge_dist {
                        cl.sum_x += cx;
                        cl.sum_y += cy;
                        cl.sum_sz += sz;
                        cl.count += 1;
                        merged = true;
                        break;
                    }
                }
                if !merged {
                    clusters.push(Cluster {
                        sum_x: cx,
                        sum_y: cy,
                        sum_sz: sz,
                        count: 1,
                    });
                }
            }
        }
    }

    // Keep credible clusters with at least 2 scanline votes
    let candidates: Vec<(f64, f64, f64, usize)> = clusters
        .into_iter()
        .filter(|c| c.count >= 2)
        .map(|c| {
            let n = c.count as f64;
            (c.sum_x / n, c.sum_y / n, c.sum_sz / n, c.count)
        })
        .collect();

    if candidates.len() < 4 {
        return None;
    }

    // Assign best candidate to each quadrant (TL, TR, BR, BL)
    let mid_x = width as f64 * 0.5;
    let mid_y = height as f64 * 0.5;
    let mut best: [Option<(f64, f64, f64)>; 4] = [None; 4]; // (x, y, score)

    for &(x, y, _sz, count) in &candidates {
        let q = match (x >= mid_x, y >= mid_y) {
            (false, false) => 0, // TL
            (true, false) => 1,  // TR
            (true, true) => 2,   // BR
            (false, true) => 3,  // BL
        };
        // Favor higher vote count AND proximity to outer corner of its quadrant
        let corner_x = if q == 1 || q == 2 { width as f64 } else { 0.0 };
        let corner_y = if q == 2 || q == 3 { height as f64 } else { 0.0 };
        let dist_norm = (x - corner_x).hypot(y - corner_y) / (width as f64).hypot(height as f64);
        let score = (count as f64).min(30.0) * 1.5 - dist_norm * 12.0;

        if best[q].map_or(true, |b| score > b.2) {
            best[q] = Some((x, y, score));
        }
    }

    let pts = [
        [best[0]?.0, best[0]?.1],
        [best[1]?.0, best[1]?.1],
        [best[2]?.0, best[2]?.1],
        [best[3]?.0, best[3]?.1],
    ];

    // Verify convex quadrilateral & reasonable area (>= 12% of total image)
    let cross = |a: [f64; 2], b: [f64; 2], c: [f64; 2]| -> f64 {
        (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
    };
    let mut signs = 0i32;
    for i in 0..4 {
        let cr = cross(pts[i], pts[(i + 1) % 4], pts[(i + 2) % 4]);
        if cr > 0.0 {
            signs += 1;
        } else if cr < 0.0 {
            signs -= 1;
        }
    }
    if signs.abs() != 4 {
        return None;
    }

    // Shoelace area
    let mut area2 = 0.0;
    for i in 0..4 {
        let j = (i + 1) % 4;
        area2 += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1];
    }
    let quad_area = area2.abs() * 0.5;
    if quad_area < (width * height) as f64 * 0.12 {
        return None;
    }

    Some([
        [pts[0][0] / width as f64, pts[0][1] / height as f64],
        [pts[1][0] / width as f64, pts[1][1] / height as f64],
        [pts[2][0] / width as f64, pts[2][1] / height as f64],
        [pts[3][0] / width as f64, pts[3][1] / height as f64],
    ])
}

/// Warp an uploaded RGBA image into a clean RGBA preview of the 4-marker frame.
pub fn warp_rgba_preview(
    rgba: &[u8],
    width: usize,
    height: usize,
    corners_norm: [[f64; 2]; 4],
    out_w: usize,
    out_h: usize,
) -> Vec<u8> {
    let mut out = vec![255u8; out_w * out_h * 4];
    if width == 0 || height == 0 || rgba.len() < width * height * 4 || out_w == 0 || out_h == 0 {
        return out;
    }
    let src = [
        [corners_norm[0][0] * width as f64, corners_norm[0][1] * height as f64],
        [corners_norm[1][0] * width as f64, corners_norm[1][1] * height as f64],
        [corners_norm[2][0] * width as f64, corners_norm[2][1] * height as f64],
        [corners_norm[3][0] * width as f64, corners_norm[3][1] * height as f64],
    ];
    let dst = [
        [0.0, 0.0],
        [out_w as f64, 0.0],
        [out_w as f64, out_h as f64],
        [0.0, out_h as f64],
    ];
    let Some(h) = compute_homography(dst, src) else {
        return out;
    };
    for wy in 0..out_h {
        for wx in 0..out_w {
            let u = wx as f64 + 0.5;
            let v = wy as f64 + 0.5;
            let denom = h[6] * u + h[7] * v + h[8];
            if denom.abs() < 1e-8 {
                continue;
            }
            let sx = ((h[0] * u + h[1] * v + h[2]) / denom).round() as isize;
            let sy = ((h[3] * u + h[4] * v + h[5]) / denom).round() as isize;
            let di = (wy * out_w + wx) * 4;
            if sx >= 0 && sx < width as isize && sy >= 0 && sy < height as isize {
                let si = (sy as usize * width + sx as usize) * 4;
                out[di] = rgba[si];
                out[di + 1] = rgba[si + 1];
                out[di + 2] = rgba[si + 2];
                out[di + 3] = 255;
            } else {
                out[di] = 244;
                out[di + 1] = 245;
                out[di + 2] = 248;
                out[di + 3] = 255;
            }
        }
    }
    out
}

/// Scan an uploaded A4 template photo/scan:
/// 1. Uses `manual_corners` if provided, otherwise automatically detects the 4 corner finder markers.
/// 2. Perspective-warps the 4-marker frame into `WARP_WIDTH x WARP_HEIGHT` using the **Blue channel**
///    so non-photo-blue guide boxes, crosshairs, baselines, and ghost characters vanish (~252+).
/// 3. Extracts smooth, hole-preserving vector contours for every template cell on `page_index`.
pub fn scan_template_rgba(
    rgba: &[u8],
    width: usize,
    height: usize,
    template_type: TemplateType,
    page_index: usize,
    manual_corners: Option<[[f64; 2]; 4]>,
    threshold_bias: i32,
) -> TemplateScanOutput {
    let layout = get_template_layout(template_type, page_index);
    if width == 0 || height == 0 || rgba.len() < width * height * 4 {
        return TemplateScanOutput {
            template_type,
            page_index: layout.page_index,
            total_pages: layout.total_pages,
            auto_detected: false,
            needs_manual_corners: true,
            corners_norm: None,
            extracted_count: 0,
            cells: Vec::new(),
        };
    }

    let (corners_norm, auto_detected) = match manual_corners {
        Some(c) => (c, false),
        None => match detect_corner_markers(rgba, width, height) {
            Some(c) => (c, true),
            None => {
                return TemplateScanOutput {
                    template_type,
                    page_index: layout.page_index,
                    total_pages: layout.total_pages,
                    auto_detected: false,
                    needs_manual_corners: true,
                    corners_norm: None,
                    extracted_count: 0,
                    cells: Vec::new(),
                };
            }
        },
    };

    let src = [
        [corners_norm[0][0] * width as f64, corners_norm[0][1] * height as f64],
        [corners_norm[1][0] * width as f64, corners_norm[1][1] * height as f64],
        [corners_norm[2][0] * width as f64, corners_norm[2][1] * height as f64],
        [corners_norm[3][0] * width as f64, corners_norm[3][1] * height as f64],
    ];
    let dst = [
        [0.0, 0.0],
        [WARP_WIDTH as f64, 0.0],
        [WARP_WIDTH as f64, WARP_HEIGHT as f64],
        [0.0, WARP_HEIGHT as f64],
    ];
    let Some(h) = compute_homography(dst, src) else {
        return TemplateScanOutput {
            template_type,
            page_index: layout.page_index,
            total_pages: layout.total_pages,
            auto_detected: false,
            needs_manual_corners: true,
            corners_norm: None,
            extracted_count: 0,
            cells: Vec::new(),
        };
    };

    // Warp using non-photo-blue suppression: Blue channel stays ~252 on sky-blue guides (#DBEAFE/#E0F2FE/#93C5FD)
    // while dark black/gray pen ink stays dark (< 120)!
    let mut blue_gray = vec![255u8; WARP_WIDTH * WARP_HEIGHT];
    for wy in 0..WARP_HEIGHT {
        for wx in 0..WARP_WIDTH {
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
                // Heavily favor Blue channel (0.82*B + 0.14*G + 0.04*R) to erase light-blue template guides
                let lum = (0.04 * r + 0.14 * g + 0.82 * b).clamp(0.0, 255.0) as u8;
                blue_gray[wy * WARP_WIDTH + wx] = lum;
            }
        }
    }

    let mut cells = Vec::with_capacity(layout.cells.len());
    let mut extracted_count = 0usize;

    for cell in &layout.cells {
        let [wx0, wy0, wx1, wy1] = cell.write_box;
        let raw_x0 = (wx0 * WARP_WIDTH as f64).round() as usize;
        let raw_y0 = (wy0 * WARP_HEIGHT as f64).round() as usize;
        let raw_x1 = (wx1 * WARP_WIDTH as f64).round().min(WARP_WIDTH as f64) as usize;
        let raw_y1 = (wy1 * WARP_HEIGHT as f64).round().min(WARP_HEIGHT as f64) as usize;

        // Inset 6% inside writing box to ensure outer border lines are excluded
        let bw = raw_x1.saturating_sub(raw_x0);
        let bh = raw_y1.saturating_sub(raw_y0);
        let ix = (bw as f64 * 0.06).round() as usize;
        let iy = (bh as f64 * 0.06).round() as usize;
        let x0 = (raw_x0 + ix).min(WARP_WIDTH.saturating_sub(1));
        let y0 = (raw_y0 + iy).min(WARP_HEIGHT.saturating_sub(1));
        let x1 = raw_x1.saturating_sub(ix).max(x0 + 1).min(WARP_WIDTH);
        let y1 = raw_y1.saturating_sub(iy).max(y0 + 1).min(WARP_HEIGHT);

        let cw = x1 - x0;
        let ch = y1 - y0;

        let (bin, ink_ratio) = binarize_cell_adaptive(&blue_gray, WARP_WIDTH, x0, y0, cw, ch, threshold_bias);
        let likely_ink = ink_ratio > 0.0025 && ink_ratio < 0.72;
        let is_punct = matches!(cell.category, GlyphCategory::Punct)
            || matches!(
                cell.label.as_str(),
                "." | "," | ":" | ";" | "-" | "'" | "\"" | "`" | "~" | "^" | "·" | "…"
            );

        let contours = if likely_ink {
            trace_binary_contours(&bin, cw, ch, is_punct)
        } else {
            Vec::new()
        };
        let has_ink = likely_ink && !contours.is_empty();
        if has_ink {
            extracted_count += 1;
        }

        cells.push(ScannedCellResult {
            index: cell.index,
            key: cell.key.clone(),
            label: cell.label.clone(),
            category: cell.category.clone(),
            has_ink,
            ink_ratio: (ink_ratio * 1000.0).round() / 1000.0,
            write_box: cell.write_box,
            contours,
        });
    }

    TemplateScanOutput {
        template_type,
        page_index: layout.page_index,
        total_pages: layout.total_pages,
        auto_detected,
        needs_manual_corners: false,
        corners_norm: Some(corners_norm),
        extracted_count,
        cells,
    }
}

/// Legacy simple uniform-grid scanner (kept for backwards compatibility & unit tests).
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

    let cell_px = 96usize;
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

    let mut blue_gray = vec![255u8; warp_w * warp_h];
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
                blue_gray[wy * warp_w + wx] = (0.04 * r + 0.14 * g + 0.82 * b).clamp(0.0, 255.0) as u8;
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
        let (bin, ink_ratio) = binarize_cell_adaptive(&blue_gray, warp_w, x0, y0, inner, inner, threshold_bias);
        let likely_ink = ink_ratio > 0.005 && ink_ratio < 0.72;
        let contours = if likely_ink {
            trace_binary_contours(&bin, inner, inner, false)
        } else {
            Vec::new()
        };
        let category = if key.starts_with("jamo:L:") {
            GlyphCategory::JamoL
        } else if key.starts_with("jamo:V:") {
            GlyphCategory::JamoV
        } else if key.starts_with("jamo:T:") {
            GlyphCategory::JamoT
        } else {
            GlyphCategory::Ascii
        };
        results.push(ScannedCellResult {
            index: idx,
            key: key.clone(),
            label: label.clone(),
            category,
            has_ink: likely_ink && !contours.is_empty(),
            ink_ratio: (ink_ratio * 1000.0).round() / 1000.0,
            write_box: [
                c as f64 / cols as f64,
                r as f64 / rows as f64,
                (c + 1) as f64 / cols as f64,
                (r + 1) as f64 / rows as f64,
            ],
            contours,
        });
    }

    results
}

/// Adaptive local-background binarization + speckle denoising for a single writing cell.
fn binarize_cell_adaptive(
    img: &[u8],
    img_w: usize,
    x0: usize,
    y0: usize,
    cw: usize,
    ch: usize,
    threshold_bias: i32,
) -> (Vec<bool>, f64) {
    let mut crop = vec![255u8; cw * ch];
    for dy in 0..ch {
        let src_off = (y0 + dy) * img_w + x0;
        let dst_off = dy * cw;
        crop[dst_off..(dst_off + cw)].copy_from_slice(&img[src_off..(src_off + cw)]);
    }

    // Light 3x3 box blur to suppress paper grain noise
    let mut smooth = crop.clone();
    if cw >= 3 && ch >= 3 {
        for y in 1..(ch - 1) {
            for x in 1..(cw - 1) {
                let mut sum = 0u32;
                for ky in (y - 1)..=(y + 1) {
                    for kx in (x - 1)..=(x + 1) {
                        sum += crop[ky * cw + kx] as u32;
                    }
                }
                smooth[y * cw + x] = (sum / 9) as u8;
            }
        }
    }

    let sat = build_integral(&smooth, cw, ch);
    let rad = (cw.min(ch) / 6).clamp(8, 28);
    // Positive threshold_bias -> stricter (less noise); negative -> more sensitive (captures lighter ink)
    let delta = (22 + threshold_bias).clamp(6, 70);
    let abs_ceiling = (212 - threshold_bias * 2).clamp(90, 240) as u8;

    let mut raw = vec![false; cw * ch];
    for y in 0..ch {
        for x in 0..cw {
            let local_mean = box_mean(&sat, cw, ch, x, y, rad) as i32;
            let v = smooth[y * cw + x];
            raw[y * cw + x] = (v as i32) < (local_mean - delta) && v < abs_ceiling;
        }
    }

    // Remove isolated dust speckles (pixels with < 2 dark 8-neighbors)
    let mut clean = vec![false; cw * ch];
    let mut ink_count = 0usize;
    for y in 0..ch {
        for x in 0..cw {
            if !raw[y * cw + x] {
                continue;
            }
            let mut nb = 0usize;
            for dy in -1isize..=1 {
                for dx in -1isize..=1 {
                    if dx == 0 && dy == 0 {
                        continue;
                    }
                    let nx = x as isize + dx;
                    let ny = y as isize + dy;
                    if nx >= 0
                        && ny >= 0
                        && nx < cw as isize
                        && ny < ch as isize
                        && raw[ny as usize * cw + nx as usize]
                    {
                        nb += 1;
                    }
                }
            }
            if nb >= 2 {
                clean[y * cw + x] = true;
                ink_count += 1;
            }
        }
    }

    let ink_ratio = ink_count as f64 / (cw * ch).max(1) as f64;
    (clean, ink_ratio)
}

/// Trace connected ink boundaries via directed pixel-edge chaining (keeping outer boundaries CW
/// and inner holes CCW in Y-down canvas space!), apply gentle curve smoothing, and normalize to 0..1000.
fn trace_binary_contours(bin: &[bool], w: usize, h: usize, preserve_small_scale: bool) -> Vec<Contour> {
    let mut next_edges: HashMap<(usize, usize), Vec<(usize, usize)>> = HashMap::new();

    let at = |x: isize, y: isize| -> bool {
        if x < 0 || y < 0 || x >= w as isize || y >= h as isize {
            false
        } else {
            bin[y as usize * w + x as usize]
        }
    };

    let mut min_x = usize::MAX;
    let mut min_y = usize::MAX;
    let mut max_x = 0usize;
    let mut max_y = 0usize;

    for y in 0..h {
        for x in 0..w {
            if !bin[y * w + x] {
                continue;
            }
            min_x = min_x.min(x);
            min_y = min_y.min(y);
            max_x = max_x.max(x + 1);
            max_y = max_y.max(y + 1);

            let xi = x as isize;
            let yi = y as isize;
            // Emit CW boundary edges around filled pixel (x, y) in Y-down coordinates:
            // Outer boundaries wind CW (signed area > 0 in Y-down);
            // Inner holes wind CCW (signed area < 0 in Y-down).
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

    if min_x == usize::MAX || max_x <= min_x || max_y <= min_y {
        return Vec::new();
    }

    // Compute normalization mapping from pixel bbox -> 0..1000 canvas space (preserving aspect ratio!)
    let bw = (max_x - min_x) as f64;
    let bh = (max_y - min_y) as f64;
    let is_small_mark = preserve_small_scale || (bw < w as f64 * 0.28 && bh < h as f64 * 0.28);

    let (scale, ox, oy) = if is_small_mark {
        // Keep small punctuation / dots proportional to the full writing box
        let s = 840.0 / (w.max(h) as f64);
        let pad_x = (1000.0 - w as f64 * s) * 0.5;
        let pad_y = (1000.0 - h as f64 * s) * 0.5;
        (s, pad_x, pad_y)
    } else {
        // Fit ink smoothly inside 100..900 box with uniform aspect-preserving scale
        let target_span = 780.0;
        let max_s = (840.0 / (w.min(h) as f64)) * 1.55;
        let s = (target_span / bw.max(bh)).min(max_s);
        let cx = (min_x as f64 + max_x as f64) * 0.5;
        let cy = (min_y as f64 + max_y as f64) * 0.5;
        (s, 500.0 - cx * s, 500.0 - cy * s)
    };

    let mut raw_loops: Vec<Contour> = Vec::new();

    while let Some((&start, _)) = next_edges.iter().find(|(_, v)| !v.is_empty()) {
        let mut loop_px: Vec<(usize, usize)> = Vec::new();
        let mut curr = start;
        let mut prev_dir: Option<(isize, isize)> = None;

        loop {
            loop_px.push(curr);
            let next = match next_edges.get_mut(&curr) {
                Some(v) if v.len() == 1 => v.pop().unwrap(),
                Some(v) if v.len() > 1 => {
                    // Saddle vertex: choose the rightmost turn relative to incoming direction
                    // so outer contours and holes never merge into figure-8 loops!
                    let best_idx = if let Some((dx, dy)) = prev_dir {
                        // In Y-down, right turn of (dx, dy) is (-dy, dx)
                        let rx = -dy;
                        let ry = dx;
                        v.iter()
                            .enumerate()
                            .max_by_key(|(_, &(nx, ny))| {
                                let ndx = nx as isize - curr.0 as isize;
                                let ndy = ny as isize - curr.1 as isize;
                                if ndx == rx && ndy == ry {
                                    3
                                } else if ndx == dx && ndy == dy {
                                    2
                                } else {
                                    1
                                }
                            })
                            .map(|(i, _)| i)
                            .unwrap_or(0)
                    } else {
                        0
                    };
                    v.swap_remove(best_idx)
                }
                _ => break,
            };
            prev_dir = Some((
                next.0 as isize - curr.0 as isize,
                next.1 as isize - curr.1 as isize,
            ));
            curr = next;
            if curr == start || loop_px.len() > w * h * 4 {
                break;
            }
        }

        if loop_px.len() >= 8 {
            let mut pts: Contour = loop_px
                .into_iter()
                .map(|(px, py)| [ox + px as f64 * scale, oy + py as f64 * scale])
                .collect();
            // 2 light closed-loop smoothing passes remove pixel staircasing cleanly
            pts = smooth_closed_contour(&pts);
            pts = smooth_closed_contour(&pts);
            let simplified = simplify_contour(&pts, 3.2);
            if simplified.len() >= 3 && contour_signed_area_ydown(&simplified).abs() >= 180.0 {
                raw_loops.push(simplified);
            }
        }
    }

    raw_loops
}

fn smooth_closed_contour(pts: &[[f64; 2]]) -> Contour {
    let n = pts.len();
    if n < 4 {
        return pts.to_vec();
    }
    let mut out = Vec::with_capacity(n);
    for i in 0..n {
        let p = pts[(i + n - 1) % n];
        let c = pts[i];
        let nx = pts[(i + 1) % n];
        out.push([
            0.25 * p[0] + 0.5 * c[0] + 0.25 * nx[0],
            0.25 * p[1] + 0.5 * c[1] + 0.25 * nx[1],
        ]);
    }
    out
}

/// Signed area in Y-down canvas coordinates: > 0 means CW (solid outer), < 0 means CCW (inner hole).
pub fn contour_signed_area_ydown(pts: &[[f64; 2]]) -> f64 {
    let n = pts.len();
    if n < 3 {
        return 0.0;
    }
    let mut sum = 0.0;
    for i in 0..n {
        let [x0, y0] = pts[i];
        let [x1, y1] = pts[(i + 1) % n];
        sum += x0 * y1 - x1 * y0;
    }
    sum * 0.5
}

fn point_in_contour(pt: [f64; 2], poly: &[[f64; 2]]) -> bool {
    let mut inside = false;
    let n = poly.len();
    if n < 3 {
        return false;
    }
    let mut j = n - 1;
    for i in 0..n {
        let [xi, yi] = poly[i];
        let [xj, yj] = poly[j];
        let intersect =
            ((yi > pt[1]) != (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi + 1e-12) + xi);
        if intersect {
            inside = !inside;
        }
        j = i;
    }
    inside
}

fn contour_center(c: &[[f64; 2]]) -> (f64, f64) {
    let mut min_x = f64::INFINITY;
    let mut min_y = f64::INFINITY;
    let mut max_x = f64::NEG_INFINITY;
    let mut max_y = f64::NEG_INFINITY;
    for &[x, y] in c {
        min_x = min_x.min(x);
        min_y = min_y.min(y);
        max_x = max_x.max(x);
        max_y = max_y.max(y);
    }
    ((min_x + max_x) * 0.5, (min_y + max_y) * 0.5)
}

fn normalize_contours_to_box(contours: &[Contour], pad: f64) -> Vec<Contour> {
    let mut min_x = f64::INFINITY;
    let mut min_y = f64::INFINITY;
    let mut max_x = f64::NEG_INFINITY;
    let mut max_y = f64::NEG_INFINITY;
    for c in contours {
        for &[x, y] in c {
            min_x = min_x.min(x);
            min_y = min_y.min(y);
            max_x = max_x.max(x);
            max_y = max_y.max(y);
        }
    }
    if !min_x.is_finite() {
        return contours.to_vec();
    }
    let bw = (max_x - min_x).max(40.0);
    let bh = (max_y - min_y).max(40.0);
    let span = 1000.0 - pad * 2.0;
    let scale = (span / bw).min(span / bh);
    let cx = (min_x + max_x) * 0.5;
    let cy = (min_y + max_y) * 0.5;

    contours
        .iter()
        .map(|c| {
            c.iter()
                .map(|&[x, y]| [500.0 + (x - cx) * scale, 500.0 + (y - cy) * scale])
                .collect()
        })
        .collect()
}

fn pair_contours_horiz(left: &[Contour], right: &[Contour]) -> Vec<Contour> {
    let mut out = Vec::with_capacity(left.len() + right.len());
    for c in left {
        out.push(c.iter().map(|&[x, y]| [x * 0.46 + 45.0, y * 0.92 + 40.0]).collect());
    }
    for c in right {
        out.push(c.iter().map(|&[x, y]| [x * 0.46 + 505.0, y * 0.92 + 40.0]).collect());
    }
    out
}

fn slot_dist(cx: f64, cy: f64, slot: SlotBox) -> f64 {
    let scx = slot.x + slot.w * 0.5;
    let scy = slot.y + slot.h * 0.5;
    let dx = (cx - scx) / (slot.w * 0.5).max(1.0);
    let dy = (cy - scy) / (slot.h * 0.5).max(1.0);
    (dx * dx + dy * dy).sqrt()
}

/// Automatically decompose scanned Hangul syllable cells (e.g. from the `golden_5line` PDF sheet)
/// into base Jamo (`jamo:L:*`, `jamo:V:*`, `jamo:T:*`) and synthesize missing double consonants /
/// compound vowels so scanning Golden 5-Line also powers all 11,172 Hangul syllables!
pub fn extract_jamo_from_scanned_cells(cells: &[ScannedCellResult]) -> Vec<GlyphRecord> {
    let composer = HangulComposer::new();
    let mut jamo_map: BTreeMap<String, GlyphRecord> = BTreeMap::new();

    for cell in cells {
        if !cell.has_ink || cell.contours.is_empty() {
            continue;
        }
        let Some(ch) = cell.label.chars().next() else {
            continue;
        };
        if cell.label.chars().count() != 1 {
            continue;
        }
        let Some((l_idx, v_idx, t_idx)) = decompose_syllable(ch) else {
            continue;
        };

        // Group each outer contour (area > 0 in Y-down) with any inner holes inside it
        let mut outers: Vec<Vec<Contour>> = Vec::new();
        let mut holes: Vec<Contour> = Vec::new();
        for c in &cell.contours {
            if contour_signed_area_ydown(c) >= 0.0 {
                outers.push(vec![c.clone()]);
            } else {
                holes.push(c.clone());
            }
        }
        if outers.is_empty() {
            continue;
        }
        for h in holes {
            let probe = h[0];
            if let Some(group) = outers.iter_mut().find(|g| point_in_contour(probe, &g[0])) {
                group.push(h);
            } else {
                outers[0].push(h);
            }
        }

        let spec = composer.slot_spec(v_idx, t_idx);
        let mut l_contours: Vec<Contour> = Vec::new();
        let mut v_contours: Vec<Contour> = Vec::new();
        let mut t_contours: Vec<Contour> = Vec::new();

        for group in outers {
            let (cx, cy) = contour_center(&group[0]);
            let dl = slot_dist(cx, cy, spec.l);
            let dv = slot_dist(cx, cy, spec.v);
            let dt = spec.t.map(|ts| slot_dist(cx, cy, ts)).unwrap_or(f64::INFINITY);
            if dt <= dl && dt <= dv {
                t_contours.extend(group);
            } else if dl <= dv {
                l_contours.extend(group);
            } else {
                v_contours.extend(group);
            }
        }

        if !l_contours.is_empty() {
            let key = format!("jamo:L:{l_idx}:base");
            jamo_map.entry(key.clone()).or_insert_with(|| GlyphRecord {
                key,
                label: CHOSEONG[l_idx].to_string(),
                category: GlyphCategory::JamoL,
                strokes: Vec::new(),
                alternates: Vec::new(),
                scan_contours: normalize_contours_to_box(&l_contours, 95.0),
                source: "scan_extract".into(),
                advance_width: None,
                updated_at: String::new(),
            });
        }
        if !v_contours.is_empty() {
            let key = format!("jamo:V:{v_idx}:base");
            jamo_map.entry(key.clone()).or_insert_with(|| GlyphRecord {
                key,
                label: JUNGSEONG[v_idx].to_string(),
                category: GlyphCategory::JamoV,
                strokes: Vec::new(),
                alternates: Vec::new(),
                scan_contours: normalize_contours_to_box(&v_contours, 95.0),
                source: "scan_extract".into(),
                advance_width: None,
                updated_at: String::new(),
            });
        }
        if t_idx > 0 && !t_contours.is_empty() {
            let key = format!("jamo:T:{t_idx}:base");
            jamo_map.entry(key.clone()).or_insert_with(|| GlyphRecord {
                key,
                label: JONGSEONG[t_idx].to_string(),
                category: GlyphCategory::JamoT,
                strokes: Vec::new(),
                alternates: Vec::new(),
                scan_contours: normalize_contours_to_box(&t_contours, 95.0),
                source: "scan_extract".into(),
                advance_width: None,
                updated_at: String::new(),
            });
        }
    }

    // Synthesize missing double choseong (ㄲ, ㄸ, ㅃ, ㅆ, ㅉ) from single choseong
    for &(dbl, single) in &[(1usize, 0usize), (4, 3), (8, 7), (10, 9), (13, 12)] {
        let dk = format!("jamo:L:{dbl}:base");
        if !jamo_map.contains_key(&dk) {
            if let Some(src) = jamo_map.get(&format!("jamo:L:{single}:base")).cloned() {
                jamo_map.insert(
                    dk.clone(),
                    GlyphRecord {
                        key: dk,
                        label: CHOSEONG[dbl].to_string(),
                        category: GlyphCategory::JamoL,
                        strokes: Vec::new(),
                        alternates: Vec::new(),
                        scan_contours: pair_contours_horiz(&src.scan_contours, &src.scan_contours),
                        source: "scan_derived".into(),
                        advance_width: None,
                        updated_at: String::new(),
                    },
                );
            }
        }
    }

    // Synthesize missing single jongseong from matching choseong
    let l_to_t = [
        (0, 1),
        (1, 2),
        (2, 4),
        (3, 7),
        (5, 8),
        (6, 16),
        (7, 17),
        (9, 19),
        (10, 20),
        (11, 21),
        (12, 22),
        (14, 23),
        (15, 24),
        (16, 25),
        (17, 26),
        (18, 27),
    ];
    for &(l_i, t_i) in &l_to_t {
        let tk = format!("jamo:T:{t_i}:base");
        if !jamo_map.contains_key(&tk) {
            if let Some(src) = jamo_map.get(&format!("jamo:L:{l_i}:base")).cloned() {
                jamo_map.insert(
                    tk.clone(),
                    GlyphRecord {
                        key: tk,
                        label: JONGSEONG[t_i].to_string(),
                        category: GlyphCategory::JamoT,
                        strokes: Vec::new(),
                        alternates: Vec::new(),
                        scan_contours: src.scan_contours,
                        source: "scan_derived".into(),
                        advance_width: None,
                        updated_at: String::new(),
                    },
                );
            }
        }
    }

    // Synthesize missing compound jongseong (ㄳ, ㄵ, ㄶ, ㄺ, ㄻ, ㄼ, ㄽ, ㄾ, ㄿ, ㅀ, ㅄ)
    for &(t_c, t_a, t_b) in &[
        (3usize, 1usize, 19usize),
        (5, 4, 22),
        (6, 4, 27),
        (9, 8, 1),
        (10, 8, 16),
        (11, 8, 17),
        (12, 8, 19),
        (13, 8, 25),
        (14, 8, 26),
        (15, 8, 27),
        (18, 17, 19),
    ] {
        let tk = format!("jamo:T:{t_c}:base");
        if !jamo_map.contains_key(&tk) {
            if let (Some(a), Some(b)) = (
                jamo_map.get(&format!("jamo:T:{t_a}:base")).cloned(),
                jamo_map.get(&format!("jamo:T:{t_b}:base")).cloned(),
            ) {
                jamo_map.insert(
                    tk.clone(),
                    GlyphRecord {
                        key: tk,
                        label: JONGSEONG[t_c].to_string(),
                        category: GlyphCategory::JamoT,
                        strokes: Vec::new(),
                        alternates: Vec::new(),
                        scan_contours: pair_contours_horiz(&a.scan_contours, &b.scan_contours),
                        source: "scan_derived".into(),
                        advance_width: None,
                        updated_at: String::new(),
                    },
                );
            }
        }
    }

    // Synthesize compound vowels (ㅐ, ㅒ, ㅔ, ㅖ, ㅘ, ㅙ, ㅚ, ㅝ, ㅞ, ㅟ, ㅢ)
    for &(v_c, v_a, v_b) in &[
        (1usize, 0usize, 20usize),
        (3, 2, 20),
        (5, 4, 20),
        (7, 6, 20),
        (9, 8, 0),
        (10, 8, 1),
        (11, 8, 20),
        (14, 13, 4),
        (15, 13, 5),
        (16, 13, 20),
        (19, 18, 20),
    ] {
        let vk = format!("jamo:V:{v_c}:base");
        if !jamo_map.contains_key(&vk) {
            if let (Some(a), Some(b)) = (
                jamo_map.get(&format!("jamo:V:{v_a}:base")).cloned(),
                jamo_map.get(&format!("jamo:V:{v_b}:base")).cloned(),
            ) {
                jamo_map.insert(
                    vk.clone(),
                    GlyphRecord {
                        key: vk,
                        label: JUNGSEONG[v_c].to_string(),
                        category: GlyphCategory::JamoV,
                        strokes: Vec::new(),
                        alternates: Vec::new(),
                        scan_contours: pair_contours_horiz(&a.scan_contours, &b.scan_contours),
                        source: "scan_derived".into(),
                        advance_width: None,
                        updated_at: String::new(),
                    },
                );
            }
        }
    }

    jamo_map.into_values().collect()
}
