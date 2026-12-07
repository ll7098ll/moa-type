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
  svg_paths: string[];
  source: 'canvas' | 'scan' | 'ai_import' | 'demo';
  advance_width?: number | null;
  updated_at?: string;
}

export interface StyleSettings {
  stroke_weight: number;
  slant_deg: number;
  tracking: number;
  line_height: number;
  jitter: number;
  jamo_scale: number;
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

export interface SentencePreset {
  id: string;
  title: string;
  text: string;
  description: string;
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
  coverage_summary: {
    total_base_jamo: number;
    direct_extracted: number;
    auto_synthesized: number;
    covered_total: number;
    missing_count: number;
    ready_for_11172: boolean;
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

export interface ScanResponse {
  aruco_detected: boolean;
  needs_manual_corners: boolean;
  original_preview_b64: string;
  warped_preview_b64: string;
  template_type: 'quick_jamo' | 'pro_jamo' | 'ascii' | 'ai_50';
  page_index: number;
  total_pages?: number;
  extracted_count: number;
  cells: ScannedCell[];
}
