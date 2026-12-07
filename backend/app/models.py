"""Pydantic data models for HandFont Studio."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal, Optional

from pydantic import BaseModel, Field


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class StrokeData(BaseModel):
    """A single handwritten stroke captured on a normalized 0..1000 canvas."""

    # Raw pointer samples: [x, y, pressure] in 0..1000 space (top-left origin)
    points: list[list[float]] = Field(default_factory=list)
    # Pre-generated closed outline polygon(s) from perfect-freehand or vtracer:
    # list of contours, each contour is list of [x, y] points in 0..1000 space (top-left origin)
    contours: list[list[list[float]]] = Field(default_factory=list)
    # Pen styling metadata used when capturing this stroke
    size: float = Field(default=36.0, ge=4.0, le=180.0)
    thinning: float = Field(default=0.45, ge=-1.0, le=1.0)
    smoothing: float = Field(default=0.5, ge=0.0, le=1.0)
    streamline: float = Field(default=0.5, ge=0.0, le=1.0)


class GlyphRecord(BaseModel):
    """Stored vector data for a single Jamo, ASCII char, or Hangul override."""

    key: str  # e.g. "jamo:L:0:base", "jamo:L:0:set5", "char:A", "char:가"
    label: str  # Display character, e.g. "ㄱ", "A", "가"
    category: Literal["jamo_L", "jamo_V", "jamo_T", "ascii", "punct", "hangul_override"]
    strokes: list[StrokeData] = Field(default_factory=list)
    # Optional raw SVG path data (e.g. from vtracer scan/AI import) in 0..1000 top-left coords
    svg_paths: list[str] = Field(default_factory=list)
    source: Literal["canvas", "scan", "ai_import", "demo"] = "canvas"
    advance_width: Optional[int] = None
    updated_at: str = Field(default_factory=utc_now_iso)


class StyleSettings(BaseModel):
    """Global typography & handwriting feel parameters."""

    stroke_weight: float = Field(default=0.0, ge=-20.0, le=35.0, description="Contour offset/dilation in font units")
    slant_deg: float = Field(default=0.0, ge=-15.0, le=15.0, description="Italic slant angle in degrees")
    tracking: int = Field(default=0, ge=-120, le=240, description="Extra horizontal advance in font units")
    line_height: float = Field(default=1.35, ge=1.0, le=2.2, description="Line height multiplier")
    jitter: float = Field(default=0.0, ge=0.0, le=1.0, description="Natural handwriting baseline/scale micro-variation")
    jamo_scale: float = Field(default=1.0, ge=0.75, le=1.25, description="Global Jamo glyph scale multiplier")


class ProjectMeta(BaseModel):
    """Font project metadata & settings."""

    id: str
    name: str
    family_name_en: str = "MyHandFont"
    family_name_ko: str = "내손글씨체"
    style_name: str = "Regular"
    author: str = "HandFont Studio User"
    version: str = "1.000"
    license_text: str = "Personal / SIL Open Font License 1.1"
    style: StyleSettings = Field(default_factory=StyleSettings)
    created_at: str = Field(default_factory=utc_now_iso)
    updated_at: str = Field(default_factory=utc_now_iso)


class ProjectCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    family_name_en: str = Field(default="MyHandFont", min_length=1, max_length=60)
    family_name_ko: str = Field(default="내손글씨체", min_length=1, max_length=60)
    author: str = Field(default="HandFont Studio User", max_length=80)
    seed_demo: bool = Field(default=False, description="Pre-populate clean vector demo strokes for quick testing")


class ProjectUpdateRequest(BaseModel):
    name: Optional[str] = None
    family_name_en: Optional[str] = None
    family_name_ko: Optional[str] = None
    style_name: Optional[str] = None
    author: Optional[str] = None
    version: Optional[str] = None
    license_text: Optional[str] = None
    style: Optional[StyleSettings] = None


class PreviewRequest(BaseModel):
    text: str = Field(min_length=1, max_length=300)
    style: Optional[StyleSettings] = None


class BuildRequest(BaseModel):
    charset: Literal["ascii", "ksx1001", "ksx2780", "full_11172"] = "ksx1001"
    formats: list[Literal["ttf", "otf", "woff2"]] = Field(default_factory=lambda: ["ttf", "otf", "woff2"])
    build_mode: Literal["flatten", "composite"] = "flatten"
    include_specimen: bool = True
    style: Optional[StyleSettings] = None


class ValidationCheck(BaseModel):
    name: str
    passed: bool
    detail: str


class ValidationReport(BaseModel):
    passed: bool
    score: int
    total_glyphs: int
    expected_codepoints: int
    covered_codepoints: int
    coverage_pct: float
    broken_glyphs: int
    checks: list[ValidationCheck]


class BuildArtifactInfo(BaseModel):
    format: str
    filename: str
    size_bytes: int
    download_url: str


class BuildResult(BaseModel):
    build_id: str
    charset: str
    build_mode: str
    duration_ms: int
    peak_memory_mb: float
    artifacts: list[BuildArtifactInfo]
    specimen_pdf_url: Optional[str] = None
    qa_sheet_png_url: Optional[str] = None
    validation: ValidationReport


class ManualCornersRequest(BaseModel):
    """Fallback manual 4 corners (TL, TR, BR, BL) in normalized 0..1 image coordinates."""

    corners: list[list[float]] = Field(min_length=4, max_length=4)
    threshold_bias: int = Field(default=10, ge=-40, le=50)
    template_type: Literal["quick_jamo", "pro_jamo", "ascii", "ai_50"] = "quick_jamo"
    page_index: int = Field(default=0, ge=0, le=20)


class SentenceSyllableInput(BaseModel):
    """A single syllable written inside the Sentence Extractor grid."""

    char: str = Field(min_length=1, max_length=1)
    strokes: list[StrokeData] = Field(default_factory=list)
    roles: Optional[list[str]] = None  # Optional user-corrected roles ('L' | 'V' | 'T') per stroke


class SentenceExtractRequest(BaseModel):
    items: list[SentenceSyllableInput] = Field(min_length=1)
    save_syllable_overrides: bool = Field(
        default=False,
        description="Also save each written Hangul syllable directly as a syllable override",
    )

