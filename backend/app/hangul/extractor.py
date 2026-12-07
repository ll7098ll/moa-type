"""Sentence-to-Jamo Automatic Stroke Extractor & 67-Jamo Derived Synthesizer.

Lets users write a single natural Korean sentence (e.g. 18-20 chars covering all 14 basic consonants
and 10 basic vowels), splits each syllable's strokes into Choseong (L), Jungseong (V), and
Jongseong (T) using 8-set spatial slots + chronological DP alignment, and synthesizes all
67 base Jamo (double consonants, complex vowels, cluster batchims) automatically!
"""

from __future__ import annotations

import copy
import math
from dataclasses import dataclass

from app.hangul.charset import (
    CHOSEONG,
    JONGSEONG,
    JUNGSEONG,
    decompose_syllable,
)
from app.hangul.composer import HangulComposer, SlotBox
from app.models import GlyphRecord, StrokeData

# Curated 1-sentence Korean presets with 100% coverage of all 14 basic consonants & 10 basic vowels
SENTENCE_PRESETS: list[dict] = [
    {
        "id": "perfect_20",
        "title": "완벽 1문장 (20자 · 14자음 + 10모음 100% 추출)",
        "text": "다람쥐 헌 쳇바퀴에 타고파 푸른 별빛 유자향 요정",
        "description": "딱 20글자만 쓰면 모든 기본 자음·모음이 추출되고 쌍자음·복합모음·겹받침까지 자동 합성되어 11,172자가 완성됩니다.",
    },
    {
        "id": "pangram_classic",
        "title": "클래식 팬그램 + 모음 보완 (19자)",
        "text": "키스의 고유조건은 뾰족한 밭 며느리 츄파춥스 야",
        "description": "한국어 대표 팬그램에 부족한 모음만 살짝 보탠 자연스러운 한 줄입니다.",
    },
    {
        "id": "quick_hello",
        "title": "초간단 체험 문장 (10자 · 맛보기)",
        "text": "안녕하세요 내 손글씨체",
        "description": "10초 만에 내 필체 느낌을 테스트해 볼 수 있는 초간단 문장입니다 (미포함 자소는 자동 보완 가능).",
    },
]

# Double consonants & cluster batchims derived by pairing two basic consonants side-by-side
CONSONANT_PAIR_DERIVATION: dict[str, tuple[str, str]] = {
    "ㄲ": ("ㄱ", "ㄱ"),
    "ㄸ": ("ㄷ", "ㄷ"),
    "ㅃ": ("ㅂ", "ㅂ"),
    "ㅆ": ("ㅅ", "ㅅ"),
    "ㅉ": ("ㅈ", "ㅈ"),
    "ㄳ": ("ㄱ", "ㅅ"),
    "ㄵ": ("ㄴ", "ㅈ"),
    "ㄶ": ("ㄴ", "ㅎ"),
    "ㄺ": ("ㄹ", "ㄱ"),
    "ㄻ": ("ㄹ", "ㅁ"),
    "ㄼ": ("ㄹ", "ㅂ"),
    "ㄽ": ("ㄹ", "ㅅ"),
    "ㄾ": ("ㄹ", "ㅌ"),
    "ㄿ": ("ㄹ", "ㅍ"),
    "ㅀ": ("ㄹ", "ㅎ"),
    "ㅄ": ("ㅂ", "ㅅ"),
}

# Complex vowels derived by composing two base vowels into their canonical 0..1000 layout
# Format: target_vowel -> list of (base_vowel_char, target_slot_in_0_1000)
VOWEL_COMPOSITION_DERIVATION: dict[str, list[tuple[str, tuple[float, float, float, float]]]] = {
    "ㅐ": [("ㅏ", (220, 130, 390, 740)), ("ㅣ", (650, 130, 140, 740))],
    "ㅒ": [("ㅑ", (200, 130, 410, 740)), ("ㅣ", (650, 130, 140, 740))],
    "ㅔ": [("ㅓ", (190, 130, 420, 740)), ("ㅣ", (680, 130, 140, 740))],
    "ㅖ": [("ㅕ", (180, 130, 430, 740)), ("ㅣ", (680, 130, 140, 740))],
    "ㅘ": [("ㅗ", (110, 510, 540, 270)), ("ㅏ", (670, 130, 240, 740))],
    "ㅙ": [("ㅗ", (110, 510, 490, 270)), ("ㅏ", (610, 130, 200, 740)), ("ㅣ", (825, 130, 95, 740))],
    "ㅚ": [("ㅗ", (110, 510, 540, 270)), ("ㅣ", (700, 130, 150, 740))],
    "ㅝ": [("ㅜ", (110, 580, 530, 290)), ("ㅓ", (540, 130, 310, 740))],
    "ㅞ": [("ㅜ", (110, 580, 470, 290)), ("ㅓ", (510, 130, 240, 740)), ("ㅣ", (795, 130, 105, 740))],
    "ㅟ": [("ㅜ", (110, 580, 540, 290)), ("ㅣ", (700, 130, 150, 740))],
    "ㅢ": [("ㅡ", (110, 660, 540, 120)), ("ㅣ", (700, 130, 150, 740))],
}


def _stroke_xy_points(stroke: StrokeData) -> list[tuple[float, float]]:
    if stroke.points:
        return [(float(p[0]), float(p[1])) for p in stroke.points if len(p) >= 2]
    pts: list[tuple[float, float]] = []
    for c in stroke.contours:
        for p in c:
            if len(p) >= 2:
                pts.append((float(p[0]), float(p[1])))
    return pts


def _strokes_bounds(strokes: list[StrokeData]) -> tuple[float, float, float, float] | None:
    xs: list[float] = []
    ys: list[float] = []
    for s in strokes:
        for x, y in _stroke_xy_points(s):
            xs.append(x)
            ys.append(y)
    if not xs:
        return None
    return (min(xs), min(ys), max(xs), max(ys))


def _transform_strokes(
    strokes: list[StrokeData],
    sx: float,
    sy: float,
    tx: float,
    ty: float,
    size_scale: float | None = None,
) -> list[StrokeData]:
    """Return a deep-transformed copy of StrokeData list in 0..1000 space."""
    s_factor = size_scale if size_scale is not None else min(1.15, max(0.65, math.sqrt(abs(sx * sy))))
    out: list[StrokeData] = []
    for s in strokes:
        new_pts = [
            [round(p[0] * sx + tx, 1), round(p[1] * sy + ty, 1), p[2] if len(p) >= 3 else 0.5]
            for p in s.points
            if len(p) >= 2
        ]
        new_contours = [
            [[round(p[0] * sx + tx, 1), round(p[1] * sy + ty, 1)] for p in c if len(p) >= 2]
            for c in s.contours
        ]
        out.append(
            StrokeData(
                points=new_pts,
                contours=new_contours,
                size=round(max(12.0, min(95.0, s.size * s_factor)), 1),
                thinning=s.thinning,
                smoothing=s.smoothing,
                streamline=s.streamline,
            )
        )
    return out


def normalize_strokes_to_box(
    strokes: list[StrokeData],
    target: tuple[float, float, float, float] = (150.0, 150.0, 700.0, 700.0),
    keep_aspect: bool = True,
) -> list[StrokeData]:
    """Fit a group of strokes cleanly into target=(x, y, w, h) in 0..1000 space."""
    bounds = _strokes_bounds(strokes)
    if bounds is None:
        return []
    x0, y0, x1, y1 = bounds
    src_w = max(x1 - x0, 24.0)
    src_h = max(y1 - y0, 24.0)
    tx0, ty0, tw, th = target

    if keep_aspect:
        scale = min(tw / src_w, th / src_h)
        sx = sy = scale
    else:
        sx = tw / src_w
        sy = th / src_h

    src_cx = (x0 + x1) * 0.5
    src_cy = (y0 + y1) * 0.5
    dst_cx = tx0 + tw * 0.5
    dst_cy = ty0 + th * 0.5
    return _transform_strokes(strokes, sx, sy, dst_cx - src_cx * sx, dst_cy - src_cy * sy)


def _point_slot_cost(x: float, y: float, slot: SlotBox, role: str, v_group: str) -> float:
    """Compute geometric mismatch cost of placing point (x, y) into `slot`."""
    cx = slot.x + slot.w * 0.5
    cy = slot.y + slot.h * 0.5

    # Distance to slot rectangle (0 if strictly inside!)
    dx_out = max(0.0, slot.x - x, x - (slot.x + slot.w))
    dy_out = max(0.0, slot.y - y, y - (slot.y + slot.h))
    outside_dist = math.hypot(dx_out, dy_out)

    # Normalized distance to slot center
    center_dist = math.hypot((x - cx) / max(slot.w, 80.0), (y - cy) / max(slot.h, 80.0))

    # For complex vowels (ㅘ, ㅝ, ㅢ...), the vowel wraps around the bottom & right of the Choseong pocket!
    if role == "V" and v_group.startswith("complex"):
        # Points inside the upper-left Choseong pocket incur extra penalty for V
        if x < 510 and y < 440:
            outside_dist += 220.0

    return outside_dist * 1.8 + center_dist * 110.0


def _stroke_role_cost(
    norm_pts: list[tuple[float, float]],
    slot: SlotBox,
    role: str,
    v_group: str,
) -> float:
    if not norm_pts:
        return 1000.0
    # Sample up to 16 evenly spaced points along the stroke
    step = max(1, len(norm_pts) // 16)
    sample = norm_pts[::step]
    return sum(_point_slot_cost(x, y, slot, role, v_group) for x, y in sample) / len(sample)


def split_syllable_strokes(
    ch: str,
    strokes: list[StrokeData],
    composer: HangulComposer | None = None,
) -> list[str]:
    """Assign each stroke in `strokes` a role ('L', 'V', or 'T') using 8-set slots + DP order alignment."""
    composer = composer or HangulComposer()
    parts = decompose_syllable(ch)
    if parts is None or not strokes:
        return ["L"] * len(strokes)

    l_idx, v_idx, t_idx = parts
    slot_key, _, _, _ = composer.classify_syllable(l_idx, v_idx, t_idx)
    slot_cfg = composer.rules["slots"][slot_key]
    v_group = composer._vowel_to_group[v_idx]

    roles = ["L", "V", "T"] if t_idx > 0 else ["L", "V"]
    role_slots = {
        r: SlotBox(slot_cfg[r]["x"], slot_cfg[r]["y"], slot_cfg[r]["w"], slot_cfg[r]["h"])
        for r in roles
    }

    # Normalize the written syllable into canonical Hangul bounds [95..885, 100..880]
    overall = _strokes_bounds(strokes)
    if overall is None:
        return ["L"] * len(strokes)
    ox0, oy0, ox1, oy1 = overall
    ow = max(ox1 - ox0, 40.0)
    oh = max(oy1 - oy0, 40.0)
    norm_strokes_pts: list[list[tuple[float, float]]] = []
    for s in strokes:
        pts = _stroke_xy_points(s)
        norm_pts = [
            (95.0 + ((x - ox0) / ow) * 790.0, 100.0 + ((y - oy0) / oh) * 780.0)
            for (x, y) in pts
        ]
        norm_strokes_pts.append(norm_pts)

    n = len(strokes)
    k = len(roles)

    # Cost matrix: costs[i][r_idx]
    costs = [
        [_stroke_role_cost(norm_strokes_pts[i], role_slots[roles[r_idx]], roles[r_idx], v_group) for r_idx in range(k)]
        for i in range(n)
    ]

    # Case 1: Fewer strokes than roles -> greedy spatial match
    if n < k:
        return [roles[min(range(k), key=lambda r: costs[i][r])] for i in range(n)]

    # Case 2: Chronological Monotonic DP Partition (L... -> V... -> T...)
    # Find optimal contiguous partition of 0..n-1 into k non-empty blocks
    dp_assignment: list[str] = []
    dp_best_cost = float("inf")

    if k == 2:
        for split in range(1, n):
            c = sum(costs[i][0] for i in range(split)) + sum(costs[i][1] for i in range(split, n))
            if c < dp_best_cost:
                dp_best_cost = c
                dp_assignment = ["L"] * split + ["V"] * (n - split)
    else:
        for s1 in range(1, n - 1):
            c0 = sum(costs[i][0] for i in range(s1))
            for s2 in range(s1 + 1, n):
                c = c0 + sum(costs[i][1] for i in range(s1, s2)) + sum(costs[i][2] for i in range(s2, n))
                if c < dp_best_cost:
                    dp_best_cost = c
                    dp_assignment = ["L"] * s1 + ["V"] * (s2 - s1) + ["T"] * (n - s2)

    # Case 3: Out-of-order spatial override only if user wrote strokes dramatically out of order (>35% cheaper)
    spatial_assignment = [roles[min(range(k), key=lambda r: costs[i][r])] for i in range(n)]
    spatial_cost = sum(min(costs[i]) for i in range(n))
    if set(spatial_assignment) == set(roles) and spatial_cost < dp_best_cost * 0.65:
        return spatial_assignment

    return dp_assignment


def extract_sentence_jamo(
    items: list[dict],
    composer: HangulComposer | None = None,
) -> dict:
    """Extract Jamo from a list of `{char, strokes, roles?}` syllable drawings and synthesize all 67 Jamo.

    Returns:
      - `syllables`: per-syllable stroke role assignments (for interactive visual review!)
      - `extracted_records`: dict[key -> GlyphRecord] directly extracted from the sentence
      - `synthesized_records`: dict[key -> GlyphRecord] derived (double consonants, complex vowels, batchims)
      - `missing_base_keys`: list of any basic Jamo still uncovered (if user wrote a very short sentence)
      - `coverage_summary`: counts of direct vs synthesized vs missing out of 67
    """
    composer = composer or HangulComposer()

    syllable_reviews: list[dict] = []
    # Collect candidate stroke lists per Jamo key: key -> list[(strokes, quality_score)]
    candidates: dict[str, list[tuple[list[StrokeData], float]]] = {}
    extracted_char_overrides: dict[str, GlyphRecord] = {}

    for item in items:
        ch = item["char"]
        strokes = [
            s if isinstance(s, StrokeData) else StrokeData.model_validate(s)
            for s in item.get("strokes", [])
        ]
        if not strokes:
            syllable_reviews.append({"char": ch, "roles": [], "status": "empty"})
            continue

        parts = decompose_syllable(ch)
        if parts is None:
            # Non-Hangul (ASCII/digit/punct) saved directly
            cat = "ascii" if ord(ch) < 128 else "punct"
            extracted_char_overrides[f"char:{ch}"] = GlyphRecord(
                key=f"char:{ch}", label=ch, category=cat, strokes=strokes, source="canvas"  # type: ignore[arg-type]
            )
            syllable_reviews.append({"char": ch, "roles": ["CHAR"] * len(strokes), "status": "direct"})
            continue

        l_idx, v_idx, t_idx = parts
        # Respect user manual role overrides if provided, otherwise run automatic DP splitter!
        provided_roles = item.get("roles")
        if provided_roles and len(provided_roles) == len(strokes):
            roles = list(provided_roles)
        else:
            roles = split_syllable_strokes(ch, strokes, composer=composer)

        syllable_reviews.append({"char": ch, "roles": roles, "status": "extracted"})

        # Group strokes by assigned role
        grouped: dict[str, list[StrokeData]] = {"L": [], "V": [], "T": []}
        for s, r in zip(strokes, roles):
            if r in grouped:
                grouped[r].append(s)

        # Prefer simpler syllables (no batchim -> cleaner L and V) with higher quality score
        simplicity_bonus = 1.3 if t_idx == 0 else 1.0

        if grouped["L"]:
            norm_l = normalize_strokes_to_box(grouped["L"], (180, 180, 640, 640))
            candidates.setdefault(f"jamo:L:{l_idx}:base", []).append((norm_l, simplicity_bonus))

        if grouped["V"]:
            norm_v = normalize_strokes_to_box(grouped["V"], (160, 140, 680, 720))
            candidates.setdefault(f"jamo:V:{v_idx}:base", []).append((norm_v, simplicity_bonus))

        if t_idx > 0 and grouped["T"]:
            norm_t = normalize_strokes_to_box(grouped["T"], (180, 180, 640, 640))
            candidates.setdefault(f"jamo:T:{t_idx}:base", []).append((norm_t, 1.1))

    # Pick the best candidate for each directly extracted Jamo
    direct_records: dict[str, GlyphRecord] = dict(extracted_char_overrides)
    for key, cand_list in candidates.items():
        # Highest quality score; tie-break by larger total stroke count (less likely clipped)
        best_strokes = max(cand_list, key=lambda x: (x[1], len(x[0])))[0]
        _, role, idx_str, _ = key.split(":")
        idx = int(idx_str)
        if role == "L":
            label, category = CHOSEONG[idx], "jamo_L"
        elif role == "V":
            label, category = JUNGSEONG[idx], "jamo_V"
        else:
            label, category = JONGSEONG[idx], "jamo_T"

        direct_records[key] = GlyphRecord(
            key=key,
            label=label,
            category=category,  # type: ignore[arg-type]
            strokes=best_strokes,
            source="canvas",
        )

    # Build lookup of extracted basic consonants & vowels by character for derived synthesis
    consonant_pool: dict[str, list[StrokeData]] = {}
    for i, ch in enumerate(CHOSEONG):
        k = f"jamo:L:{i}:base"
        if k in direct_records:
            consonant_pool[ch] = direct_records[k].strokes
    for i in range(1, len(JONGSEONG)):
        ch = JONGSEONG[i]
        k = f"jamo:T:{i}:base"
        if k in direct_records and ch not in consonant_pool:
            consonant_pool[ch] = direct_records[k].strokes

    vowel_pool: dict[str, list[StrokeData]] = {}
    for i, ch in enumerate(JUNGSEONG):
        k = f"jamo:V:{i}:base"
        if k in direct_records:
            vowel_pool[ch] = direct_records[k].strokes

    synthesized: dict[str, GlyphRecord] = {}

    # 1. Synthesize missing Choseong (double consonants ㄲ, ㄸ, ㅃ, ㅆ, ㅉ or borrowed from Jongseong)
    for i, ch in enumerate(CHOSEONG):
        key = f"jamo:L:{i}:base"
        if key in direct_records:
            continue
        if ch in consonant_pool:
            synthesized[key] = GlyphRecord(
                key=key, label=ch, category="jamo_L", strokes=copy.deepcopy(consonant_pool[ch]), source="canvas"
            )
        elif ch in CONSONANT_PAIR_DERIVATION:
            c1, c2 = CONSONANT_PAIR_DERIVATION[ch]
            if c1 in consonant_pool and c2 in consonant_pool:
                left = normalize_strokes_to_box(consonant_pool[c1], (100, 175, 385, 650), keep_aspect=False)
                right = normalize_strokes_to_box(consonant_pool[c2], (515, 175, 385, 650), keep_aspect=False)
                synthesized[key] = GlyphRecord(
                    key=key, label=ch, category="jamo_L", strokes=left + right, source="canvas"
                )
                consonant_pool[ch] = left + right

    # 2. Synthesize missing Jungseong (complex vowels ㅐ, ㅔ, ㅘ, ㅙ, ㅚ, ㅝ, ㅞ, ㅟ, ㅢ)
    for i, ch in enumerate(JUNGSEONG):
        key = f"jamo:V:{i}:base"
        if key in direct_records:
            continue
        if ch in VOWEL_COMPOSITION_DERIVATION:
            recipe = VOWEL_COMPOSITION_DERIVATION[ch]
            if all(base_v in vowel_pool for base_v, _ in recipe):
                merged: list[StrokeData] = []
                for base_v, box in recipe:
                    merged.extend(normalize_strokes_to_box(vowel_pool[base_v], box, keep_aspect=False))
                synthesized[key] = GlyphRecord(
                    key=key, label=ch, category="jamo_V", strokes=merged, source="canvas"
                )
                vowel_pool[ch] = merged

    # 3. Synthesize missing Jongseong (reuse Choseong consonants + pair cluster batchims ㄳ..ㅀ..ㅄ)
    for i in range(1, len(JONGSEONG)):
        ch = JONGSEONG[i]
        key = f"jamo:T:{i}:base"
        if key in direct_records:
            continue
        if ch in consonant_pool:
            # Slightly flatten batchim proportion (natural Korean batchim geometry)
            bat = normalize_strokes_to_box(consonant_pool[ch], (160, 210, 680, 580), keep_aspect=True)
            synthesized[key] = GlyphRecord(
                key=key, label=ch, category="jamo_T", strokes=bat, source="canvas"
            )
        elif ch in CONSONANT_PAIR_DERIVATION:
            c1, c2 = CONSONANT_PAIR_DERIVATION[ch]
            if c1 in consonant_pool and c2 in consonant_pool:
                left = normalize_strokes_to_box(consonant_pool[c1], (100, 200, 380, 600), keep_aspect=False)
                right = normalize_strokes_to_box(consonant_pool[c2], (520, 200, 380, 600), keep_aspect=False)
                synthesized[key] = GlyphRecord(
                    key=key, label=ch, category="jamo_T", strokes=left + right, source="canvas"
                )

    all_67_keys = (
        [f"jamo:L:{i}:base" for i in range(len(CHOSEONG))]
        + [f"jamo:V:{i}:base" for i in range(len(JUNGSEONG))]
        + [f"jamo:T:{i}:base" for i in range(1, len(JONGSEONG))]
    )
    covered = set(direct_records.keys()) | set(synthesized.keys())
    missing = [k for k in all_67_keys if k not in covered]

    direct_jamo_count = sum(1 for k in direct_records if k.startswith("jamo:"))
    synth_jamo_count = sum(1 for k in synthesized if k.startswith("jamo:"))

    return {
        "syllables": syllable_reviews,
        "direct_records": {k: v.model_dump() for k, v in direct_records.items()},
        "synthesized_records": {k: v.model_dump() for k, v in synthesized.items()},
        "missing_base_keys": missing,
        "coverage_summary": {
            "total_base_jamo": 67,
            "direct_extracted": direct_jamo_count,
            "auto_synthesized": synth_jamo_count,
            "covered_total": direct_jamo_count + synth_jamo_count,
            "missing_count": len(missing),
            "ready_for_11172": len(missing) == 0,
        },
    }
