use crate::hangul::get_charset_characters;
use crate::models::{CharsetPreset, ValidationCheck, ValidationReport};
use crate::ttf::calc_table_checksum;
use std::collections::{BTreeMap, BTreeSet};

fn rd_u16(b: &[u8], off: usize) -> Option<u16> {
    Some(u16::from_be_bytes([*b.get(off)?, *b.get(off + 1)?]))
}

fn rd_u32(b: &[u8], off: usize) -> Option<u32> {
    Some(u32::from_be_bytes([
        *b.get(off)?,
        *b.get(off + 1)?,
        *b.get(off + 2)?,
        *b.get(off + 3)?,
    ]))
}

/// Real binary TrueType validator checking SFNT checksums, required tables,
/// Windows/HWP OS/2 Korean Wansung flag, EN/KO `name` records, `cmap` coverage, and `loca`/`glyf` integrity.
pub fn validate_ttf_bytes(data: &[u8], expected_preset: Option<CharsetPreset>) -> ValidationReport {
    let mut checks: Vec<ValidationCheck> = Vec::new();
    let mut table_slices: BTreeMap<[u8; 4], &[u8]> = BTreeMap::new();

    // 1. SFNT header & global checksum
    let sfnt_ok = if data.len() >= 12 {
        let sfnt = rd_u32(data, 0).unwrap_or(0);
        let num_tables = rd_u16(data, 4).unwrap_or(0) as usize;
        let mut dir_ok = sfnt == 0x0001_0000 && data.len() >= 12 + num_tables * 16;
        if dir_ok {
            for i in 0..num_tables {
                let base = 12 + i * 16;
                let tag = [data[base], data[base + 1], data[base + 2], data[base + 3]];
                let off = rd_u32(data, base + 8).unwrap_or(0) as usize;
                let len = rd_u32(data, base + 12).unwrap_or(0) as usize;
                if off + len <= data.len() {
                    table_slices.insert(tag, &data[off..off + len]);
                } else {
                    dir_ok = false;
                }
            }
        }
        let global_sum = calc_table_checksum(data);
        dir_ok && global_sum == 0xB1B0_AFBA
    } else {
        false
    };
    checks.push(ValidationCheck {
        name: "SFNT 헤더 & 전역 체크섬".into(),
        passed: sfnt_ok,
        detail: if sfnt_ok {
            format!("0x00010000 TrueType · 체크섬 0xB1B0AFBA 일치 ({} tables)", table_slices.len())
        } else {
            "SFNT 헤더 또는 head.checkSumAdjustment 불일치".into()
        },
    });

    // 2. Required 10 tables
    let required: &[[u8; 4]] = &[
        *b"head", *b"hhea", *b"maxp", *b"OS/2", *b"hmtx", *b"cmap", *b"loca", *b"glyf", *b"name",
        *b"post",
    ];
    let missing: Vec<String> = required
        .iter()
        .filter(|t| !table_slices.contains_key(*t))
        .map(|t| String::from_utf8_lossy(t).to_string())
        .collect();
    let req_ok = missing.is_empty();
    checks.push(ValidationCheck {
        name: "필수 OpenType 10종 테이블".into(),
        passed: req_ok,
        detail: if req_ok {
            "head · hhea · maxp · OS/2 · hmtx · cmap · loca · glyf · name · post 모두 포함".into()
        } else {
            format!("누락 테이블: {}", missing.join(", "))
        },
    });

    // 3. numGlyphs & .notdef / loca bounds
    let total_glyphs = table_slices
        .get(b"maxp")
        .and_then(|t| rd_u16(t, 4))
        .unwrap_or(0) as usize;
    let mut broken_glyphs = 0usize;
    if let (Some(loca), Some(glyf)) = (table_slices.get(b"loca"), table_slices.get(b"glyf")) {
        if loca.len() >= (total_glyphs + 1) * 4 {
            for i in 0..total_glyphs {
                let s = rd_u32(loca, i * 4).unwrap_or(0) as usize;
                let e = rd_u32(loca, (i + 1) * 4).unwrap_or(0) as usize;
                if e < s || e > glyf.len() {
                    broken_glyphs += 1;
                }
            }
        } else {
            broken_glyphs = total_glyphs.max(1);
        }
    } else {
        broken_glyphs = 1;
    }
    let glyf_ok = total_glyphs >= 2 && broken_glyphs == 0;
    checks.push(ValidationCheck {
        name: ".notdef 및 glyf/loca 윤곽선 무결성".into(),
        passed: glyf_ok,
        detail: format!("총 {total_glyphs} 글리프 · 손상 {broken_glyphs}건"),
    });

    // 4. OS/2 Korean Wansung flag (bit 19)
    let wansung_ok = table_slices
        .get(b"OS/2")
        .and_then(|t| rd_u32(t, 78))
        .map(|cpr1| (cpr1 & (1 << 19)) != 0)
        .unwrap_or(false);
    checks.push(ValidationCheck {
        name: "OS/2 Korean Wansung 코드페이지 (Windows · HWP)".into(),
        passed: wansung_ok,
        detail: if wansung_ok {
            "ulCodePageRange1 bit 19 (Korean Wansung) 활성화 확인".into()
        } else {
            "OS/2 Korean Wansung 코드페이지 플래그 미설정".into()
        },
    });

    // 5. Bilingual name table (EN 0x0409 + KO 0x0412)
    let (mut has_en, mut has_ko) = (false, false);
    if let Some(name_t) = table_slices.get(b"name") {
        let count = rd_u16(name_t, 2).unwrap_or(0) as usize;
        for i in 0..count {
            let base = 6 + i * 12;
            if base + 12 <= name_t.len() {
                let plat = rd_u16(name_t, base).unwrap_or(0);
                let lang = rd_u16(name_t, base + 4).unwrap_or(0);
                let nid = rd_u16(name_t, base + 6).unwrap_or(0);
                if plat == 3 && nid == 1 {
                    if lang == 0x0409 {
                        has_en = true;
                    }
                    if lang == 0x0412 {
                        has_ko = true;
                    }
                }
            }
        }
    }
    let name_ok = has_en && has_ko;
    checks.push(ValidationCheck {
        name: "한/영 name 테이블 (0x0409 + 0x0412 UTF-16BE)".into(),
        passed: name_ok,
        detail: format!(
            "영문(0x0409): {} · 한국어(0x0412): {}",
            if has_en { "OK" } else { "누락" },
            if has_ko { "OK" } else { "누락" }
        ),
    });

    // 6. cmap Format 4 codepoint coverage
    let mapped_cps = parse_cmap_format4_codepoints(table_slices.get(b"cmap").copied().unwrap_or(&[]));
    let expected_chars: Vec<char> = expected_preset
        .map(get_charset_characters)
        .unwrap_or_default();
    let expected_codepoints = expected_chars.len();
    let covered_codepoints = if expected_codepoints > 0 {
        expected_chars
            .iter()
            .filter(|&&c| mapped_cps.contains(&(c as u16)))
            .count()
    } else {
        mapped_cps.len()
    };
    let coverage_pct = if expected_codepoints > 0 {
        (covered_codepoints as f64 / expected_codepoints as f64) * 100.0
    } else if !mapped_cps.is_empty() {
        100.0
    } else {
        0.0
    };
    let cmap_ok = mapped_cps.contains(&0x0020) && coverage_pct >= 99.9;
    checks.push(ValidationCheck {
        name: "유니코드 cmap Format 4 매핑 커버리지".into(),
        passed: cmap_ok,
        detail: format!(
            "{covered_codepoints} / {} 코드포인트 ({coverage_pct:.1}%) + 공백(U+0020)",
            if expected_codepoints > 0 {
                expected_codepoints
            } else {
                mapped_cps.len()
            }
        ),
    });

    let passed_count = checks.iter().filter(|c| c.passed).count();
    let score = ((passed_count as f64 / checks.len() as f64) * 100.0).round() as u32;
    let passed = passed_count == checks.len();

    ValidationReport {
        passed,
        score,
        total_glyphs,
        expected_codepoints,
        covered_codepoints,
        coverage_pct: (coverage_pct * 10.0).round() / 10.0,
        broken_glyphs,
        checks,
    }
}

fn parse_cmap_format4_codepoints(cmap: &[u8]) -> BTreeSet<u16> {
    let mut cps = BTreeSet::new();
    let num_tables = rd_u16(cmap, 2).unwrap_or(0) as usize;
    let mut sub_off = None;
    for i in 0..num_tables {
        let base = 4 + i * 8;
        let plat = rd_u16(cmap, base).unwrap_or(0);
        let enc = rd_u16(cmap, base + 2).unwrap_or(0);
        if (plat == 3 && enc == 1) || (plat == 0 && enc == 3) {
            sub_off = rd_u32(cmap, base + 4).map(|v| v as usize);
            break;
        }
    }
    let Some(off) = sub_off else {
        return cps;
    };
    if rd_u16(cmap, off) != Some(4) {
        return cps;
    }
    let seg_count = (rd_u16(cmap, off + 6).unwrap_or(0) / 2) as usize;
    let end_base = off + 14;
    let start_base = end_base + seg_count * 2 + 2;
    for i in 0..seg_count {
        let end_c = rd_u16(cmap, end_base + i * 2).unwrap_or(0xFFFF);
        let start_c = rd_u16(cmap, start_base + i * 2).unwrap_or(0xFFFF);
        if start_c == 0xFFFF && end_c == 0xFFFF {
            break;
        }
        for c in start_c..=end_c {
            cps.insert(c);
        }
    }
    cps
}
