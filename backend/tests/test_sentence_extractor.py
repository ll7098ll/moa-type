"""Unit & E2E tests for Sentence-to-Jamo automatic stroke splitter & 67-Jamo derived synthesizer."""

from pathlib import Path

from fastapi.testclient import TestClient

from app import main
from app.hangul.charset import decompose_syllable
from app.hangul.composer import HangulComposer
from app.hangul.demo_seed import generate_demo_glyphs
from app.hangul.extractor import (
    SENTENCE_PRESETS,
    extract_sentence_jamo,
    normalize_strokes_to_box,
    split_syllable_strokes,
)
from app.models import StrokeData
from app.storage import ProjectStore


def _synthesize_written_syllable(ch: str, demo_glyphs: dict, composer: HangulComposer) -> list[StrokeData]:
    """Simulate a user naturally writing a Korean syllable in L -> V -> T chronological order."""
    parts = decompose_syllable(ch)
    assert parts is not None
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


def test_perfect_20_sentence_synthesizes_all_67_jamo_for_11172():
    composer = HangulComposer()
    demo = generate_demo_glyphs()
    text = SENTENCE_PRESETS[0]["text"]
    chars = [c for c in text if c.strip()]
    assert len(chars) == 20

    items = [{"char": ch, "strokes": _synthesize_written_syllable(ch, demo, composer)} for ch in chars]
    result = extract_sentence_jamo(items, composer=composer)
    cov = result["coverage_summary"]

    assert cov["direct_extracted"] >= 28
    assert cov["auto_synthesized"] >= 30
    assert cov["covered_total"] == 67
    assert cov["missing_count"] == 0
    assert cov["ready_for_11172"] is True


def test_stroke_splitter_separates_vertical_horizontal_and_batchim_roles():
    composer = HangulComposer()
    demo = generate_demo_glyphs()

    # '람' = ㄹ (1 stroke) + ㅏ (2 strokes) + ㅁ (3 strokes)
    ram_strokes = _synthesize_written_syllable("람", demo, composer)
    roles = split_syllable_strokes("람", ram_strokes, composer=composer)
    assert roles[0] == "L"
    assert "V" in roles
    assert roles[-1] == "T"
    assert set(roles) == {"L", "V", "T"}

    # '고' = ㄱ (1 stroke) + ㅗ (2 strokes)
    go_strokes = _synthesize_written_syllable("고", demo, composer)
    roles_go = split_syllable_strokes("고", go_strokes, composer=composer)
    assert roles_go[0] == "L"
    assert roles_go[-1] == "V"


def test_sentence_extract_and_apply_api_builds_100pct_ksx1001_font(tmp_path: Path):
    main.store = ProjectStore(data_root=tmp_path)
    client = TestClient(main.app)

    # Create EMPTY project (seed_demo=False!)
    pid = client.post(
        "/api/projects",
        json={
            "name": "문장추출 테스트",
            "family_name_en": "SentenceHand",
            "family_name_ko": "문장추출체",
            "author": "Tester",
            "seed_demo": False,
        },
    ).json()["id"]

    composer = HangulComposer()
    demo = generate_demo_glyphs()
    text = SENTENCE_PRESETS[0]["text"]
    payload_items = [
        {"char": ch, "strokes": [s.model_dump() for s in _synthesize_written_syllable(ch, demo, composer)]}
        for ch in text
        if ch.strip()
    ]

    # Preview extraction
    r_ext = client.post(f"/api/projects/{pid}/extract-sentence", json={"items": payload_items})
    assert r_ext.status_code == 200
    assert r_ext.json()["coverage_summary"]["ready_for_11172"] is True

    # Apply to empty project
    r_app = client.post(
        f"/api/projects/{pid}/apply-sentence",
        json={"items": payload_items, "save_syllable_overrides": True},
    )
    assert r_app.status_code == 200
    assert r_app.json()["coverage_summary"]["covered_total"] == 67

    # Preview WOFF2 immediately works on unseen Hangul syllables (e.g. '궭', '뙇', '힣')!
    r_prev = client.post(f"/api/projects/{pid}/preview", json={"text": "궭뙇힣 사랑해요!"})
    assert r_prev.status_code == 200
    assert r_prev.content[:4] == b"wOF2"
