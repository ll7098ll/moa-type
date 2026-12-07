"""Unit tests for Hangul charset math and 8-set contextual Jamo composer."""

from app.hangul.charset import (
    AI_REFERENCE_50,
    ASCII_PRINTABLE,
    HANGUL_BASE,
    HANGUL_END,
    REPRESENTATIVE_30,
    compose_syllable,
    decompose_syllable,
    get_all_11172_syllables,
    get_ascii_catalog,
    get_charset_characters,
    get_ksx1001_syllables,
    get_ksx2780_syllables,
    get_pro_jamo_catalog,
    get_quick_jamo_catalog,
)
from app.hangul.composer import HangulComposer, SlotBox


def test_charset_exact_counts():
    assert len(ASCII_PRINTABLE) == 94
    assert len(get_ksx1001_syllables()) == 2350
    assert len(get_ksx2780_syllables()) == 2780
    assert len(get_all_11172_syllables()) == 11172
    assert len(get_quick_jamo_catalog()) == 67
    assert len(get_pro_jamo_catalog()) == 344
    assert len(get_ascii_catalog()) == 108
    assert len(REPRESENTATIVE_30) == 30
    assert len(AI_REFERENCE_50) == 50


def test_decompose_compose_roundtrip_all_11172():
    for cp in range(HANGUL_BASE, HANGUL_END + 1):
        ch = chr(cp)
        parts = decompose_syllable(ch)
        assert parts is not None
        assert compose_syllable(*parts) == ch
    assert decompose_syllable("A") is None
    assert decompose_syllable("ㄱ") is None


def test_8set_classification_and_pro_priority():
    composer = HangulComposer()
    # 가 (vertical, no T) -> set0
    assert composer.classify_syllable(0, 0, 0)[1] == "set0"
    # 고 (horizontal_top, no T) -> set1
    assert composer.classify_syllable(0, 8, 0)[1] == "set1"
    # 구 (horizontal_bottom, no T) -> set2
    assert composer.classify_syllable(0, 13, 0)[1] == "set2"
    # 과 (complex_o, no T) -> set3
    assert composer.classify_syllable(0, 9, 0)[1] == "set3"
    # 궈 (complex_u, no T) -> set4
    assert composer.classify_syllable(0, 14, 0)[1] == "set4"
    # 강 (vertical, with T) -> set5
    assert composer.classify_syllable(0, 0, 21)[1] == "set5"
    # 곰 (horizontal_top, with T) -> set6
    assert composer.classify_syllable(0, 8, 16)[1] == "set6"
    # 광 (complex_o, with T) -> set7
    assert composer.classify_syllable(0, 9, 21)[1] == "set7"

    # Priority: exact Pro variant preferred over base
    keys_base = {"jamo:L:0:base", "jamo:V:0:base", "jamo:T:21:base"}
    pl_base = composer.resolve_syllable("강", keys_base)
    assert pl_base is not None
    assert pl_base[0].glyph_key == "jamo:L:0:base"
    assert not pl_base[0].is_exact_pro_variant

    keys_pro = keys_base | {"jamo:L:0:set5"}
    pl_pro = composer.resolve_syllable("강", keys_pro)
    assert pl_pro is not None
    assert pl_pro[0].glyph_key == "jamo:L:0:set5"
    assert pl_pro[0].is_exact_pro_variant


def test_slot_transform_guards_thin_bars_and_preserves_wide_vowels():
    # Thin horizontal bar 'ㅡ' (w=740, h=46) in tall slot must NOT inflate vertically past max_upscale
    sx, sy, _, _ = HangulComposer.compute_slot_transform((130, 477, 870, 523), SlotBox(100, 400, 750, 200))
    assert sx <= 1.15
    assert sy <= 1.15

    # Wide vowel 'ㅗ' (w=720, h=470) in compressed with-batchim slot keeps full horizontal width!
    sx_o, sy_o, _, _ = HangulComposer.compute_slot_transform((140, 220, 860, 690), SlotBox(100, 400, 750, 195))
    assert sx_o >= 0.95
    assert sy_o <= 0.45


def test_charset_presets_superset():
    ascii_chars = set(get_charset_characters("ascii"))
    ksx1001_chars = set(get_charset_characters("ksx1001"))
    ksx2780_chars = set(get_charset_characters("ksx2780"))
    full_chars = set(get_charset_characters("full_11172"))
    assert ascii_chars < ksx1001_chars < ksx2780_chars < full_chars
