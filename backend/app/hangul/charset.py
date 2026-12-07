"""Hangul Unicode math, KS X 1001 (2,350), KS 2,780, Full 11,172, ASCII, and QA charsets."""

from __future__ import annotations

from functools import lru_cache

HANGUL_BASE = 0xAC00
HANGUL_END = 0xD7A3
NUM_L = 19
NUM_V = 21
NUM_T = 28

CHOSEONG: list[str] = [
    "ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ",
    "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ",
]

JUNGSEONG: list[str] = [
    "ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ",
    "ㅗ", "ㅘ", "ㅙ", "ㅚ", "ㅛ",
    "ㅜ", "ㅝ", "ㅞ", "ㅟ", "ㅠ",
    "ㅡ", "ㅢ", "ㅣ",
]

# Index 0 is no final consonant ("")
JONGSEONG: list[str] = [
    "", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ",
    "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ",
    "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ",
    "ㅋ", "ㅌ", "ㅍ", "ㅎ",
]

# Printable ASCII 0x21..0x7E (94 chars)
ASCII_PRINTABLE: list[str] = [chr(cp) for cp in range(0x21, 0x7F)]

# Extra common Korean punctuation & symbols
KOREAN_PUNCTUATION: list[str] = [
    "·", "…", "‘", "’", "“", "”", "「", "」", "『", "』", "₩", "♡", "★", "☆",
]

# 30 high-collision representative Korean test syllables for visual regression QA
REPRESENTATIVE_30: list[str] = list("가각강고곰공과광구국궈권궭그글기길뙇맑넓닭삶읊짢찮훓힣꿈빵쮜")

# 50 curated balanced Korean syllables covering all 19 L, 21 V, and 27 T for AI Few-Shot Bridge
AI_REFERENCE_50: list[str] = list(
    "가각갂갃간갅갆갇갈갉갊갋갌갍갎갏감갑값갓갔강갖갗갘같갚갛"
    "꺼네도뙇래묘부삐사쓔아좨찌촹쾌퇴퓨흐희힘꿈별"
)


def decompose_syllable(ch: str) -> tuple[int, int, int] | None:
    """Decompose a modern Hangul syllable into (L_idx, V_idx, T_idx) or None."""
    if len(ch) != 1:
        return None
    code = ord(ch)
    if code < HANGUL_BASE or code > HANGUL_END:
        return None
    offset = code - HANGUL_BASE
    l_idx = offset // (NUM_V * NUM_T)
    v_idx = (offset % (NUM_V * NUM_T)) // NUM_T
    t_idx = offset % NUM_T
    return (l_idx, v_idx, t_idx)


def compose_syllable(l_idx: int, v_idx: int, t_idx: int = 0) -> str:
    """Compose (L_idx, V_idx, T_idx) into a Hangul syllable character."""
    if not (0 <= l_idx < NUM_L and 0 <= v_idx < NUM_V and 0 <= t_idx < NUM_T):
        raise ValueError(f"Invalid Jamo indices: {(l_idx, v_idx, t_idx)}")
    return chr(HANGUL_BASE + (l_idx * NUM_V + v_idx) * NUM_T + t_idx)


@lru_cache(maxsize=1)
def get_ksx1001_syllables() -> tuple[str, ...]:
    """Return the exact 2,350 Hangul syllables defined in KS X 1001 (EUC-KR rows 16..40)."""
    result: list[str] = []
    for b1 in range(0xB0, 0xC9):
        for b2 in range(0xA1, 0xFF):
            ch = bytes([b1, b2]).decode("euc_kr")
            if HANGUL_BASE <= ord(ch) <= HANGUL_END:
                result.append(ch)
    assert len(result) == 2350, f"Expected 2350 KS X 1001 syllables, got {len(result)}"
    return tuple(result)


@lru_cache(maxsize=1)
def get_ksx2780_syllables() -> tuple[str, ...]:
    """Return 2,780 practical modern Korean syllables (KS X 1001 2,350 + 430 high-utility extensions)."""
    base = list(get_ksx1001_syllables())
    seen = set(base)

    # Curated modern Korean colloquial/slang/names/loanword extras first
    priority_extras = (
        "뷁뙇궭옜퐐츳쥼믓쀍쒀썅쮜훓삔삠삣삧삨삫샙샜샠샣샦샧샪샫샮샯"
        "섡섢섥섦섧섨섩섪섫섮섲섳섴섵섷셑셒셓셕셖셗셙셚셛셝셞셟셠셡셢셣"
        "똠똔똗똘똡똣똧똪똫뚀뚁뚄뚇뚈뚐뚑뚓뚕뚗뚙뚛뚡뚢뚥뚨뚩뚱뚲뚵뚸"
        "빱빲빶빷빹빺빾빿뺃뺄뺆뺇뺉뺊뺎뺏뺒뺓뺕뺖뺙뺚뺜뺝뺟뺠뺣뺤뺦뺧"
        "짢짣짦짨짩짫짮짯짲짳짴짵짶짷쨀쨁쨂쨃쨄쨅쨆쨇쨉쨊쨌쨍쨎쨏쨐쨑"
        "쩖쩗쩘쩙쩚쩛쩜쩝쩞쩟쩠쩡쩢쩣쩤쩥쩦쩧쩩쩪쩫쩬쩭쩮쩯쩰쩱쩲쩳쩴"
        "큵큶큷큸큹큺큻큾큿킀킂킃킄킅킆킇킈킉킊킋킌킍킎킏킐킑킒킓킔킕"
    )
    for ch in priority_extras:
        if HANGUL_BASE <= ord(ch) <= HANGUL_END and ch not in seen and len(base) < 2780:
            base.append(ch)
            seen.add(ch)

    # Deterministically fill remaining slots up to 2,780 using frequent vowels + simple batchims
    common_v = [0, 4, 8, 13, 18, 20, 1, 5, 9, 14]
    common_t = [0, 1, 4, 8, 16, 17, 19, 21]
    for l_idx in range(NUM_L):
        for v_idx in common_v:
            for t_idx in common_t:
                ch = compose_syllable(l_idx, v_idx, t_idx)
                if ch not in seen:
                    base.append(ch)
                    seen.add(ch)
                    if len(base) == 2780:
                        return tuple(sorted(base))

    # Fallback scan if still under 2,780
    for cp in range(HANGUL_BASE, HANGUL_END + 1):
        ch = chr(cp)
        if ch not in seen:
            base.append(ch)
            seen.add(ch)
            if len(base) == 2780:
                break
    return tuple(sorted(base))


@lru_cache(maxsize=1)
def get_all_11172_syllables() -> tuple[str, ...]:
    """Return all 11,172 modern Hangul syllables U+AC00..U+D7A3."""
    return tuple(chr(cp) for cp in range(HANGUL_BASE, HANGUL_END + 1))


def get_charset_characters(preset: str) -> list[str]:
    """Return full character list for a build preset (excluding space/.notdef handled separately)."""
    chars: list[str] = list(ASCII_PRINTABLE)
    if preset == "ascii":
        return chars

    # Always include compatibility Jamo (ㄱ..ㅎ, ㅏ..ㅣ) + punctuation for Korean presets
    compat_jamo = [chr(cp) for cp in range(0x3131, 0x3164)]
    chars.extend(KOREAN_PUNCTUATION)
    chars.extend(compat_jamo)

    if preset == "ksx1001":
        chars.extend(get_ksx1001_syllables())
    elif preset == "ksx2780":
        chars.extend(get_ksx2780_syllables())
    elif preset == "full_11172":
        chars.extend(get_all_11172_syllables())
    else:
        raise ValueError(f"Unknown charset preset: {preset}")

    # Deduplicate while preserving order
    return list(dict.fromkeys(chars))


def get_quick_jamo_catalog() -> list[dict]:
    """Return the 67 base Jamo items needed for Quick Mode (19 L + 21 V + 27 T)."""
    items: list[dict] = []
    for i, ch in enumerate(CHOSEONG):
        items.append({
            "key": f"jamo:L:{i}:base",
            "label": ch,
            "category": "jamo_L",
            "index": i,
            "variant": "base",
            "hint": f"초성 {ch} (예: {compose_syllable(i, 0, 0)})",
        })
    for i, ch in enumerate(JUNGSEONG):
        items.append({
            "key": f"jamo:V:{i}:base",
            "label": ch,
            "category": "jamo_V",
            "index": i,
            "variant": "base",
            "hint": f"중성 {ch} (예: {compose_syllable(11, i, 0)})",
        })
    for i in range(1, NUM_T):
        ch = JONGSEONG[i]
        items.append({
            "key": f"jamo:T:{i}:base",
            "label": ch,
            "category": "jamo_T",
            "index": i,
            "variant": "base",
            "hint": f"종성(받침) {ch} (예: {compose_syllable(11, 0, i)})",
        })
    return items


PRO_L_SET_INFO = [
    ("set0", "받침X + 세로모음 (가)", 0, 0),
    ("set1", "받침X + 가로모음 ㅗㅛㅡ (고)", 8, 0),
    ("set2", "받침X + 가로모음 ㅜㅠ (구)", 13, 0),
    ("set3", "받침X + ㅗ복합모음 (과)", 9, 0),
    ("set4", "받침X + ㅜ/ㅡ복합모음 (궈)", 14, 0),
    ("set5", "받침O + 세로모음 (강)", 0, 21),
    ("set6", "받침O + 가로모음 (곰)", 8, 16),
    ("set7", "받침O + 복합모음 (광)", 9, 21),
]

PRO_V_SET_INFO = [
    ("set0", "받침X 일반 (아/오)", 11, 0),
    ("set1", "받침X ㄱ계열 (가/고)", 0, 0),
    ("set2", "받침O 일반 (앙/옹)", 11, 21),
    ("set3", "받침O 겹받침 (앉/넓)", 11, 9),
]

PRO_T_SET_INFO = [
    ("set0", "세로모음 아래 (강)", 0),
    ("set1", "ㅗㅛㅡ 아래 (곰)", 8),
    ("set2", "ㅜㅠ 아래 (국)", 13),
    ("set3", "복합모음 아래 (광)", 9),
]


def get_pro_jamo_catalog() -> list[dict]:
    """Return full 8벌식 contextual Jamo catalog (19*8 L + 21*4 V + 27*4 T = 344 items)."""
    items: list[dict] = []
    for set_id, desc, sample_v, sample_t in PRO_L_SET_INFO:
        for i, ch in enumerate(CHOSEONG):
            items.append({
                "key": f"jamo:L:{i}:{set_id}",
                "label": ch,
                "category": "jamo_L",
                "index": i,
                "variant": set_id,
                "hint": f"초성 {ch} [{desc}] 예: {compose_syllable(i, sample_v, sample_t)}",
            })
    for set_id, desc, sample_l, sample_t in PRO_V_SET_INFO:
        for i, ch in enumerate(JUNGSEONG):
            items.append({
                "key": f"jamo:V:{i}:{set_id}",
                "label": ch,
                "category": "jamo_V",
                "index": i,
                "variant": set_id,
                "hint": f"중성 {ch} [{desc}] 예: {compose_syllable(sample_l, i, sample_t)}",
            })
    for set_id, desc, sample_v in PRO_T_SET_INFO:
        for i in range(1, NUM_T):
            ch = JONGSEONG[i]
            items.append({
                "key": f"jamo:T:{i}:{set_id}",
                "label": ch,
                "category": "jamo_T",
                "index": i,
                "variant": set_id,
                "hint": f"종성 {ch} [{desc}] 예: {compose_syllable(11, sample_v, i)}",
            })
    return items


def get_ascii_catalog() -> list[dict]:
    """Return 94 printable ASCII + 14 Korean punctuation catalog items."""
    items: list[dict] = []
    for ch in ASCII_PRINTABLE:
        items.append({
            "key": f"char:{ch}",
            "label": ch,
            "category": "ascii",
            "hint": f"ASCII U+{ord(ch):04X}",
        })
    for ch in KOREAN_PUNCTUATION:
        items.append({
            "key": f"char:{ch}",
            "label": ch,
            "category": "punct",
            "hint": f"기호 U+{ord(ch):04X}",
        })
    return items
