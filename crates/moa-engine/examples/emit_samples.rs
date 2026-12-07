use moa_engine::{
    compile_full_ttf, generate_demo_glyphs, BuildMode, CharsetPreset, ProjectMeta, StyleSettings,
};
use std::path::PathBuf;

fn main() {
    let out_dir = PathBuf::from(std::env::args().nth(1).unwrap_or_else(|| ".".into()));
    let meta = ProjectMeta::new_starter("xval", "2026-12-07T00:00:00Z");
    let glyphs = generate_demo_glyphs();
    let style = StyleSettings::default();

    let ksx = compile_full_ttf(&meta, &glyphs, CharsetPreset::Ksx1001, BuildMode::Flatten, &style, 0);
    std::fs::write(out_dir.join("rust_ksx1001_flatten.ttf"), &ksx.ttf_bytes).unwrap();
    println!(
        "KSX1001 Flatten: {} bytes, {} glyphs, score={}",
        ksx.ttf_bytes.len(),
        ksx.glyph_count,
        ksx.validation.score
    );

    let full = compile_full_ttf(&meta, &glyphs, CharsetPreset::Full11172, BuildMode::Composite, &style, 0);
    std::fs::write(out_dir.join("rust_full11172_composite.ttf"), &full.ttf_bytes).unwrap();
    println!(
        "Full 11172 Composite: {} bytes, {} glyphs, score={}",
        full.ttf_bytes.len(),
        full.glyph_count,
        full.validation.score
    );
}
