# 테스트 및 품질 보증 (Testing & Quality Verification)

MOA Type (모아) v3.0은 **Rust 단위·통합 테스트(`cargo test`)**, **100점 바이너리 Font Validator**, 그리고 **`fontTools` + FreeType 실물 렌더링 교차검증**으로 폰트 품질과 바이너리 표준 준수를 보증합니다.

---

## 1. `moa-engine` 자동화 테스트 (`cargo test`)

```bash
cargo test -p moa-engine -- --nocapture
```

| 테스트 케이스 | 검증 내용 |
| --- | --- |
| `test_hangul_charset_counts_and_11172_roundtrip` | Quick 67, Pro 344, ASCII 108, KS X 1001 2,350, KS X 2780 2,780, 전체 11,172자 정확한 수량 및 전 음절 분해↔조합 무손실 검증 |
| `test_preview_ttf_latency_and_validation` | Subset TrueType 실시간 시편 생성 속도(`<200ms`, Release `<15ms`) 및 100점 바이너리 검증 통과 |
| `test_ksx1001_flatten_and_full_11172_composite_builds` | KS X 1001 Flatten(2,511 글리프) & 현대 한글 전체 11,172자 Composite(11,400 글리프, ~644KB) 빌드 속도·용량·100점 검증 |
| `test_sentence_extractor_splits_jamo_and_calibrates_style_dna` | 골든 5줄 문장에서 초·중·종성 분리, 파생 합성, 영문/숫자 추출, `StyleDNA` 계측 검증 |
| `test_scanner_homography_and_contour_tracing` | 합성 RGBA 격자 이미지의 3×3 Homography 원근 보정, 잉크 셀 검출, 빈 칸 스킵, 윤곽선 벡터화 검증 |

---

## 2. 외부 표준 도구 교차검증 (`fontTools` + FreeType)

`cargo run --release -p moa-engine --example emit_samples`로 출력한 실물 `.ttf` 바이너리를 업계 표준 도구로 교차검증한 결과입니다.

| 출력 파일 | 크기 | 총 글리프 | `cmap` 매핑 | `fontTools` 라운드트립 | `OS/2` Wansung (bit 19) | 한/영 `name` (`0x0409`/`0x0412`) | FreeType 한글 렌더링 |
| --- | ---: | ---: | ---: | :---: | :---: | :---: | :---: |
| `rust_ksx1001_flatten.ttf` | 931 KB | 2,511 | 2,510 | **PASS** | **PASS** | **PASS** | **PASS** (6,310 ink px) |
| `rust_full11172_composite.ttf` | 644 KB | 11,400 | 11,332 | **PASS** | **PASS** | **PASS** | **PASS** (6,317 ink px) |

---

## 3. 내장 100점 바이너리 Font Validator (`validator.rs`)

빌드 직후 브라우저 안에서 아래 6개 항목을 바이너리 수준으로 재검사합니다.

1. **SFNT 헤더 & 전역 체크섬**: `0x00010000` 매직, 테이블 오프셋 범위, `0xB1B0AFBA` 전역 체크섬 일치
2. **필수 OpenType 10종 테이블**: `head`, `hhea`, `maxp`, `OS/2`, `hmtx`, `cmap`, `loca`, `glyf`, `name`, `post`
3. **`.notdef` & `glyf`/`loca` 무결성**: 단조 증가 32-bit `loca` 오프셋 및 손상 글리프 0건
4. **`OS/2` Korean Wansung 코드페이지**: `ulCodePageRange1` bit 19 활성화
5. **한/영 `name` 테이블**: Windows Unicode BMP 영문(`0x0409`) + 한국어(`0x0412`) UTF-16BE 패밀리명
6. **유니코드 `cmap` Format 4 커버리지**: 요청 문자셋 100% 매핑 + 공백(`U+0020`)

---

## 4. GitHub Actions CI (`.github/workflows/ci.yml`)

`main` 푸시 및 PR마다 자동으로 아래 3단계를 검증합니다.
1. `cargo test -p moa-engine -- --nocapture`
2. `cargo check --target wasm32-unknown-unknown -p moa-web`
3. `cd crates/moa-web && trunk build --release --public-url /moa-type/`
