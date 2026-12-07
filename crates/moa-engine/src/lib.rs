//! MOA Type (모아) — 100% Pure Rust Korean (11,172) & English Handwriting Font Foundry Engine.

pub mod composer;
pub mod demo_seed;
pub mod extractor;
pub mod freehand;
pub mod geometry;
pub mod hangul;
pub mod models;
pub mod scanner;
pub mod ttf;
pub mod validator;

pub use composer::HangulComposer;
pub use demo_seed::generate_demo_glyphs;
pub use extractor::extract_sentence_jamo;
pub use freehand::stroke_to_contour;
pub use hangul::{
    all_11172_syllables, ascii_catalog, compose_syllable, decompose_syllable,
    get_charset_characters, golden_5line_presets, ksx1001_syllables, ksx2780_syllables,
    pro_jamo_catalog, quick_jamo_catalog, CHOSEONG, JONGSEONG, JUNGSEONG, REPRESENTATIVE_30,
};
pub use models::*;
pub use scanner::{
    build_a4_pdf_from_jpegs, contour_signed_area_ydown, detect_corner_markers,
    extract_jamo_from_scanned_cells, frame_norm_to_page_norm, get_template_layout,
    marker_centers_norm_page, marker_size_norm_page, scan_rgba_grid, scan_template_rgba,
    template_catalog, warp_rgba_preview, ScannedCellResult, TemplateCellSpec, TemplateInfo,
    TemplateLayout, TemplateScanOutput, TemplateType, A4_HEIGHT_PT, A4_WIDTH_PT,
    MARKER_MARGIN_PT, MARKER_SIZE_PT, WARP_HEIGHT, WARP_WIDTH,
};
pub use ttf::{compile_full_ttf, compile_preview_ttf};
pub use validator::validate_ttf_bytes;

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    #[test]
    fn test_hangul_charset_counts_and_11172_roundtrip() {
        assert_eq!(quick_jamo_catalog().len(), 67);
        assert_eq!(pro_jamo_catalog().len(), 344);
        assert_eq!(ascii_catalog().len(), 108);
        assert_eq!(ksx1001_syllables().len(), 2350);
        assert_eq!(ksx2780_syllables().len(), 2780);
        assert_eq!(all_11172_syllables().len(), 11172);

        for cp in hangul::HANGUL_BASE..=hangul::HANGUL_END {
            let ch = char::from_u32(cp).unwrap();
            let (l, v, t) = decompose_syllable(ch).unwrap();
            assert_eq!(compose_syllable(l, v, t), Some(ch));
        }
    }

    #[test]
    fn test_preview_ttf_latency_and_validation() {
        let meta = ProjectMeta::new_starter("test", "2026-12-07T00:00:00Z");
        let glyphs = generate_demo_glyphs();
        assert_eq!(glyphs.len(), 175);

        let t0 = Instant::now();
        let bytes = compile_preview_ttf(
            &meta,
            &glyphs,
            "다람쥐 헌 쳇바퀴에 타고파 Hello MOA Type 2026!",
            &StyleSettings::default(),
        );
        let elapsed_ms = t0.elapsed().as_millis();
        assert!(bytes.len() > 1000, "preview TTF too small");
        assert!(elapsed_ms < 200, "preview took {elapsed_ms}ms");

        let report = validate_ttf_bytes(&bytes, None);
        assert!(report.passed, "validation failed: {:?}", report.checks);
        assert_eq!(report.score, 100);
    }

    #[test]
    fn test_ksx1001_flatten_and_full_11172_composite_builds() {
        let meta = ProjectMeta::new_starter("test-full", "2026-12-07T00:00:00Z");
        let glyphs = generate_demo_glyphs();

        // 1. KS X 1001 (2,350 Hangul + ASCII + compat) Flatten
        let t0 = Instant::now();
        let ksx_out = compile_full_ttf(
            &meta,
            &glyphs,
            CharsetPreset::Ksx1001,
            BuildMode::Flatten,
            &StyleSettings::default(),
            0,
        );
        let ksx_ms = t0.elapsed().as_millis();
        assert!(ksx_out.validation.passed, "KSX1001 failed: {:?}", ksx_out.validation);
        assert_eq!(ksx_out.validation.score, 100);
        assert!(ksx_ms < 4000, "KSX1001 build too slow: {ksx_ms}ms");

        // 2. Full 11,172 Composite (super fast + compact!)
        let t1 = Instant::now();
        let full_out = compile_full_ttf(
            &meta,
            &glyphs,
            CharsetPreset::Full11172,
            BuildMode::Composite,
            &StyleSettings::default(),
            0,
        );
        let full_ms = t1.elapsed().as_millis();
        assert!(full_out.validation.passed, "Full 11172 failed: {:?}", full_out.validation);
        assert_eq!(full_out.validation.score, 100);
        assert!(full_out.ttf_bytes.len() < 1_500_000, "Composite 11172 TTF too large: {}", full_out.ttf_bytes.len());
        assert!(full_ms < 4000, "Composite 11172 too slow: {full_ms}ms");
    }

    #[test]
    fn test_sentence_extractor_splits_jamo_and_calibrates_style_dna() {
        let demo = generate_demo_glyphs();
        // Build synthetic sentence items from demo strokes covering core Hangul + Latin
        let sample = "다람쥐헌쳇바퀴에타고파푸른별빛유자향요정Aa0!";
        let mut items = Vec::new();
        for ch in sample.chars() {
            let strokes = if let Some((l, v, t)) = decompose_syllable(ch) {
                let mut s = Vec::new();
                if let Some(r) = demo.get(&format!("jamo:L:{l}:base")) {
                    for st in &r.strokes {
                        let pts = st.points.iter().map(|&[x, y, p]| [x * 0.38 + 100.0, y * 0.45 + 120.0, p]).collect();
                        s.push(StrokeData { points: pts, ..st.clone() });
                    }
                }
                if let Some(r) = demo.get(&format!("jamo:V:{v}:base")) {
                    for st in &r.strokes {
                        let pts = st.points.iter().map(|&[x, y, p]| [x * 0.35 + 550.0, y * 0.55 + 100.0, p]).collect();
                        s.push(StrokeData { points: pts, ..st.clone() });
                    }
                }
                if t > 0 {
                    if let Some(r) = demo.get(&format!("jamo:T:{t}:base")) {
                        for st in &r.strokes {
                            let pts = st.points.iter().map(|&[x, y, p]| [x * 0.60 + 180.0, y * 0.28 + 620.0, p]).collect();
                            s.push(StrokeData { points: pts, ..st.clone() });
                        }
                    }
                }
                s
            } else if let Some(r) = demo.get(&format!("char:{ch}")) {
                r.strokes.clone()
            } else {
                Vec::new()
            };
            items.push(SentenceItemInput { ch, strokes, roles: Vec::new() });
        }
        let res = extract_sentence_jamo(&items);
        assert!(res.style_dna.calibrated);
        assert!(res.coverage_summary.covered_total >= 50);
        assert!(res.coverage_summary.latin_upper >= 1);
        assert!(res.coverage_summary.digits >= 1);
    }

    #[test]
    fn test_scanner_homography_and_contour_tracing() {
        // Synthetic 144x72 RGBA white sheet with a dark black square in cell 0 (left half) and empty cell 1
        let w = 144usize;
        let h = 72usize;
        let mut rgba = vec![255u8; w * h * 4];
        for y in 20..52 {
            for x in 20..52 {
                let idx = (y * w + x) * 4;
                rgba[idx] = 20;
                rgba[idx + 1] = 20;
                rgba[idx + 2] = 20;
            }
        }
        let cells = vec![
            ("jamo:L:0:base".to_string(), "ㄱ".to_string()),
            ("jamo:L:1:base".to_string(), "ㄲ".to_string()),
        ];
        let res = scan_rgba_grid(
            &rgba,
            w,
            h,
            [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]],
            2,
            1,
            &cells,
            0,
        );
        assert_eq!(res.len(), 2);
        assert!(res[0].has_ink);
        assert!(!res[0].contours.is_empty());
        assert!(!res[1].has_ink);
    }

    #[test]
    fn test_a4_pdf_writer_and_template_layouts() {
        let catalog = template_catalog();
        assert_eq!(catalog.len(), 4);
        assert_eq!(get_template_layout(TemplateType::QuickJamo, 0).total_pages, 2);
        assert_eq!(get_template_layout(TemplateType::Golden5Line, 0).total_pages, 4);
        assert_eq!(get_template_layout(TemplateType::Ascii, 0).total_pages, 4);
        assert_eq!(get_template_layout(TemplateType::ProJamo, 0).total_pages, 10);

        // Minimal dummy JPEG-like byte streams for 2 pages
        let p1 = [0xFFu8, 0xD8, 0xFF, 0xD9];
        let p2 = [0xFFu8, 0xD8, 0x00, 0xFF, 0xD9];
        let pdf = build_a4_pdf_from_jpegs(&[(&p1, 1240, 1754), (&p2, 1240, 1754)]);
        let text = String::from_utf8_lossy(&pdf);
        assert!(text.starts_with("%PDF-1.4"));
        assert!(text.contains("/Count 2"));
        assert!(text.contains("/MediaBox [0 0 595.28 841.89]"));
        assert!(text.contains("/Filter /DCTDecode"));
        assert!(text.ends_with("%%EOF\n"));
    }

    #[test]
    fn test_auto_marker_detection_blue_guide_suppression_and_hollow_ring() {
        // Render a synthetic 620x877 A4 template sheet with:
        // - 4 concentric 7x7 corner finder markers (1:1:3:1:1)
        // - Non-photo-blue guide box & ghost ink in cell 1 (must be ignored!)
        // - Hollow black ring ('ㅇ'-like) in cell 0 (must produce 1 CW outer + 1 CCW hole!)
        let w = 620usize;
        let h = 877usize;
        let mut rgba = vec![255u8; w * h * 4];

        let mut set_px = |x: usize, y: usize, r: u8, g: u8, b: u8| {
            if x < w && y < h {
                let idx = (y * w + x) * 4;
                rgba[idx] = r;
                rgba[idx + 1] = g;
                rgba[idx + 2] = b;
                rgba[idx + 3] = 255;
            }
        };

        // Draw 4 7x7 finder markers at exact template marker centers
        let centers = marker_centers_norm_page();
        let (mw_n, _mh_n) = marker_size_norm_page();
        let marker_px = (mw_n * w as f64).round() as usize; // ~40px -> ~5.7px per module
        let half = marker_px / 2;
        for &[nx, ny] in &centers {
            let cx = (nx * w as f64).round() as usize;
            let cy = (ny * h as f64).round() as usize;
            let x0 = cx.saturating_sub(half);
            let y0 = cy.saturating_sub(half);
            for dy in 0..marker_px {
                for dx in 0..marker_px {
                    let gx = (dx * 7) / marker_px;
                    let gy = (dy * 7) / marker_px;
                    let is_black = gx == 0
                        || gx == 6
                        || gy == 0
                        || gy == 6
                        || ((2..=4).contains(&gx) && (2..=4).contains(&gy));
                    let v = if is_black { 12u8 } else { 255u8 };
                    set_px(x0 + dx, y0 + dy, v, v, v);
                }
            }
        }

        // Draw a hollow black square ring inside cell 0 write_box, and light-blue guide inside cell 1
        let layout = get_template_layout(TemplateType::QuickJamo, 0);
        let [wx0, wy0, wx1, wy1] = layout.cells[0].write_box;
        let (px0_n, py0_n) = frame_norm_to_page_norm(wx0, wy0);
        let (px1_n, py1_n) = frame_norm_to_page_norm(wx1, wy1);
        let cx0 = ((px0_n + px1_n) * 0.5 * w as f64) as isize;
        let cy0 = ((py0_n + py1_n) * 0.5 * h as f64) as isize;
        for dy in -22isize..=22 {
            for dx in -22isize..=22 {
                let d2 = dx * dx + dy * dy;
                if (121..=484).contains(&d2) {
                    set_px((cx0 + dx) as usize, (cy0 + dy) as usize, 15, 15, 18);
                }
            }
        }

        // Light sky-blue ghost shape in cell 1 (#CFE8FF = R:207, G:232, B:255) -> must NOT count as ink!
        let [bwx0, bwy0, bwx1, bwy1] = layout.cells[1].write_box;
        let (bpx0_n, bpy0_n) = frame_norm_to_page_norm(bwx0, bwy0);
        let (bpx1_n, bpy1_n) = frame_norm_to_page_norm(bwx1, bwy1);
        let bcx = ((bpx0_n + bpx1_n) * 0.5 * w as f64) as isize;
        let bcy = ((bpy0_n + bpy1_n) * 0.5 * h as f64) as isize;
        for dy in -18isize..=18 {
            for dx in -18isize..=18 {
                set_px((bcx + dx) as usize, (bcy + dy) as usize, 195, 226, 255);
            }
        }

        let detected = detect_corner_markers(&rgba, w, h);
        assert!(detected.is_some(), "should auto-detect all 4 corner finder markers");
        let corners = detected.unwrap();
        for i in 0..4 {
            assert!((corners[i][0] - centers[i][0]).abs() < 0.02);
            assert!((corners[i][1] - centers[i][1]).abs() < 0.02);
        }

        let out = scan_template_rgba(&rgba, w, h, TemplateType::QuickJamo, 0, None, 0);
        assert!(out.auto_detected);
        assert!(!out.needs_manual_corners);
        assert!(out.cells[0].has_ink, "cell 0 ring should be detected as ink");
        assert!(!out.cells[1].has_ink, "cell 1 light-blue guide must be suppressed");
        assert_eq!(out.cells[0].contours.len(), 2, "hollow ring must yield outer + hole contours");

        // Verify TrueType conversion preserves 1 CW outer (area < 0) and 1 CCW hole (area > 0)
        let tt = geometry::canvas_to_truetype_contours(&out.cells[0].contours, 850, 0.0);
        assert_eq!(tt.len(), 2);
        let areas: Vec<f64> = tt.iter().map(|c| geometry::signed_area_yup(c)).collect();
        assert!(areas.iter().any(|&a| a < 0.0), "must have CW outer contour");
        assert!(areas.iter().any(|&a| a > 0.0), "must have CCW inner hole contour");
    }
}
