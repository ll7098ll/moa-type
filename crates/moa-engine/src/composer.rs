use crate::geometry::{
    apply_style_transforms, contours_bbox, fit_contours_to_slot, glyph_record_to_contours,
};
use crate::hangul::{
    decompose_syllable, load_layout_rules, LayoutRules, SlotBox, SlotSpec, CHOSEONG, JONGSEONG,
    JUNGSEONG,
};
use crate::models::{Contour, GlyphRecord, StyleDNA, StyleSettings};
use std::collections::{BTreeMap, HashMap};

pub struct HangulComposer {
    pub rules: LayoutRules,
}

#[derive(Debug, Clone)]
pub struct ResolvedSyllableKeys {
    pub l_key: String,
    pub v_key: String,
    pub t_key: Option<String>,
    pub l_slot: SlotBox,
    pub v_slot: SlotBox,
    pub t_slot: Option<SlotBox>,
}

impl Default for HangulComposer {
    fn default() -> Self {
        Self::new()
    }
}

impl HangulComposer {
    pub fn new() -> Self {
        Self {
            rules: load_layout_rules(),
        }
    }

    pub fn classify_slot_name(&self, v_idx: usize, t_idx: usize) -> &'static str {
        let has_t = t_idx > 0;
        let vg = &self.rules.vowel_groups;
        if vg.vertical.contains(&v_idx) {
            if has_t { "vertical_with_t" } else { "vertical_no_t" }
        } else if vg.horizontal_top.contains(&v_idx) {
            if has_t { "horizontal_top_with_t" } else { "horizontal_top_no_t" }
        } else if vg.horizontal_bottom.contains(&v_idx) {
            if has_t { "horizontal_bottom_with_t" } else { "horizontal_bottom_no_t" }
        } else if vg.complex_o.contains(&v_idx) {
            if has_t { "complex_o_with_t" } else { "complex_o_no_t" }
        } else {
            if has_t { "complex_u_with_t" } else { "complex_u_no_t" }
        }
    }

    pub fn slot_spec(&self, v_idx: usize, t_idx: usize) -> &SlotSpec {
        let name = self.classify_slot_name(v_idx, t_idx);
        &self.rules.slots[name]
    }

    /// Resolve the best available Jamo keys (Pro 344 contextual set -> Quick 67 base fallback).
    pub fn resolve_syllable_keys(
        &self,
        l_idx: usize,
        v_idx: usize,
        t_idx: usize,
        available: &BTreeMap<String, GlyphRecord>,
    ) -> ResolvedSyllableKeys {
        let spec = self.slot_spec(v_idx, t_idx);
        let l_pro = format!("jamo:L:{l_idx}:{}", spec.l_set);
        let l_base = format!("jamo:L:{l_idx}:base");
        let l_key = if available.contains_key(&l_pro) { l_pro } else { l_base };

        let v_set = if t_idx == 0 {
            if self.rules.open_right_choseong.contains(&l_idx) {
                spec.v_set_open_right.as_deref().unwrap_or(&spec.v_set_default)
            } else {
                &spec.v_set_default
            }
        } else if self.rules.complex_jongseong.contains(&t_idx) {
            spec.v_set_complex_t.as_deref().unwrap_or(&spec.v_set_default)
        } else {
            &spec.v_set_default
        };
        let v_pro = format!("jamo:V:{v_idx}:{v_set}");
        let v_base = format!("jamo:V:{v_idx}:base");
        let v_key = if available.contains_key(&v_pro) { v_pro } else { v_base };

        let t_key = if t_idx > 0 {
            let t_set = spec.t_set.as_deref().unwrap_or("set0");
            let t_pro = format!("jamo:T:{t_idx}:{t_set}");
            let t_base = format!("jamo:T:{t_idx}:base");
            Some(if available.contains_key(&t_pro) { t_pro } else { t_base })
        } else {
            None
        };

        ResolvedSyllableKeys {
            l_key,
            v_key,
            t_key,
            l_slot: spec.l,
            v_slot: spec.v,
            t_slot: spec.t,
        }
    }

    /// Pre-convert all glyph records into contours once (huge speedup for 11,172 builds).
    pub fn precompute_contours(
        &self,
        records: &BTreeMap<String, GlyphRecord>,
        weight_delta: f64,
    ) -> HashMap<String, Vec<Contour>> {
        let mut cache = HashMap::with_capacity(records.len());
        for (k, rec) in records {
            let c = glyph_record_to_contours(rec, weight_delta);
            if !c.is_empty() {
                cache.insert(k.clone(), c);
            }
        }
        cache
    }

    /// Compose a character's final canvas contours and advance width.
    pub fn compose_char(
        &self,
        ch: char,
        records: &BTreeMap<String, GlyphRecord>,
        contour_cache: &HashMap<String, Vec<Contour>>,
        style: &StyleSettings,
        dna: &StyleDNA,
    ) -> (Vec<Contour>, u16) {
        let direct_key = format!("char:{ch}");
        if let Some(contours) = contour_cache.get(&direct_key) {
            let transformed = apply_style_transforms(contours.clone(), style, dna, ch as u32);
            let adv = compute_advance_width(
                ch,
                &transformed,
                records.get(&direct_key).and_then(|r| r.advance_width),
                self.rules.hangul_advance_width,
                style,
            );
            return (transformed, adv);
        }

        // Compatibility Jamo (ㄱ..ㅎ, ㅏ..ㅣ) -> map to base L/V key
        let cp = ch as u32;
        if (0x3131..=0x3163).contains(&cp) {
            if let Some(idx) = CHOSEONG.iter().position(|&c| c == ch) {
                if let Some(c) = contour_cache.get(&format!("jamo:L:{idx}:base")) {
                    let t = apply_style_transforms(c.clone(), style, dna, cp);
                    return (t, (self.rules.hangul_advance_width as f64 + style.tracking).clamp(300.0, 1400.0) as u16);
                }
            }
            if let Some(idx) = JUNGSEONG.iter().position(|&c| c == ch) {
                if let Some(c) = contour_cache.get(&format!("jamo:V:{idx}:base")) {
                    let t = apply_style_transforms(c.clone(), style, dna, cp);
                    return (t, (self.rules.hangul_advance_width as f64 + style.tracking).clamp(300.0, 1400.0) as u16);
                }
            }
            if let Some(idx) = JONGSEONG.iter().position(|&c| c == ch) {
                if idx > 0 {
                    if let Some(c) = contour_cache.get(&format!("jamo:T:{idx}:base")) {
                        let t = apply_style_transforms(c.clone(), style, dna, cp);
                        return (t, (self.rules.hangul_advance_width as f64 + style.tracking).clamp(300.0, 1400.0) as u16);
                    }
                }
            }
        }

        // Hangul syllable U+AC00..U+D7A3 via 8-set composer
        if let Some((l_idx, v_idx, t_idx)) = decompose_syllable(ch) {
            let resolved = self.resolve_syllable_keys(l_idx, v_idx, t_idx, records);
            let mut combined = Vec::new();

            if let Some(lc) = contour_cache.get(&resolved.l_key) {
                combined.extend(fit_contours_to_slot(
                    lc,
                    resolved.l_slot,
                    style.jamo_scale,
                    false,
                    false,
                ));
            }

            if let Some(vc) = contour_cache.get(&resolved.v_key) {
                let is_thin_v = v_idx == 20; // ㅣ
                let is_thin_h = v_idx == 18; // ㅡ
                combined.extend(fit_contours_to_slot(
                    vc,
                    resolved.v_slot,
                    style.jamo_scale,
                    is_thin_v,
                    is_thin_h,
                ));
            }

            if let (Some(tk), Some(tslot)) = (&resolved.t_key, resolved.t_slot) {
                if let Some(tc) = contour_cache.get(tk) {
                    combined.extend(fit_contours_to_slot(
                        tc,
                        tslot,
                        style.jamo_scale,
                        false,
                        false,
                    ));
                }
            }

            let transformed = apply_style_transforms(combined, style, dna, cp);
            let adv = compute_advance_width(
                ch,
                &transformed,
                None,
                self.rules.hangul_advance_width,
                style,
            );
            return (transformed, adv);
        }

        (Vec::new(), 560)
    }
}

fn compute_advance_width(
    ch: char,
    contours: &[Contour],
    explicit: Option<u16>,
    default_hangul_adv: u16,
    style: &StyleSettings,
) -> u16 {
    if let Some(aw) = explicit {
        return ((aw as f64) + style.tracking).clamp(200.0, 1500.0) as u16;
    }
    let is_hangul = decompose_syllable(ch).is_some();
    if is_hangul {
        let base = if style.proportional_hangul {
            if let Some(bb) = contours_bbox(contours) {
                (bb.width() + 140.0).clamp(720.0, 1020.0)
            } else {
                default_hangul_adv as f64
            }
        } else {
            default_hangul_adv as f64
        };
        (base + style.tracking).clamp(500.0, 1400.0) as u16
    } else if let Some(bb) = contours_bbox(contours) {
        let side_bearing = if ch.is_ascii_punctuation() { 110.0 } else { 130.0 };
        (bb.width() + side_bearing + style.tracking).clamp(240.0, 1150.0) as u16
    } else {
        (540.0 + style.tracking).clamp(240.0, 1150.0) as u16
    }
}
