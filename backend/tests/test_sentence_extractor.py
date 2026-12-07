"""Unit & E2E tests for v2.0 Golden 5-Line Extractor, StyleDNA, Proportional Hangul, Auto-Kern, and OpenType calt."""

from pathlib import Path

from fastapi.testclient import TestClient
from fontTools.ttLib import TTFont

from app import main
from app.hangul.charset import decompose_syllable
from app.hangul.composer import HangulComposer
from app.hangul.demo_seed import generate_demo_glyphs
from app.hangul.extractor import (
    GOLDEN_5LINE_LINES,
    SENTENCE_PRESETS,
    extract_sentence_jamo,
    normalize_strokes_to_box,
    split_syllable_strokes,
)
from app.models import StrokeData
from app.scanner.template_pdf import generate_template_pdf_bytes
from app.storage import ProjectStore


def _synthesize_written_char(ch: str, demo_glyphs: dict, composer: HangulComposer) -> list[StrokeData]:
    """Simulate a user naturally writing any Hangul, Latin, Digit, or Symbol character."""
    parts = decompose_syllable(ch)
    if parts is None:
        rec = demo_glyphs.get(f"char:{ch}")
        return list(rec.strokes) if rec else []

    l_idx, v_idx, t_idx = parts
    slot_key, _, _, _ = composer.classify_syllable(l_idx, v_idx, t_idx)
    cfg = composer.rules["slots"][slot_key]

    strokes: list[StrokeData] = []
    l_box = (cfg["L"]["x"], cfg["L"]["y"], cfg["L"]["w"], cfg["L"]["h"])
    strokes.extend(normalize_strokes_to_box(demo_glyphs[f"jamo:L:{l_idx}:base"].strokes, l_box, keep_aspect=False))

    v_box = (cfg["V"]["x"], cfg["V"]["y"], cfg["V"]["w"], cfg["V"]["h"])
    strokes.extend(normalize_strokes_to_box(demo_glyphs[f"jamo:V:{v_idx}:base"].strokes, v_box, keep_aspect=False))

    if t_idx > 0:
        t_box = (cfg["T"]["x"], cfg["T"]["y"], cfg["T"]["w"], cfg["T"]["h"])
        strokes.extend(normalize_strokes_to_box(demo_glyphs[f"jamo:T:{t_idx}:base"].strokes, t_box, keep_aspect=False))
    return strokes


def test_golden_5line_extracts_all_scripts_multiset_jamo_alternates_and_style_dna():
    composer = HangulComposer()
    demo = generate_demo_glyphs()

    items = []
    for line in GOLDEN_5LINE_LINES:
        for ch in line["text"]:
            if ch.strip():
                items.append({"char": ch, "strokes": _synthesize_written_char(ch, demo, composer)})

    result = extract_sentence_jamo(items, composer=composer)
    cov = result["coverage_summary"]
    dna = result["style_dna"]

    assert cov["covered_total"] == 67
    assert cov["missing_count"] == 0
    assert cov["ready_for_11172"] is True
    assert cov["pro_contextual_extracted"] >= 30  # Multi-set contextual Jamo captured!
    assert cov["latin_lower"] == 26
    assert cov["latin_upper"] == 26
    assert cov["digits"] == 10
    assert cov["punct"] == 12
    assert cov["alternates_captured"] >= 10  # Repeated e, o, a, ㅏ, ㅇ captured as real calt alternates!

    assert dna["calibrated"] is True
    assert 0.75 <= dna["aspect_ratio"] <= 1.25
    assert 0.76 <= dna["fill_scale"] <= 1.08
    assert dna["sample_count"] >= 100


def test_stroke_splitter_separates_vertical_horizontal_and_batchim_roles():
    composer = HangulComposer()
    demo = generate_demo_glyphs()

    ram_strokes = _synthesize_written_char("람", demo, composer)
    roles = split_syllable_strokes("람", ram_strokes, composer=composer)
    assert roles[0] == "L"
    assert "V" in roles
    assert roles[-1] == "T"
    assert set(roles) == {"L", "V", "T"}

    go_strokes = _synthesize_written_char("고", demo, composer)
    roles_go = split_syllable_strokes("고", go_strokes, composer=composer)
    assert roles_go[0] == "L"
    assert roles_go[-1] == "V"


def test_golden_5line_api_builds_ttf_with_gsub_calt_kern_and_style_dna(tmp_path: Path):
    main.store = ProjectStore(data_root=tmp_path)
    client = TestClient(main.app)

    # Create EMPTY project (seed_demo=False!)
    pid = client.post(
        "/api/projects",
        json={
            "name": "골든5줄 테스트",
            "family_name_en": "GoldenHand",
            "family_name_ko": "골든손글씨체",
            "author": "Tester",
            "seed_demo": False,
        },
    ).json()["id"]

    composer = HangulComposer()
    demo = generate_demo_glyphs()
    payload_items = [
        {"char": ch, "strokes": [s.model_dump() for s in _synthesize_written_char(ch, demo, composer)]}
        for line in GOLDEN_5LINE_LINES
        for ch in line["text"]
        if ch.strip()
    ]

    # Apply Golden 5-Line Pack + calibrate StyleDNA
    r_app = client.post(
        f"/api/projects/{pid}/apply-sentence",
        json={"items": payload_items, "save_syllable_overrides": True, "apply_style_dna": True},
    )
    assert r_app.status_code == 200
    body = r_app.json()
    assert body["coverage_summary"]["covered_total"] == 67
    assert body["style_dna"]["calibrated"] is True

    # Confirm StyleDNA persisted on project meta
    meta = client.get(f"/api/projects/{pid}").json()
    assert meta["style_dna"]["calibrated"] is True

    # Seed any remaining rare ASCII symbols (e.g. `~` already in line 5; `#`, `$`, `{}` via seed-demo missing only)
    client.post(f"/api/projects/{pid}/seed-demo?overwrite=false")

    # Build KS X 1001 TTF with StyleDNA + Proportional Hangul + Auto-Kern + OpenType calt!
    r_build = client.post(
        f"/api/projects/{pid}/build",
        json={
            "charset": "ksx1001",
            "formats": ["ttf"],
            "build_mode": "composite",
            "include_specimen": False,
        },
    )
    assert r_build.status_code == 200
    build = r_build.json()
    assert build["validation"]["passed"] is True
    assert build["validation"]["score"] == 100

    # Inspect actual compiled TTF binary tables for GSUB `calt` and `kern`!
    ttf_file = tmp_path / "exports" / build["build_id"] / build["artifacts"][0]["filename"]
    font = TTFont(str(ttf_file))
    try:
        assert "GSUB" in font, "Expected OpenType GSUB table for calt alternates"
        features = [fr.FeatureTag for fr in font["GSUB"].table.FeatureList.FeatureRecord]
        assert "calt" in features
        alt_glyphs = [g for g in font.getGlyphOrder() if g.endswith(".alt1")]
        assert len(alt_glyphs) >= 30

        assert "kern" in font, "Expected contour-profile kern table"
        assert len(font["kern"].kernTables[0].kernTable) > 0
    finally:
        font.close()


def test_golden_5line_paper_template_pdf():
    pdf = generate_template_pdf_bytes("golden_5line", project_name="골든5줄")
    assert pdf[:4] == b"%PDF"
    assert len(pdf) > 5000
