# 테스트 및 품질 보증 (Testing & Quality Verification)

MOA Type (모아)는 백엔드 폰트 공학 엔진의 **18개 자동화 `pytest` 스위트**, **Font Validator 100점 표준 검사**, 그리고 프론트엔드 정적 분석(`tsc`, `oxlint`, `vite build`)으로 품질을 보증합니다.

---

## 1. 백엔드 테스트 스위트 (`backend/tests/`)

```powershell
cd backend
uv run pytest -v
```

### 현재 검증 현황: **18 / 18 PASS**

| 테스트 파일 | 테스트 케이스 | 검증 내용 |
| --- | --- | --- |
| `test_api_e2e.py` | `test_full_api_lifecycle_and_ai_bridge` | 프로젝트 CRUD, 글리프 저장, 시드, 미리보기, 빌드, `.hfont.zip` 왕복, Colab AI 브릿지 E2E |
| `test_api_e2e.py` | `test_spa_deep_link_fallback_and_qr_path` | SPA 딥링크 폴백 및 LAN QR 경로 인코딩 검증 |
| `test_geometry_and_compiler.py` | `test_pathops_union_eliminates_crossing_stroke_overlap` | 교차 획에 대한 `skia-pathops` Boolean Union 구멍 제거 검증 |
| `test_geometry_and_compiler.py` | `test_preview_woff2_latency_under_300ms` | Subset WOFF2 실시간 미리보기 응답 속도 `< 300ms` SLA 검증 |
| `test_geometry_and_compiler.py` | `test_ksx1001_full_pipeline_ttf_otf_woff2_specimen` | KS X 1001 2,350자 TTF/OTF/WOFF2 + A4 시편 PDF + 30자 QA 시트 생성 |
| `test_geometry_and_compiler.py` | `test_full_11172_composite_speed_and_validation` | 현대 한글 11,172자 Composite 빌드 성능·용량 및 Font Validator 통과 |
| `test_hangul_charset.py` | `test_charset_exact_counts` | Quick 67, Pro 344, KS X 1001 2,350, 2,780, 11,172 정확한 글자 수 검증 |
| `test_hangul_charset.py` | `test_decompose_compose_roundtrip_all_11172` | 현대 한글 11,172자 전체 분해↔조합 무손실 라운드트립 |
| `test_hangul_charset.py` | `test_8set_classification_and_pro_priority` | 8벌식 벌 분류 정확성 및 Pro 자소 우선순위 확인 |
| `test_hangul_charset.py` | `test_slot_transform_guards_thin_bars_and_preserves_wide_vowels` | `ㅣ`/`ㅡ` 얇은 획 찌그러짐 방지 가드 및 넓은 모음 비율 보존 |
| `test_hangul_charset.py` | `test_charset_presets_superset` | 문자셋 프리셋 간 포함 관계 검증 |
| `test_scanner_pipeline.py` | `test_template_pdf_generation` | ArUco A4 템플릿 PDF 생성 무결성 검증 |
| `test_scanner_pipeline.py` | `test_aruco_scanner_deskews_and_vectorizes_only_written_cells` | 회전·원근 왜곡된 합성 스캔 이미지 자동 보정 + 작성 칸만 벡터화 |
| `test_scanner_pipeline.py` | `test_manual_4_corner_fallback_when_no_aruco` | ArUco 마커 미검출 시 수동 4모서리 폴백 동작 확인 |
| `test_sentence_extractor.py` | `test_golden_5line_extracts_all_scripts_multiset_jamo_alternates_and_style_dna` | 골든 5줄 한·영·숫자·기호 추출, 다중벌 자소, `calt` 대체 획, `StyleDNA` 계측 |
| `test_sentence_extractor.py` | `test_stroke_splitter_separates_vertical_horizontal_and_batchim_roles` | 세로형/가로형/받침 구조별 초·중·종성 획 Role 분리 정확성 |
| `test_sentence_extractor.py` | `test_golden_5line_api_builds_ttf_with_gsub_calt_kern_and_style_dna` | 골든 5줄 API → `GSUB calt` + `kern` + `StyleDNA` 포함 TTF 빌드 |
| `test_sentence_extractor.py` | `test_golden_5line_paper_template_pdf` | 골든 5줄 전용 ArUco A4 템플릿 PDF 생성 검증 |

---

## 2. Font Validator (100점 표준 검증 항목)

빌드 시 `backend/app/engine/validator.py`가 생성된 TrueType 바이너리를 `fontTools`로 다시 열어 아래 항목을 자동 검사합니다.

1. **필수 테이블 존재**: `head`, `hhea`, `maxp`, `OS/2`, `hmtx`, `cmap`, `loca`, `glyf`, `name`, `post`
2. **`.notdef` 및 공백 글리프**: 필수 시스템 글리프 존재 및 유효 advance width
3. **한/영 `name` 테이블**: Windows Unicode BMP(`platformID=3`, `platEncID=1`) 영문(`0x0409`) 및 한국어(`0x0412`) 패밀리명 수록 확인 (아래아한글·Windows 서체 목록 한글 표시 보장)
4. **`OS/2` Korean Wansung 코드페이지**: `ulCodePageRange1` Hangul(Wansung, bit 19) 플래그 및 유효 메트릭(`sTypoAscender`, `usWinAscent`) 검증
5. **유니코드 `cmap` 커버리지**: 요청한 문자셋(KS X 1001 / 2,780 / 11,172) 대비 누락률 0% 및 손상 글리프 0건 검증

---

## 3. 프론트엔드 정적 및 빌드 검증

```powershell
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```

GitHub Pages 정적 배포 설정 회귀를 막기 위해 서브경로 빌드도 함께 검증합니다.

```powershell
cd frontend
$env:VITE_BASE_PATH="/moa-type/"
$env:VITE_STATIC_DEMO="true"
npm run build
```

---

## 4. 지속적 통합 (GitHub Actions CI)

`.github/workflows/ci.yml`이 `main` 브랜치 푸시 및 모든 PR에서 아래 2개 잡을 병렬 자동 실행합니다.
- **Backend Pytest (Python 3.12)**: `uv sync --python 3.12` → `uv run pytest -v`
- **Frontend Typecheck, Lint & Build (Node 22)**: `npm ci` → `npx tsc --noEmit` → `npm run lint` → 로컬/Pages 이중 빌드 검증
