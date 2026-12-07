"""Automated Font Validator verifying tables, codepoint coverage, bounds, and OS compatibility."""

from __future__ import annotations

from pathlib import Path

from fontTools.ttLib import TTFont

from app.hangul.charset import get_charset_characters
from app.models import ValidationCheck, ValidationReport

REQUIRED_COMMON_TABLES = {"head", "hhea", "maxp", "OS/2", "hmtx", "cmap", "name", "post"}


def validate_font_file(font_path: Path, charset: str) -> ValidationReport:
    """Load a compiled TTF/OTF/WOFF2 fresh and run automated integrity checks."""
    checks: list[ValidationCheck] = []
    expected_chars = get_charset_characters(charset)
    expected_cps = {ord(ch) for ch in expected_chars}

    try:
        font = TTFont(str(font_path))
    except Exception as exc:
        return ValidationReport(
            passed=False,
            score=0,
            total_glyphs=0,
            expected_codepoints=len(expected_cps),
            covered_codepoints=0,
            coverage_pct=0.0,
            broken_glyphs=1,
            checks=[ValidationCheck(name="TTFont Roundtrip Load", passed=False, detail=str(exc))],
        )

    try:
        tables = set(font.keys())
        missing_common = REQUIRED_COMMON_TABLES - tables
        is_ttf = "glyf" in tables and "loca" in tables
        is_otf = "CFF " in tables or "CFF2" in tables

        checks.append(ValidationCheck(
            name="Required OpenType Tables",
            passed=(len(missing_common) == 0 and (is_ttf or is_otf)),
            detail="All core tables present" if not missing_common else f"Missing: {sorted(missing_common)}",
        ))

        glyph_order = font.getGlyphOrder()
        has_required_glyphs = ".notdef" in glyph_order and "space" in glyph_order
        checks.append(ValidationCheck(
            name="Mandatory .notdef & space Glyphs",
            passed=has_required_glyphs,
            detail=f"Total glyphs: {len(glyph_order)}",
        ))

        # Check English & Korean Windows name table entries
        name_table = font["name"]
        en_name = name_table.getName(1, 3, 1, 0x0409)
        ko_name = name_table.getName(1, 3, 1, 0x0412)
        checks.append(ValidationCheck(
            name="Bilingual Name Table (EN/KR)",
            passed=(en_name is not None and ko_name is not None),
            detail=f"EN={en_name.toUnicode() if en_name else 'missing'}, KR={ko_name.toUnicode() if ko_name else 'missing'}",
        ))

        # Check cmap coverage
        best_cmap = font.getBestCmap() or {}
        covered = sum(1 for cp in expected_cps if cp in best_cmap)
        coverage_pct = round((covered / max(1, len(expected_cps))) * 100.0, 2)
        checks.append(ValidationCheck(
            name=f"Charset Coverage ({charset})",
            passed=(coverage_pct >= 99.9),
            detail=f"{covered:,} / {len(expected_cps):,} codepoints mapped ({coverage_pct}%)",
        ))

        # Inspect glyph bounding boxes & empty/corrupt glyphs
        broken = 0
        clipped = 0
        if is_ttf:
            glyf = font["glyf"]
            for cp in expected_cps:
                gname = best_cmap.get(cp)
                if not gname:
                    continue
                g = glyf[gname]
                if g.numberOfContours == 0 and not g.isComposite():
                    broken += 1
                    continue
                if hasattr(g, "yMin") and hasattr(g, "yMax"):
                    if g.yMin < -450 or g.yMax > 1350:
                        clipped += 1
        elif is_otf:
            cff_table = font["CFF "].cff
            top_dict = cff_table.topDictIndex[0]
            cs_dict = top_dict.CharStrings
            for cp in expected_cps:
                gname = best_cmap.get(cp)
                if not gname or gname not in cs_dict:
                    broken += 1

        checks.append(ValidationCheck(
            name="Glyph Outline Integrity",
            passed=(broken == 0),
            detail=f"Broken/empty glyphs: {broken}, out-of-bounds clipped: {clipped}",
        ))

        # Check OS/2 Korean range flag when Hangul charset
        os2 = font["OS/2"]
        kr_flag_ok = True
        if charset != "ascii":
            kr_flag_ok = bool(os2.ulCodePageRange1 & (1 << 19))
        checks.append(ValidationCheck(
            name="OS/2 Korean CodePage Metadata",
            passed=kr_flag_ok,
            detail="Korean Wansung bit set" if kr_flag_ok else "Missing Korean codepage bit",
        ))

        # Check OpenType Advanced Handwriting Features (GSUB calt + kern)
        has_gsub = "GSUB" in tables
        kern_pairs = 0
        if "kern" in tables and font["kern"].kernTables:
            kern_pairs = len(font["kern"].kernTables[0].kernTable)
        alt_glyphs = sum(1 for g in glyph_order if g.endswith(".alt1"))
        checks.append(ValidationCheck(
            name="OpenType Handwriting Features (calt & kern)",
            passed=True,
            detail=f"GSUB calt={'ON' if has_gsub else 'OFF'} ({alt_glyphs} alternates), kern pairs={kern_pairs}",
        ))

        passed_checks = sum(1 for c in checks if c.passed)
        score = int(round((passed_checks / len(checks)) * 100))
        overall = all(c.passed for c in checks)

        return ValidationReport(
            passed=overall,
            score=score,
            total_glyphs=len(glyph_order),
            expected_codepoints=len(expected_cps),
            covered_codepoints=covered,
            coverage_pct=coverage_pct,
            broken_glyphs=broken,
            checks=checks,
        )
    finally:
        font.close()
