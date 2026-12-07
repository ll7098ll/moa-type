use crate::freehand::stroke_to_contour;
use crate::hangul::SlotBox;
use crate::models::{Contour, GlyphRecord, StyleDNA, StyleSettings};
use crate::scanner::contour_signed_area_ydown;

#[derive(Debug, Clone, Copy)]
pub struct BBox {
    pub min_x: f64,
    pub min_y: f64,
    pub max_x: f64,
    pub max_y: f64,
}

impl BBox {
    pub fn width(&self) -> f64 {
        (self.max_x - self.min_x).max(0.0)
    }
    pub fn height(&self) -> f64 {
        (self.max_y - self.min_y).max(0.0)
    }
    pub fn cx(&self) -> f64 {
        (self.min_x + self.max_x) * 0.5
    }
    pub fn cy(&self) -> f64 {
        (self.min_y + self.max_y) * 0.5
    }
}

pub fn contours_bbox(contours: &[Contour]) -> Option<BBox> {
    let mut min_x = f64::INFINITY;
    let mut min_y = f64::INFINITY;
    let mut max_x = f64::NEG_INFINITY;
    let mut max_y = f64::NEG_INFINITY;
    let mut any = false;
    for c in contours {
        for &[x, y] in c {
            if x.is_finite() && y.is_finite() {
                min_x = min_x.min(x);
                min_y = min_y.min(y);
                max_x = max_x.max(x);
                max_y = max_y.max(y);
                any = true;
            }
        }
    }
    if any {
        Some(BBox {
            min_x,
            min_y,
            max_x,
            max_y,
        })
    } else {
        None
    }
}

/// Extract closed contours in 0..1000 canvas space from a `GlyphRecord`.
/// Freehand strokes are normalized to CW in Y-down (solid fill); scanned contours preserve
/// CW outer + CCW inner hole winding so characters like `ㅇ`, `ㅁ`, `O`, `0` stay hollow.
pub fn glyph_record_to_contours(record: &GlyphRecord, weight_delta: f64) -> Vec<Contour> {
    let mut out = Vec::new();
    for s in &record.strokes {
        if !s.points.is_empty() {
            let mut c = stroke_to_contour(s, weight_delta);
            if c.len() >= 3 {
                if contour_signed_area_ydown(&c) < 0.0 {
                    c.reverse();
                }
                out.push(c);
            }
        } else if !s.contours.is_empty() {
            for c in &s.contours {
                if c.len() >= 3 {
                    let mut cloned = c.clone();
                    if contour_signed_area_ydown(&cloned) < 0.0 {
                        cloned.reverse();
                    }
                    out.push(cloned);
                }
            }
        }
    }
    if out.is_empty() && !record.scan_contours.is_empty() {
        for c in &record.scan_contours {
            if c.len() >= 3 {
                out.push(c.clone());
            }
        }
    }
    out
}

/// Transform a component's contours into a target `SlotBox` with thin-bar aspect guard.
/// Prevents vertical bars like `ㅣ` or horizontal bars like `ㅡ` from being stretched abnormally.
pub fn fit_contours_to_slot(
    contours: &[Contour],
    slot: SlotBox,
    jamo_scale: f64,
    is_thin_vertical: bool,
    is_thin_horizontal: bool,
) -> Vec<Contour> {
    let Some(bb) = contours_bbox(contours) else {
        return Vec::new();
    };
    let bw = bb.width().max(1.0);
    let bh = bb.height().max(1.0);
    let scale_mult = jamo_scale.clamp(0.7, 1.25);

    let target_w = slot.w * scale_mult;
    let target_h = slot.h * scale_mult;

    let mut sx = target_w / bw;
    let mut sy = target_h / bh;

    // Guard thin strokes (e.g. `ㅣ` narrow width, `ㅡ` short height) so they keep natural stroke weight
    if is_thin_vertical || (bw < bh * 0.28) {
        sx = sx.min(sy * 1.15);
    }
    if is_thin_horizontal || (bh < bw * 0.28) {
        sy = sy.min(sx * 1.15);
    }

    // Clamp extreme distortion
    let ratio = sx / sy.max(1e-6);
    if ratio > 1.75 {
        sx = sy * 1.75;
    } else if ratio < 0.55 {
        sy = sx / 0.55;
    }

    let slot_cx = slot.x + slot.w * 0.5;
    let slot_cy = slot.y + slot.h * 0.5;
    let src_cx = bb.cx();
    let src_cy = bb.cy();

    contours
        .iter()
        .map(|c| {
            c.iter()
                .map(|&[x, y]| [slot_cx + (x - src_cx) * sx, slot_cy + (y - src_cy) * sy])
                .collect()
        })
        .collect()
}

/// Apply StyleDNA + StyleSettings (slant, jitter) in canvas space.
pub fn apply_style_transforms(
    contours: Vec<Contour>,
    style: &StyleSettings,
    dna: &StyleDNA,
    seed: u32,
) -> Vec<Contour> {
    if contours.is_empty() {
        return contours;
    }
    let total_slant_deg = style.slant_deg
        + if style.use_style_dna && dna.calibrated {
            dna.detected_slant_deg * 0.35
        } else {
            0.0
        };
    let shear = (total_slant_deg.clamp(-20.0, 20.0)).to_radians().tan();

    let (aspect_sx, fill_sy) = if style.use_style_dna && dna.calibrated {
        let sx = dna.aspect_ratio.clamp(0.82, 1.18);
        let sy = (dna.fill_scale / 0.84).clamp(0.88, 1.12);
        (sx, sy)
    } else {
        (1.0, 1.0)
    };

    // Deterministic lightweight PRNG from Unicode codepoint seed
    let jitter_amt = style.jitter.clamp(0.0, 20.0);
    let (jx, jy, jrot) = if jitter_amt > 0.01 {
        let h1 = hash_u32(seed ^ 0x9E37_79B9);
        let h2 = hash_u32(seed.wrapping_mul(0x85EB_CA6B));
        let h3 = hash_u32(seed.wrapping_mul(0xC2B2_AE35));
        let f1 = (h1 as f64 / u32::MAX as f64) * 2.0 - 1.0;
        let f2 = (h2 as f64 / u32::MAX as f64) * 2.0 - 1.0;
        let f3 = (h3 as f64 / u32::MAX as f64) * 2.0 - 1.0;
        (f1 * jitter_amt * 1.4, f2 * jitter_amt * 1.4, (f3 * jitter_amt * 0.14).to_radians())
    } else {
        (0.0, 0.0, 0.0)
    };
    let (sin_r, cos_r) = jrot.sin_cos();

    contours
        .into_iter()
        .map(|c| {
            c.into_iter()
                .map(|[x, y]| {
                    let mut px = (x - 500.0) * aspect_sx;
                    let mut py = (y - 500.0) * fill_sy;
                    // Slant: top moves right when slant_deg > 0 (since canvas Y grows downward)
                    px += -py * shear;
                    if jitter_amt > 0.01 {
                        let rx = px * cos_r - py * sin_r;
                        let ry = px * sin_r + py * cos_r;
                        px = rx + jx;
                        py = ry + jy;
                    }
                    [px + 500.0, py + 500.0]
                })
                .collect()
        })
        .collect()
}

#[inline]
fn hash_u32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7FEB_352D);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846C_A68B);
    x ^= x >> 16;
    x
}

/// Signed area in Y-up coordinates (TrueType space).
/// Positive => CCW, Negative => CW (TrueType solid outer contour must be CW!).
pub fn signed_area_yup(pts: &[[i16; 2]]) -> f64 {
    let n = pts.len();
    if n < 3 {
        return 0.0;
    }
    let mut sum = 0.0;
    for i in 0..n {
        let [x0, y0] = pts[i];
        let [x1, y1] = pts[(i + 1) % n];
        sum += (x0 as f64) * (y1 as f64) - (x1 as f64) * (y0 as f64);
    }
    sum * 0.5
}

/// Convert canvas contours (0..1000 Y-down: CW=solid, CCW=hole) into TrueType integer contours
/// (Y-up, ascender=850: CW=solid, CCW=hole) by flipping Y and reversing vertex order.
pub fn canvas_to_truetype_contours(
    contours: &[Contour],
    ascender: i16,
    x_shift: f64,
) -> Vec<Vec<[i16; 2]>> {
    let mut result = Vec::with_capacity(contours.len());
    for c in contours {
        let mut pts: Vec<[i16; 2]> = Vec::with_capacity(c.len());
        for &[x, y] in c {
            let tx = (x + x_shift).round().clamp(-2000.0, 4000.0) as i16;
            let ty = (ascender as f64 - y).round().clamp(-1000.0, 2000.0) as i16;
            if pts.last().copied() != Some([tx, ty]) {
                pts.push([tx, ty]);
            }
        }
        if pts.len() >= 2 && pts.first() == pts.last() {
            pts.pop();
        }
        if pts.len() < 3 {
            continue;
        }
        let area = signed_area_yup(&pts);
        if area.abs() < 4.0 {
            continue;
        }
        // Y-flip inverted orientation: reversing preserves CW outer solids & CCW inner holes in TrueType Y-up.
        pts.reverse();
        result.push(pts);
    }
    result
}
