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
pub use scanner::{scan_rgba_grid, ScannedCellResult};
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
}
