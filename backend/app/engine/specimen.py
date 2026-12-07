"""Font Specimen PDF & 30-character Visual QA Contact Sheet renderer."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont as RLTTFont
from reportlab.pdfgen import canvas as pdf_canvas

from app.hangul.charset import REPRESENTATIVE_30
from app.models import ProjectMeta, ValidationReport


def render_qa_contact_sheet(ttf_path: Path, out_png_path: Path) -> Path:
    """Render the 30 high-collision Korean test syllables into a crisp QA contact sheet PNG."""
    cols, rows = 6, 5
    cell = 136
    pad = 24
    header_h = 56
    width = pad * 2 + cols * cell
    height = pad * 2 + header_h + rows * cell

    img = Image.new("RGB", (width, height), (244, 245, 248))
    draw = ImageDraw.Draw(img)

    try:
        font_lg = ImageFont.truetype(str(ttf_path), 74)
        font_sm = ImageFont.truetype(str(ttf_path), 20)
    except Exception:
        font_lg = ImageFont.load_default()
        font_sm = ImageFont.load_default()

    draw.text((pad, 16), f"MOA Type QA 30-Char Collision Check ({ttf_path.name})", fill=(17, 19, 24), font=font_sm)

    for idx, ch in enumerate(REPRESENTATIVE_30[: cols * rows]):
        r = idx // cols
        c = idx % cols
        x0 = pad + c * cell
        y0 = pad + header_h + r * cell
        x1 = x0 + cell - 8
        y1 = y0 + cell - 8

        draw.rectangle([x0, y0, x1, y1], fill=(255, 255, 255), outline=(222, 218, 210), width=1)
        # Subtle center crosshair guide
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        draw.line([(cx, y0 + 10), (cx, y1 - 10)], fill=(242, 239, 233), width=1)
        draw.line([(x0 + 10, cy), (x1 - 10, cy)], fill=(242, 239, 233), width=1)

        bbox = draw.textbbox((0, 0), ch, font=font_lg)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        tx = x0 + (cell - 8 - tw) // 2 - bbox[0]
        ty = y0 + (cell - 8 - th) // 2 - bbox[1]
        draw.text((tx, ty), ch, fill=(20, 20, 25), font=font_lg)

    out_png_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(str(out_png_path), format="PNG")
    return out_png_path


def render_specimen_pdf(
    ttf_path: Path,
    out_pdf_path: Path,
    meta: ProjectMeta,
    validation: ValidationReport,
) -> Path:
    """Render an A4 Font Specimen PDF using the freshly compiled TTF font."""
    font_key = f"SpecimenFont_{ttf_path.stem}"
    pdfmetrics.registerFont(RLTTFont(font_key, str(ttf_path)))

    out_pdf_path.parent.mkdir(parents=True, exist_ok=True)
    c = pdf_canvas.Canvas(str(out_pdf_path), pagesize=A4)
    page_w, page_h = A4
    margin = 48

    # Header bar (MOA Type Graphite + Foundry Cobalt accent stripe)
    c.setFillColor(colors.HexColor("#111318"))
    c.rect(0, page_h - 110, page_w, 110, fill=1, stroke=0)
    c.setFillColor(colors.HexColor("#2554FF"))
    c.rect(0, page_h - 114, page_w, 4, fill=1, stroke=0)

    c.setFillColor(colors.HexColor("#F4F5F8"))
    c.setFont(font_key, 30)
    c.drawString(margin, page_h - 58, f"{meta.family_name_ko} ({meta.family_name_en})")
    c.setFont("Helvetica", 10)
    c.setFillColor(colors.HexColor("#94A3B8"))
    c.drawString(
        margin,
        page_h - 86,
        f"Style: {meta.style_name}  |  Version: {meta.version}  |  Author: {meta.author}  |  "
        f"Glyphs: {validation.total_glyphs:,}  |  QA Score: {validation.score}/100",
    )

    y = page_h - 155
    samples = [
        (32, "다람쥐 헌 쳇바퀴에 타고파"),
        (24, "키스의 고유조건은 입술끼리 만나야 하고"),
        (18, "내 손글씨로 만든 세상에 단 하나뿐인 한글 폰트 2026!"),
        (14, "가나다라마바사아자차카타파하 · 0123456789 · !@#$%&*()"),
        (13, "The quick brown fox jumps over the lazy dog. ABCDEFGHIJKLMNOPQRSTUVWXYZ"),
        (12, "넓고 맑은 하늘 아래 닭과 삶, 읊조리는 시 한 편. 궭·뙇·힣까지 깨짐 없이 출력됩니다."),
    ]

    c.setFillColor(colors.HexColor("#1C1917"))
    for size, text in samples:
        c.setFont("Helvetica", 8)
        c.setFillColor(colors.HexColor("#8C857B"))
        c.drawString(margin, y + size * 0.85, f"{size}pt")
        c.setFillColor(colors.HexColor("#1C1917"))
        c.setFont(font_key, size)
        c.drawString(margin + 32, y, text)
        y -= size * 1.75 + 16

    # Representative 30-char grid
    y -= 16
    c.setStrokeColor(colors.HexColor("#E5DFD5"))
    c.line(margin, y + 18, page_w - margin, y + 18)
    c.setFont("Helvetica-Bold", 10)
    c.setFillColor(colors.HexColor("#57534E"))
    c.drawString(margin, y, "Representative 30-Character Hangul Collision Test")
    y -= 44

    cols = 10
    cell_w = (page_w - margin * 2) / cols
    cell_h = 46
    c.setFont(font_key, 24)
    for idx, ch in enumerate(REPRESENTATIVE_30):
        row = idx // cols
        col = idx % cols
        x = margin + col * cell_w
        cy = y - row * cell_h
        c.setStrokeColor(colors.HexColor("#EAE4DC"))
        c.rect(x, cy - 10, cell_w - 4, cell_h - 6, fill=0, stroke=1)
        c.setFillColor(colors.HexColor("#1C1917"))
        c.drawCentredString(x + (cell_w - 4) / 2, cy + 4, ch)

    # Footer
    c.setFont("Helvetica", 8)
    c.setFillColor(colors.HexColor("#7D8799"))
    c.drawString(margin, 28, f"Cast with MOA Type (moa)  |  License: {meta.license_text}")

    c.showPage()
    c.save()
    return out_pdf_path
