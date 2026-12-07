"""Advanced Typography Engine: Personal StyleDNA Calibration, Optical Alignment,
Proportional Hangul Spacing, Contour-Profile Auto-Kerning (kern), and OpenType GSUB calt.
"""

from __future__ import annotations

import math
from typing import Iterable

import pathops
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables._k_e_r_n import KernTable_format_0

from app.engine.geometry import transform_path
from app.hangul.composer import SlotBox
from app.models import StyleDNA, StyleSettings

# Top 30 highest-frequency Korean syllables & particles for OpenType `calt` natural alternates
TOP_FREQ_HANGUL_CALT: tuple[str, ...] = tuple("이그하다는에의가을를도고지어아한수있나보사라기자로운만요서들")

# High-frequency Korean particles & unit nouns that frequently follow Latin words / digits (e.g. "2026년", "Design에")
MIXED_SCRIPT_HANGUL_FOLLOWERS: tuple[str, ...] = tuple("에은는이가을를의도로와과년월일원시분개명")

# Classic Latin & Digit pairs that benefit most from contour-profile kerning
CLASSIC_LATIN_KERN_PAIRS: list[tuple[str, str]] = [
    ("A", "V"), ("A", "W"), ("A", "T"), ("A", "Y"), ("A", "v"), ("A", "w"), ("A", "y"),
    ("V", "A"), ("V", "a"), ("V", "e"), ("V", "o"), ("V", "u"),
    ("W", "A"), ("W", "a"), ("W", "e"), ("W", "o"),
    ("T", "a"), ("T", "e"), ("T", "o"), ("T", "r"), ("T", "u"), ("T", "y"), ("T", "A"),
    ("Y", "a"), ("Y", "e"), ("Y", "o"), ("Y", "A"),
    ("L", "T"), ("L", "V"), ("L", "W"), ("L", "Y"), ("L", "y"),
    ("P", "A"), ("P", "a"), ("P", "e"), ("P", "o"),
    ("F", "A"), ("F", "a"), ("F", "e"), ("F", "o"),
    ("K", "o"), ("K", "e"), ("K", "u"), ("K", "y"),
    ("r", "a"), ("r", "e"), ("r", "o"), ("r", "t"),
    ("f", "a"), ("f", "e"), ("f", "o"),
    ("w", "a"), ("w", "e"), ("w", "o"),
    ("v", "a"), ("v", "e"), ("v", "o"),
    ("y", "a"), ("y", "e"), ("y", "o"),
    ("1", "1"), ("1", "4"), ("1", "7"), ("7", "4"), ("7", "0"), ("7", "1"), ("4", "7"),
]

MIXED_SCRIPT_LATIN_LEADERS: tuple[str, ...] = tuple("AVWTYLPFfrwy17")


def calibrate_slot_with_dna(slot: SlotBox, role: str, dna: StyleDNA | None) -> SlotBox:
    """Adapt a canonical 8-set SlotBox to reflect the writer's personal proportions (StyleDNA)."""
    if dna is None or not dna.calibrated:
        return slot

    # Dampen aspect ratio slightly so extreme handwriting stays legible while preserving character
    sx = math.sqrt(dna.aspect_ratio) * dna.fill_scale
    sy = (1.0 / math.sqrt(dna.aspect_ratio)) * dna.fill_scale

    # Scale slot around Hangul optical center (490, 490)
    cx, cy = 490.0, 490.0
    nx = cx + (slot.x - cx) * sx
    ny = cy + (slot.y - cy) * sy
    nw = slot.w * sx
    nh = slot.h * sy

    # Personal Choseong horizontal balance & Jongseong vertical share tweaks
    if role == "L":
        l_factor = dna.l_width_ratio / 0.45
        nw *= max(0.86, min(1.14, l_factor))
    elif role == "T":
        t_factor = dna.t_height_ratio / 0.31
        nh *= max(0.86, min(1.16, t_factor))

    return SlotBox(x=nx, y=ny, w=nw, h=nh)


def apply_optical_alignment_and_dna_slope(
    font_path: pathops.Path,
    ch: str,
    is_hangul: bool,
    dna: StyleDNA | None,
) -> pathops.Path:
    """Apply optical Latin/Digit baseline alignment and natural subtle horizontal slope from StyleDNA."""
    if font_path.bounds is None or dna is None or not dna.calibrated:
        return font_path

    out = font_path

    # 1. Optical vertical baseline alignment for Latin & Digits relative to Hangul visual center
    if not is_hangul and (ch.isascii() and (ch.isalnum() or ch in "!?.,-+~()@/")):
        dy = dna.latin_baseline_shift
        if abs(dy) >= 2.0:
            out = transform_path(out, (1.0, 0.0, 0.0, 1.0, 0.0, dy))

    # 2. Gentle personal baseline slope (upward right tilt common in Korean handwriting)
    if is_hangul and abs(dna.baseline_slope_deg) >= 0.4:
        # Apply gentle 50%-damped vertical shear: y' = y + tan(slope) * (x - 480)
        slope_tan = math.tan(math.radians(dna.baseline_slope_deg * 0.5))
        out = transform_path(out, (1.0, slope_tan, 0.0, 1.0, 0.0, -slope_tan * 480.0))

    return out


def compute_handwriting_metrics(
    bounds: tuple[float, float, float, float] | None,
    is_hangul: bool,
    style: StyleSettings,
    explicit_advance: int | None = None,
) -> tuple[int, int]:
    """Compute (advance_width, lsb) supporting proportional Hangul spacing & natural side bearings."""
    if bounds is None:
        return (max(200, 420 + style.tracking), 0)

    x_min, _, x_max, _ = bounds
    lsb = int(round(x_min))

    if explicit_advance is not None:
        return (max(180, explicit_advance + style.tracking), lsb)

    visual_w = max(120.0, x_max - x_min)

    if is_hangul:
        if style.proportional_hangul:
            # Organic variable-width Hangul: narrow glyphs ('이', '기') tighten naturally; wide glyphs ('궭', '넓') expand!
            side_pad = max(46, min(85, int(round(visual_w * 0.095))))
            # Keep natural optical left-shift + proportional advance
            adv = max(640, min(1040, int(round(x_max + side_pad))))
            # If glyph sits far right, base advance on visual width + symmetric bearings
            if x_min > 140:
                adv = max(640, min(1040, int(round(visual_w + side_pad * 2 + 40))))
            return (max(320, adv + style.tracking), lsb)
        else:
            adv = max(780, min(1060, int(round(max(920, x_max + 70)))))
            return (max(300, adv + style.tracking), lsb)

    # Proportional Latin / Digits / Punctuation
    side_bearing = max(50, min(115, int(round(visual_w * 0.13))))
    adv = int(round(max(x_max + side_bearing, visual_w + side_bearing * 2)))
    return (max(210, adv + style.tracking), lsb)


def _sample_horizontal_profile(
    font_path: pathops.Path,
    bands: int = 8,
    y_lo: float = 0.0,
    y_hi: float = 780.0,
) -> tuple[list[float | None], list[float | None]]:
    """Compute approximate left-edge and right-edge X profiles across vertical bands."""
    lefts: list[float | None] = [None] * bands
    rights: list[float | None] = [None] * bands
    if font_path.bounds is None:
        return lefts, rights

    band_h = (y_hi - y_lo) / bands
    for verb, pts in font_path:
        for x, y in pts:
            idx = int((y - y_lo) / band_h)
            if 0 <= idx < bands:
                if lefts[idx] is None or x < lefts[idx]:  # type: ignore[operator]
                    lefts[idx] = x
                if rights[idx] is None or x > rights[idx]:  # type: ignore[operator]
                    rights[idx] = x
    return lefts, rights


def attach_auto_kern_table(
    font: TTFont,
    char_paths: dict[str, pathops.Path],
    metrics: dict[str, tuple[int, int]],
    cmap: dict[int, str],
) -> int:
    """Compute contour-profile kerning pairs (Latin + Digits + Mixed Hangul/Latin) and attach `kern` table."""
    # Pre-sample profiles only for chars participating in kerning candidates
    candidate_pairs: list[tuple[str, str]] = []
    for a, b in CLASSIC_LATIN_KERN_PAIRS:
        if a in char_paths and b in char_paths:
            candidate_pairs.append((a, b))

    for a in MIXED_SCRIPT_LATIN_LEADERS:
        if a not in char_paths:
            continue
        for b in MIXED_SCRIPT_HANGUL_FOLLOWERS:
            if b in char_paths:
                candidate_pairs.append((a, b))

    if not candidate_pairs:
        return 0

    needed_chars = {c for pair in candidate_pairs for c in pair}
    profiles = {ch: _sample_horizontal_profile(char_paths[ch]) for ch in needed_chars}

    kern_dict: dict[tuple[str, str], int] = {}
    target_gap = 92.0  # Desired optical visual breathing gap between adjacent contours

    for ch_l, ch_r in candidate_pairs:
        g_l = cmap.get(ord(ch_l))
        g_r = cmap.get(ord(ch_r))
        if not g_l or not g_r or g_l not in metrics or g_r not in metrics:
            continue

        adv_l = metrics[g_l][0]
        _, r_edges = profiles[ch_l]
        l_edges, _ = profiles[ch_r]

        band_gaps: list[float] = []
        for rx, lx in zip(r_edges, l_edges):
            if rx is not None and lx is not None:
                band_gaps.append((adv_l - rx) + lx)

        if not band_gaps:
            continue
        min_gap = min(band_gaps)
        # Only tighten excessive awkward gaps (never collide!), clamped safely to [-120, 0]
        if min_gap > target_gap + 28.0:
            kern_val = -int(round(min(115.0, (min_gap - target_gap) * 0.55)))
            if kern_val <= -15:
                kern_dict[(g_l, g_r)] = kern_val

    if not kern_dict:
        return 0

    kern = newTable("kern")
    kern.version = 0
    subtable = KernTable_format_0()
    subtable.version = 0
    subtable.coverage = 1  # Horizontal kerning values
    subtable.kernTable = kern_dict
    kern.kernTables = [subtable]
    font["kern"] = kern
    return len(kern_dict)


def attach_calt_gsub_feature(
    font: TTFont,
    alt_pairs: list[tuple[str, str]],
) -> int:
    """Attach an OpenType GSUB `calt` feature cycling base glyphs to `.alt1` alternates on repetition."""
    if not alt_pairs:
        return 0

    base_names = [b for b, _ in alt_pairs]
    alt_names = [a for _, a in alt_pairs]

    fea_lines = [
        "languagesystem DFLT dflt;",
        "languagesystem latn dflt;",
        "languagesystem hang dflt;",
        "",
        f"@calt_base = [{' '.join(base_names)}];",
        f"@calt_alt1 = [{' '.join(alt_names)}];",
        "",
        "feature calt {",
        "    # Alternate repeated or closely-spaced characters so handwriting never looks rubber-stamped",
        "    sub @calt_base @calt_base' by @calt_alt1;",
        "    sub @calt_base @calt_base @calt_base' by @calt_alt1;",
        "} calt;",
    ]
    fea_code = "\n".join(fea_lines)
    try:
        addOpenTypeFeaturesFromString(font, fea_code, tables=["GSUB"])
        return len(alt_pairs)
    except Exception:
        return 0


def make_subtle_alternate_path(font_path: pathops.Path, seed: int, clockwise: bool = True) -> pathops.Path:
    """Create a subtle, authentic organic alternate glyph path when only 1 sample was drawn."""
    if font_path.bounds is None:
        return font_path
    x0, y0, x1, y1 = font_path.bounds
    cx = (x0 + x1) * 0.5
    cy = (y0 + y1) * 0.5
    # Deterministic gentle human variation: +/-2% width/height, +/-1.4 deg tilt, +/-8u baseline shift
    sign = 1.0 if (seed % 2 == 0) else -1.0
    sx = 1.0 + sign * 0.022
    sy = 1.0 - sign * 0.018
    slant = sign * 0.024
    dy = sign * 7.5
    mat = (
        sx,
        0.0,
        slant,
        sy,
        cx * (1.0 - sx) - slant * cy,
        cy * (1.0 - sy) + dy,
    )
    shifted = transform_path(font_path, mat)
    try:
        res = pathops.simplify(shifted, fix_winding=True, clockwise=clockwise)
        return res if res.bounds is not None else shifted
    except Exception:
        return shifted
