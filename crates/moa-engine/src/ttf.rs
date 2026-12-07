use crate::composer::HangulComposer;
use crate::geometry::{
    canvas_to_truetype_contours, contours_bbox, fit_contours_to_slot, signed_area_yup,
};
use crate::hangul::{decompose_syllable, get_charset_characters};
use crate::models::{
    BuildMode, BuildOutput, CharsetPreset, GlyphRecord, ProjectMeta, StyleSettings,
};
use crate::validator::validate_ttf_bytes;
use std::collections::{BTreeMap, BTreeSet, HashMap};

const UNITS_PER_EM: u16 = 1000;
const ASCENDER: i16 = 850;
const DESCENDER: i16 = -150;

#[derive(Debug, Clone)]
enum GlyphGeometry {
    Empty,
    Simple {
        contours: Vec<Vec<[i16; 2]>>,
        bbox: [i16; 4],
    },
    Composite {
        components: Vec<CompositeComponent>,
        bbox: [i16; 4],
    },
}

#[derive(Debug, Clone, Copy)]
struct CompositeComponent {
    glyph_id: u16,
    dx: i16,
    dy: i16,
    xscale_f2dot14: i16,
    yscale_f2dot14: i16,
}

#[derive(Debug, Clone)]
struct CompiledGlyph {
    geom: GlyphGeometry,
    advance_width: u16,
    lsb: i16,
}

fn compute_i16_bbox(contours: &[Vec<[i16; 2]>]) -> [i16; 4] {
    let mut min_x = i16::MAX;
    let mut min_y = i16::MAX;
    let mut max_x = i16::MIN;
    let mut max_y = i16::MIN;
    for c in contours {
        for &[x, y] in c {
            min_x = min_x.min(x);
            min_y = min_y.min(y);
            max_x = max_x.max(x);
            max_y = max_y.max(y);
        }
    }
    if min_x == i16::MAX {
        [0, 0, 0, 0]
    } else {
        [min_x, min_y, max_x, max_y]
    }
}

fn make_notdef_glyph() -> CompiledGlyph {
    // Classic hollow rectangle .notdef (outer CW, inner CCW)
    let outer = vec![[100, 0], [100, 720], [500, 720], [500, 0]];
    let inner = vec![[155, 55], [445, 55], [445, 665], [155, 665]];
    let mut c1 = outer;
    if signed_area_yup(&c1) > 0.0 {
        c1.reverse();
    }
    let mut c2 = inner;
    if signed_area_yup(&c2) < 0.0 {
        c2.reverse();
    }
    let contours = vec![c1, c2];
    let bbox = compute_i16_bbox(&contours);
    CompiledGlyph {
        geom: GlyphGeometry::Simple { contours, bbox },
        advance_width: 600,
        lsb: bbox[0],
    }
}

fn build_simple_glyph_from_canvas(
    canvas_contours: &[crate::models::Contour],
    advance_width: u16,
) -> CompiledGlyph {
    if canvas_contours.is_empty() {
        return CompiledGlyph {
            geom: GlyphGeometry::Empty,
            advance_width,
            lsb: 0,
        };
    }
    // Center glyph horizontally inside advance_width
    let x_shift = if let Some(bb) = contours_bbox(canvas_contours) {
        (advance_width as f64) * 0.5 - bb.cx()
    } else {
        0.0
    };
    let tt_contours = canvas_to_truetype_contours(canvas_contours, ASCENDER, x_shift);
    if tt_contours.is_empty() {
        return CompiledGlyph {
            geom: GlyphGeometry::Empty,
            advance_width,
            lsb: 0,
        };
    }
    let bbox = compute_i16_bbox(&tt_contours);
    CompiledGlyph {
        geom: GlyphGeometry::Simple {
            contours: tt_contours,
            bbox,
        },
        advance_width,
        lsb: bbox[0],
    }
}

/// Compile a lightweight subset TrueType (`.ttf`) containing only the characters in `text`.
/// Runs in <15ms in Rust/WASM and loads directly via browser `new FontFace(name, bytes)`.
pub fn compile_preview_ttf(
    meta: &ProjectMeta,
    records: &BTreeMap<String, GlyphRecord>,
    text: &str,
    style: &StyleSettings,
) -> Vec<u8> {
    let mut unique_chars: BTreeSet<char> = BTreeSet::new();
    for ch in text.chars() {
        let cp = ch as u32;
        if cp > 0x20 && cp <= 0xFFFF {
            unique_chars.insert(ch);
        }
    }
    let chars: Vec<char> = unique_chars.into_iter().collect();
    compile_chars_to_ttf(meta, records, &chars, BuildMode::Flatten, style)
}

/// Compile a full installable TrueType (`.ttf`) font and run the 100-point binary Font Validator.
pub fn compile_full_ttf(
    meta: &ProjectMeta,
    records: &BTreeMap<String, GlyphRecord>,
    charset: CharsetPreset,
    build_mode: BuildMode,
    style: &StyleSettings,
    duration_ms: u64,
) -> BuildOutput {
    let chars = get_charset_characters(charset);
    let ttf_bytes = compile_chars_to_ttf(meta, records, &chars, build_mode, style);
    let validation = validate_ttf_bytes(&ttf_bytes, Some(charset));
    let safe_name: String = meta
        .family_name_en
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect();
    let stem = if safe_name.is_empty() {
        "MoaHandFont".to_string()
    } else {
        safe_name
    };
    let filename = format!("{}_{}.ttf", stem, charset.id());

    BuildOutput {
        filename,
        charset,
        build_mode,
        glyph_count: validation.total_glyphs,
        ttf_bytes,
        duration_ms,
        validation,
    }
}

fn f2dot14(v: f64) -> i16 {
    (v.clamp(-1.999, 1.999) * 16384.0).round() as i16
}

fn compile_chars_to_ttf(
    meta: &ProjectMeta,
    records: &BTreeMap<String, GlyphRecord>,
    chars: &[char],
    build_mode: BuildMode,
    style: &StyleSettings,
) -> Vec<u8> {
    let composer = HangulComposer::new();
    let contour_cache = composer.precompute_contours(records, style.stroke_weight);

    let mut glyphs: Vec<CompiledGlyph> = Vec::with_capacity(chars.len() + 128);
    let mut cmap_map: BTreeMap<u16, u16> = BTreeMap::new();

    // GID 0: .notdef
    glyphs.push(make_notdef_glyph());
    // GID 1: space (U+0020)
    let space_adv = (340.0 + style.tracking).clamp(180.0, 650.0) as u16;
    glyphs.push(CompiledGlyph {
        geom: GlyphGeometry::Empty,
        advance_width: space_adv,
        lsb: 0,
    });
    cmap_map.insert(0x0020, 1);

    // For Composite mode, emit centered base Jamo component glyphs once and reference them!
    struct CompMeta {
        gid: u16,
        bw: f64,
        bh: f64,
    }
    let mut comp_gids: HashMap<String, CompMeta> = HashMap::new();
    if build_mode == BuildMode::Composite {
        let mut keys: Vec<&String> = contour_cache
            .keys()
            .filter(|k| k.starts_with("jamo:"))
            .collect();
        keys.sort();
        for key in keys {
            if let Some(contours) = contour_cache.get(key) {
                if let Some(bb) = contours_bbox(contours) {
                    let cx = bb.cx();
                    let cy = bb.cy();
                    // Center component around (0, 0) in TrueType space
                    let centered: Vec<Vec<[i16; 2]>> = contours
                        .iter()
                        .filter_map(|c| {
                            let mut pts: Vec<[i16; 2]> = Vec::with_capacity(c.len());
                            for &[x, y] in c {
                                let tx = (x - cx).round().clamp(-1500.0, 1500.0) as i16;
                                let ty = (cy - y).round().clamp(-1500.0, 1500.0) as i16;
                                if pts.last().copied() != Some([tx, ty]) {
                                    pts.push([tx, ty]);
                                }
                            }
                            if pts.len() >= 2 && pts.first() == pts.last() {
                                pts.pop();
                            }
                            if pts.len() < 3 {
                                return None;
                            }
                            let area = signed_area_yup(&pts);
                            if area.abs() < 4.0 {
                                return None;
                            }
                            // Y-flip inverted orientation: reverse to keep outer CW & inner hole CCW in TrueType Y-up
                            pts.reverse();
                            Some(pts)
                        })
                        .collect();

                    if !centered.is_empty() {
                        let gid = glyphs.len() as u16;
                        let bbox = compute_i16_bbox(&centered);
                        glyphs.push(CompiledGlyph {
                            geom: GlyphGeometry::Simple {
                                contours: centered,
                                bbox,
                            },
                            advance_width: composer.rules.hangul_advance_width,
                            lsb: bbox[0],
                        });
                        comp_gids.insert(
                            key.clone(),
                            CompMeta {
                                gid,
                                bw: bb.width().max(1.0),
                                bh: bb.height().max(1.0),
                            },
                        );
                    }
                }
            }
        }
    }

    let hangul_adv =
        (composer.rules.hangul_advance_width as f64 + style.tracking).clamp(550.0, 1400.0) as u16;

    for &ch in chars {
        let cp = ch as u32;
        if cp == 0x20 || cp > 0xFFFF {
            continue;
        }
        let cp16 = cp as u16;
        if cmap_map.contains_key(&cp16) {
            continue;
        }

        let direct_override = format!("char:{ch}");
        let compiled = if build_mode == BuildMode::Composite
            && !contour_cache.contains_key(&direct_override)
            && decompose_syllable(ch).is_some()
            && style.slant_deg.abs() < 0.01
            && style.jitter < 0.01
        {
            let (l_idx, v_idx, t_idx) = decompose_syllable(ch).unwrap();
            let resolved = composer.resolve_syllable_keys(l_idx, v_idx, t_idx, records);
            let mut comps: Vec<CompositeComponent> = Vec::with_capacity(3);
            let mut min_x = i16::MAX;
            let mut min_y = i16::MAX;
            let mut max_x = i16::MIN;
            let mut max_y = i16::MIN;

            let x_offset = (hangul_adv as f64 - 1000.0) * 0.5;
            let mut push_comp = |key: &str,
                                 slot: crate::hangul::SlotBox,
                                 thin_v: bool,
                                 thin_h: bool| {
                if let Some(cm) = comp_gids.get(key) {
                    let scale_mult = style.jamo_scale.clamp(0.7, 1.25);
                    let mut sx = (slot.w * scale_mult) / cm.bw;
                    let mut sy = (slot.h * scale_mult) / cm.bh;
                    if thin_v || (cm.bw < cm.bh * 0.28) {
                        sx = sx.min(sy * 1.15);
                    }
                    if thin_h || (cm.bh < cm.bw * 0.28) {
                        sy = sy.min(sx * 1.15);
                    }
                    let ratio = sx / sy.max(1e-6);
                    if ratio > 1.75 {
                        sx = sy * 1.75;
                    } else if ratio < 0.55 {
                        sy = sx / 0.55;
                    }
                    let dx = (slot.x + slot.w * 0.5 + x_offset).round() as i16;
                    let dy = (ASCENDER as f64 - (slot.y + slot.h * 0.5)).round() as i16;
                    let half_w = (cm.bw * sx * 0.5).ceil() as i16;
                    let half_h = (cm.bh * sy * 0.5).ceil() as i16;
                    min_x = min_x.min(dx.saturating_sub(half_w));
                    max_x = max_x.max(dx.saturating_add(half_w));
                    min_y = min_y.min(dy.saturating_sub(half_h));
                    max_y = max_y.max(dy.saturating_add(half_h));

                    comps.push(CompositeComponent {
                        glyph_id: cm.gid,
                        dx,
                        dy,
                        xscale_f2dot14: f2dot14(sx),
                        yscale_f2dot14: f2dot14(sy),
                    });
                }
            };

            push_comp(&resolved.l_key, resolved.l_slot, false, false);
            push_comp(&resolved.v_key, resolved.v_slot, v_idx == 20, v_idx == 18);
            if let (Some(tk), Some(tslot)) = (&resolved.t_key, resolved.t_slot) {
                push_comp(tk, tslot, false, false);
            }

            if comps.is_empty() {
                let (contours, adv) =
                    composer.compose_char(ch, records, &contour_cache, style, &meta.style_dna);
                build_simple_glyph_from_canvas(&contours, adv)
            } else {
                let bbox = [min_x, min_y, max_x, max_y];
                CompiledGlyph {
                    geom: GlyphGeometry::Composite {
                        components: comps,
                        bbox,
                    },
                    advance_width: hangul_adv,
                    lsb: bbox[0],
                }
            }
        } else {
            let (contours, adv) =
                composer.compose_char(ch, records, &contour_cache, style, &meta.style_dna);
            let _ = fit_contours_to_slot; // keep import cleanly referenced
            build_simple_glyph_from_canvas(&contours, adv)
        };

        let gid = glyphs.len() as u16;
        glyphs.push(compiled);
        cmap_map.insert(cp16, gid);
    }

    assemble_sfnt(meta, &glyphs, &cmap_map, style.auto_kerning)
}

// ============================================================================
// Spec-Compliant SFNT / TrueType Binary Serializer
// ============================================================================

fn assemble_sfnt(
    meta: &ProjectMeta,
    glyphs: &[CompiledGlyph],
    cmap_map: &BTreeMap<u16, u16>,
    enable_kern: bool,
) -> Vec<u8> {
    let (glyf_bytes, loca_bytes, maxp_stats, font_bbox) = encode_glyf_and_loca(glyphs);
    let hmtx_bytes = encode_hmtx(glyphs);
    let max_adv = glyphs.iter().map(|g| g.advance_width).max().unwrap_or(1000);
    let min_lsb = glyphs.iter().map(|g| g.lsb).min().unwrap_or(0);
    let min_rsb = glyphs
        .iter()
        .map(|g| {
            let xmax = match &g.geom {
                GlyphGeometry::Empty => 0,
                GlyphGeometry::Simple { bbox, .. } | GlyphGeometry::Composite { bbox, .. } => {
                    bbox[2]
                }
            };
            (g.advance_width as i16).saturating_sub(xmax)
        })
        .min()
        .unwrap_or(0);
    let max_extent = glyphs
        .iter()
        .map(|g| match &g.geom {
            GlyphGeometry::Empty => 0,
            GlyphGeometry::Simple { bbox, .. } | GlyphGeometry::Composite { bbox, .. } => bbox[2],
        })
        .max()
        .unwrap_or(1000);

    let head_bytes = encode_head(font_bbox);
    let hhea_bytes = encode_hhea(
        glyphs.len() as u16,
        max_adv,
        min_lsb,
        min_rsb,
        max_extent,
    );
    let maxp_bytes = encode_maxp(glyphs.len() as u16, &maxp_stats);
    let os2_bytes = encode_os2(glyphs, cmap_map);
    let cmap_bytes = encode_cmap(cmap_map);
    let name_bytes = encode_name(meta);
    let post_bytes = encode_post();

    let mut tables: Vec<([u8; 4], Vec<u8>)> = vec![
        (*b"OS/2", os2_bytes),
        (*b"cmap", cmap_bytes),
        (*b"glyf", glyf_bytes),
        (*b"head", head_bytes),
        (*b"hhea", hhea_bytes),
        (*b"hmtx", hmtx_bytes),
        (*b"loca", loca_bytes),
        (*b"maxp", maxp_bytes),
        (*b"name", name_bytes),
        (*b"post", post_bytes),
    ];

    if enable_kern {
        if let Some(kern_bytes) = encode_kern(cmap_map) {
            tables.push((*b"kern", kern_bytes));
        }
    }

    // OpenType spec requires table records sorted ascending by 4-byte ASCII tag
    tables.sort_by_key(|(tag, _)| *tag);

    let num_tables = tables.len() as u16;
    let entry_selector = (num_tables as f64).log2().floor() as u16;
    let search_range = (1u16 << entry_selector) * 16;
    let range_shift = num_tables * 16 - search_range;

    let mut out = Vec::with_capacity(65536);
    // Offset Table (12 bytes)
    out.extend_from_slice(&0x0001_0000u32.to_be_bytes());
    out.extend_from_slice(&num_tables.to_be_bytes());
    out.extend_from_slice(&search_range.to_be_bytes());
    out.extend_from_slice(&entry_selector.to_be_bytes());
    out.extend_from_slice(&range_shift.to_be_bytes());

    let mut offset = 12u32 + (num_tables as u32) * 16;
    let mut head_offset = 0usize;

    // Table Directory
    for (tag, data) in &tables {
        if tag == b"head" {
            head_offset = offset as usize;
        }
        let checksum = calc_table_checksum(data);
        let len = data.len() as u32;
        out.extend_from_slice(tag);
        out.extend_from_slice(&checksum.to_be_bytes());
        out.extend_from_slice(&offset.to_be_bytes());
        out.extend_from_slice(&len.to_be_bytes());
        offset += (len + 3) & !3;
    }

    // Table Data (4-byte padded)
    for (_, data) in &tables {
        out.extend_from_slice(data);
        while out.len() % 4 != 0 {
            out.push(0);
        }
    }

    // Compute head.checkSumAdjustment = 0xB1B0AFBA - total_checksum
    let total_checksum = calc_table_checksum(&out);
    let adj = 0xB1B0_AFBAu32.wrapping_sub(total_checksum);
    out[head_offset + 8..head_offset + 12].copy_from_slice(&adj.to_be_bytes());

    out
}

pub fn calc_table_checksum(data: &[u8]) -> u32 {
    let mut sum = 0u32;
    let mut chunks = data.chunks_exact(4);
    for c in &mut chunks {
        sum = sum.wrapping_add(u32::from_be_bytes([c[0], c[1], c[2], c[3]]));
    }
    let rem = chunks.remainder();
    if !rem.is_empty() {
        let mut last = [0u8; 4];
        last[..rem.len()].copy_from_slice(rem);
        sum = sum.wrapping_add(u32::from_be_bytes(last));
    }
    sum
}

struct MaxpStats {
    max_points: u16,
    max_contours: u16,
    max_composite_points: u16,
    max_composite_contours: u16,
    max_component_elements: u16,
    max_component_depth: u16,
}

fn encode_glyf_and_loca(glyphs: &[CompiledGlyph]) -> (Vec<u8>, Vec<u8>, MaxpStats, [i16; 4]) {
    let mut glyf = Vec::with_capacity(glyphs.len() * 64);
    let mut loca = Vec::with_capacity((glyphs.len() + 1) * 4);

    let mut stats = MaxpStats {
        max_points: 0,
        max_contours: 0,
        max_composite_points: 0,
        max_composite_contours: 0,
        max_component_elements: 0,
        max_component_depth: 0,
    };
    let mut f_min_x = i16::MAX;
    let mut f_min_y = i16::MAX;
    let mut f_max_x = i16::MIN;
    let mut f_max_y = i16::MIN;

    // Pre-record simple glyph point/contour counts for accurate composite maxp calculation
    let simple_counts: Vec<(u16, u16)> = glyphs
        .iter()
        .map(|g| match &g.geom {
            GlyphGeometry::Simple { contours, .. } => {
                let pts: usize = contours.iter().map(Vec::len).sum();
                (pts as u16, contours.len() as u16)
            }
            _ => (0, 0),
        })
        .collect();

    for g in glyphs {
        loca.extend_from_slice(&(glyf.len() as u32).to_be_bytes());
        match &g.geom {
            GlyphGeometry::Empty => {}
            GlyphGeometry::Simple { contours, bbox } => {
                f_min_x = f_min_x.min(bbox[0]);
                f_min_y = f_min_y.min(bbox[1]);
                f_max_x = f_max_x.max(bbox[2]);
                f_max_y = f_max_y.max(bbox[3]);

                let n_contours = contours.len() as u16;
                let total_pts: usize = contours.iter().map(Vec::len).sum();
                stats.max_contours = stats.max_contours.max(n_contours);
                stats.max_points = stats.max_points.max(total_pts as u16);

                glyf.extend_from_slice(&(n_contours as i16).to_be_bytes());
                for &b in bbox {
                    glyf.extend_from_slice(&b.to_be_bytes());
                }

                // endPtsOfContours
                let mut idx = 0u16;
                for c in contours {
                    idx += c.len() as u16;
                    glyf.extend_from_slice(&(idx - 1).to_be_bytes());
                }
                // instructionLength = 0
                glyf.extend_from_slice(&0u16.to_be_bytes());

                // Build flags + compact delta X/Y arrays
                let mut flags = Vec::with_capacity(total_pts);
                let mut x_bytes = Vec::with_capacity(total_pts * 2);
                let mut y_bytes = Vec::with_capacity(total_pts * 2);
                let mut prev_x = 0i16;
                let mut prev_y = 0i16;

                for c in contours {
                    for &[x, y] in c {
                        let dx = (x as i32) - (prev_x as i32);
                        let dy = (y as i32) - (prev_y as i32);
                        prev_x = x;
                        prev_y = y;

                        let mut fl = 0x01u8; // ON_CURVE_POINT
                        if dx == 0 {
                            fl |= 0x10;
                        } else if (-255..=255).contains(&dx) {
                            fl |= 0x02;
                            if dx > 0 {
                                fl |= 0x10;
                            }
                            x_bytes.push(dx.unsigned_abs() as u8);
                        } else {
                            x_bytes.extend_from_slice(&(dx as i16).to_be_bytes());
                        }

                        if dy == 0 {
                            fl |= 0x20;
                        } else if (-255..=255).contains(&dy) {
                            fl |= 0x04;
                            if dy > 0 {
                                fl |= 0x20;
                            }
                            y_bytes.push(dy.unsigned_abs() as u8);
                        } else {
                            y_bytes.extend_from_slice(&(dy as i16).to_be_bytes());
                        }
                        flags.push(fl);
                    }
                }
                glyf.extend_from_slice(&flags);
                glyf.extend_from_slice(&x_bytes);
                glyf.extend_from_slice(&y_bytes);

                while glyf.len() % 4 != 0 {
                    glyf.push(0);
                }
            }
            GlyphGeometry::Composite { components, bbox } => {
                f_min_x = f_min_x.min(bbox[0]);
                f_min_y = f_min_y.min(bbox[1]);
                f_max_x = f_max_x.max(bbox[2]);
                f_max_y = f_max_y.max(bbox[3]);

                let mut c_pts = 0u16;
                let mut c_cnts = 0u16;
                for comp in components {
                    if let Some(&(p, c)) = simple_counts.get(comp.glyph_id as usize) {
                        c_pts = c_pts.saturating_add(p);
                        c_cnts = c_cnts.saturating_add(c);
                    }
                }
                stats.max_composite_points = stats.max_composite_points.max(c_pts);
                stats.max_composite_contours = stats.max_composite_contours.max(c_cnts);
                stats.max_component_elements =
                    stats.max_component_elements.max(components.len() as u16);
                stats.max_component_depth = stats.max_component_depth.max(1);

                glyf.extend_from_slice(&(-1i16).to_be_bytes());
                for &b in bbox {
                    glyf.extend_from_slice(&b.to_be_bytes());
                }

                for (i, comp) in components.iter().enumerate() {
                    let is_last = i + 1 == components.len();
                    let mut flags: u16 = 0x0001 | 0x0002 | 0x0004 | 0x0040;
                    if !is_last {
                        flags |= 0x0020; // MORE_COMPONENTS
                    }
                    glyf.extend_from_slice(&flags.to_be_bytes());
                    glyf.extend_from_slice(&comp.glyph_id.to_be_bytes());
                    glyf.extend_from_slice(&comp.dx.to_be_bytes());
                    glyf.extend_from_slice(&comp.dy.to_be_bytes());
                    glyf.extend_from_slice(&comp.xscale_f2dot14.to_be_bytes());
                    glyf.extend_from_slice(&comp.yscale_f2dot14.to_be_bytes());
                }
                while glyf.len() % 4 != 0 {
                    glyf.push(0);
                }
            }
        }
    }
    // Final sentinel loca offset
    loca.extend_from_slice(&(glyf.len() as u32).to_be_bytes());

    let font_bbox = if f_min_x == i16::MAX {
        [0, DESCENDER, 1000, ASCENDER]
    } else {
        [f_min_x, f_min_y, f_max_x, f_max_y]
    };
    (glyf, loca, stats, font_bbox)
}

fn encode_head(bbox: [i16; 4]) -> Vec<u8> {
    let mut b = Vec::with_capacity(54);
    b.extend_from_slice(&0x0001_0000u32.to_be_bytes()); // majorVersion=1, minorVersion=0
    b.extend_from_slice(&0x0001_0000u32.to_be_bytes()); // fontRevision 1.0
    b.extend_from_slice(&0u32.to_be_bytes()); // checkSumAdjustment placeholder
    b.extend_from_slice(&0x5F0F_3CF5u32.to_be_bytes()); // magicNumber
    b.extend_from_slice(&0x000Bu16.to_be_bytes()); // flags
    b.extend_from_slice(&UNITS_PER_EM.to_be_bytes()); // unitsPerEm
    // created / modified (seconds since 1904-01-01)
    let ts: i64 = 3_880_000_000;
    b.extend_from_slice(&ts.to_be_bytes());
    b.extend_from_slice(&ts.to_be_bytes());
    for v in bbox {
        b.extend_from_slice(&v.to_be_bytes());
    }
    b.extend_from_slice(&0u16.to_be_bytes()); // macStyle
    b.extend_from_slice(&8u16.to_be_bytes()); // lowestRecPPEM
    b.extend_from_slice(&2i16.to_be_bytes()); // fontDirectionHint
    b.extend_from_slice(&1i16.to_be_bytes()); // indexToLocFormat = 1 (32-bit long offsets)
    b.extend_from_slice(&0i16.to_be_bytes()); // glyphDataFormat
    b
}

fn encode_hhea(
    num_hmetrics: u16,
    advance_width_max: u16,
    min_lsb: i16,
    min_rsb: i16,
    x_max_extent: i16,
) -> Vec<u8> {
    let mut b = Vec::with_capacity(36);
    b.extend_from_slice(&0x0001_0000u32.to_be_bytes());
    b.extend_from_slice(&ASCENDER.to_be_bytes());
    b.extend_from_slice(&DESCENDER.to_be_bytes());
    b.extend_from_slice(&0i16.to_be_bytes()); // lineGap
    b.extend_from_slice(&advance_width_max.to_be_bytes());
    b.extend_from_slice(&min_lsb.to_be_bytes());
    b.extend_from_slice(&min_rsb.to_be_bytes());
    b.extend_from_slice(&x_max_extent.to_be_bytes());
    b.extend_from_slice(&1i16.to_be_bytes()); // caretSlopeRise
    b.extend_from_slice(&0i16.to_be_bytes()); // caretSlopeRun
    b.extend_from_slice(&0i16.to_be_bytes()); // caretOffset
    for _ in 0..4 {
        b.extend_from_slice(&0i16.to_be_bytes());
    }
    b.extend_from_slice(&0i16.to_be_bytes()); // metricDataFormat
    b.extend_from_slice(&num_hmetrics.to_be_bytes());
    b
}

fn encode_maxp(num_glyphs: u16, s: &MaxpStats) -> Vec<u8> {
    let mut b = Vec::with_capacity(32);
    b.extend_from_slice(&0x0001_0000u32.to_be_bytes());
    b.extend_from_slice(&num_glyphs.to_be_bytes());
    b.extend_from_slice(&s.max_points.to_be_bytes());
    b.extend_from_slice(&s.max_contours.to_be_bytes());
    b.extend_from_slice(&s.max_composite_points.to_be_bytes());
    b.extend_from_slice(&s.max_composite_contours.to_be_bytes());
    b.extend_from_slice(&2u16.to_be_bytes()); // maxZones
    b.extend_from_slice(&0u16.to_be_bytes()); // maxTwilightPoints
    b.extend_from_slice(&0u16.to_be_bytes()); // maxStorage
    b.extend_from_slice(&0u16.to_be_bytes()); // maxFunctionDefs
    b.extend_from_slice(&0u16.to_be_bytes()); // maxInstructionDefs
    b.extend_from_slice(&0u16.to_be_bytes()); // maxStackElements
    b.extend_from_slice(&0u16.to_be_bytes()); // maxSizeOfInstructions
    b.extend_from_slice(&s.max_component_elements.to_be_bytes());
    b.extend_from_slice(&s.max_component_depth.to_be_bytes());
    b
}

fn encode_hmtx(glyphs: &[CompiledGlyph]) -> Vec<u8> {
    let mut b = Vec::with_capacity(glyphs.len() * 4);
    for g in glyphs {
        b.extend_from_slice(&g.advance_width.to_be_bytes());
        b.extend_from_slice(&g.lsb.to_be_bytes());
    }
    b
}

fn encode_os2(glyphs: &[CompiledGlyph], cmap_map: &BTreeMap<u16, u16>) -> Vec<u8> {
    let avg_w = if glyphs.is_empty() {
        800i16
    } else {
        let sum: u64 = glyphs.iter().map(|g| g.advance_width as u64).sum();
        (sum / glyphs.len() as u64).clamp(200, 1200) as i16
    };
    let first_cp = cmap_map.keys().next().copied().unwrap_or(0x0020);
    let last_cp = cmap_map.keys().next_back().copied().unwrap_or(0x007E);

    // Unicode range bits: Basic Latin (0), Hangul Jamo (28), Hangul Compat (52->range2 bit 20), Hangul Syllables (56->range2 bit 24)
    let ur1: u32 = (1 << 0) | (1 << 28);
    let ur2: u32 = (1 << (52 - 32)) | (1 << (56 - 32));
    // CodePageRange1: Latin 1 (bit 0) + Korean Wansung (bit 19) for Windows & HWP compatibility!
    let cpr1: u32 = (1 << 0) | (1 << 19);

    let mut b = Vec::with_capacity(96);
    b.extend_from_slice(&4u16.to_be_bytes()); // version 4
    b.extend_from_slice(&avg_w.to_be_bytes()); // xAvgCharWidth
    b.extend_from_slice(&400u16.to_be_bytes()); // usWeightClass (Regular)
    b.extend_from_slice(&5u16.to_be_bytes()); // usWidthClass (Normal)
    b.extend_from_slice(&0u16.to_be_bytes()); // fsType (Installable embedding)
    b.extend_from_slice(&650i16.to_be_bytes()); // ySubscriptXSize
    b.extend_from_slice(&600i16.to_be_bytes()); // ySubscriptYSize
    b.extend_from_slice(&0i16.to_be_bytes()); // ySubscriptXOffset
    b.extend_from_slice(&75i16.to_be_bytes()); // ySubscriptYOffset
    b.extend_from_slice(&650i16.to_be_bytes()); // ySuperscriptXSize
    b.extend_from_slice(&600i16.to_be_bytes()); // ySuperscriptYSize
    b.extend_from_slice(&0i16.to_be_bytes()); // ySuperscriptXOffset
    b.extend_from_slice(&350i16.to_be_bytes()); // ySuperscriptYOffset
    b.extend_from_slice(&50i16.to_be_bytes()); // yStrikeoutSize
    b.extend_from_slice(&300i16.to_be_bytes()); // yStrikeoutPosition
    b.extend_from_slice(&0i16.to_be_bytes()); // sFamilyClass
    b.extend_from_slice(&[3u8, 0, 5, 2, 2, 2, 2, 2, 2, 4]); // PANOSE (Script / Handwriting)
    b.extend_from_slice(&ur1.to_be_bytes());
    b.extend_from_slice(&ur2.to_be_bytes());
    b.extend_from_slice(&0u32.to_be_bytes());
    b.extend_from_slice(&0u32.to_be_bytes());
    b.extend_from_slice(b"MOAT"); // achVendID
    b.extend_from_slice(&0x00C0u16.to_be_bytes()); // fsSelection (REGULAR | USE_TYPO_METRICS)
    b.extend_from_slice(&first_cp.to_be_bytes());
    b.extend_from_slice(&last_cp.to_be_bytes());
    b.extend_from_slice(&ASCENDER.to_be_bytes()); // sTypoAscender
    b.extend_from_slice(&DESCENDER.to_be_bytes()); // sTypoDescender
    b.extend_from_slice(&0i16.to_be_bytes()); // sTypoLineGap
    b.extend_from_slice(&950u16.to_be_bytes()); // usWinAscent
    b.extend_from_slice(&250u16.to_be_bytes()); // usWinDescent
    b.extend_from_slice(&cpr1.to_be_bytes()); // ulCodePageRange1 (Latin1 + Korean Wansung!)
    b.extend_from_slice(&0u32.to_be_bytes()); // ulCodePageRange2
    b.extend_from_slice(&500i16.to_be_bytes()); // sxHeight
    b.extend_from_slice(&700i16.to_be_bytes()); // sCapHeight
    b.extend_from_slice(&0u16.to_be_bytes()); // usDefaultChar
    b.extend_from_slice(&0x0020u16.to_be_bytes()); // usBreakChar
    b.extend_from_slice(&1u16.to_be_bytes()); // usMaxContext
    b
}

fn encode_cmap(cmap_map: &BTreeMap<u16, u16>) -> Vec<u8> {
    // Build Format 4 segments where codepoint and glyphId both advance by +1
    let mut segs: Vec<(u16, u16, i16)> = Vec::new();
    for (&cp, &gid) in cmap_map {
        if cp == 0xFFFF {
            continue;
        }
        let delta = (gid as i32 - cp as i32).rem_euclid(65536) as u16 as i16;
        if let Some(last) = segs.last_mut() {
            if last.1 + 1 == cp && last.2 == delta {
                last.1 = cp;
                continue;
            }
        }
        segs.push((cp, cp, delta));
    }
    // Mandatory sentinel segment
    segs.push((0xFFFF, 0xFFFF, 1));

    let seg_count = segs.len() as u16;
    let seg_count_x2 = seg_count * 2;
    let entry_selector = (seg_count as f64).log2().floor() as u16;
    let search_range = 2 * (1u16 << entry_selector);
    let range_shift = seg_count_x2 - search_range;

    let mut sub = Vec::with_capacity(16 + segs.len() * 8);
    let sub_len = (16 + segs.len() * 8) as u16;
    sub.extend_from_slice(&4u16.to_be_bytes()); // format 4
    sub.extend_from_slice(&sub_len.to_be_bytes());
    sub.extend_from_slice(&0u16.to_be_bytes()); // language
    sub.extend_from_slice(&seg_count_x2.to_be_bytes());
    sub.extend_from_slice(&search_range.to_be_bytes());
    sub.extend_from_slice(&entry_selector.to_be_bytes());
    sub.extend_from_slice(&range_shift.to_be_bytes());

    for &(_, end, _) in &segs {
        sub.extend_from_slice(&end.to_be_bytes());
    }
    sub.extend_from_slice(&0u16.to_be_bytes()); // reservedPad
    for &(start, _, _) in &segs {
        sub.extend_from_slice(&start.to_be_bytes());
    }
    for &(_, _, delta) in &segs {
        sub.extend_from_slice(&delta.to_be_bytes());
    }
    for _ in &segs {
        sub.extend_from_slice(&0u16.to_be_bytes()); // idRangeOffset = 0
    }

    // Header: 2 encoding records sharing the same Format 4 subtable:
    // (Platform 0, Encoding 3 - Unicode BMP) and (Platform 3, Encoding 1 - Windows Unicode BMP)
    let sub_offset = 4u32 + 2 * 8;
    let mut out = Vec::with_capacity(sub_offset as usize + sub.len());
    out.extend_from_slice(&0u16.to_be_bytes()); // version
    out.extend_from_slice(&2u16.to_be_bytes()); // numTables
    // Record 1: Unicode BMP
    out.extend_from_slice(&0u16.to_be_bytes());
    out.extend_from_slice(&3u16.to_be_bytes());
    out.extend_from_slice(&sub_offset.to_be_bytes());
    // Record 2: Windows Unicode BMP
    out.extend_from_slice(&3u16.to_be_bytes());
    out.extend_from_slice(&1u16.to_be_bytes());
    out.extend_from_slice(&sub_offset.to_be_bytes());
    out.extend_from_slice(&sub);
    out
}

fn encode_utf16be(s: &str) -> Vec<u8> {
    let mut out = Vec::with_capacity(s.len() * 2);
    for u in s.encode_utf16() {
        out.extend_from_slice(&u.to_be_bytes());
    }
    out
}

fn encode_name(meta: &ProjectMeta) -> Vec<u8> {
    let fam_en = if meta.family_name_en.trim().is_empty() {
        "MoaHandFont"
    } else {
        meta.family_name_en.trim()
    };
    let fam_ko = if meta.family_name_ko.trim().is_empty() {
        fam_en
    } else {
        meta.family_name_ko.trim()
    };
    let style = if meta.style_name.trim().is_empty() {
        "Regular"
    } else {
        meta.style_name.trim()
    };
    let author = if meta.author.trim().is_empty() {
        "MOA Type Studio"
    } else {
        meta.author.trim()
    };
    let version_str = format!("Version {}", meta.version.trim());
    let ps_name: String = format!("{fam_en}-{style}")
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    let full_en = format!("{fam_en} {style}");
    let full_ko = format!("{fam_ko} {style}");
    let copyright = format!("Copyright (c) 2026 {author}. Cast with MOA Type.");
    let license = if meta.license_text.trim().is_empty() {
        "SIL Open Font License 1.1"
    } else {
        meta.license_text.trim()
    };

    // Records: (platformID, encodingID, languageID, nameID, text)
    let mut entries: Vec<(u16, u16, u16, u16, String)> = vec![
        // Windows English (0x0409)
        (3, 1, 0x0409, 0, copyright.clone()),
        (3, 1, 0x0409, 1, fam_en.to_string()),
        (3, 1, 0x0409, 2, style.to_string()),
        (3, 1, 0x0409, 3, format!("MOAT:{ps_name}:{}", meta.version)),
        (3, 1, 0x0409, 4, full_en),
        (3, 1, 0x0409, 5, version_str.clone()),
        (3, 1, 0x0409, 6, ps_name.clone()),
        (3, 1, 0x0409, 9, author.to_string()),
        (3, 1, 0x0409, 13, license.to_string()),
        // Windows Korean (0x0412) for HWP & Korean Windows Font Lists
        (3, 1, 0x0412, 0, copyright),
        (3, 1, 0x0412, 1, fam_ko.to_string()),
        (3, 1, 0x0412, 2, style.to_string()),
        (3, 1, 0x0412, 3, format!("MOAT:{ps_name}:{}", meta.version)),
        (3, 1, 0x0412, 4, full_ko),
        (3, 1, 0x0412, 5, version_str),
        (3, 1, 0x0412, 6, ps_name),
        (3, 1, 0x0412, 9, author.to_string()),
        (3, 1, 0x0412, 13, license.to_string()),
    ];

    entries.sort_by_key(|(p, e, l, n, _)| (*p, *e, *l, *n));

    let count = entries.len() as u16;
    let string_offset = 6u16 + count * 12;
    let mut storage = Vec::new();
    let mut records = Vec::with_capacity(entries.len() * 12);

    for (p, e, l, n, txt) in entries {
        let encoded = encode_utf16be(&txt);
        let off = storage.len() as u16;
        let len = encoded.len() as u16;
        storage.extend_from_slice(&encoded);
        records.extend_from_slice(&p.to_be_bytes());
        records.extend_from_slice(&e.to_be_bytes());
        records.extend_from_slice(&l.to_be_bytes());
        records.extend_from_slice(&n.to_be_bytes());
        records.extend_from_slice(&len.to_be_bytes());
        records.extend_from_slice(&off.to_be_bytes());
    }

    let mut out = Vec::with_capacity(string_offset as usize + storage.len());
    out.extend_from_slice(&0u16.to_be_bytes()); // format 0
    out.extend_from_slice(&count.to_be_bytes());
    out.extend_from_slice(&string_offset.to_be_bytes());
    out.extend_from_slice(&records);
    out.extend_from_slice(&storage);
    out
}

fn encode_post() -> Vec<u8> {
    let mut b = Vec::with_capacity(32);
    b.extend_from_slice(&0x0003_0000u32.to_be_bytes()); // format 3.0 (no glyph names, compact)
    b.extend_from_slice(&0i32.to_be_bytes()); // italicAngle
    b.extend_from_slice(&(-100i16).to_be_bytes()); // underlinePosition
    b.extend_from_slice(&50i16.to_be_bytes()); // underlineThickness
    b.extend_from_slice(&0u32.to_be_bytes()); // isFixedPitch
    b.extend_from_slice(&0u32.to_be_bytes());
    b.extend_from_slice(&0u32.to_be_bytes());
    b.extend_from_slice(&0u32.to_be_bytes());
    b.extend_from_slice(&0u32.to_be_bytes());
    b
}

fn encode_kern(cmap_map: &BTreeMap<u16, u16>) -> Option<Vec<u8>> {
    let optical_pairs: &[(char, char, i16)] = &[
        ('A', 'V', -55), ('V', 'A', -55), ('A', 'W', -45), ('W', 'A', -45),
        ('A', 'Y', -55), ('Y', 'A', -55), ('T', 'o', -40), ('T', 'a', -40),
        ('T', 'e', -40), ('L', 'T', -45), ('L', 'V', -45), ('P', 'A', -40),
        ('F', 'a', -30), ('r', '.', -35), ('r', ',', -35), ('y', '.', -35),
    ];

    let mut pairs: Vec<(u16, u16, i16)> = Vec::new();
    for &(lch, rch, val) in optical_pairs {
        if let (Some(&lg), Some(&rg)) = (cmap_map.get(&(lch as u16)), cmap_map.get(&(rch as u16))) {
            pairs.push((lg, rg, val));
        }
    }
    if pairs.is_empty() {
        return None;
    }
    pairs.sort_by_key(|&(l, r, _)| ((l as u32) << 16) | (r as u32));
    pairs.dedup_by_key(|p| (p.0, p.1));

    let n_pairs = pairs.len() as u16;
    let entry_selector = (n_pairs as f64).log2().floor() as u16;
    let search_range = (1u16 << entry_selector) * 6;
    let range_shift = n_pairs * 6 - search_range;

    let sub_len = (14 + pairs.len() * 6) as u16;
    let mut b = Vec::with_capacity(4 + sub_len as usize);
    b.extend_from_slice(&0u16.to_be_bytes()); // version 0
    b.extend_from_slice(&1u16.to_be_bytes()); // nTables 1
    // Subtable header (6 bytes)
    b.extend_from_slice(&0u16.to_be_bytes()); // subtable version
    b.extend_from_slice(&sub_len.to_be_bytes());
    b.extend_from_slice(&0x0001u16.to_be_bytes()); // coverage: horizontal Format 0
    // Format 0 header (8 bytes)
    b.extend_from_slice(&n_pairs.to_be_bytes());
    b.extend_from_slice(&search_range.to_be_bytes());
    b.extend_from_slice(&entry_selector.to_be_bytes());
    b.extend_from_slice(&range_shift.to_be_bytes());
    for (l, r, v) in pairs {
        b.extend_from_slice(&l.to_be_bytes());
        b.extend_from_slice(&r.to_be_bytes());
        b.extend_from_slice(&v.to_be_bytes());
    }
    Some(b)
}
