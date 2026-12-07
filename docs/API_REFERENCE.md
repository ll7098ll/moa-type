# `moa-engine` Rust API 레퍼런스

`crates/moa-engine`은 네이티브(CLI/테스트)와 WebAssembly(`wasm32-unknown-unknown`) 양쪽에서 동일하게 사용할 수 있는 순수 Rust 라이브러리 크레이트입니다.

---

## 1. 한글 유니코드 & 8벌식 카탈로그 (`hangul.rs`)

| 함수 | 시그니처 | 설명 |
| --- | --- | --- |
| `decompose_syllable` | `fn(ch: char) -> Option<(usize, usize, usize)>` | `U+AC00..=U+D7A3`을 `(L, V, T)` 인덱스로 분해 |
| `compose_syllable` | `fn(l: usize, v: usize, t: usize) -> Option<char>` | `(L, V, T)`를 현대 한글 음절로 조합 |
| `ksx1001_syllables` | `fn() -> Vec<char>` | KS X 1001 상용 완성형 2,350자 반환 |
| `ksx2780_syllables` | `fn() -> Vec<char>` | 확장 실용 완성형 2,780자 반환 |
| `all_11172_syllables` | `fn() -> Vec<char>` | 현대 한글 전체 11,172자 반환 |
| `get_charset_characters` | `fn(preset: CharsetPreset) -> Vec<char>` | 빌드 프리셋별 전체 대상 문자 목록 반환 |
| `quick_jamo_catalog` | `fn() -> Vec<CatalogItem>` | 기본 67자소(초성19 + 중성21 + 종성27) 카탈로그 |
| `pro_jamo_catalog` | `fn() -> Vec<CatalogItem>` | 문맥별 8벌식 344자소 카탈로그 |
| `ascii_catalog` | `fn() -> Vec<CatalogItem>` | 출력 가능 ASCII 94자 + 한국어 문장부호 14자 |
| `golden_5line_presets` | `fn() -> Vec<SentencePreset>` | 골든 5줄 풀세트 & 20자 1분 완성 프리셋 |

---

## 2. 필기 리본 & 문장 추출 (`freehand.rs`, `extractor.rs`)

### `stroke_to_contour`
```rust
pub fn stroke_to_contour(stroke: &StrokeData, weight_delta: f64) -> Contour
```
`[x, y, pressure]` 포인터 배열을 스트림라인 보정, 시작/끝 둥근 캡, 가변 필압 폭, Ramer-Douglas-Peucker 단순화를 거쳐 0..1000 Em-Square 폐곡선 폴리곤(`Vec<[f64; 2]>`)으로 변환합니다.

### `extract_sentence_jamo`
```rust
pub fn extract_sentence_jamo(items: &[SentenceItemInput]) -> SentenceExtractResult
```
작성된 문장 음절들의 획을 8벌식 슬롯 중심 거리 기준으로 초성(`L`)·중성(`V`)·종성(`T`)으로 분리하고, 쌍자음·겹받침·복합모음을 자동 파생 합성하며, `StyleDNA`(종횡비·여백 밀도·기울기·평균 획 크기)를 계측합니다.

---

## 3. TrueType 바이너리 컴파일 & 검증 (`ttf.rs`, `validator.rs`)

### `compile_preview_ttf`
```rust
pub fn compile_preview_ttf(
    meta: &ProjectMeta,
    records: &BTreeMap<String, GlyphRecord>,
    text: &str,
    style: &StyleSettings,
) -> Vec<u8>
```
`text`에 등장하는 고유 문자만 추출해 `<20ms` 안에 Subset TrueType(`.ttf`) 바이너리를 생성합니다. 브라우저 `FontFace::new_with_array_buffer_view`에 바로 로드할 수 있습니다.

### `compile_full_ttf`
```rust
pub fn compile_full_ttf(
    meta: &ProjectMeta,
    records: &BTreeMap<String, GlyphRecord>,
    charset: CharsetPreset,
    build_mode: BuildMode,
    style: &StyleSettings,
    duration_ms: u64,
) -> BuildOutput
```
지정한 문자셋(`Ascii`, `Ksx1001`, `Ksx2780`, `Full11172`)과 빌드 모드(`Flatten`, `Composite`)로 완전한 `.ttf` 바이너리를 생성하고 즉시 `validate_ttf_bytes`로 100점 검증을 수행해 `BuildOutput`을 반환합니다.

### `validate_ttf_bytes`
```rust
pub fn validate_ttf_bytes(data: &[u8], expected_preset: Option<CharsetPreset>) -> ValidationReport
```
생성된 `.ttf` 바이너리의 SFNT 헤더·전역 체크섬(`0xB1B0AFBA`), 필수 10종 테이블, `glyf`/`loca` 무결성, `OS/2` Korean Wansung bit 19, 한/영 `name` 테이블, `cmap` Format 4 커버리지를 검증합니다.

---

## 4. 브라우저 종이 스캐너 (`scanner.rs`)

```rust
pub fn scan_rgba_grid(
    rgba: &[u8],
    width: usize,
    height: usize,
    corners_norm: [[f64; 2]; 4],
    cols: usize,
    rows: usize,
    cell_keys: &[(String, String)],
    threshold_bias: i32,
) -> Vec<ScannedCellResult>
```
4개 정규화 모서리 좌표(좌상·우상·우하·좌하)로 3×3 Homography 원근 보정을 수행하고, 적색 가중 휘도 기반 그림자 제거 이진화 후 잉크가 감지된 셀의 픽셀 경계를 윤곽선 폴리곤(`Contour`)으로 벡터화합니다.
