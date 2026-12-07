use crate::composer::HangulComposer;
use crate::hangul::{decompose_syllable, SlotBox, CHOSEONG, JONGSEONG, JUNGSEONG};
use crate::models::{
    GlyphCategory, GlyphRecord, SentenceCoverageSummary, SentenceExtractResult, SentenceItemInput,
    StrokeData, StyleDNA,
};
use std::collections::{BTreeMap, BTreeSet};

fn stroke_center(s: &StrokeData) -> Option<(f64, f64, f64, f64, f64, f64)> {
    if s.points.is_empty() {
        return None;
    }
    let mut min_x = f64::INFINITY;
    let mut min_y = f64::INFINITY;
    let mut max_x = f64::NEG_INFINITY;
    let mut max_y = f64::NEG_INFINITY;
    for &[x, y, _] in &s.points {
        min_x = min_x.min(x);
        min_y = min_y.min(y);
        max_x = max_x.max(x);
        max_y = max_y.max(y);
    }
    Some((
        (min_x + max_x) * 0.5,
        (min_y + max_y) * 0.5,
        min_x,
        min_y,
        max_x,
        max_y,
    ))
}

fn slot_distance(cx: f64, cy: f64, slot: SlotBox) -> f64 {
    let scx = slot.x + slot.w * 0.5;
    let scy = slot.y + slot.h * 0.5;
    let dx = (cx - scx) / (slot.w * 0.5).max(1.0);
    let dy = (cy - scy) / (slot.h * 0.5).max(1.0);
    (dx * dx + dy * dy).sqrt()
}

fn normalize_strokes_to_box(strokes: &[StrokeData], pad: f64) -> Vec<StrokeData> {
    let mut min_x = f64::INFINITY;
    let mut min_y = f64::INFINITY;
    let mut max_x = f64::NEG_INFINITY;
    let mut max_y = f64::NEG_INFINITY;
    for s in strokes {
        for &[x, y, _] in &s.points {
            min_x = min_x.min(x);
            min_y = min_y.min(y);
            max_x = max_x.max(x);
            max_y = max_y.max(y);
        }
    }
    if !min_x.is_finite() {
        return strokes.to_vec();
    }
    let bw = (max_x - min_x).max(40.0);
    let bh = (max_y - min_y).max(40.0);
    let span = 1000.0 - pad * 2.0;
    let scale = (span / bw).min(span / bh);
    let cx = (min_x + max_x) * 0.5;
    let cy = (min_y + max_y) * 0.5;

    strokes
        .iter()
        .map(|s| {
            let pts = s
                .points
                .iter()
                .map(|&[x, y, p]| [500.0 + (x - cx) * scale, 500.0 + (y - cy) * scale, p])
                .collect();
            StrokeData {
                points: pts,
                contours: Vec::new(),
                size: (s.size * scale.clamp(0.8, 1.35)).clamp(24.0, 62.0),
                ..s.clone()
            }
        })
        .collect()
}

fn pair_strokes(left: &[StrokeData], right: &[StrokeData]) -> Vec<StrokeData> {
    let mut out = Vec::new();
    for s in left {
        let pts = s
            .points
            .iter()
            .map(|&[x, y, p]| [x * 0.46 + 45.0, y * 0.92 + 40.0, p])
            .collect();
        out.push(StrokeData {
            points: pts,
            contours: Vec::new(),
            size: (s.size * 0.88).clamp(24.0, 52.0),
            ..s.clone()
        });
    }
    for s in right {
        let pts = s
            .points
            .iter()
            .map(|&[x, y, p]| [x * 0.46 + 505.0, y * 0.92 + 40.0, p])
            .collect();
        out.push(StrokeData {
            points: pts,
            contours: Vec::new(),
            size: (s.size * 0.88).clamp(24.0, 52.0),
            ..s.clone()
        });
    }
    out
}

/// Analyze Golden 5-Line / sentence items:
/// 1. Split Hangul syllable strokes into L / V / T Jamo (both base & Pro contextual sets)
/// 2. Capture Latin / digits / punctuation & `calt` alternates
/// 3. Synthesize missing double consonants & compound vowels for full 67-Jamo coverage
/// 4. Measure Personal Style DNA (aspect ratio, fill scale, slant, average stroke size)
pub fn extract_sentence_jamo(items: &[SentenceItemInput]) -> SentenceExtractResult {
    let composer = HangulComposer::new();
    let mut direct_records: BTreeMap<String, GlyphRecord> = BTreeMap::new();
    let mut synthesized_records: BTreeMap<String, GlyphRecord> = BTreeMap::new();
    let mut override_records: BTreeMap<String, GlyphRecord> = BTreeMap::new();

    let mut pro_keys: BTreeSet<String> = BTreeSet::new();
    let mut latin_lower: BTreeSet<char> = BTreeSet::new();
    let mut latin_upper: BTreeSet<char> = BTreeSet::new();
    let mut digits: BTreeSet<char> = BTreeSet::new();
    let mut punct: BTreeSet<char> = BTreeSet::new();
    let mut alternates_captured = 0usize;

    // Style DNA accumulators
    let mut aspect_samples: Vec<f64> = Vec::new();
    let mut fill_samples: Vec<f64> = Vec::new();
    let mut stroke_sizes: Vec<f64> = Vec::new();
    let mut slant_samples: Vec<f64> = Vec::new();

    for item in items {
        if item.strokes.is_empty() {
            continue;
        }
        for s in &item.strokes {
            stroke_sizes.push(s.size);
            if s.points.len() >= 2 {
                let first = s.points[0];
                let last = *s.points.last().unwrap();
                let dx = last[0] - first[0];
                let dy = last[1] - first[1];
                if dy.abs() > 140.0 && dy.abs() > dx.abs() * 2.0 {
                    let deg = (dx / dy).atan().to_degrees();
                    if deg.abs() < 18.0 {
                        slant_samples.push(-deg);
                    }
                }
            }
        }

        // Measure syllable bbox for Style DNA
        let mut min_x = f64::INFINITY;
        let mut min_y = f64::INFINITY;
        let mut max_x = f64::NEG_INFINITY;
        let mut max_y = f64::NEG_INFINITY;
        for s in &item.strokes {
            for &[x, y, _] in &s.points {
                min_x = min_x.min(x);
                min_y = min_y.min(y);
                max_x = max_x.max(x);
                max_y = max_y.max(y);
            }
        }
        if min_x.is_finite() {
            let bw = (max_x - min_x).max(1.0);
            let bh = (max_y - min_y).max(1.0);
            if decompose_syllable(item.ch).is_some() {
                aspect_samples.push((bw / bh).clamp(0.75, 1.25));
                fill_samples.push(((bw.max(bh)) / 1000.0).clamp(0.55, 0.96));
            }
        }

        if let Some((l_idx, v_idx, t_idx)) = decompose_syllable(item.ch) {
            // Save syllable override directly
            let ov_key = format!("char:{}", item.ch);
            override_records.insert(
                ov_key.clone(),
                GlyphRecord {
                    key: ov_key,
                    label: item.ch.to_string(),
                    category: GlyphCategory::HangulOverride,
                    strokes: item.strokes.clone(),
                    alternates: Vec::new(),
                    scan_contours: Vec::new(),
                    source: "canvas".into(),
                    advance_width: None,
                    updated_at: String::new(),
                },
            );

            // Classify each stroke into L, V, or T via nearest 8-set slot center
            let spec = composer.slot_spec(v_idx, t_idx);
            let mut l_strokes = Vec::new();
            let mut v_strokes = Vec::new();
            let mut t_strokes = Vec::new();

            for (i, s) in item.strokes.iter().enumerate() {
                let explicit_role = item.roles.get(i).map(String::as_str);
                let role = match explicit_role {
                    Some("L") => "L",
                    Some("V") => "V",
                    Some("T") if t_idx > 0 => "T",
                    _ => {
                        if let Some((cx, cy, _, _, _, _)) = stroke_center(s) {
                            let dl = slot_distance(cx, cy, spec.l);
                            let dv = slot_distance(cx, cy, spec.v);
                            let dt = spec
                                .t
                                .map(|ts| slot_distance(cx, cy, ts))
                                .unwrap_or(f64::INFINITY);
                            if t_idx > 0 && dt < dl && dt < dv {
                                "T"
                            } else if dv < dl {
                                "V"
                            } else {
                                "L"
                            }
                        } else {
                            "L"
                        }
                    }
                };
                match role {
                    "V" => v_strokes.push(s.clone()),
                    "T" => t_strokes.push(s.clone()),
                    _ => l_strokes.push(s.clone()),
                }
            }

            if !l_strokes.is_empty() {
                let norm = normalize_strokes_to_box(&l_strokes, 160.0);
                let base_key = format!("jamo:L:{l_idx}:base");
                direct_records.entry(base_key.clone()).or_insert_with(|| GlyphRecord {
                    key: base_key,
                    label: CHOSEONG[l_idx].to_string(),
                    category: GlyphCategory::JamoL,
                    strokes: norm.clone(),
                    alternates: Vec::new(),
                    scan_contours: Vec::new(),
                    source: "canvas".into(),
                    advance_width: None,
                    updated_at: String::new(),
                });
                let pro_key = format!("jamo:L:{l_idx}:{}", spec.l_set);
                pro_keys.insert(pro_key.clone());
                direct_records.entry(pro_key.clone()).or_insert_with(|| GlyphRecord {
                    key: pro_key,
                    label: CHOSEONG[l_idx].to_string(),
                    category: GlyphCategory::JamoL,
                    strokes: norm,
                    alternates: Vec::new(),
                    scan_contours: Vec::new(),
                    source: "canvas".into(),
                    advance_width: None,
                    updated_at: String::new(),
                });
            }

            if !v_strokes.is_empty() {
                let norm = normalize_strokes_to_box(&v_strokes, 150.0);
                let base_key = format!("jamo:V:{v_idx}:base");
                direct_records.entry(base_key.clone()).or_insert_with(|| GlyphRecord {
                    key: base_key,
                    label: JUNGSEONG[v_idx].to_string(),
                    category: GlyphCategory::JamoV,
                    strokes: norm.clone(),
                    alternates: Vec::new(),
                    scan_contours: Vec::new(),
                    source: "canvas".into(),
                    advance_width: None,
                    updated_at: String::new(),
                });
                let pro_key = format!("jamo:V:{v_idx}:{}", spec.v_set_default);
                pro_keys.insert(pro_key.clone());
                direct_records.entry(pro_key.clone()).or_insert_with(|| GlyphRecord {
                    key: pro_key,
                    label: JUNGSEONG[v_idx].to_string(),
                    category: GlyphCategory::JamoV,
                    strokes: norm,
                    alternates: Vec::new(),
                    scan_contours: Vec::new(),
                    source: "canvas".into(),
                    advance_width: None,
                    updated_at: String::new(),
                });
            }

            if t_idx > 0 && !t_strokes.is_empty() {
                let norm = normalize_strokes_to_box(&t_strokes, 160.0);
                let base_key = format!("jamo:T:{t_idx}:base");
                direct_records.entry(base_key.clone()).or_insert_with(|| GlyphRecord {
                    key: base_key,
                    label: JONGSEONG[t_idx].to_string(),
                    category: GlyphCategory::JamoT,
                    strokes: norm.clone(),
                    alternates: Vec::new(),
                    scan_contours: Vec::new(),
                    source: "canvas".into(),
                    advance_width: None,
                    updated_at: String::new(),
                });
                if let Some(tset) = &spec.t_set {
                    let pro_key = format!("jamo:T:{t_idx}:{tset}");
                    pro_keys.insert(pro_key.clone());
                    direct_records.entry(pro_key.clone()).or_insert_with(|| GlyphRecord {
                        key: pro_key,
                        label: JONGSEONG[t_idx].to_string(),
                        category: GlyphCategory::JamoT,
                        strokes: norm,
                        alternates: Vec::new(),
                        scan_contours: Vec::new(),
                        source: "canvas".into(),
                        advance_width: None,
                        updated_at: String::new(),
                    });
                }
            }
        } else if !item.ch.is_whitespace() {
            // Latin / digits / punctuation
            if item.ch.is_ascii_lowercase() {
                latin_lower.insert(item.ch);
            } else if item.ch.is_ascii_uppercase() {
                latin_upper.insert(item.ch);
            } else if item.ch.is_ascii_digit() {
                digits.insert(item.ch);
            } else {
                punct.insert(item.ch);
            }
            let key = format!("char:{}", item.ch);
            let cat = if item.ch.is_ascii() {
                GlyphCategory::Ascii
            } else {
                GlyphCategory::Punct
            };
            if let Some(existing) = direct_records.get_mut(&key) {
                existing.alternates.push(item.strokes.clone());
                alternates_captured += 1;
            } else {
                direct_records.insert(
                    key.clone(),
                    GlyphRecord {
                        key,
                        label: item.ch.to_string(),
                        category: cat,
                        strokes: item.strokes.clone(),
                        alternates: Vec::new(),
                        scan_contours: Vec::new(),
                        source: "canvas".into(),
                        advance_width: None,
                        updated_at: String::new(),
                    },
                );
            }
        }
    }

    // Cross-share single consonants between L and T
    let mut consonant_pool: BTreeMap<char, Vec<StrokeData>> = BTreeMap::new();
    for (i, &ch) in CHOSEONG.iter().enumerate() {
        if let Some(r) = direct_records.get(&format!("jamo:L:{i}:base")) {
            consonant_pool.insert(ch, r.strokes.clone());
        }
    }
    for (i, &ch) in JONGSEONG.iter().enumerate().skip(1) {
        if let Some(r) = direct_records.get(&format!("jamo:T:{i}:base")) {
            consonant_pool.entry(ch).or_insert_with(|| r.strokes.clone());
        }
    }

    // Synthesize double consonants & cluster batchims
    let pairs: &[(char, char, char)] = &[
        ('ㄲ', 'ㄱ', 'ㄱ'), ('ㄸ', 'ㄷ', 'ㄷ'), ('ㅃ', 'ㅂ', 'ㅂ'), ('ㅆ', 'ㅅ', 'ㅅ'), ('ㅉ', 'ㅈ', 'ㅈ'),
        ('ㄳ', 'ㄱ', 'ㅅ'), ('ㄵ', 'ㄴ', 'ㅈ'), ('ㄶ', 'ㄴ', 'ㅎ'), ('ㄺ', 'ㄹ', 'ㄱ'), ('ㄻ', 'ㄹ', 'ㅁ'),
        ('ㄼ', 'ㄹ', 'ㅂ'), ('ㄽ', 'ㄹ', 'ㅅ'), ('ㄾ', 'ㄹ', 'ㅌ'), ('ㄿ', 'ㄹ', 'ㅍ'), ('ㅀ', 'ㄹ', 'ㅎ'),
        ('ㅄ', 'ㅂ', 'ㅅ'),
    ];
    for &(target, c1, c2) in pairs {
        if !consonant_pool.contains_key(&target) {
            if let (Some(s1), Some(s2)) = (consonant_pool.get(&c1), consonant_pool.get(&c2)) {
                consonant_pool.insert(target, pair_strokes(s1, s2));
            }
        }
    }

    // Fill missing L and T base records from consonant_pool
    for (i, &ch) in CHOSEONG.iter().enumerate() {
        let key = format!("jamo:L:{i}:base");
        if !direct_records.contains_key(&key) {
            if let Some(strokes) = consonant_pool.get(&ch) {
                synthesized_records.insert(
                    key.clone(),
                    GlyphRecord {
                        key,
                        label: ch.to_string(),
                        category: GlyphCategory::JamoL,
                        strokes: strokes.clone(),
                        alternates: Vec::new(),
                        scan_contours: Vec::new(),
                        source: "canvas".into(),
                        advance_width: None,
                        updated_at: String::new(),
                    },
                );
            }
        }
    }
    for (i, &ch) in JONGSEONG.iter().enumerate().skip(1) {
        let key = format!("jamo:T:{i}:base");
        if !direct_records.contains_key(&key) {
            if let Some(strokes) = consonant_pool.get(&ch) {
                synthesized_records.insert(
                    key.clone(),
                    GlyphRecord {
                        key,
                        label: ch.to_string(),
                        category: GlyphCategory::JamoT,
                        strokes: strokes.clone(),
                        alternates: Vec::new(),
                        scan_contours: Vec::new(),
                        source: "canvas".into(),
                        advance_width: None,
                        updated_at: String::new(),
                    },
                );
            }
        }
    }

    // Synthesize compound vowels from basic vowels (ㅏ, ㅓ, ㅗ, ㅜ, ㅡ, ㅣ)
    let mut vowel_pool: BTreeMap<char, Vec<StrokeData>> = BTreeMap::new();
    for (i, &ch) in JUNGSEONG.iter().enumerate() {
        if let Some(r) = direct_records.get(&format!("jamo:V:{i}:base")) {
            vowel_pool.insert(ch, r.strokes.clone());
        }
    }
    let vowel_pairs: &[(char, char, char)] = &[
        ('ㅐ', 'ㅏ', 'ㅣ'), ('ㅒ', 'ㅑ', 'ㅣ'), ('ㅔ', 'ㅓ', 'ㅣ'), ('ㅖ', 'ㅕ', 'ㅣ'),
        ('ㅘ', 'ㅗ', 'ㅏ'), ('ㅙ', 'ㅗ', 'ㅐ'), ('ㅚ', 'ㅗ', 'ㅣ'),
        ('ㅝ', 'ㅜ', 'ㅓ'), ('ㅞ', 'ㅜ', 'ㅔ'), ('ㅟ', 'ㅜ', 'ㅣ'), ('ㅢ', 'ㅡ', 'ㅣ'),
    ];
    for &(target, v1, v2) in vowel_pairs {
        if !vowel_pool.contains_key(&target) {
            if let (Some(s1), Some(s2)) = (vowel_pool.get(&v1), vowel_pool.get(&v2)) {
                vowel_pool.insert(target, pair_strokes(s1, s2));
            }
        }
    }
    for (i, &ch) in JUNGSEONG.iter().enumerate() {
        let key = format!("jamo:V:{i}:base");
        if !direct_records.contains_key(&key) {
            if let Some(strokes) = vowel_pool.get(&ch) {
                synthesized_records.insert(
                    key.clone(),
                    GlyphRecord {
                        key,
                        label: ch.to_string(),
                        category: GlyphCategory::JamoV,
                        strokes: strokes.clone(),
                        alternates: Vec::new(),
                        scan_contours: Vec::new(),
                        source: "canvas".into(),
                        advance_width: None,
                        updated_at: String::new(),
                    },
                );
            }
        }
    }

    // Coverage stats for 67 base Jamo
    let mut base_keys = Vec::with_capacity(67);
    for i in 0..CHOSEONG.len() {
        base_keys.push(format!("jamo:L:{i}:base"));
    }
    for i in 0..JUNGSEONG.len() {
        base_keys.push(format!("jamo:V:{i}:base"));
    }
    for i in 1..JONGSEONG.len() {
        base_keys.push(format!("jamo:T:{i}:base"));
    }

    let mut direct_base = 0usize;
    let mut synth_base = 0usize;
    let mut missing_base_keys = Vec::new();
    for k in &base_keys {
        if direct_records.contains_key(k) {
            direct_base += 1;
        } else if synthesized_records.contains_key(k) {
            synth_base += 1;
        } else {
            missing_base_keys.push(k.clone());
        }
    }

    let avg = |v: &[f64], def: f64| {
        if v.is_empty() {
            def
        } else {
            v.iter().sum::<f64>() / v.len() as f64
        }
    };

    let sample_count = items.iter().filter(|it| !it.strokes.is_empty()).count();
    let style_dna = StyleDNA {
        calibrated: sample_count >= 3,
        aspect_ratio: (avg(&aspect_samples, 0.96) * 100.0).round() / 100.0,
        fill_scale: (avg(&fill_samples, 0.84) * 100.0).round() / 100.0,
        detected_slant_deg: (avg(&slant_samples, 0.0) * 10.0).round() / 10.0,
        baseline_slope_deg: 0.0,
        avg_stroke_size: avg(&stroke_sizes, 40.0).round(),
        l_width_ratio: 0.48,
        t_height_ratio: 0.31,
        latin_cap_ratio: 0.72,
        latin_baseline_shift: 0.0,
        sample_count,
    };

    let covered_total = direct_base + synth_base;
    SentenceExtractResult {
        direct_records,
        synthesized_records,
        override_records,
        missing_base_keys: missing_base_keys.clone(),
        style_dna,
        coverage_summary: SentenceCoverageSummary {
            total_base_jamo: 67,
            direct_extracted: direct_base,
            pro_contextual_extracted: pro_keys.len(),
            auto_synthesized: synth_base,
            covered_total,
            missing_count: missing_base_keys.len(),
            ready_for_11172: missing_base_keys.is_empty(),
            latin_lower: latin_lower.len(),
            latin_upper: latin_upper.len(),
            digits: digits.len(),
            punct: punct.len(),
            alternates_captured,
        },
    }
}
