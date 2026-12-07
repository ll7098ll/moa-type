"""Export 50-char reference pack + Colab notebook; import AI-generated glyph PNG ZIP."""

from __future__ import annotations

import io
import json
import re
import zipfile
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from app.engine.compiler import FontCompiler
from app.hangul.charset import AI_REFERENCE_50, HANGUL_BASE, HANGUL_END
from app.models import GlyphRecord, ProjectMeta
from app.scanner.processor import vectorize_ink_mask_to_canvas_svg


def _build_colab_notebook(project_name: str, family_en: str) -> dict:
    """Return a ready-to-run Google Colab T4 GPU Jupyter notebook JSON for Few-Shot Korean Font Diffusion."""
    cells = [
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                f"# HandFont Studio — AI Few-Shot Diffusion Bridge ({project_name})\n",
                "\n",
                "로컬 PC에 NVIDIA GPU가 없을 때 **무료 Google Colab T4 GPU**로 손글씨 흘림체/캘리그라피 스타일을 생성하고,\n",
                "결과 ZIP(`ai_generated_glyphs.zip`)을 **HandFont Studio → AI 브릿지 탭**에 다시 업로드하여 `.ttf/.otf/.woff2`로 컴파일하는 노트북입니다.\n",
                "\n",
                "1. 메뉴에서 **런타임 → 런타임 유형 변경 → T4 GPU** 선택\n",
                "2. 이 ZIP에 포함된 `references/` 폴더를 Colab에 업로드\n",
                "3. 아래 셀을 순서대로 실행 후 `ai_generated_glyphs.zip` 다운로드\n",
            ],
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "!nvidia-smi\n",
                "!pip -q install torch torchvision diffusers transformers accelerate pillow\n",
            ],
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# FontDiffuser (AAAI 2024) 또는 Korean-Diff-Font 클론 예시\n",
                "import os, json, zipfile\n",
                "from pathlib import Path\n",
                "\n",
                "REF_DIR = Path('./references')\n",
                "OUT_DIR = Path('./generated_pngs')\n",
                "OUT_DIR.mkdir(exist_ok=True)\n",
                "\n",
                "print('Reference images found:', len(list(REF_DIR.glob('*.png'))))\n",
                "# Tip: https://github.com/yeungchenwa/FontDiffuser 또는 https://github.com/ORI-Muchim/Korean-Diff-Font\n",
                "# 모델 체크포인트를 로드하고 각 대상 유니코드 글자(예: KS X 1001 2,350자)를 U+XXXX.png (128x128 흑백)로 저장하세요.\n",
            ],
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# 생성된 U+XXXX.png 파일들을 HandFont Studio 임포트용 ZIP으로 패키징\n",
                f"OUT_ZIP = '{family_en}_ai_generated_glyphs.zip'\n",
                "with zipfile.ZipFile(OUT_ZIP, 'w', zipfile.ZIP_DEFLATED) as zf:\n",
                "    for png in sorted(OUT_DIR.glob('*.png')):\n",
                "        zf.write(png, arcname=png.name)\n",
                "print('Packaged:', OUT_ZIP)\n",
            ],
        },
    ]
    return {
        "nbformat": 4,
        "nbformat_minor": 5,
        "metadata": {
            "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
            "accelerator": "GPU",
        },
        "cells": cells,
    }


def export_ai_dataset_zip(
    meta: ProjectMeta,
    records: dict[str, GlyphRecord],
    tmp_dir: Path,
) -> bytes:
    """Compile a quick temporary TTF and render 128x128 reference PNGs + Colab notebook into a ZIP."""
    compiler = FontCompiler()
    tmp_dir.mkdir(parents=True, exist_ok=True)
    res = compiler.compile_full_font(
        meta=meta,
        records=records,
        output_dir=tmp_dir,
        charset="ksx1001",
        formats=["ttf"],
        build_mode="composite",
    )
    ttf_path: Path = res["artifacts"]["ttf"]
    pil_font = ImageFont.truetype(str(ttf_path), 92)

    buf = io.BytesIO()
    manifest_items: list[dict] = []

    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for ch in AI_REFERENCE_50:
            img = Image.new("L", (128, 128), 255)
            draw = ImageDraw.Draw(img)
            bbox = draw.textbbox((0, 0), ch, font=pil_font)
            tw = bbox[2] - bbox[0]
            th = bbox[3] - bbox[1]
            tx = (128 - tw) // 2 - bbox[0]
            ty = (128 - th) // 2 - bbox[1]
            draw.text((tx, ty), ch, fill=0, font=pil_font)

            png_buf = io.BytesIO()
            img.save(png_buf, format="PNG")
            fname = f"U+{ord(ch):04X}.png"
            zf.writestr(f"references/{fname}", png_buf.getvalue())
            manifest_items.append({"char": ch, "unicode": f"U+{ord(ch):04X}", "file": f"references/{fname}"})

        manifest = {
            "project_id": meta.id,
            "project_name": meta.name,
            "family_name_en": meta.family_name_en,
            "family_name_ko": meta.family_name_ko,
            "reference_count": len(manifest_items),
            "references": manifest_items,
        }
        zf.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2))

        nb = _build_colab_notebook(meta.name, meta.family_name_en)
        zf.writestr("HandFont_Colab_AI_Bridge.ipynb", json.dumps(nb, ensure_ascii=False, indent=2))

    return buf.getvalue()


_UNICODE_NAME_RE = re.compile(r"(?:U\+|uni)([0-9A-Fa-f]{4,5})")


def _char_from_filename(filename: str) -> str | None:
    stem = Path(filename).stem
    m = _UNICODE_NAME_RE.search(stem)
    if m:
        cp = int(m.group(1), 16)
        return chr(cp)
    if len(stem) == 1:
        return stem
    return None


def import_ai_generated_zip(zip_bytes: bytes) -> list[GlyphRecord]:
    """Import a ZIP of AI-generated glyph PNGs (U+XXXX.png or <char>.png) and vectorize via vtracer."""
    imported: list[GlyphRecord] = []
    with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
        for member in zf.namelist():
            if not member.lower().endswith((".png", ".jpg", ".jpeg")):
                continue
            ch = _char_from_filename(member)
            if ch is None:
                continue
            raw = zf.read(member)
            arr = np.frombuffer(raw, dtype=np.uint8)
            gray = cv2.imdecode(arr, cv2.IMREAD_GRAYSCALE)
            if gray is None:
                continue

            # Otsu binarization (black ink -> 255 in ink_mask)
            _, ink_mask = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
            svg_paths, _ = vectorize_ink_mask_to_canvas_svg(ink_mask)
            if not svg_paths:
                continue

            is_hangul = HANGUL_BASE <= ord(ch) <= HANGUL_END
            imported.append(
                GlyphRecord(
                    key=f"char:{ch}",
                    label=ch,
                    category="hangul_override" if is_hangul else "ascii",
                    svg_paths=svg_paths,
                    source="ai_import",
                )
            )
    return imported
