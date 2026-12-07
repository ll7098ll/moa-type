export interface StrokeData {
  points: number[][];
  contours: number[][][];
  size: number;
  thinning: number;
  smoothing: number;
  streamline: number;
}

export type GlyphCategory =
  | 'jamo_L'
  | 'jamo_V'
  | 'jamo_T'
  | 'ascii'
  | 'punct'
  | 'hangul_override';

export interface GlyphRecord {
  key: string;
  label: string;
  category: GlyphCategory;
  strokes: StrokeData[];
  alternates?: StrokeData[][];
  svg_paths: string[];
  source: 'canvas' | 'scan' | 'ai_import' | 'demo';
  advance_width?: number | null;
  updated_at?: string;
}

export interface StyleDNA {
  calibrated: boolean;
  aspect_ratio: number;
  fill_scale: number;
  detected_slant_deg: number;
  baseline_slope_deg: number;
  avg_stroke_size: number;
  l_width_ratio: number;
  t_height_ratio: number;
  latin_cap_ratio: number;
  latin_baseline_shift: number;
  sample_count: number;
}

export interface StyleSettings {
  stroke_weight: number;
  slant_deg: number;
  tracking: number;
  line_height: number;
  jitter: number;
  jamo_scale: number;
  use_style_dna: boolean;
  proportional_hangul: boolean;
  auto_kerning: boolean;
  enable_calt: boolean;
}

export interface ProjectMeta {
  id: string;
  name: string;
  family_name_en: string;
  family_name_ko: string;
  style_name: string;
  author: string;
  version: string;
  license_text: string;
  style: StyleSettings;
  style_dna?: StyleDNA;
  created_at: string;
  updated_at: string;
  glyph_count?: number;
}

export interface CatalogItem {
  key: string;
  label: string;
  category: GlyphCategory;
  index?: number;
  variant?: string;
  hint: string;
}

export interface SentenceLine {
  id: string;
  step: number;
  title: string;
  text: string;
  script: 'hangul' | 'latin_lower' | 'latin_upper' | 'digits_punct';
  tip: string;
}

export interface SentencePreset {
  id: string;
  title: string;
  text: string;
  description: string;
  lines?: SentenceLine[];
}

export interface CatalogResponse {
  quick_jamo: CatalogItem[];
  pro_jamo: CatalogItem[];
  ascii: CatalogItem[];
  representative_30: string[];
  ai_reference_50: string[];
  sentence_presets?: SentencePreset[];
}

export interface SentenceSyllablePayload {
  char: string;
  strokes: StrokeData[];
  roles?: string[];
}

export interface SentenceExtractResponse {
  syllables: { char: string; roles: string[]; status: string }[];
  direct_records: Record<string, GlyphRecord>;
  synthesized_records: Record<string, GlyphRecord>;
  missing_base_keys: string[];
  style_dna: StyleDNA;
  coverage_summary: {
    total_base_jamo: number;
    direct_extracted: number;
    pro_contextual_extracted: number;
    auto_synthesized: number;
    covered_total: number;
    missing_count: number;
    ready_for_11172: boolean;
    latin_lower: number;
    latin_upper: number;
    digits: number;
    punct: number;
    alternates_captured: number;
  };
}

export interface HealthInfo {
  status: string;
  version: string;
  lan_ip: string;
  lan_url: string;
  qr_data_url: string;
  default_build_mode: string;
}

export interface ValidationCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ValidationReport {
  passed: boolean;
  score: number;
  total_glyphs: number;
  expected_codepoints: number;
  covered_codepoints: number;
  coverage_pct: number;
  broken_glyphs: number;
  checks: ValidationCheck[];
}

export interface BuildArtifactInfo {
  format: string;
  filename: string;
  size_bytes: number;
  download_url: string;
}

export interface BuildResult {
  build_id: string;
  charset: string;
  build_mode: string;
  duration_ms: number;
  peak_memory_mb: number;
  artifacts: BuildArtifactInfo[];
  specimen_pdf_url: string | null;
  qa_sheet_png_url: string | null;
  validation: ValidationReport;
}

export interface ScannedCell {
  index: number;
  key: string;
  label: string;
  category: GlyphCategory;
  has_ink: boolean;
  ink_ratio: number;
  preview_b64: string;
  svg_paths: string[];
}

export type PaperTemplateType = 'golden_5line' | 'quick_jamo' | 'pro_jamo' | 'ascii' | 'ai_50';

export interface ScanResponse {
  aruco_detected: boolean;
  needs_manual_corners: boolean;
  original_preview_b64: string;
  warped_preview_b64: string;
  template_type: PaperTemplateType;
  page_index: number;
  total_pages?: number;
  extracted_count: number;
  cells: ScannedCell[];
}
