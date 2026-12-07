use crate::models::{CatalogItem, CharsetPreset, GlyphCategory, SentenceLine, SentencePreset};
use serde::Deserialize;
use std::collections::{BTreeSet, HashMap};

pub const HANGUL_BASE: u32 = 0xAC00;
pub const HANGUL_END: u32 = 0xD7A3;
pub const NUM_L: usize = 19;
pub const NUM_V: usize = 21;
pub const NUM_T: usize = 28;

pub const CHOSEONG: [char; 19] = [
    'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ',
    'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];

pub const JUNGSEONG: [char; 21] = [
    'ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ',
    'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ',
];

/// Index 0 is no final consonant ('\0').
pub const JONGSEONG: [char; 28] = [
    '\0', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ',
    'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];

pub const KOREAN_PUNCTUATION: [char; 14] = [
    '·', '…', '‘', '’', '“', '”', '「', '」', '『', '』', '₩', '♡', '★', '☆',
];

pub const REPRESENTATIVE_30: &str = "가각강고곰공과광구국궈권궭그글기길뙇맑넓닭삶읊짢찮훓힣꿈빵쮜";

const KSX1001_RAW: &str = include_str!("../data/ksx1001.txt");
const LAYOUT_RULES_RAW: &str = include_str!("../data/layout_rules.json");

#[derive(Debug, Clone, Copy, Deserialize)]
pub struct SlotBox {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SlotSpec {
    #[serde(rename = "L_set")]
    pub l_set: String,
    #[serde(rename = "V_set_default")]
    pub v_set_default: String,
    #[serde(rename = "V_set_open_right")]
    pub v_set_open_right: Option<String>,
    #[serde(rename = "V_set_complex_t")]
    pub v_set_complex_t: Option<String>,
    #[serde(rename = "T_set")]
    pub t_set: Option<String>,
    #[serde(rename = "L")]
    pub l: SlotBox,
    #[serde(rename = "V")]
    pub v: SlotBox,
    #[serde(rename = "T")]
    pub t: Option<SlotBox>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct VowelGroups {
    pub vertical: Vec<usize>,
    pub horizontal_top: Vec<usize>,
    pub horizontal_bottom: Vec<usize>,
    pub complex_o: Vec<usize>,
    pub complex_u: Vec<usize>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LayoutRules {
    pub units_per_em: u16,
    pub ascender: i16,
    pub descender: i16,
    pub hangul_advance_width: u16,
    pub vowel_groups: VowelGroups,
    pub open_right_choseong: Vec<usize>,
    pub complex_jongseong: Vec<usize>,
    pub slots: HashMap<String, SlotSpec>,
}

pub fn load_layout_rules() -> LayoutRules {
    serde_json::from_str(LAYOUT_RULES_RAW).expect("embedded layout_rules.json must be valid")
}

#[inline]
pub fn decompose_syllable(ch: char) -> Option<(usize, usize, usize)> {
    let code = ch as u32;
    if !(HANGUL_BASE..=HANGUL_END).contains(&code) {
        return None;
    }
    let offset = (code - HANGUL_BASE) as usize;
    let l = offset / (NUM_V * NUM_T);
    let v = (offset % (NUM_V * NUM_T)) / NUM_T;
    let t = offset % NUM_T;
    Some((l, v, t))
}

#[inline]
pub fn compose_syllable(l: usize, v: usize, t: usize) -> Option<char> {
    if l >= NUM_L || v >= NUM_V || t >= NUM_T {
        return None;
    }
    char::from_u32(HANGUL_BASE + ((l * NUM_V + v) * NUM_T + t) as u32)
}

pub fn ascii_printable() -> Vec<char> {
    (0x21u32..0x7Fu32).filter_map(char::from_u32).collect()
}

pub fn ksx1001_syllables() -> Vec<char> {
    KSX1001_RAW
        .chars()
        .filter(|&c| {
            let cp = c as u32;
            (HANGUL_BASE..=HANGUL_END).contains(&cp)
        })
        .collect()
}

pub fn ksx2780_syllables() -> Vec<char> {
    let mut base = ksx1001_syllables();
    let mut seen: BTreeSet<char> = base.iter().copied().collect();

    let priority_extras = "뷁뙇궭옜퐐츳쥼믓쀍쒀썅쮜훓삔삠삣삧삨삫샙샜샠샣샦샧샪샫샮샯\
섡섢섥섦섧섨섩섪섫섮섲섳섴섵섷셑셒셓셕셖셗셙셚셛셝셞셟셠셡셢셣\
똠똔똗똘똡똣똧똪똫뚀뚁뚄뚇뚈뚐뚑뚓뚕뚗뚙뚛뚡뚢뚥뚨뚩뚱뚲뚵뚸\
빱빲빶빷빹빺빾빿뺃뺄뺆뺇뺉뺊뺎뺏뺒뺓뺕뺖뺙뺚뺜뺝뺟뺠뺣뺤뺦뺧\
짢짣짦짨짩짫짮짯짲짳짴짵짶짷쨀쨁쨂쨃쨄쨅쨆쨇쨉쨊쨌쨍쨎쨏쨐쨑\
쩖쩗쩘쩙쩚쩛쩜쩝쩞쩟쩠쩡쩢쩣쩤쩥쩦쩧쩩쩪쩫쩬쩭쩮쩯쩰쩱쩲쩳쩴\
큵큶큷큸큹큺큻큾큿킀킂킃킄킅킆킇킈킉킊킋킌킍킎킏킐킑킒킓킔킕";

    for ch in priority_extras.chars() {
        if base.len() >= 2780 {
            break;
        }
        if decompose_syllable(ch).is_some() && seen.insert(ch) {
            base.push(ch);
        }
    }

    let common_v = [0, 4, 8, 13, 18, 20, 1, 5, 9, 14];
    let common_t = [0, 1, 4, 8, 16, 17, 19, 21];
    'outer: for l in 0..NUM_L {
        for &v in &common_v {
            for &t in &common_t {
                if let Some(ch) = compose_syllable(l, v, t) {
                    if seen.insert(ch) {
                        base.push(ch);
                        if base.len() == 2780 {
                            break 'outer;
                        }
                    }
                }
            }
        }
    }

    if base.len() < 2780 {
        for cp in HANGUL_BASE..=HANGUL_END {
            if let Some(ch) = char::from_u32(cp) {
                if seen.insert(ch) {
                    base.push(ch);
                    if base.len() == 2780 {
                        break;
                    }
                }
            }
        }
    }

    base.sort_unstable();
    base
}

pub fn all_11172_syllables() -> Vec<char> {
    (HANGUL_BASE..=HANGUL_END)
        .filter_map(char::from_u32)
        .collect()
}

pub fn get_charset_characters(preset: CharsetPreset) -> Vec<char> {
    let mut chars = ascii_printable();
    if preset == CharsetPreset::Ascii {
        return chars;
    }

    chars.extend(KOREAN_PUNCTUATION);
    chars.extend((0x3131u32..0x3164u32).filter_map(char::from_u32));

    match preset {
        CharsetPreset::Ascii => {}
        CharsetPreset::Ksx1001 => chars.extend(ksx1001_syllables()),
        CharsetPreset::Ksx2780 => chars.extend(ksx2780_syllables()),
        CharsetPreset::Full11172 => chars.extend(all_11172_syllables()),
    }

    // Deduplicate preserving order
    let mut seen = BTreeSet::new();
    chars.retain(|c| seen.insert(*c));
    chars
}

pub fn quick_jamo_catalog() -> Vec<CatalogItem> {
    let mut items = Vec::with_capacity(67);
    for (i, &ch) in CHOSEONG.iter().enumerate() {
        items.push(CatalogItem {
            key: format!("jamo:L:{i}:base"),
            label: ch.to_string(),
            category: GlyphCategory::JamoL,
            index: Some(i),
            variant: Some("base".into()),
            hint: format!("초성 '{ch}' 기본형 (예: {}아)", compose_syllable(i, 0, 0).unwrap_or('가')),
        });
    }
    for (i, &ch) in JUNGSEONG.iter().enumerate() {
        items.push(CatalogItem {
            key: format!("jamo:V:{i}:base"),
            label: ch.to_string(),
            category: GlyphCategory::JamoV,
            index: Some(i),
            variant: Some("base".into()),
            hint: format!("중성 '{ch}' 기본형 (예: {})", compose_syllable(11, i, 0).unwrap_or('아')),
        });
    }
    for (i, &ch) in JONGSEONG.iter().enumerate().skip(1) {
        items.push(CatalogItem {
            key: format!("jamo:T:{i}:base"),
            label: ch.to_string(),
            category: GlyphCategory::JamoT,
            index: Some(i),
            variant: Some("base".into()),
            hint: format!("종성(받침) '{ch}' 기본형 (예: {})", compose_syllable(11, 0, i).unwrap_or('악')),
        });
    }
    items
}

pub fn pro_jamo_catalog() -> Vec<CatalogItem> {
    let mut items = Vec::with_capacity(344);
    let l_hints = [
        "세로모음 무받침 (가)",
        "가로모음 ㅗ/ㅛ/ㅡ 무받침 (고)",
        "가로모음 ㅜ/ㅠ 무받침 (구)",
        "복합모음 ㅘ/ㅙ/ㅚ 무받침 (과)",
        "복합모음 ㅝ/ㅞ/ㅟ/ㅢ 무받침 (궈)",
        "세로모음 받침 (각)",
        "가로모음 받침 (곡/국)",
        "복합모음 받침 (광/권)",
    ];
    for (s, hint) in l_hints.iter().enumerate() {
        for (i, &ch) in CHOSEONG.iter().enumerate() {
            items.push(CatalogItem {
                key: format!("jamo:L:{i}:set{s}"),
                label: ch.to_string(),
                category: GlyphCategory::JamoL,
                index: Some(i),
                variant: Some(format!("set{s}")),
                hint: format!("초성 {s}벌 · {hint}"),
            });
        }
    }
    let v_hints = [
        "무받침 기본",
        "무받침 ㄱ/ㅋ 계열",
        "받침 기본",
        "받침 겹받침 계열",
    ];
    for (s, hint) in v_hints.iter().enumerate() {
        for (i, &ch) in JUNGSEONG.iter().enumerate() {
            items.push(CatalogItem {
                key: format!("jamo:V:{i}:set{s}"),
                label: ch.to_string(),
                category: GlyphCategory::JamoV,
                index: Some(i),
                variant: Some(format!("set{s}")),
                hint: format!("중성 {s}벌 · {hint}"),
            });
        }
    }
    let t_hints = [
        "세로모음 아래 받침",
        "ㅗ/ㅛ/ㅡ 아래 받침",
        "ㅜ/ㅠ 아래 받침",
        "복합모음 아래 받침",
    ];
    for (s, hint) in t_hints.iter().enumerate() {
        for (i, &ch) in JONGSEONG.iter().enumerate().skip(1) {
            items.push(CatalogItem {
                key: format!("jamo:T:{i}:set{s}"),
                label: ch.to_string(),
                category: GlyphCategory::JamoT,
                index: Some(i),
                variant: Some(format!("set{s}")),
                hint: format!("종성 {s}벌 · {hint}"),
            });
        }
    }
    items
}

pub fn ascii_catalog() -> Vec<CatalogItem> {
    let mut items = Vec::with_capacity(108);
    for ch in ascii_printable() {
        items.push(CatalogItem {
            key: format!("char:{ch}"),
            label: ch.to_string(),
            category: GlyphCategory::Ascii,
            index: None,
            variant: None,
            hint: format!("ASCII U+{:04X}", ch as u32),
        });
    }
    for ch in KOREAN_PUNCTUATION {
        items.push(CatalogItem {
            key: format!("char:{ch}"),
            label: ch.to_string(),
            category: GlyphCategory::Punct,
            index: None,
            variant: None,
            hint: format!("한국어 문장부호 U+{:04X}", ch as u32),
        });
    }
    items
}

pub fn golden_5line_presets() -> Vec<SentencePreset> {
    let lines = vec![
        SentenceLine {
            id: "ko_core".into(),
            step: 1,
            title: "1줄 · 한글 핵심 20자 (14자음 + 10모음 전체)".into(),
            text: "다람쥐 헌 쳇바퀴에 타고파 푸른 별빛 유자향 요정".into(),
            script: "hangul".into(),
            tip: "평소 쓰던 자연스러운 속도와 크기로 써 주세요.".into(),
        },
        SentenceLine {
            id: "ko_context".into(),
            step: 2,
            title: "2줄 · 한글 문맥 다중벌 16자 (받침·쌍자음·복합모음)".into(),
            text: "꿈꾸는 맑은 강물 위로 뾰족한 궭뙇 찰칵".into(),
            script: "hangul".into(),
            tip: "같은 자음이라도 받침·모음에 따라 달라지는 8벌식 변형을 추출합니다.".into(),
        },
        SentenceLine {
            id: "en_lower".into(),
            step: 3,
            title: "3줄 · 영문 소문자 팬그램 (a~z 26자 전부)".into(),
            text: "The quick brown fox jumps over the lazy dog".into(),
            script: "latin_lower".into(),
            tip: "반복되는 e, o, r 등은 문맥 변형 샘플로 자동 저장됩니다.".into(),
        },
        SentenceLine {
            id: "en_upper".into(),
            step: 4,
            title: "4줄 · 영문 대문자 팬그램 (A~Z 26자 전부)".into(),
            text: "PACK MY BOX WITH FIVE DOZEN LIQUOR JUGS".into(),
            script: "latin_upper".into(),
            tip: "한글 높이에 맞춰 광학 기준선이 자동 정렬됩니다.".into(),
        },
        SentenceLine {
            id: "digits_punct".into(),
            step: 5,
            title: "5줄 · 숫자 & 자주 쓰는 기호 (22자)".into(),
            text: "0123456789 !?.,-+~()@/:".into(),
            script: "digits_punct".into(),
            tip: "숫자·기호까지 본인 손글씨로 통일합니다.".into(),
        },
    ];

    vec![
        SentencePreset {
            id: "golden_5line".into(),
            title: "골든 5줄 풀세트 (한글 2줄 + 영문 대·소 + 숫자·기호)".into(),
            description: "3~5분 투자로 한글 11,172자 + 영문 52자 + 숫자·기호 + Style DNA까지 브라우저 안에서 바로 완성합니다.".into(),
            lines: lines.clone(),
        },
        SentencePreset {
            id: "perfect_20".into(),
            title: "한글 초간단 1문장 (20자 · 1분 완성)".into(),
            description: "한글 20글자만으로 14자음 + 10모음을 추출해 11,172자를 즉시 완성합니다.".into(),
            lines: vec![lines[0].clone()],
        },
    ]
}
