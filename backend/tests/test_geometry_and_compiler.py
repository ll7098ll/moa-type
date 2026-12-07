"""Integration & benchmark tests for geometry union, fontTools compiler, validator, and specimen."""

import time
from pathlib import Path

from app.engine.compiler import FontCompiler
from app.engine.geometry import glyph_record_to_canvas_path
from app.engine.specimen import render_qa_contact_sheet, render_specimen_pdf
from app.engine.validator import validate_font_file
from app.hangul.demo_seed import generate_demo_glyphs
from app.models import GlyphRecord, ProjectMeta, StrokeData, StyleSettings


def test_pathops_union_eliminates_crossing_stroke_overlap():
    rec = GlyphRecord(
        key="char:X",
        label="X",
        category="ascii",
        strokes=[
            StrokeData(points=[[200, 200, 0.5], [800, 800, 0.5]], size=60),
            StrokeData(points=[[800, 200, 0.5], [200, 800, 0.5]], size=60),
        ],
    )
    p = glyph_record_to_canvas_path(rec)
    assert p.bounds is not None
    assert p.area > 0
    # After boolean union of an X cross, there should be a single outer contour (no overlapping inner hole)
    assert len(list(p.contours)) == 1


def test_preview_woff2_latency_under_300ms():
    meta = ProjectMeta(id="t1", name="Test", family_name_en="TestHand", family_name_ko="테스트체")
    glyphs = generate_demo_glyphs()
    compiler = FontCompiler()

    # Warm-up + timed runs
    _ = compiler.compile_preview_woff2(meta, glyphs, "가나다")
    t0 = time.perf_counter()
    data = compiler.compile_preview_woff2(meta, glyphs, "다람쥐 헌 쳇바퀴에 타고파 Hello 2026! 궭뙇힣")
    elapsed_ms = (time.perf_counter() - t0) * 1000
    assert data[:4] == b"wOF2"
    assert elapsed_ms < 300.0, f"Preview latency {elapsed_ms:.1f}ms exceeded 300ms budget"


def test_ksx1001_full_pipeline_ttf_otf_woff2_specimen(tmp_path: Path):
    meta = ProjectMeta(
        id="t2",
        name="KSX1001 Test",
        family_name_en="KsxHand",
        family_name_ko="완성형손글씨체",
        style=StyleSettings(stroke_weight=2.0, slant_deg=4.0, tracking=15, jitter=0.25),
    )
    glyphs = generate_demo_glyphs()
    compiler = FontCompiler()

    res = compiler.compile_full_font(
        meta=meta,
        records=glyphs,
        output_dir=tmp_path,
        charset="ksx1001",
        formats=["ttf", "otf", "woff2"],
        build_mode="flatten",
    )
    assert res["peak_memory_mb"] < 1500.0
    artifacts = res["artifacts"]
    assert set(artifacts.keys()) == {"ttf", "otf", "woff2"}

    # Validate TTF and OTF
    val_ttf = validate_font_file(artifacts["ttf"], "ksx1001")
    assert val_ttf.passed is True
    assert val_ttf.score == 100
    assert val_ttf.coverage_pct == 100.0
    assert val_ttf.broken_glyphs == 0

    val_otf = validate_font_file(artifacts["otf"], "ksx1001")
    assert val_otf.passed is True
    assert val_otf.coverage_pct == 100.0

    # Specimen PDF & QA PNG
    qa_png = render_qa_contact_sheet(artifacts["ttf"], tmp_path / "qa.png")
    assert qa_png.exists() and qa_png.stat().st_size > 5000

    spec_pdf = render_specimen_pdf(artifacts["ttf"], tmp_path / "specimen.pdf", meta, val_ttf)
    assert spec_pdf.exists() and spec_pdf.read_bytes()[:4] == b"%PDF"


def test_full_11172_composite_speed_and_validation(tmp_path: Path):
    meta = ProjectMeta(id="t3", name="Full 11172", family_name_en="FullHand", family_name_ko="전체손글씨체")
    glyphs = generate_demo_glyphs()
    compiler = FontCompiler()

    res = compiler.compile_full_font(
        meta=meta,
        records=glyphs,
        output_dir=tmp_path,
        charset="full_11172",
        formats=["ttf"],
        build_mode="composite",
    )
    assert res["duration_ms"] < 15000, f"11,172 build took {res['duration_ms']}ms (>15s)"
    assert res["peak_memory_mb"] < 1500.0
    val = validate_font_file(res["artifacts"]["ttf"], "full_11172")
    assert val.passed is True
    assert val.score == 100
    assert val.coverage_pct == 100.0
    assert val.broken_glyphs == 0
