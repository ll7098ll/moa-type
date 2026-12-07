"""A4 Printable Paper Template PDF Generator with 4 Corner ArUco Markers."""

from __future__ import annotations

import io
import math
from pathlib import Path
from typing import Literal

import cv2
import numpy as np
from PIL import Image
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont as RLTTFont
from reportlab.pdfgen import canvas as pdf_canvas

from app.hangul.charset import (
    AI_REFERENCE_50,
    decompose_syllable,
    get_ascii_catalog,
    get_pro_jamo_catalog,
    get_quick_jamo_catalog,
)
from app.hangul.extractor import GOLDEN_5LINE_LINES

TemplateType = Literal["golden_5line", "quick_jamo", "pro_jamo", "ascii", "ai_50"]

# Canonical warped image dimensions (pixels) spanning the centers of the 4 ArUco corner markers
WARP_WIDTH = 1600
WARP_HEIGHT = 2200

# A4 geometry in points (595.27 x 841.89)
PAGE_W, PAGE_H = A4
MARKER_SIZE_PT = 36.0
MARKER_MARGIN_PT = 24.0

# ArUco marker center positions in PDF bottom-left coordinates:
# ID 0: TL, ID 1: TR, ID 2: BR, ID 3: BL
TL_X = MARKER_MARGIN_PT + MARKER_SIZE_PT / 2
TL_Y = PAGE_H - MARKER_MARGIN_PT - MARKER_SIZE_PT / 2
TR_X = PAGE_W - MARKER_MARGIN_PT - MARKER_SIZE_PT / 2
TR_Y = TL_Y
BR_X = TR_X
BR_Y = MARKER_MARGIN_PT + MARKER_SIZE_PT / 2
BL_X = TL_X
BL_Y = BR_Y

FRAME_W_PT = TR_X - TL_X
FRAME_H_PT = TL_Y - BL_Y

_KOREAN_FONT_REGISTERED: str | None = None


def _get_korean_pdf_font() -> str:
    """Register a Windows/system Korean TrueType font for template cell labels if available."""
    global _KOREAN_FONT_REGISTERED
    if _KOREAN_FONT_REGISTERED:
        return _KOREAN_FONT_REGISTERED

    candidates = [
        Path("C:/Windows/Fonts/malgun.ttf"),
        Path("C:/Windows/Fonts/NanumGothic.ttf"),
        Path("/usr/share/fonts/truetype/nanum/NanumGothic.ttf"),
    ]
    for path in candidates:
        if path.exists():
            try:
                pdfmetrics.registerFont(RLTTFont("TemplateKR", str(path)))
                _KOREAN_FONT_REGISTERED = "TemplateKR"
                return _KOREAN_FONT_REGISTERED
            except Exception:
                continue
    _KOREAN_FONT_REGISTERED = "Helvetica"
    return _KOREAN_FONT_REGISTERED


def _aruco_marker_png(marker_id: int, size_px: int = 180) -> ImageReader:
    aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    marker_img = cv2.aruco.generateImageMarker(aruco_dict, marker_id, size_px)
    pil_img = Image.fromarray(marker_img)
    buf = io.BytesIO()
    pil_img.save(buf, format="PNG")
    buf.seek(0)
    return ImageReader(buf)


def get_template_items(template_type: TemplateType) -> list[dict]:
    if template_type == "golden_5line":
        items: list[dict] = []
        seen_idx = 0
        for line in GOLDEN_5LINE_LINES:
            for ch in line["text"]:
                if not ch.strip():
                    continue
                is_h = decompose_syllable(ch) is not None
                cat = "hangul_override" if is_h else ("ascii" if ord(ch) < 128 else "punct")
                items.append({
                    "key": f"char:{ch}",
                    "label": ch,
                    "category": cat,
                    "hint": f"골든5줄 #{seen_idx + 1} ({line['id']})",
                })
                seen_idx += 1
        return items
    if template_type == "quick_jamo":
        return get_quick_jamo_catalog()
    if template_type == "pro_jamo":
        return get_pro_jamo_catalog()
    if template_type == "ascii":
        return get_ascii_catalog()
    if template_type == "ai_50":
        return [
            {
                "key": f"char:{ch}",
                "label": ch,
                "category": "hangul_override",
                "hint": f"AI Reference #{i + 1}",
            }
            for i, ch in enumerate(AI_REFERENCE_50)
        ]
    raise ValueError(f"Unknown template_type: {template_type}")


def get_template_layout(template_type: TemplateType, page_index: int = 0) -> dict:
    """Return page metadata and normalized cell boxes (0..1 within the 4-ArUco-marker frame)."""
    items = get_template_items(template_type)
    cols = 5
    rows = 5 if template_type == "ai_50" else 7
    per_page = cols * rows
    total_pages = max(1, math.ceil(len(items) / per_page))
    safe_page = max(0, min(page_index, total_pages - 1))
    page_items = items[safe_page * per_page : (safe_page + 1) * per_page]

    # Grid region inside the ArUco frame (in normalized 0..1 top-left coordinates)
    grid_left = 0.04
    grid_right = 0.96
    grid_top = 0.085
    grid_bottom = 0.945

    cell_w = (grid_right - grid_left) / cols
    cell_h = (grid_bottom - grid_top) / rows
    header_frac = 0.20  # Top 20% of cell holds the label; bottom 80% is the writing box!

    cells: list[dict] = []
    for idx, item in enumerate(page_items):
        r = idx // cols
        c = idx % cols
        x0 = grid_left + c * cell_w
        y0 = grid_top + r * cell_h
        # Writing area (below label header, with subtle padding so borders are excluded)
        pad_x = cell_w * 0.06
        pad_y = cell_h * 0.04
        write_x0 = x0 + pad_x
        write_y0 = y0 + cell_h * header_frac + pad_y * 0.5
        write_x1 = x0 + cell_w - pad_x
        write_y1 = y0 + cell_h - pad_y

        cells.append({
            "index": idx,
            "row": r,
            "col": c,
            "key": item["key"],
            "label": item["label"],
            "category": item["category"],
            "hint": item.get("hint", ""),
            "cell_box": [x0, y0, x0 + cell_w, y0 + cell_h],
            "write_box": [write_x0, write_y0, write_x1, write_y1],
        })

    return {
        "template_type": template_type,
        "page_index": safe_page,
        "total_pages": total_pages,
        "cols": cols,
        "rows": rows,
        "cells": cells,
    }


def _norm_to_pdf(nx: float, ny: float) -> tuple[float, float]:
    """Convert normalized (0..1, top-left origin inside ArUco frame) to PDF points (bottom-left origin)."""
    px = TL_X + nx * FRAME_W_PT
    py = TL_Y - ny * FRAME_H_PT
    return px, py


def generate_template_pdf_bytes(template_type: TemplateType, project_name: str = "HandFont Studio") -> bytes:
    """Generate a printable A4 PDF template with ArUco markers and non-photo-blue guide boxes."""
    kr_font = _get_korean_pdf_font()
    first_layout = get_template_layout(template_type, 0)
    total_pages = first_layout["total_pages"]

    buf = io.BytesIO()
    c = pdf_canvas.Canvas(buf, pagesize=A4)

    marker_imgs = {mid: _aruco_marker_png(mid) for mid in range(4)}

    for page_idx in range(total_pages):
        layout = get_template_layout(template_type, page_idx)

        # Draw 4 corner ArUco markers (ID 0=TL, 1=TR, 2=BR, 3=BL)
        centers = [(0, TL_X, TL_Y), (1, TR_X, TR_Y), (2, BR_X, BR_Y), (3, BL_X, BL_Y)]
        for mid, cx, cy in centers:
            c.drawImage(
                marker_imgs[mid],
                cx - MARKER_SIZE_PT / 2,
                cy - MARKER_SIZE_PT / 2,
                width=MARKER_SIZE_PT,
                height=MARKER_SIZE_PT,
            )

        # Header title between top ArUco markers
        c.setFillColor(colors.HexColor("#1C1917"))
        c.setFont(kr_font, 12)
        title_map = {
            "golden_5line": "골든 5줄 풀세트 템플릿 (한글·영문·숫자·기호)",
            "quick_jamo": "Quick 자소 템플릿 (67자소)",
            "pro_jamo": "Pro 8벌식 자소 템플릿",
            "ascii": "영문·숫자·기호 템플릿",
            "ai_50": "AI Few-Shot 50자 샘플 템플릿",
        }
        c.drawCentredString(
            PAGE_W / 2,
            PAGE_H - 38,
            f"{project_name} — {title_map[template_type]}  (Page {page_idx + 1} / {total_pages})",
        )
        c.setFont("Helvetica", 8)
        c.setFillColor(colors.HexColor("#64748B"))
        c.drawCentredString(
            PAGE_W / 2,
            PAGE_H - 52,
            "Write clearly inside each light-blue box using a black pen. Keep all 4 corner markers visible when scanning/photographing.",
        )

        # Draw cells
        for cell in layout["cells"]:
            x0, y0, x1, y1 = cell["cell_box"]
            wx0, wy0, wx1, wy1 = cell["write_box"]

            px0, py_top = _norm_to_pdf(x0, y0)
            px1, py_bot = _norm_to_pdf(x1, y1)
            wpx0, wpy_top = _norm_to_pdf(wx0, wy0)
            wpx1, wpy_bot = _norm_to_pdf(wx1, wy1)

            # Outer subtle cell divider (light cyan/blue so scanner ignores it easily)
            c.setStrokeColor(colors.HexColor("#93C5FD"))
            c.setLineWidth(0.75)
            c.rect(px0 + 2, py_bot + 2, (px1 - px0) - 4, (py_top - py_bot) - 4, fill=0, stroke=1)

            # Header strip background
            header_h = py_top - wpy_top
            c.setFillColor(colors.HexColor("#EFF6FF"))
            c.rect(px0 + 2.5, wpy_top, (px1 - px0) - 5, max(12, header_h - 2), fill=1, stroke=0)

            # Label text
            c.setFillColor(colors.HexColor("#1E3A8A"))
            c.setFont(kr_font, 11)
            c.drawString(px0 + 7, wpy_top + 4, cell["label"])
            c.setFont("Helvetica", 6.5)
            c.setFillColor(colors.HexColor("#60A5FA"))
            c.drawRightString(px1 - 6, wpy_top + 5, f"#{cell['index'] + 1}")

            # Non-photo-blue center crosshair & baseline inside writing box
            mid_x = (wpx0 + wpx1) / 2
            mid_y = (wpy_top + wpy_bot) / 2
            baseline_y = wpy_bot + (wpy_top - wpy_bot) * 0.16
            c.setStrokeColor(colors.HexColor("#DBEAFE"))
            c.setLineWidth(0.5)
            c.setDash(2, 2)
            c.line(mid_x, wpy_bot + 2, mid_x, wpy_top - 2)
            c.line(wpx0 + 2, mid_y, wpx1 - 2, mid_y)
            c.setStrokeColor(colors.HexColor("#BFDBFE"))
            c.line(wpx0 + 2, baseline_y, wpx1 - 2, baseline_y)
            c.setDash()

            # Very faint cyan ghost character hint (filtered out by red-channel ink extraction!)
            c.setFillColor(colors.HexColor("#E0F2FE"))
            c.setFont(kr_font, 36 if template_type == "ai_50" else 28)
            c.drawCentredString(mid_x, wpy_bot + (wpy_top - wpy_bot) * 0.30, cell["label"])

        c.setFont("Helvetica", 7.5)
        c.setFillColor(colors.HexColor("#94A3B8"))
        c.drawCentredString(
            PAGE_W / 2,
            26,
            f"HandFont Studio ArUco Grid | Type: {template_type} | Page: {page_idx + 1}/{total_pages}",
        )
        c.showPage()

    c.save()
    return buf.getvalue()
