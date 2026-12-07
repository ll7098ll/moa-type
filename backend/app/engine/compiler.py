"""fontTools compiler: Live Subset WOFF2 (<300ms) + Full TTF/OTF/WOFF2 (flatten & composite)."""

from __future__ import annotations

import gc
import io
import math
import time
from pathlib import Path
from typing import Literal

import pathops
import psutil
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

from app.engine.geometry import (
    canvas_to_font_path,
    deterministic_jitter,
    draw_path_to_cff_charstring,
    draw_path_to_tt_glyph,
    glyph_record_to_canvas_path,
    transform_path,
    union_paths,
)
from app.hangul.charset import decompose_syllable, get_charset_characters
from app.hangul.composer import HangulComposer
from app.models import GlyphRecord, ProjectMeta, StyleSettings

UNITS_PER_EM = 1000
ASCENDER = 850
DESCENDER = -150


def _glyph_name(ch: str) -> str:
    cp = ord(ch)
    if cp == 0x20:
        return "space"
    if 0x41 <= cp <= 0x5A or 0x61 <= cp <= 0x7A:
        return ch
    return f"uni{cp:04X}"


def _make_notdef_path() -> pathops.Path:
    """Create a standard clean rectangular .notdef box in font coordinates."""
    p = pathops.Path()
    pen = p.getPen()
    # Outer rectangle (clockwise in Y-up)
    pen.moveTo((100, 0))
    pen.lineTo((100, 700))
    pen.lineTo((550, 700))
    pen.lineTo((550, 0))
    pen.closePath()
    # Inner cutout (counter-clockwise in Y-up)
    pen.moveTo((160, 60))
    pen.lineTo((490, 60))
    pen.lineTo((490, 640))
    pen.lineTo((160, 640))
    pen.closePath()
    return pathops.simplify(p, fix_winding=True, clockwise=True)


def _compute_metrics_from_bounds(
    bounds: tuple[float, float, float, float] | None,
    is_hangul: bool,
    tracking: int = 0,
    explicit_advance: int | None = None,
) -> tuple[int, int]:
    """Compute (advance_width, lsb) in font units."""
    if bounds is None:
        return (max(200, 420 + tracking), 0)
    x_min, _, x_max, _ = bounds
    lsb = int(round(x_min))
    if explicit_advance is not None:
        return (max(180, explicit_advance + tracking), lsb)
    if is_hangul:
        # Hangul maintains balanced near-square rhythm
        adv = max(780, min(1060, int(round(max(920, x_max + 70)))))
        return (max(300, adv + tracking), lsb)
    # Proportional Latin/digits/punctuation with natural side bearings
    width = max(140.0, x_max - x_min)
    side_bearing = max(55, min(120, int(round(width * 0.14))))
    adv = int(round(max(x_max + side_bearing, width + side_bearing * 2)))
    return (max(220, adv + tracking), lsb)


def _apply_standard_tables(
    fb: FontBuilder,
    meta: ProjectMeta,
    style: StyleSettings,
    has_korean: bool,
) -> None:
    """Attach Windows/macOS/HWP/Word-compliant head, hhea, OS/2, name, post tables."""
    line_gap = max(0, int(round(UNITS_PER_EM * (style.line_height - 1.0))))
    fb.setupHorizontalHeader(ascent=ASCENDER, descent=DESCENDER, lineGap=line_gap)

    # Set Korean Wansung + Hangul Unicode range flags when Korean glyphs are included
    ul_unicode_range_1 = 0x00000001  # Basic Latin
    ul_unicode_range_2 = (1 << (56 - 32)) | (1 << (52 - 32)) if has_korean else 0  # Hangul Syllables + Compatibility Jamo
    ul_code_page_1 = (1 << 0) | ((1 << 19) if has_korean else 0)  # Latin 1 + Korean Wansung

    fb.setupOS2(
        version=4,
        sTypoAscender=ASCENDER,
        sTypoDescender=DESCENDER,
        sTypoLineGap=line_gap,
        usWinAscent=ASCENDER + 60,
        usWinDescent=abs(DESCENDER) + 50,
        sxHeight=440,
        sCapHeight=700,
        achVendID="HFNT",
        fsType=0,  # Installable embedding allowed
        ulUnicodeRange1=ul_unicode_range_1,
        ulUnicodeRange2=ul_unicode_range_2,
        ulCodePageRange1=ul_code_page_1,
    )

    en_family = meta.family_name_en.strip() or "MyHandFont"
    ko_family = meta.family_name_ko.strip() or en_family
    subfamily = meta.style_name.strip() or "Regular"
    ps_name = "".join(c for c in f"{en_family}-{subfamily}" if c.isalnum() or c == "-")[:63] or "MyHandFont-Regular"

    fb.setupNameTable({
        "familyName": en_family,
        "styleName": subfamily,
        "uniqueFontIdentifier": f"{meta.version};{ps_name}",
        "fullName": f"{en_family} {subfamily}",
        "version": f"Version {meta.version}",
        "psName": ps_name,
        "designer": meta.author or "HandFont Studio",
        "licenseDescription": meta.license_text,
    })

    # Add Korean Windows name records (platformID=3, platEncID=1, langID=0x0412) for HWP/Word/Windows KR
    name_table = fb.font["name"]
    name_table.setName(ko_family, 1, 3, 1, 0x0412)
    name_table.setName(subfamily, 2, 3, 1, 0x0412)
    name_table.setName(f"{ko_family} {subfamily}", 4, 3, 1, 0x0412)
    name_table.setName(ko_family, 16, 3, 1, 0x0412)
    name_table.setName(subfamily, 17, 3, 1, 0x0412)

    fb.setupPost(italicAngle=-float(style.slant_deg))
    fb.setupMaxp()


class FontCompiler:
    """Compiles HandFont Studio projects into preview WOFF2 or full TTF/OTF/WOFF2 binaries."""

    def __init__(self, composer: HangulComposer | None = None) -> None:
        self.composer = composer or HangulComposer()

    def _prepare_source_cache(
        self,
        records: dict[str, GlyphRecord],
        weight_delta: float,
    ) -> dict[str, tuple[pathops.Path, tuple[float, float, float, float]]]:
        """Pre-convert all project GlyphRecords into unioned canvas-space pathops.Path + bounds."""
        cache: dict[str, tuple[pathops.Path, tuple[float, float, float, float]]] = {}
        for key, rec in records.items():
            p = glyph_record_to_canvas_path(rec, weight_delta=weight_delta)
            if p.bounds is not None:
                cache[key] = (p, p.bounds)
        return cache

    def _assemble_char_canvas_path(
        self,
        ch: str,
        records: dict[str, GlyphRecord],
        source_cache: dict[str, tuple[pathops.Path, tuple[float, float, float, float]]],
        available_keys: set[str],
        style: StyleSettings,
    ) -> tuple[pathops.Path | None, bool, int | None]:
        """Return (canvas_path, is_hangul, explicit_advance) for a single Unicode character."""
        # 1. Direct character glyph or explicit Hangul syllable override (highest priority!)
        direct_key = f"char:{ch}"
        if direct_key in source_cache:
            rec = records[direct_key]
            is_h = decompose_syllable(ch) is not None
            return (source_cache[direct_key][0], is_h, rec.advance_width)

        # 2. Hangul syllable composed via 8-set contextual Jamo rules
        if decompose_syllable(ch) is not None:
            placements = self.composer.resolve_syllable(ch, available_keys)
            if not placements:
                return (None, True, None)
            parts: list[pathops.Path] = []
            for pl in placements:
                if pl.glyph_key not in source_cache:
                    continue
                src_path, src_bounds = source_cache[pl.glyph_key]
                sx, sy, tx, ty = self.composer.compute_slot_transform(
                    src_bounds, pl.slot, jamo_scale=style.jamo_scale
                )
                parts.append(transform_path(src_path, (sx, 0.0, 0.0, sy, tx, ty)))
            if not parts:
                return (None, True, None)
            return (union_paths(parts, clockwise=True), True, None)

        # 3. Standalone compatibility Jamo (ㄱ..ㅎ, ㅏ..ㅣ)
        compat_key = self.composer.resolve_compat_jamo(ch, available_keys)
        if compat_key and compat_key in source_cache:
            return (source_cache[compat_key][0], True, None)

        return (None, False, None)

    def compile_preview_woff2(
        self,
        meta: ProjectMeta,
        records: dict[str, GlyphRecord],
        text: str,
        style_override: StyleSettings | None = None,
    ) -> bytes:
        """Compile a fast subset WOFF2 containing only unique characters from `text` (<300ms)."""
        style = style_override or meta.style
        source_cache = self._prepare_source_cache(records, weight_delta=style.stroke_weight)
        available_keys = set(source_cache.keys())

        unique_chars = [ch for ch in dict.fromkeys(text) if ch not in ("\n", "\r", "\t", " ")]

        glyph_order = [".notdef", "space"]
        glyphs = {
            ".notdef": draw_path_to_tt_glyph(_make_notdef_path()),
            "space": TTGlyphPen(None).glyph(),
        }
        metrics: dict[str, tuple[int, int]] = {
            ".notdef": (650, 100),
            "space": (max(220, 360 + style.tracking), 0),
        }
        cmap: dict[int, str] = {0x20: "space"}
        has_korean = False

        for ch in unique_chars:
            canvas_path, is_hangul, explicit_adv = self._assemble_char_canvas_path(
                ch, records, source_cache, available_keys, style
            )
            if canvas_path is None or canvas_path.bounds is None:
                continue
            if is_hangul:
                has_korean = True
            font_path = canvas_to_font_path(
                canvas_path, ascender=ASCENDER, style=style, codepoint=ord(ch), clockwise=True
            )
            gname = _glyph_name(ch)
            glyph_order.append(gname)
            glyphs[gname] = draw_path_to_tt_glyph(font_path)
            metrics[gname] = _compute_metrics_from_bounds(
                font_path.bounds, is_hangul=is_hangul, tracking=style.tracking, explicit_advance=explicit_adv
            )
            cmap[ord(ch)] = gname

        fb = FontBuilder(unitsPerEm=UNITS_PER_EM, isTTF=True)
        fb.setupGlyphOrder(glyph_order)
        fb.setupCharacterMap(cmap)
        fb.setupGlyf(glyphs)
        fb.setupHorizontalMetrics(metrics)
        _apply_standard_tables(fb, meta, style, has_korean=has_korean)

        buf = io.BytesIO()
        fb.font.flavor = "woff2"
        fb.font.save(buf)
        return buf.getvalue()

    def compile_full_font(
        self,
        meta: ProjectMeta,
        records: dict[str, GlyphRecord],
        output_dir: Path,
        charset: Literal["ascii", "ksx1001", "ksx2780", "full_11172"] = "ksx1001",
        formats: list[Literal["ttf", "otf", "woff2"]] | None = None,
        build_mode: Literal["flatten", "composite"] = "flatten",
        style_override: StyleSettings | None = None,
    ) -> dict[str, object]:
        """Compile full font files (.ttf, .otf, .woff2) and return paths + telemetry."""
        t0 = time.perf_counter()
        proc = psutil.Process()
        peak_rss = proc.memory_info().rss

        formats = formats or ["ttf", "otf", "woff2"]
        style = style_override or meta.style
        output_dir.mkdir(parents=True, exist_ok=True)

        source_cache = self._prepare_source_cache(records, weight_delta=style.stroke_weight)
        available_keys = set(source_cache.keys())
        target_chars = get_charset_characters(charset)
        has_korean = charset != "ascii"

        base_filename = "".join(
            c for c in f"{meta.family_name_en}-{meta.style_name}" if c.isalnum() or c in ("-", "_")
        ) or "MyHandFont-Regular"

        artifacts: dict[str, Path] = {}
        ttf_needed = ("ttf" in formats) or ("woff2" in formats)
        otf_needed = "otf" in formats

        if ttf_needed:
            ttf_font = self._build_ttf(
                meta=meta,
                records=records,
                source_cache=source_cache,
                available_keys=available_keys,
                target_chars=target_chars,
                style=style,
                has_korean=has_korean,
                build_mode=build_mode,
                proc=proc,
            )
            peak_rss = max(peak_rss, proc.memory_info().rss)

            if "ttf" in formats:
                ttf_path = output_dir / f"{base_filename}.ttf"
                ttf_font.flavor = None
                ttf_font.save(str(ttf_path))
                artifacts["ttf"] = ttf_path

            if "woff2" in formats:
                woff2_path = output_dir / f"{base_filename}.woff2"
                ttf_font.flavor = "woff2"
                ttf_font.save(str(woff2_path))
                artifacts["woff2"] = woff2_path

            ttf_font.close()
            del ttf_font
            gc.collect()

        if otf_needed:
            otf_font = self._build_otf(
                meta=meta,
                records=records,
                source_cache=source_cache,
                available_keys=available_keys,
                target_chars=target_chars,
                style=style,
                has_korean=has_korean,
                proc=proc,
            )
            peak_rss = max(peak_rss, proc.memory_info().rss)
            otf_path = output_dir / f"{base_filename}.otf"
            otf_font.save(str(otf_path))
            artifacts["otf"] = otf_path
            otf_font.close()
            del otf_font
            gc.collect()

        duration_ms = int(round((time.perf_counter() - t0) * 1000))
        peak_mb = round(peak_rss / (1024 * 1024), 1)
        return {
            "artifacts": artifacts,
            "duration_ms": duration_ms,
            "peak_memory_mb": peak_mb,
            "target_count": len(target_chars),
        }

    def _build_ttf(
        self,
        meta: ProjectMeta,
        records: dict[str, GlyphRecord],
        source_cache: dict[str, tuple[pathops.Path, tuple[float, float, float, float]]],
        available_keys: set[str],
        target_chars: list[str],
        style: StyleSettings,
        has_korean: bool,
        build_mode: Literal["flatten", "composite"],
        proc: psutil.Process,
    ) -> TTFont:
        glyph_order: list[str] = [".notdef", "space"]
        glyphs: dict[str, object] = {
            ".notdef": draw_path_to_tt_glyph(_make_notdef_path()),
            "space": TTGlyphPen(None).glyph(),
        }
        metrics: dict[str, tuple[int, int]] = {
            ".notdef": (650, 100),
            "space": (max(220, 360 + style.tracking), 0),
        }
        cmap: dict[int, str] = {0x20: "space"}

        # In composite mode, emit unmapped internal component glyphs for every Jamo once!
        comp_name_map: dict[str, str] = {}
        if build_mode == "composite":
            for key, (c_path, _) in source_cache.items():
                if not key.startswith("jamo:"):
                    continue
                comp_gname = "_" + key.replace(":", "_")
                f_path = canvas_to_font_path(c_path, ascender=ASCENDER, style=None, clockwise=True)
                glyph_order.append(comp_gname)
                glyphs[comp_gname] = draw_path_to_tt_glyph(f_path)
                metrics[comp_gname] = (self.composer.hangul_advance_width, 0)
                comp_name_map[key] = comp_gname

        slant_tan = math.tan(math.radians(style.slant_deg)) if abs(style.slant_deg) > 0.05 else 0.0

        for idx, ch in enumerate(target_chars):
            gname = _glyph_name(ch)
            direct_key = f"char:{ch}"

            # Composite fast path for composed Hangul syllables (when not directly overridden)
            if (
                build_mode == "composite"
                and direct_key not in source_cache
                and decompose_syllable(ch) is not None
            ):
                placements = self.composer.resolve_syllable(ch, available_keys)
                if placements and all(pl.glyph_key in comp_name_map for pl in placements):
                    scale_j, dx_j, dy_j = deterministic_jitter(ord(ch), style.jitter)
                    tt_pen = TTGlyphPen(glyphs)
                    can_composite = True
                    x_min_acc, x_max_acc = 1e9, -1e9

                    comp_ops: list[tuple[str, tuple[float, float, float, float, float, float]]] = []
                    for pl in placements:
                        _, src_bounds = source_cache[pl.glyph_key]
                        sx, sy, tx, ty = self.composer.compute_slot_transform(
                            src_bounds, pl.slot, jamo_scale=style.jamo_scale
                        )
                        sx *= scale_j
                        sy *= scale_j
                        # TrueType 2.14 fixed-point scale limit is [-2.0, 1.9999]
                        if max(abs(sx), abs(sy), abs(slant_tan * sy)) >= 1.92:
                            can_composite = False
                            break
                        dx = tx + dx_j
                        dy = ASCENDER * (1.0 - sy) - ty + dy_j
                        yx = slant_tan * sy
                        comp_ops.append((comp_name_map[pl.glyph_key], (sx, 0.0, yx, sy, dx, dy)))
                        x_min_acc = min(x_min_acc, pl.slot.x + dx_j)
                        x_max_acc = max(x_max_acc, pl.slot.x + pl.slot.w + dx_j)

                    if can_composite and comp_ops:
                        for comp_gname, mat in comp_ops:
                            tt_pen.addComponent(comp_gname, mat)
                        glyph_order.append(gname)
                        glyphs[gname] = tt_pen.glyph()
                        adv = max(300, self.composer.hangul_advance_width + style.tracking)
                        metrics[gname] = (adv, int(round(x_min_acc)))
                        cmap[ord(ch)] = gname
                        continue

            # Standard flattened path (or fallback when composite scale exceeds 2.14 limit)
            canvas_path, is_hangul, explicit_adv = self._assemble_char_canvas_path(
                ch, records, source_cache, available_keys, style
            )
            if canvas_path is None or canvas_path.bounds is None:
                continue
            font_path = canvas_to_font_path(
                canvas_path, ascender=ASCENDER, style=style, codepoint=ord(ch), clockwise=True
            )
            glyph_order.append(gname)
            glyphs[gname] = draw_path_to_tt_glyph(font_path)
            metrics[gname] = _compute_metrics_from_bounds(
                font_path.bounds, is_hangul=is_hangul, tracking=style.tracking, explicit_advance=explicit_adv
            )
            cmap[ord(ch)] = gname

            if (idx + 1) % 500 == 0:
                gc.collect()

        fb = FontBuilder(unitsPerEm=UNITS_PER_EM, isTTF=True)
        fb.setupGlyphOrder(glyph_order)
        fb.setupCharacterMap(cmap)
        fb.setupGlyf(glyphs)
        fb.setupHorizontalMetrics(metrics)
        _apply_standard_tables(fb, meta, style, has_korean=has_korean)
        return fb.font

    def _build_otf(
        self,
        meta: ProjectMeta,
        records: dict[str, GlyphRecord],
        source_cache: dict[str, tuple[pathops.Path, tuple[float, float, float, float]]],
        available_keys: set[str],
        target_chars: list[str],
        style: StyleSettings,
        has_korean: bool,
        proc: psutil.Process,
    ) -> TTFont:
        glyph_order: list[str] = [".notdef", "space"]
        charstrings: dict[str, object] = {
            ".notdef": draw_path_to_cff_charstring(_make_notdef_path(), width=650),
            "space": draw_path_to_cff_charstring(pathops.Path(), width=max(220, 360 + style.tracking)),
        }
        metrics: dict[str, tuple[int, int]] = {
            ".notdef": (650, 100),
            "space": (max(220, 360 + style.tracking), 0),
        }
        cmap: dict[int, str] = {0x20: "space"}

        for idx, ch in enumerate(target_chars):
            canvas_path, is_hangul, explicit_adv = self._assemble_char_canvas_path(
                ch, records, source_cache, available_keys, style
            )
            if canvas_path is None or canvas_path.bounds is None:
                continue
            font_path = canvas_to_font_path(
                canvas_path, ascender=ASCENDER, style=style, codepoint=ord(ch), clockwise=False
            )
            adv, lsb = _compute_metrics_from_bounds(
                font_path.bounds, is_hangul=is_hangul, tracking=style.tracking, explicit_advance=explicit_adv
            )
            gname = _glyph_name(ch)
            glyph_order.append(gname)
            charstrings[gname] = draw_path_to_cff_charstring(font_path, width=adv)
            metrics[gname] = (adv, lsb)
            cmap[ord(ch)] = gname

            if (idx + 1) % 500 == 0:
                gc.collect()

        en_family = meta.family_name_en.strip() or "MyHandFont"
        subfamily = meta.style_name.strip() or "Regular"
        ps_name = "".join(c for c in f"{en_family}-{subfamily}" if c.isalnum() or c == "-")[:63] or "MyHandFont-Regular"

        fb = FontBuilder(unitsPerEm=UNITS_PER_EM, isTTF=False)
        fb.setupGlyphOrder(glyph_order)
        fb.setupCharacterMap(cmap)
        fb.setupCFF(
            psName=ps_name,
            fontInfo={"FullName": f"{en_family} {subfamily}", "FamilyName": en_family},
            charStringsDict=charstrings,
            privateDict={"defaultWidthX": 940, "nominalWidthX": 0},
        )
        fb.setupHorizontalMetrics(metrics)
        _apply_standard_tables(fb, meta, style, has_korean=has_korean)
        return fb.font
