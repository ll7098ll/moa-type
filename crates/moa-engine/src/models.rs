use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// A single contour polygon in normalized 0..1000 top-left canvas coordinates.
pub type Contour = Vec<[f64; 2]>;

/// Variable-pressure handwriting stroke in normalized 0..1000 canvas space.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct StrokeData {
    /// Raw pointer points `[x, y, pressure]` in 0..1000 canvas coordinates.
    #[serde(default)]
    pub points: Vec<[f64; 3]>,
    /// Pre-computed outline contours (optional; generated via `freehand` if empty).
    #[serde(default)]
    pub contours: Vec<Contour>,
    #[serde(default = "default_stroke_size")]
    pub size: f64,
    #[serde(default = "default_thinning")]
    pub thinning: f64,
    #[serde(default = "default_smoothing")]
    pub smoothing: f64,
    #[serde(default = "default_streamline")]
    pub streamline: f64,
}

fn default_stroke_size() -> f64 {
    40.0
}
fn default_thinning() -> f64 {
    0.4
}
fn default_smoothing() -> f64 {
    0.55
}
fn default_streamline() -> f64 {
    0.5
}

impl Default for StrokeData {
    fn default() -> Self {
        Self {
            points: Vec::new(),
            contours: Vec::new(),
            size: default_stroke_size(),
            thinning: default_thinning(),
            smoothing: default_smoothing(),
            streamline: default_streamline(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum GlyphCategory {
    JamoL,
    JamoV,
    JamoT,
    Ascii,
    Punct,
    HangulOverride,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct GlyphRecord {
    pub key: String,
    pub label: String,
    pub category: GlyphCategory,
    #[serde(default)]
    pub strokes: Vec<StrokeData>,
    #[serde(default)]
    pub alternates: Vec<Vec<StrokeData>>,
    /// Vectorized contours (e.g. from paper scanner) in 0..1000 canvas space.
    #[serde(default)]
    pub scan_contours: Vec<Contour>,
    #[serde(default = "default_source")]
    pub source: String,
    #[serde(default)]
    pub advance_width: Option<u16>,
    #[serde(default)]
    pub updated_at: String,
}

fn default_source() -> String {
    "canvas".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct StyleDNA {
    pub calibrated: bool,
    pub aspect_ratio: f64,
    pub fill_scale: f64,
    pub detected_slant_deg: f64,
    pub baseline_slope_deg: f64,
    pub avg_stroke_size: f64,
    pub l_width_ratio: f64,
    pub t_height_ratio: f64,
    pub latin_cap_ratio: f64,
    pub latin_baseline_shift: f64,
    pub sample_count: usize,
}

impl Default for StyleDNA {
    fn default() -> Self {
        Self {
            calibrated: false,
            aspect_ratio: 1.0,
            fill_scale: 0.84,
            detected_slant_deg: 0.0,
            baseline_slope_deg: 0.0,
            avg_stroke_size: 40.0,
            l_width_ratio: 0.48,
            t_height_ratio: 0.31,
            latin_cap_ratio: 0.72,
            latin_baseline_shift: 0.0,
            sample_count: 0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct StyleSettings {
    pub stroke_weight: f64,
    pub slant_deg: f64,
    pub tracking: f64,
    pub line_height: f64,
    pub jitter: f64,
    pub jamo_scale: f64,
    pub use_style_dna: bool,
    pub proportional_hangul: bool,
    pub auto_kerning: bool,
    pub enable_calt: bool,
}

impl Default for StyleSettings {
    fn default() -> Self {
        Self {
            stroke_weight: 0.0,
            slant_deg: 0.0,
            tracking: 0.0,
            line_height: 1.35,
            jitter: 0.0,
            jamo_scale: 1.0,
            use_style_dna: true,
            proportional_hangul: true,
            auto_kerning: true,
            enable_calt: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ProjectMeta {
    pub id: String,
    pub name: String,
    pub family_name_en: String,
    pub family_name_ko: String,
    pub style_name: String,
    pub author: String,
    pub version: String,
    pub license_text: String,
    #[serde(default)]
    pub style: StyleSettings,
    #[serde(default)]
    pub style_dna: StyleDNA,
    pub created_at: String,
    pub updated_at: String,
}

impl ProjectMeta {
    pub fn new_starter(id: impl Into<String>, now: impl Into<String>) -> Self {
        let now_str = now.into();
        Self {
            id: id.into(),
            name: "모아 손글씨 스타터".to_string(),
            family_name_en: "MoaHandFont".to_string(),
            family_name_ko: "모아손글씨체".to_string(),
            style_name: "Regular".to_string(),
            author: "MOA Type User".to_string(),
            version: "3.0".to_string(),
            license_text: "SIL Open Font License 1.1 (Personal Craft)".to_string(),
            style: StyleSettings::default(),
            style_dna: StyleDNA {
                calibrated: true,
                aspect_ratio: 0.96,
                fill_scale: 0.85,
                detected_slant_deg: 1.8,
                baseline_slope_deg: 0.4,
                avg_stroke_size: 42.0,
                l_width_ratio: 0.48,
                t_height_ratio: 0.31,
                latin_cap_ratio: 0.72,
                latin_baseline_shift: 0.0,
                sample_count: 42,
            },
            created_at: now_str.clone(),
            updated_at: now_str,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ProjectBundle {
    pub meta: ProjectMeta,
    pub glyphs: BTreeMap<String, GlyphRecord>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum CharsetPreset {
    Ascii,
    Ksx1001,
    Ksx2780,
    Full11172,
}

impl CharsetPreset {
    pub fn id(&self) -> &'static str {
        match self {
            Self::Ascii => "ascii",
            Self::Ksx1001 => "ksx1001",
            Self::Ksx2780 => "ksx2780",
            Self::Full11172 => "full_11172",
        }
    }

    pub fn label(&self) -> &'static str {
        match self {
            Self::Ascii => "영문·숫자·기호 (ASCII 94자)",
            Self::Ksx1001 => "KS X 1001 상용 완성형 (2,350자)",
            Self::Ksx2780 => "확장 실용 완성형 (2,780자)",
            Self::Full11172 => "현대 한글 전체 (가~힣 11,172자)",
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum BuildMode {
    Flatten,
    Composite,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ValidationCheck {
    pub name: String,
    pub passed: bool,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ValidationReport {
    pub passed: bool,
    pub score: u32,
    pub total_glyphs: usize,
    pub expected_codepoints: usize,
    pub covered_codepoints: usize,
    pub coverage_pct: f64,
    pub broken_glyphs: usize,
    pub checks: Vec<ValidationCheck>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct BuildOutput {
    pub filename: String,
    pub charset: CharsetPreset,
    pub build_mode: BuildMode,
    pub ttf_bytes: Vec<u8>,
    pub glyph_count: usize,
    pub duration_ms: u64,
    pub validation: ValidationReport,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct CatalogItem {
    pub key: String,
    pub label: String,
    pub category: GlyphCategory,
    pub index: Option<usize>,
    pub variant: Option<String>,
    pub hint: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SentenceLine {
    pub id: String,
    pub step: usize,
    pub title: String,
    pub text: String,
    pub script: String,
    pub tip: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SentencePreset {
    pub id: String,
    pub title: String,
    pub description: String,
    pub lines: Vec<SentenceLine>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SentenceItemInput {
    pub ch: char,
    pub strokes: Vec<StrokeData>,
    #[serde(default)]
    pub roles: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SentenceCoverageSummary {
    pub total_base_jamo: usize,
    pub direct_extracted: usize,
    pub pro_contextual_extracted: usize,
    pub auto_synthesized: usize,
    pub covered_total: usize,
    pub missing_count: usize,
    pub ready_for_11172: bool,
    pub latin_lower: usize,
    pub latin_upper: usize,
    pub digits: usize,
    pub punct: usize,
    pub alternates_captured: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SentenceExtractResult {
    pub direct_records: BTreeMap<String, GlyphRecord>,
    pub synthesized_records: BTreeMap<String, GlyphRecord>,
    pub override_records: BTreeMap<String, GlyphRecord>,
    pub missing_base_keys: Vec<String>,
    pub style_dna: StyleDNA,
    pub coverage_summary: SentenceCoverageSummary,
}
