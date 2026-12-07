"""Tests for A4 ArUco PDF template generation and OpenCV/vtracer paper scanner pipeline."""

import cv2
import numpy as np

from app.scanner.processor import scan_template_image
from app.scanner.template_pdf import (
    WARP_HEIGHT,
    WARP_WIDTH,
    generate_template_pdf_bytes,
    get_template_layout,
)


def _synthesize_photographed_template(tilt: bool = True) -> bytes:
    """Create a realistic synthetic photo of a quick_jamo page 0 with 4 ArUco markers,
    non-photo-blue guide lines, uneven lighting shadow, and black handwritten strokes in 3 cells.
    """
    pad = 120
    full_w = WARP_WIDTH + pad * 2
    full_h = WARP_HEIGHT + pad * 2
    img = np.full((full_h, full_w, 3), 248, dtype=np.uint8)

    # Draw 4 corner ArUco markers (IDs 0, 1, 2, 3) centered at the exact frame corners
    aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    m_size = 110
    centers = [
        (0, pad, pad),
        (1, pad + WARP_WIDTH, pad),
        (2, pad + WARP_WIDTH, pad + WARP_HEIGHT),
        (3, pad, pad + WARP_HEIGHT),
    ]
    for mid, cx, cy in centers:
        marker = cv2.aruco.generateImageMarker(aruco_dict, mid, m_size)
        marker_bgr = cv2.cvtColor(marker, cv2.COLOR_GRAY2BGR)
        x0, y0 = cx - m_size // 2, cy - m_size // 2
        img[y0 : y0 + m_size, x0 : x0 + m_size] = marker_bgr

    layout = get_template_layout("quick_jamo", 0)
    # Draw light-blue guide boxes on ALL cells (scanner must ignore them!)
    for cell in layout["cells"]:
        wx0, wy0, wx1, wy1 = cell["write_box"]
        px0 = pad + int(wx0 * WARP_WIDTH)
        py0 = pad + int(wy0 * WARP_HEIGHT)
        px1 = pad + int(wx1 * WARP_WIDTH)
        py1 = pad + int(wy1 * WARP_HEIGHT)
        # Light blue BGR=(254, 235, 219)
        cv2.rectangle(img, (px0, py0), (px1, py1), (254, 230, 210), 2)

    # Write dark black ink ONLY in cells 0 ('ㄱ'), 1 ('ㄲ'), 2 ('ㄴ')
    for idx in (0, 1, 2):
        wx0, wy0, wx1, wy1 = layout["cells"][idx]["write_box"]
        px0 = pad + int(wx0 * WARP_WIDTH) + 35
        py0 = pad + int(wy0 * WARP_HEIGHT) + 35
        px1 = pad + int(wx1 * WARP_WIDTH) - 35
        py1 = pad + int(wy1 * WARP_HEIGHT) - 35
        cv2.line(img, (px0, py0), (px1, py0), (20, 20, 20), 14)
        cv2.line(img, (px1, py0), (px1, py1), (20, 20, 20), 14)

    # Add realistic lighting shadow gradient across the paper
    grad = np.linspace(1.0, 0.82, full_w, dtype=np.float32)[None, :, None]
    img = np.clip(img.astype(np.float32) * grad, 0, 255).astype(np.uint8)

    if tilt:
        src = np.array([[0, 0], [full_w, 0], [full_w, full_h], [0, full_h]], dtype=np.float32)
        dst = np.array(
            [[45, 30], [full_w - 60, 55], [full_w - 25, full_h - 40], [30, full_h - 20]],
            dtype=np.float32,
        )
        M = cv2.getPerspectiveTransform(src, dst)
        img = cv2.warpPerspective(img, M, (full_w, full_h), borderValue=(180, 180, 180))

    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
    assert ok
    return buf.tobytes()


def test_template_pdf_generation():
    for tpl in ("quick_jamo", "pro_jamo", "ascii", "ai_50"):
        pdf = generate_template_pdf_bytes(tpl, project_name="테스트폰트")
        assert pdf[:4] == b"%PDF"
        assert len(pdf) > 2000


def test_aruco_scanner_deskews_and_vectorizes_only_written_cells():
    photo_bytes = _synthesize_photographed_template(tilt=True)
    res = scan_template_image(photo_bytes, template_type="quick_jamo", page_index=0, threshold_bias=10)
    assert res["aruco_detected"] is True
    assert res["needs_manual_corners"] is False
    assert res["extracted_count"] == 3

    # First 3 cells have ink & valid SVG paths; remaining cells are empty despite blue guides!
    for idx in (0, 1, 2):
        assert res["cells"][idx]["has_ink"] is True
        assert len(res["cells"][idx]["svg_paths"]) >= 1
    for idx in range(3, len(res["cells"])):
        assert res["cells"][idx]["has_ink"] is False


def test_manual_4_corner_fallback_when_no_aruco():
    # Blank white image with no ArUco markers triggers manual fallback cleanly
    blank = np.full((600, 450, 3), 240, dtype=np.uint8)
    ok, buf = cv2.imencode(".png", blank)
    assert ok
    res = scan_template_image(buf.tobytes(), template_type="quick_jamo", page_index=0)
    assert res["aruco_detected"] is False
    assert res["needs_manual_corners"] is True
    assert res["original_preview_b64"].startswith("data:image/jpeg;base64,")

    # Passing manual 4 corners proceeds smoothly without crash
    res2 = scan_template_image(
        buf.tobytes(),
        template_type="quick_jamo",
        page_index=0,
        manual_corners=[[0.05, 0.05], [0.95, 0.05], [0.95, 0.95], [0.05, 0.95]],
    )
    assert res2["needs_manual_corners"] is False
    assert res2["extracted_count"] == 0
