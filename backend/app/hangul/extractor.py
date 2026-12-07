"""Golden 5-Line Multilingual Sentence Extractor, Contextual Multi-Set Jamo Splitter,
Alternate Capture (OpenType calt), and Personal Style DNA Analyzer.
"""

from __future__ import annotations

import copy
import math
import statistics

from app.hangul.charset import (
    CHOSEONG,
    JONGSEONG,
    JUNGSEONG,
    decompose_syllable,
)
from app.hangul.composer import HangulComposer, SlotBox
from app.models import GlyphRecord, StrokeData, StyleDNA

# Golden 5-Line Pack: ~3-5 minutes to capture authentic Hangul (multi-set!) + English + Digits + Symbols
GOLDEN_5LINE_LINES: list[dict] = [
    {
        "id": "ko_core",
        "step": 1,
        "title": "1줄 · 한글 핵심 20자 (14자음 + 10모음 전체)",
        "text": "다람쥐 헌 쳇바퀴에 타고파 푸른 별빛 유자향 요정",
        "script": "hangul",
        "tip": "평소 쓰던 자연스러운 속도와 크기로 써 주세요.",
    },
    {
        "id": "ko_context",
        "step": 2,
        "title": "2줄 · 한글 문맥 다중벌 16자 (받침·쌍자음·복합모음)",
        "text": "꿈꾸는 맑은 강물 위로 뾰족한 궭뙇 찰칵",
        "script": "hangul",
        "tip": "같은 자음이라도 받침·모음에 따라 달라지는 본인만의 8벌식 변형을 추출합니다.",
    },
    {
        "id": "en_lower",
        "step": 3,
        "title": "3줄 · 영문 소문자 팬그램 (a~z 26자 전부)",
        "text": "The quick brown fox jumps over the lazy dog",
        "script": "latin_lower",
        "tip": "반복되는 e, o, r 등은 자동으로 OpenType 문맥 변형(calt)으로 저장됩니다.",
    },
    {
        "id": "en_upper",
        "step": 4,
        "title": "4줄 · 영문 대문자 팬그램 (A~Z 26자 전부)",
        "text": "PACK MY BOX WITH FIVE DOZEN LIQUOR JUGS",
        "script": "latin_upper",
        "tip": "한글 높이에 맞춰 광학 기준선(Optical Baseline)이 자동 정렬됩니다.",
    },
    {
        "id": "digits_punct",
        "step": 5,
        "title": "5줄 · 숫자 & 자주 쓰는 기호 (22자)",
        "text": "0123456789 !?.,-+~()@/:",
        "script": "digits_punct",
        "tip": "숫자·기호까지 본인 손글씨로 통일해 문서·다이어리 완성도를 높입니다.",
    },
]

SENTENCE_PRESETS: list[dict] = [
    {
        "id": "golden_5line",
        "title": "골든 5줄 풀세트 (한글 2줄 + 영문 대·소 + 숫자·기호)",
        "text": "\n".join(line["text"] for line in GOLDEN_5LINE_LINES),
        "description": "3~5분 투자로 한글 11,172자(문맥별 다중벌) + 영문 52자 + 숫자·기호 + 필체 DNA까지 전부 내 손글씨로 완성합니다.",
        "lines": GOLDEN_5LINE_LINES,
    },
    {
        "id": "perfect_20",
        "title": "한글 초간단 1문장 (20자 · 1분 완성)",
        "text": "다람쥐 헌 쳇바퀴에 타고파 푸른 별빛 유자향 요정",
        "description": "한글 20글자만으로 14자음 + 10모음을 추출해 11,172자를 즉시 완성합니다.",
        "lines": [GOLDEN_5LINE_LINES[0]],
    },
    {
        "id": "pangram_classic",
        "title": "클래식 팬그램 + 모음 보완 (19자)",
        "text": "키스의 고유조건은 뾰족한 밭 며느리 츄파춥스 야",
        "description": "한국어 대표 팬그램에 부족한 모음만 보탠 한 줄입니다.",
        "lines": [
            {
                "id": "classic",
                "step": 1,
                "title": "클래식 팬그램 19자",
                "text": "키스의 고유조건은 뾰족한 밭 며느리 츄파춥스 야",
                "script": "hangul",
                "tip": "자연스러운 필순으로 작성해 주세요.",
            }
        ],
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
    cx = slot.x + slot.w * 0.5
    cy = slot.y + slot.h * 0.5
    dx_out = max(0.0, slot.x - x, x - (slot.x + slot.w))
    dy_out = max(0.0, slot.y - y, y - (slot.y + slot.h))
    outside_dist = math.hypot(dx_out, dy_out)
    center_dist = math.hypot((x - cx) / max(slot.w, 80.0), (y - cy) / max(slot.h, 80.0))

    if role == "V" and v_group.startswith("complex"):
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

    costs = [
        [_stroke_role_cost(norm_strokes_pts[i], role_slots[roles[r_idx]], roles[r_idx], v_group) for r_idx in range(k)]
        for i in range(n)
    ]

    if n < k:
        return [roles[min(range(k), key=lambda r: costs[i][r])] for i in range(n)]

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

    spatial_assignment = [roles[min(range(k), key=lambda r: costs[i][r])] for i in range(n)]
    spatial_cost = sum(min(costs[i]) for i in range(n))
    if set(spatial_assignment) == set(roles) and spatial_cost < dp_best_cost * 0.65:
        return spatial_assignment

    return dp_assignment


def analyze_style_dna(
    items: list[dict],
    role_map: list[list[str]],
) -> StyleDNA:
    """Measure the writer's personal handwriting Style DNA from natural written characters."""
    aspect_ratios: list[float] = []
    fill_scales: list[float] = []
    vertical_slants: list[float] = []
    horiz_slopes: list[float] = []
    stroke_sizes: list[float] = []
    l_width_ratios: list[float] = []
    t_height_ratios: list[float] = []

    hangul_heights: list[float] = []
    hangul_bottoms: list[float] = []
    latin_cap_heights: list[float] = []
    latin_cap_bottoms: list[float] = []

    sample_count = 0

    for item, roles in zip(items, role_map):
        ch = item["char"]
        strokes = [
            s if isinstance(s, StrokeData) else StrokeData.model_validate(s)
            for s in item.get("strokes", [])
        ]
        if not strokes:
            continue
        bounds = _strokes_bounds(strokes)
        if bounds is None:
            continue
        sample_count += 1
        x0, y0, x1, y1 = bounds
        w = max(x1 - x0, 20.0)
        h = max(y1 - y0, 20.0)

        for s in strokes:
            stroke_sizes.append(float(s.size))
            pts = _stroke_xy_points(s)
            if len(pts) >= 2:
                dx = pts[-1][0] - pts[0][0]
                dy = pts[-1][1] - pts[0][1]
                dist = math.hypot(dx, dy)
                if dist >= 120.0:
                    # Predominantly vertical stroke -> measure slant angle (top-to-bottom)
                    if abs(dy) > abs(dx) * 2.2:
                        # Positive slant = leaning right (top x > bottom x -> dx < 0 when dy > 0)
                        sign = 1.0 if dy > 0 else -1.0
                        ang = math.degrees(math.atan2(-dx * sign, abs(dy)))
                        if -18.0 <= ang <= 18.0:
                            vertical_slants.append(ang)
                    # Predominantly horizontal stroke -> measure natural upward/downward tilt
                    elif abs(dx) > abs(dy) * 2.2:
                        sign = 1.0 if dx > 0 else -1.0
                        # Upward right tilt in top-left coords => dy < 0 => positive upward angle
                        ang = math.degrees(math.atan2(-dy * sign, abs(dx)))
                        if -10.0 <= ang <= 10.0:
                            horiz_slopes.append(ang)

        parts = decompose_syllable(ch)
        if parts is not None:
            aspect_ratios.append(w / h)
            # Compare against canonical Hangul box ~780x780
            fill_scales.append(max(w, h) / 780.0)
            hangul_heights.append(h)
            hangul_bottoms.append(y1)

            l_strokes = [s for s, r in zip(strokes, roles) if r == "L"]
            t_strokes = [s for s, r in zip(strokes, roles) if r == "T"]
            if l_strokes and parts[1] in (0, 1, 2, 3, 4, 5, 6, 7, 20):
                lb = _strokes_bounds(l_strokes)
                if lb:
                    l_width_ratios.append((lb[2] - lb[0]) / w)
            if t_strokes and parts[2] > 0:
                tb = _strokes_bounds(t_strokes)
                if tb:
                    t_height_ratios.append((tb[3] - tb[1]) / h)
        elif "A" <= ch <= "Z" or "0" <= ch <= "9":
            latin_cap_heights.append(h)
            latin_cap_bottoms.append(y1)

    if sample_count == 0:
        return StyleDNA(calibrated=False)

    def _med(vals: list[float], default: float, lo: float, hi: float) -> float:
        if not vals:
            return default
        return round(max(lo, min(hi, statistics.median(vals))), 3)

    aspect = _med(aspect_ratios, 1.0, 0.78, 1.20)
    fill = _med(fill_scales, 0.95, 0.78, 1.06)
    slant = _med(vertical_slants, 0.0, -10.0, 10.0)
    slope = _med(horiz_slopes, 0.0, -5.0, 5.0)
    avg_sz = _med(stroke_sizes, 42.0, 16.0, 88.0)
    l_ratio = _med(l_width_ratios, 0.45, 0.34, 0.56)
    t_ratio = _med(t_height_ratios, 0.31, 0.23, 0.40)

    # Optical Latin cap-height & baseline alignment relative to user's Hangul metrics
    if hangul_heights and latin_cap_heights:
        h_med = statistics.median(hangul_heights)
        c_med = statistics.median(latin_cap_heights)
        cap_ratio = round(max(0.68, min(0.92, c_med / max(100.0, h_med))), 3)
    else:
        cap_ratio = 0.80

    if hangul_bottoms and latin_cap_bottoms:
        # Target optical baseline: Latin sits ~35 canvas units above Hangul bottom (centered optically)
        hb_med = statistics.median(hangul_bottoms)
        lb_med = statistics.median(latin_cap_bottoms)
        ideal_latin_bottom = hb_med - 32.0
        # Shift in font Y-up units = (lb_med - ideal_latin_bottom)
        baseline_shift = round(max(-60.0, min(60.0, (lb_med - ideal_latin_bottom) * 0.5)), 1)
    else:
        baseline_shift = 0.0

    return StyleDNA(
        calibrated=True,
        aspect_ratio=aspect,
        fill_scale=fill,
        detected_slant_deg=slant,
        baseline_slope_deg=slope,
        avg_stroke_size=avg_sz,
        l_width_ratio=l_ratio,
        t_height_ratio=t_ratio,
        latin_cap_ratio=cap_ratio,
        latin_baseline_shift=baseline_shift,
        sample_count=sample_count,
    )


def extract_sentence_jamo(
    items: list[dict],
    composer: HangulComposer | None = None,
) -> dict:
    """Extract multi-set contextual Jamo, Latin/Digits, Alternates (calt), and Style DNA from sentences."""
    composer = composer or HangulComposer()

    syllable_reviews: list[dict] = []
    role_map: list[list[str]] = []

    # Candidate pools: key -> list[(strokes, quality_score)]
    base_candidates: dict[str, list[tuple[list[StrokeData], float]]] = {}
    pro_candidates: dict[str, list[tuple[list[StrokeData], float]]] = {}
    direct_char_pools: dict[str, list[list[StrokeData]]] = {}

    for item in items:
        ch = item["char"]
        strokes = [
            s if isinstance(s, StrokeData) else StrokeData.model_validate(s)
            for s in item.get("strokes", [])
        ]
        if not strokes:
            syllable_reviews.append({"char": ch, "roles": [], "status": "empty"})
            role_map.append([])
            continue

        parts = decompose_syllable(ch)
        if parts is None:
            direct_char_pools.setdefault(ch, []).append(strokes)
            syllable_reviews.append({"char": ch, "roles": ["CHAR"] * len(strokes), "status": "direct"})
            role_map.append(["CHAR"] * len(strokes))
            continue

        l_idx, v_idx, t_idx = parts
        _, l_set, v_set, t_set = composer.classify_syllable(l_idx, v_idx, t_idx)

        provided_roles = item.get("roles")
        if provided_roles and len(provided_roles) == len(strokes):
            roles = list(provided_roles)
        else:
            roles = split_syllable_strokes(ch, strokes, composer=composer)

        syllable_reviews.append({"char": ch, "roles": roles, "status": "extracted"})
        role_map.append(roles)

        grouped: dict[str, list[StrokeData]] = {"L": [], "V": [], "T": []}
        for s, r in zip(strokes, roles):
            if r in grouped:
                grouped[r].append(s)

        simplicity_bonus = 1.3 if t_idx == 0 else 1.0

        if grouped["L"]:
            norm_l = normalize_strokes_to_box(grouped["L"], (180, 180, 640, 640))
            base_candidates.setdefault(f"jamo:L:{l_idx}:base", []).append((norm_l, simplicity_bonus))
            # Also save as exact contextual Pro-set variant! (e.g. 가=set0, 고=set1, 강=set5, 광=set7)
            pro_candidates.setdefault(f"jamo:L:{l_idx}:{l_set}", []).append((norm_l, 1.2))

        if grouped["V"]:
            norm_v = normalize_strokes_to_box(grouped["V"], (160, 140, 680, 720))
            base_candidates.setdefault(f"jamo:V:{v_idx}:base", []).append((norm_v, simplicity_bonus))
            pro_candidates.setdefault(f"jamo:V:{v_idx}:{v_set}", []).append((norm_v, 1.2))

        if t_idx > 0 and grouped["T"]:
            norm_t = normalize_strokes_to_box(grouped["T"], (180, 180, 640, 640))
            base_candidates.setdefault(f"jamo:T:{t_idx}:base", []).append((norm_t, 1.1))
            if t_set:
                pro_candidates.setdefault(f"jamo:T:{t_idx}:{t_set}", []).append((norm_t, 1.2))

    # Measure Personal Style DNA across all written items!
    style_dna = analyze_style_dna(items, role_map)

    direct_records: dict[str, GlyphRecord] = {}
    alternates_captured = 0

    # 1. Save direct Latin, Digits, Punctuation (capturing 2nd/3rd occurrences as real OpenType `calt` alternates!)
    for ch, stroke_lists in direct_char_pools.items():
        cat = "ascii" if ord(ch) < 128 else "punct"
        primary = stroke_lists[0]
        alts = stroke_lists[1:3]  # Keep up to 2 real handwritten alternate variants!
        alternates_captured += len(alts)
        direct_records[f"char:{ch}"] = GlyphRecord(
            key=f"char:{ch}",
            label=ch,
            category=cat,  # type: ignore[arg-type]
            strokes=primary,
            alternates=alts,
            source="canvas",
        )

    # 2. Pick primary + alternate variants for base Jamo AND contextual Pro-set Jamo
    def _commit_jamo_pool(pool: dict[str, list[tuple[list[StrokeData], float]]]) -> int:
        alt_cnt = 0
        for key, cand_list in pool.items():
            ranked = sorted(cand_list, key=lambda x: (x[1], len(x[0])), reverse=True)
            best_strokes = ranked[0][0]
            alts = [r[0] for r in ranked[1:3]]
            alt_cnt += len(alts)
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
                alternates=alts,
                source="canvas",
            )
        return alt_cnt

    alternates_captured += _commit_jamo_pool(base_candidates)
    _commit_jamo_pool(pro_candidates)

    # 3. Synthesize missing base Jamo (double consonants, complex vowels, missing batchims)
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

    for i in range(1, len(JONGSEONG)):
        ch = JONGSEONG[i]
        key = f"jamo:T:{i}:base"
        if key in direct_records:
            continue
        if ch in consonant_pool:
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

    direct_base_jamo = sum(1 for k in all_67_keys if k in direct_records)
    pro_variant_count = sum(1 for k in direct_records if k.startswith("jamo:") and not k.endswith(":base"))
    synth_jamo_count = sum(1 for k in synthesized if k.startswith("jamo:"))

    # Multilingual coverage telemetry
    latin_lower_cnt = sum(1 for c in "abcdefghijklmnopqrstuvwxyz" if f"char:{c}" in direct_records)
    latin_upper_cnt = sum(1 for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZ" if f"char:{c}" in direct_records)
    digits_cnt = sum(1 for c in "0123456789" if f"char:{c}" in direct_records)
    punct_cnt = sum(1 for c in "!?.,-+~()@/:" if f"char:{c}" in direct_records)

    return {
        "syllables": syllable_reviews,
        "direct_records": {k: v.model_dump() for k, v in direct_records.items()},
        "synthesized_records": {k: v.model_dump() for k, v in synthesized.items()},
        "missing_base_keys": missing,
        "style_dna": style_dna.model_dump(),
        "coverage_summary": {
            "total_base_jamo": 67,
            "direct_extracted": direct_base_jamo,
            "pro_contextual_extracted": pro_variant_count,
            "auto_synthesized": synth_jamo_count,
            "covered_total": direct_base_jamo + synth_jamo_count,
            "missing_count": len(missing),
            "ready_for_11172": len(missing) == 0,
            "latin_lower": latin_lower_cnt,
            "latin_upper": latin_upper_cnt,
            "digits": digits_cnt,
            "punct": punct_cnt,
            "alternates_captured": alternates_captured,
        },
    }
