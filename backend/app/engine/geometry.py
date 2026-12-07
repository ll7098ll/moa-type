"""Vector geometry processing: stroke-to-outline, RDP simplification, pathops union, transforms."""

from __future__ import annotations

import hashlib
import math
from typing import Iterable

import pathops
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path

from app.models import GlyphRecord, StrokeData, StyleSettings


def rdp_simplify(pts: list[tuple[float, float]], epsilon: float = 2.0) -> list[tuple[float, float]]:
    """Ramer-Douglas-Peucker polyline simplification to keep glyph point counts lean."""
    if len(pts) < 4:
        return pts

    # Iterative stack-based RDP to avoid recursion limits on dense traces
    keep = [False] * len(pts)
    keep[0] = True
    keep[-1] = True
    stack: list[tuple[int, int]] = [(0, len(pts) - 1)]
    eps_sq = epsilon * epsilon

    while stack:
        start, end = stack.pop()
        if end <= start + 1:
            continue
        x1, y1 = pts[start]
        x2, y2 = pts[end]
        dx = x2 - x1
        dy = y2 - y1
        seg_len_sq = dx * dx + dy * dy

        max_dist_sq = -1.0
        max_idx = start
        for i in range(start + 1, end):
            px, py = pts[i]
            if seg_len_sq <= 1e-9:
                dist_sq = (px - x1) ** 2 + (py - y1) ** 2
            else:
                t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / seg_len_sq))
                proj_x = x1 + t * dx
                proj_y = y1 + t * dy
                dist_sq = (px - proj_x) ** 2 + (py - proj_y) ** 2
            if dist_sq > max_dist_sq:
                max_dist_sq = dist_sq
                max_idx = i

        if max_dist_sq > eps_sq:
            keep[max_idx] = True
            stack.append((start, max_idx))
            stack.append((max_idx, end))

    return [p for p, k in zip(pts, keep) if k]


def _polygon_signed_area(pts: list[tuple[float, float]]) -> float:
    area = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        area += x1 * y2 - x2 * y1
    return 0.5 * area


def _offset_closed_polygon(pts: list[tuple[float, float]], delta: float) -> list[tuple[float, float]]:
    """Lightweight outward/inward normal offset for closed polygons (used for stroke_weight tuning)."""
    if abs(delta) < 0.25 or len(pts) < 3:
        return pts

    # Ensure consistent orientation for outward normals (positive area in top-left coords => CW visually)
    area = _polygon_signed_area(pts)
    sign = 1.0 if area >= 0 else -1.0
    n = len(pts)
    out: list[tuple[float, float]] = []

    for i in range(n):
        p_prev = pts[(i - 1) % n]
        p_curr = pts[i]
        p_next = pts[(i + 1) % n]

        e1x, e1y = p_curr[0] - p_prev[0], p_curr[1] - p_prev[1]
        e2x, e2y = p_next[0] - p_curr[0], p_next[1] - p_curr[1]
        l1 = math.hypot(e1x, e1y) or 1.0
        l2 = math.hypot(e2x, e2y) or 1.0

        # Outward normals for each edge
        n1x, n1y = sign * (e1y / l1), sign * (-e1x / l1)
        n2x, n2y = sign * (e2y / l2), sign * (-e2x / l2)

        nx, ny = n1x + n2x, n1y + n2y
        nl = math.hypot(nx, ny)
        if nl < 1e-4:
            nx, ny = n1x, n1y
        else:
            nx, ny = nx / nl, ny / nl
            # Clamp miter spike
            dot = max(0.45, nx * n1x + ny * n1y)
            scale = min(1.8, 1.0 / dot)
            nx *= scale
            ny *= scale

        out.append((p_curr[0] + nx * delta, p_curr[1] + ny * delta))
    return out


def ribbon_from_points(
    points: list[list[float]],
    base_size: float = 40.0,
    thinning: float = 0.35,
    weight_delta: float = 0.0,
) -> list[tuple[float, float]]:
    """Convert raw stylus points [x, y, pressure] into a smooth closed round-capped ribbon polygon."""
    if not points:
        return []

    radius_base = max(4.0, (base_size * 0.5) + weight_delta)

    # Single-point dot -> circle
    if len(points) == 1:
        cx, cy = points[0][0], points[0][1]
        r = radius_base
        return [
            (cx + r * math.cos(2 * math.pi * i / 12), cy + r * math.sin(2 * math.pi * i / 12))
            for i in range(12)
        ]

    # Deduplicate consecutive identical points
    clean: list[tuple[float, float, float]] = []
    for pt in points:
        x = float(pt[0])
        y = float(pt[1])
        p = float(pt[2]) if len(pt) >= 3 else 0.5
        if not clean or math.hypot(x - clean[-1][0], y - clean[-1][1]) >= 2.0:
            clean.append((x, y, max(0.15, min(1.0, p))))

    if len(clean) == 1:
        cx, cy, _ = clean[0]
        r = radius_base
        return [
            (cx + r * math.cos(2 * math.pi * i / 12), cy + r * math.sin(2 * math.pi * i / 12))
            for i in range(12)
        ]

    left_side: list[tuple[float, float]] = []
    right_side: list[tuple[float, float]] = []
    n = len(clean)

    for i, (x, y, p) in enumerate(clean):
        if i == 0:
            dx = clean[1][0] - x
            dy = clean[1][1] - y
        elif i == n - 1:
            dx = x - clean[i - 1][0]
            dy = y - clean[i - 1][1]
        else:
            dx = clean[i + 1][0] - clean[i - 1][0]
            dy = clean[i + 1][1] - clean[i - 1][1]

        length = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / length, dx / length

        # Pressure-modulated radius with subtle start/end taper
        pressure_factor = 1.0 - thinning * (0.5 - p)
        r = max(3.5, radius_base * pressure_factor)
        left_side.append((x + nx * r, y + ny * r))
        right_side.append((x - nx * r, y - ny * r))

    # Build round end caps
    def _cap(cx: float, cy: float, start_pt: tuple[float, float], end_pt: tuple[float, float], steps: int = 5) -> list[tuple[float, float]]:
        r = math.hypot(start_pt[0] - cx, start_pt[1] - cy)
        a0 = math.atan2(start_pt[1] - cy, start_pt[0] - cx)
        a1 = math.atan2(end_pt[1] - cy, end_pt[0] - cx)
        diff = a1 - a0
        while diff <= -math.pi:
            diff += 2 * math.pi
        while diff > math.pi:
            diff -= 2 * math.pi
        cap_pts: list[tuple[float, float]] = []
        for s in range(1, steps):
            ang = a0 + diff * (s / steps)
            cap_pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
        return cap_pts

    end_cap = _cap(clean[-1][0], clean[-1][1], left_side[-1], right_side[-1], steps=5)
    start_cap = _cap(clean[0][0], clean[0][1], right_side[0], left_side[0], steps=5)

    poly = left_side + end_cap + list(reversed(right_side)) + start_cap
    return rdp_simplify(poly, epsilon=1.8)


def _add_polygon_to_path(path: pathops.Path, pts: list[tuple[float, float]]) -> None:
    if len(pts) < 3:
        return
    pen = path.getPen()
    pen.moveTo(pts[0])
    for pt in pts[1:]:
        pen.lineTo(pt)
    pen.closePath()


def stroke_to_path(stroke: StrokeData, weight_delta: float = 0.0) -> pathops.Path:
    """Convert a StrokeData into a clean pathops.Path in canvas space (0..1000, top-left origin)."""
    p = pathops.Path()
    if stroke.contours:
        for contour in stroke.contours:
            pts = [(float(pt[0]), float(pt[1])) for pt in contour if len(pt) >= 2]
            if len(pts) < 3:
                continue
            pts = rdp_simplify(pts, epsilon=1.8)
            if abs(weight_delta) >= 0.25:
                pts = _offset_closed_polygon(pts, weight_delta)
            _add_polygon_to_path(p, pts)
    elif stroke.points:
        poly = ribbon_from_points(
            stroke.points,
            base_size=stroke.size,
            thinning=stroke.thinning,
            weight_delta=weight_delta,
        )
        _add_polygon_to_path(p, poly)
    return p


def glyph_record_to_canvas_path(
    record: GlyphRecord,
    weight_delta: float = 0.0,
) -> pathops.Path:
    """Build a single boolean-unioned pathops.Path for a GlyphRecord in 0..1000 canvas space."""
    combined = pathops.Path()
    has_geometry = False

    for stroke in record.strokes:
        sp = stroke_to_path(stroke, weight_delta=weight_delta)
        if sp.bounds is not None:
            combined.addPath(sp)
            has_geometry = True

    if record.svg_paths:
        pen = combined.getPen()
        for d in record.svg_paths:
            if not d or not d.strip():
                continue
            try:
                parse_path(d, pen)
                has_geometry = True
            except Exception:
                continue

    if not has_geometry or combined.bounds is None:
        return pathops.Path()

    try:
        # Boolean union removes ALL self-intersections between overlapping strokes!
        unioned = pathops.simplify(combined, fix_winding=True, clockwise=True)
        return unioned if unioned.bounds is not None else combined
    except Exception:
        return combined


def transform_path(path: pathops.Path, matrix: tuple[float, float, float, float, float, float]) -> pathops.Path:
    """Apply 2D affine matrix (xx, xy, yx, yy, dx, dy) to a pathops.Path."""
    out = pathops.Path()
    if path.bounds is None:
        return out
    tpen = TransformPen(out.getPen(), matrix)
    path.draw(tpen)
    return out


def union_paths(paths: Iterable[pathops.Path], clockwise: bool = True) -> pathops.Path:
    """Combine and boolean-union multiple paths into a single clean non-overlapping path."""
    combined = pathops.Path()
    count = 0
    for p in paths:
        if p.bounds is not None:
            combined.addPath(p)
            count += 1
    if count == 0:
        return combined
    try:
        simplified = pathops.simplify(combined, fix_winding=True, clockwise=clockwise)
        return simplified if simplified.bounds is not None else combined
    except Exception:
        return combined


def deterministic_jitter(codepoint: int, jitter_strength: float) -> tuple[float, float, float]:
    """Return deterministic (scale_delta, dx, dy) for organic handwriting micro-variation."""
    if jitter_strength <= 0.001:
        return (1.0, 0.0, 0.0)
    digest = hashlib.blake2b(str(codepoint).encode("ascii"), digest_size=6).digest()
    r1 = (digest[0] / 255.0) * 2.0 - 1.0  # -1..1
    r2 = (digest[1] / 255.0) * 2.0 - 1.0
    r3 = (digest[2] / 255.0) * 2.0 - 1.0
    scale = 1.0 + r1 * 0.03 * jitter_strength
    dx = r2 * 14.0 * jitter_strength
    dy = r3 * 16.0 * jitter_strength
    return (scale, dx, dy)


def canvas_to_font_path(
    canvas_path: pathops.Path,
    ascender: int = 850,
    style: StyleSettings | None = None,
    codepoint: int | None = None,
    clockwise: bool = True,
) -> pathops.Path:
    """Convert canvas-space path (top-left Y-down) into font-space path (baseline Y-up) with slant & jitter."""
    if canvas_path.bounds is None:
        return pathops.Path()

    slant_tan = 0.0
    jitter_val = 0.0
    if style is not None:
        if abs(style.slant_deg) > 0.05:
            slant_tan = math.tan(math.radians(style.slant_deg))
        jitter_val = style.jitter

    scale_j, dx_j, dy_j = (1.0, 0.0, 0.0)
    if codepoint is not None and jitter_val > 0.001:
        scale_j, dx_j, dy_j = deterministic_jitter(codepoint, jitter_val)

    # First flip Y: font_y = ascender - canvas_y
    # Combine optional jitter around center (500, 400) and italic slant around y=350:
    # Step 1: flip Y -> (1, 0, 0, -1, 0, ascender)
    flipped = transform_path(canvas_path, (1.0, 0.0, 0.0, -1.0, 0.0, float(ascender)))

    if abs(slant_tan) > 1e-4 or abs(scale_j - 1.0) > 1e-4 or abs(dx_j) > 1e-4 or abs(dy_j) > 1e-4:
        cx, cy = 480.0, 360.0
        # Apply scale around (cx, cy) + shear x' = x + slant_tan * (y - cy) + translation
        xx = scale_j
        xy = 0.0
        yx = slant_tan * scale_j
        yy = scale_j
        tx = cx * (1.0 - scale_j) - slant_tan * scale_j * cy + dx_j
        ty = cy * (1.0 - scale_j) + dy_j
        flipped = transform_path(flipped, (xx, xy, yx, yy, tx, ty))

    try:
        # Note: Y-flip reverses winding, so re-normalize winding explicitly!
        res = pathops.simplify(flipped, fix_winding=True, clockwise=clockwise)
        return res if res.bounds is not None else flipped
    except Exception:
        return flipped


def draw_path_to_tt_glyph(font_path: pathops.Path):
    """Draw a font-space pathops.Path (clockwise outer) into a TrueType glyph via Cu2QuPen."""
    tt_pen = TTGlyphPen(None)
    if font_path.bounds is not None:
        cu2qu_pen = Cu2QuPen(tt_pen, max_err=1.5, reverse_direction=False)
        font_path.draw(cu2qu_pen)
    return tt_pen.glyph()


def draw_path_to_cff_charstring(font_path: pathops.Path, width: int):
    """Draw a font-space pathops.Path (counter-clockwise outer) into an OpenType CFF CharString."""
    # Ensure counter-clockwise outer contours for PostScript/CFF
    ccw_path = font_path
    if font_path.bounds is not None:
        try:
            ccw_path = pathops.simplify(font_path, fix_winding=True, clockwise=False)
        except Exception:
            ccw_path = font_path
    pen = T2CharStringPen(width=width, glyphSet=None)
    if ccw_path.bounds is not None:
        ccw_path.draw(pen)
    return pen.getCharString()
