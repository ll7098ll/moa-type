"""OpenCV ArUco Perspective Deskew + Adaptive Thresholding + vtracer Vectorization Scanner."""

from __future__ import annotations

import base64
import io
import re
import xml.etree.ElementTree as ET
from typing import Optional

import cv2
import numpy as np
import vtracer
from PIL import Image

from app.scanner.template_pdf import (
    WARP_HEIGHT,
    WARP_WIDTH,
    TemplateType,
    get_template_layout,
)


def _decode_image_bytes(image_bytes: bytes) -> np.ndarray:
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Could not decode image. Please upload a valid PNG or JPEG photo/scan.")
    return img


def _encode_jpeg_b64(img_bgr: np.ndarray, max_dim: int = 900, quality: int = 82) -> str:
    h, w = img_bgr.shape[:2]
    scale = min(1.0, max_dim / max(h, w))
    if scale < 1.0:
        img_bgr = cv2.resize(img_bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", img_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        return ""
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def _encode_png_b64(img_gray: np.ndarray, size: int = 120) -> str:
    resized = cv2.resize(img_gray, (size, size), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".png", resized)
    if not ok:
        return ""
    return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def detect_aruco_frame_corners(img_bgr: np.ndarray) -> np.ndarray | None:
    """Detect ArUco markers 0 (TL), 1 (TR), 2 (BR), 3 (BL) and return their center points."""
    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
    aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    params = cv2.aruco.DetectorParameters()
    detector = cv2.aruco.ArucoDetector(aruco_dict, params)
    corners, ids, _ = detector.detectMarkers(gray)
    if ids is None or len(ids) < 4:
        return None

    centers: dict[int, np.ndarray] = {}
    flat_ids = np.asarray(ids).flatten()
    for corner, mid_val in zip(corners, flat_ids):
        mid = int(mid_val)
        if mid in (0, 1, 2, 3):
            centers[mid] = np.asarray(corner).reshape(-1, 2).mean(axis=0)

    if len(centers) < 4:
        return None
    return np.array([centers[0], centers[1], centers[2], centers[3]], dtype=np.float32)


def _binarize_ink_remove_blue_guides(cell_bgr: np.ndarray, threshold_bias: int = 10) -> np.ndarray:
    """Extract dark pen ink while naturally dropping non-photo-blue guide lines & paper shadows.

    In BGR, light-blue guides have HIGH blue & medium-high green/red? Actually blue ink/cyan guides
    have LOW red absorption (wait: cyan/light-blue has high B, high G, slightly lower R; dark black
    ink has LOW values in ALL channels, especially Blue!).
    Using the Blue channel makes light-blue (#DBEAFE / #EFF6FF / #E0F2FE) virtually pure white (250+)
    while black/dark-gray pen ink stays dark (< 120)!
    """
    blue_channel = cell_bgr[:, :, 0]
    blurred = cv2.GaussianBlur(blue_channel, (3, 3), 0)

    block_size = max(15, (min(blue_channel.shape[:2]) // 6) | 1)
    binary_inv = cv2.adaptiveThreshold(
        blurred,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV,
        block_size,
        max(3, 14 + threshold_bias),
    )

    # Also enforce an absolute darkness ceiling so pure-white empty cells don't amplify paper grain noise
    dark_mask = (blurred < max(80, min(235, 195 - threshold_bias))).astype(np.uint8) * 255
    ink_mask = cv2.bitwise_and(binary_inv, dark_mask)

    # Clean tiny dust speckles while preserving delicate stroke ends
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2, 2))
    ink_mask = cv2.morphologyEx(ink_mask, cv2.MORPH_OPEN, kernel)
    return ink_mask


def _extract_svg_paths_from_vtracer(svg_str: str) -> list[str]:
    """Parse all <path d='...'> strings from a vtracer SVG output (excluding white background paths)."""
    paths: list[str] = []
    try:
        root = ET.fromstring(svg_str)
    except ET.ParseError:
        return paths

    for elem in root.iter():
        if elem.tag.endswith("path"):
            fill = (elem.attrib.get("fill") or "").lower()
            # Skip pure white background fill if emitted
            if fill in ("#ffffff", "#fff", "white", "rgb(255,255,255)"):
                continue
            d = elem.attrib.get("d", "").strip()
            if d:
                paths.append(d)
    return paths


def vectorize_ink_mask_to_canvas_svg(ink_mask: np.ndarray) -> tuple[list[str], float]:
    """Trace a binary ink mask (255=ink, 0=bg) via vtracer into normalized 0..1000 SVG path strings."""
    h, w = ink_mask.shape[:2]
    ink_pixels = int(np.count_nonzero(ink_mask))
    ink_ratio = ink_pixels / max(1, h * w)
    if ink_ratio < 0.0025 or ink_pixels < 18:
        return ([], ink_ratio)

    # Crop tight around ink + normalize onto a clean 1000x1000 white canvas with 12% margin
    ys, xs = np.nonzero(ink_mask)
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    crop = ink_mask[y0:y1, x0:x1]

    # Place onto a 500x500 clean canvas (we'll scale coordinates x2 to 1000x1000) for crisp fast tracing
    canvas_sz = 500
    margin = 55
    avail = canvas_sz - margin * 2
    ch, cw = crop.shape[:2]
    scale = min(avail / max(1, cw), avail / max(1, ch))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_LINEAR)

    # White background (255), black ink (0) for vtracer
    white_canvas = np.full((canvas_sz, canvas_sz), 255, dtype=np.uint8)
    ox = (canvas_sz - nw) // 2
    oy = (canvas_sz - nh) // 2
    white_canvas[oy : oy + nh, ox : ox + nw] = np.where(resized > 110, 0, 255).astype(np.uint8)

    pil_img = Image.fromarray(white_canvas, mode="L").convert("RGB")
    buf = io.BytesIO()
    pil_img.save(buf, format="PNG")

    svg_str = vtracer.convert_bytes(
        buf.getvalue(),
        config=vtracer.Config(
            clustering="binary",
            mode="spline",
            filter_speckle=5,
            corner_threshold=55,
            length_threshold=3.5,
            splice_threshold=45,
            path_precision=1,
        ),
        format="png",
    )

    raw_paths = _extract_svg_paths_from_vtracer(svg_str)
    # Scale 500x500 SVG coordinates to 1000x1000 canvas space cleanly
    scaled_paths = [_scale_svg_path_d(d, 2.0) for d in raw_paths]
    return (scaled_paths, ink_ratio)


_NUM_RE = re.compile(r"-?\d+(?:\.\d+)?")


def _scale_svg_path_d(d: str, factor: float) -> str:
    """Scale numeric coordinates in an SVG path `d` string (safe for M/L/C/Q/H/V/Z from vtracer)."""
    if abs(factor - 1.0) < 1e-6:
        return d

    def _repl(match: re.Match) -> str:
        val = float(match.group(0)) * factor
        return f"{val:.1f}"

    return _NUM_RE.sub(_repl, d)


def scan_template_image(
    image_bytes: bytes,
    template_type: TemplateType = "quick_jamo",
    page_index: int = 0,
    threshold_bias: int = 10,
    manual_corners: Optional[list[list[float]]] = None,
) -> dict:
    """Deskew a scanned/photographed template page and extract vectorized glyphs per cell."""
    img_bgr = _decode_image_bytes(image_bytes)
    h, w = img_bgr.shape[:2]

    aruco_detected = False
    src_corners: np.ndarray | None = None

    if manual_corners and len(manual_corners) == 4:
        src_corners = np.array([[pt[0] * w, pt[1] * h] for pt in manual_corners], dtype=np.float32)
    else:
        src_corners = detect_aruco_frame_corners(img_bgr)
        aruco_detected = src_corners is not None

    if src_corners is None:
        # Return original preview so UI can present the manual 4-corner picker fallback!
        return {
            "aruco_detected": False,
            "needs_manual_corners": True,
            "original_preview_b64": _encode_jpeg_b64(img_bgr, max_dim=900),
            "warped_preview_b64": "",
            "template_type": template_type,
            "page_index": page_index,
            "extracted_count": 0,
            "cells": [],
        }

    dst_corners = np.array(
        [[0, 0], [WARP_WIDTH - 1, 0], [WARP_WIDTH - 1, WARP_HEIGHT - 1], [0, WARP_HEIGHT - 1]],
        dtype=np.float32,
    )
    H = cv2.getPerspectiveTransform(src_corners, dst_corners)
    warped = cv2.warpPerspective(img_bgr, H, (WARP_WIDTH, WARP_HEIGHT))

    layout = get_template_layout(template_type, page_index)
    annotated = warped.copy()
    extracted_cells: list[dict] = []
    extracted_count = 0

    for cell in layout["cells"]:
        wx0, wy0, wx1, wy1 = cell["write_box"]
        px0 = max(0, int(round(wx0 * WARP_WIDTH)))
        py0 = max(0, int(round(wy0 * WARP_HEIGHT)))
        px1 = min(WARP_WIDTH, int(round(wx1 * WARP_WIDTH)))
        py1 = min(WARP_HEIGHT, int(round(wy1 * WARP_HEIGHT)))

        # Inset 6% inside writing box to avoid stray box frame artifacts
        inset_x = int((px1 - px0) * 0.06)
        inset_y = int((py1 - py0) * 0.06)
        crop = warped[py0 + inset_y : py1 - inset_y, px0 + inset_x : px1 - inset_x]

        ink_mask = _binarize_ink_remove_blue_guides(crop, threshold_bias=threshold_bias)
        svg_paths, ink_ratio = vectorize_ink_mask_to_canvas_svg(ink_mask)
        has_ink = len(svg_paths) > 0
        if has_ink:
            extracted_count += 1

        color = (34, 197, 94) if has_ink else (203, 213, 225)
        cv2.rectangle(annotated, (px0, py0), (px1, py1), color, 3 if has_ink else 1)

        # Invert ink_mask for white-bg black-ink cell preview
        preview_gray = np.where(ink_mask > 0, 20, 250).astype(np.uint8)
        extracted_cells.append({
            "index": cell["index"],
            "key": cell["key"],
            "label": cell["label"],
            "category": cell["category"],
            "has_ink": has_ink,
            "ink_ratio": round(ink_ratio * 100.0, 2),
            "preview_b64": _encode_png_b64(preview_gray, size=96),
            "svg_paths": svg_paths,
        })

    return {
        "aruco_detected": aruco_detected,
        "needs_manual_corners": False,
        "original_preview_b64": _encode_jpeg_b64(img_bgr, max_dim=700),
        "warped_preview_b64": _encode_jpeg_b64(annotated, max_dim=900),
        "template_type": template_type,
        "page_index": layout["page_index"],
        "total_pages": layout["total_pages"],
        "extracted_count": extracted_count,
        "cells": extracted_cells,
    }
