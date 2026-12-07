# API 레퍼런스 (REST API Reference)

MOA Type (모아) 백엔드는 `http://localhost:8000`에서 FastAPI REST API를 제공합니다. 로컬 실행 중 `http://localhost:8000/docs`에서 인터랙티브 OpenAPI(Swagger) 문서도 바로 확인할 수 있습니다.

- **Base URL**: `/api`
- **Content-Type**: JSON 요청은 `application/json`, 파일 업로드는 `multipart/form-data`
- **공통 오류 형식**: `{ "detail": "오류 메시지" }` (`400`, `404`, `422`)

---

## 1. 상태 확인 및 카탈로그

### `GET /api/health`
서버 상태, LAN IP, 태블릿 QR 연동 URL 및 Data URL 이미지를 반환합니다.

- **Query Parameters**
  - `port` (`int`, default `8000`, `1..65535`): QR URL에 포함할 포트
  - `path` (`string`, default `""`): 태블릿이 바로 열 스튜디오 경로 (예: `/studio/<id>/sentence`)
- **Response (`200 OK`)**
  ```json
  {
    "status": "ok",
    "version": "1.0.0",
    "lan_ip": "192.168.0.12",
    "lan_url": "http://192.168.0.12:8000/studio/abc/sentence",
    "qr_data_url": "data:image/png;base64,...",
    "default_build_mode": "flatten"
  }
  ```

### `GET /api/catalog`
자소 카탈로그와 문장 프리셋 전체를 반환합니다.

- **Response (`200 OK`)**: `quick_jamo` (67), `pro_jamo` (344), `ascii` (108), `representative_30` (30), `ai_reference_50` (50), `sentence_presets` (Golden 5-Line 포함 3종)

---

## 2. 프로젝트 관리 및 `.hfont.zip` 백업

| Method | Endpoint | 설명 |
| --- | --- | --- |
| `GET` | `/api/projects` | 전체 서체 프로젝트 목록 반환 (`glyph_count` 포함) |
| `POST` | `/api/projects` | 새 서체 프로젝트 생성 (`seed_demo: true` 시 기본 데모 자소 자동 시딩) |
| `GET` | `/api/projects/{project_id}` | 단일 프로젝트 메타데이터(`ProjectMeta`) 조회 |
| `PATCH` | `/api/projects/{project_id}` | 프로젝트 메타·스타일(`StyleSettings`)·`StyleDNA` 부분 수정 |
| `DELETE` | `/api/projects/{project_id}` | 프로젝트 영구 삭제 |
| `GET` | `/api/projects/{project_id}/export-zip` | 프로젝트 전체를 `.hfont.zip` 스트림으로 다운로드 |
| `POST` | `/api/projects/import-zip` | `.hfont.zip` 업로드로 새 프로젝트 복원 (`file`, optional `new_name`) |

#### `POST /api/projects` 요청 예시
```json
{
  "name": "내 손글씨 스타터",
  "family_name_en": "MoaHandFont",
  "family_name_ko": "내손글씨체",
  "author": "MOA Type User",
  "seed_demo": true
}
```

---

## 3. 글리프 CRUD 및 데모 시드

| Method | Endpoint | 설명 |
| --- | --- | --- |
| `GET` | `/api/projects/{project_id}/glyphs` | 프로젝트의 모든 글리프 맵(`Record<string, GlyphRecord>`) 반환 |
| `PUT` | `/api/projects/{project_id}/glyphs` | 단일 글리프 저장/갱신 (`key`, `label`, `category`, `strokes`, `svg_paths`, `source`) |
| `POST` | `/api/projects/{project_id}/glyphs/batch` | 글리프 배열 일괄 저장 (`{ "saved": N }`) |
| `DELETE` | `/api/projects/{project_id}/glyphs/{glyph_key}` | 특정 글리프 삭제 (경로 파라미터 허용) |
| `POST` | `/api/projects/{project_id}/seed-demo?overwrite=false` | 비어 있는 기본 자소를 데모 획으로 채우기 |

- **Glyph Key 규칙**:
  - 초성: `L_00`..`L_18` (Pro 문맥벌: `L_00_s0`..`L_18_s7`)
  - 중성: `V_00`..`V_20` (Pro 문맥벌: `V_00_s0`..`V_20_s3`)
  - 종성: `T_01`..`T_27` (Pro 문맥벌: `T_01_s0`..`T_27_s3`)
  - ASCII/문장부호: `ascii:A`, `punct:0021` 등
  - 개별 한글 덮어쓰기: `char:가`

---

## 4. 골든 5줄 문장 추출 & Style DNA

### `POST /api/projects/{project_id}/extract-sentence`
작성한 문장의 음절별 획을 분석해 초·중·종성 역할(`L`/`V`/`T`), 67자소 커버리지, `StyleDNA` 추정치를 저장 없이 미리보기로 반환합니다.

### `POST /api/projects/{project_id}/apply-sentence`
문장에서 직접 추출된 자소·문맥별 다중벌 자소·자동 합성 자소·개별 음절 덮어쓰기·`StyleDNA`를 프로젝트에 일괄 저장합니다.

- **Request Body (`SentenceExtractRequest`)**
  ```json
  {
    "items": [
      { "char": "다", "strokes": [/* StrokeData[] */], "roles": ["L", "V"] }
    ],
    "save_syllable_overrides": true,
    "apply_style_dna": true
  }
  ```

---

## 5. 실시간 미리보기 & 폰트 빌드·검증

### `POST /api/projects/{project_id}/preview`
요청한 `text`에 포함된 글자만 서브셋 컴파일하여 `font/woff2` 바이너리를 반환합니다 (`Cache-Control: no-store`, 목표 `<300ms`).

- **Request Body**: `{ "text": "다람쥐 헌 쳇바퀴에 타고파", "style": { ...StyleSettings } }`
- **Response (`200 OK`)**: `Content-Type: font/woff2`

### `POST /api/projects/{project_id}/build`
빌드 전 자동 스냅샷 백업을 생성하고, 지정한 문자셋·포맷·모드로 폰트를 컴파일한 뒤 Font Validator(100점) 및 시편 PDF/30자 QA PNG를 생성합니다.

- **Request Body (`BuildRequest`)**
  ```json
  {
    "charset": "ksx1001",
    "formats": ["ttf", "otf", "woff2"],
    "build_mode": "flatten",
    "include_specimen": true,
    "style": { ... }
  }
  ```
  - `charset`: `"ascii"` | `"ksx1001"` (2,350자) | `"ksx2780"` (2,780자) | `"full_11172"` (11,172자)
  - `build_mode`: `"flatten"` | `"composite"` (환경 변수 `BUILD_MODE=composite`로 전역 강제 가능)
- **Response (`200 OK`)**: `BuildResult` (`build_id`, `duration_ms`, `peak_memory_mb`, `artifacts[]`, `specimen_pdf_url`, `qa_sheet_png_url`, `validation`)

### `GET /api/exports/{build_id}/{filename}`
빌드 산출물(`.ttf`, `.otf`, `.woff2`, `*_specimen.pdf`, `qa_30char.png`)을 다운로드합니다.

---

## 6. 종이 스캔 (ArUco PDF & OpenCV/vtracer)

### `GET /api/templates/{template_type}/pdf?project_name=MOA+Type`
인쇄용 A4 ArUco 템플릿 PDF를 스트림으로 내려받습니다.
- `template_type`: `"golden_5line"` | `"quick_jamo"` | `"pro_jamo"` | `"ascii"` | `"ai_50"`

### `POST /api/scanner/scan` (`multipart/form-data`)
촬영/스캔 이미지를 ArUco 원근 보정(또는 수동 4모서리 보정) 후 셀별 잉크 검출 및 `vtracer` 벡터화 결과를 반환합니다.
- **Form Fields**: `file`, `template_type`, `page_index` (default `0`), `threshold_bias` (default `10`), `manual_corners_json` (optional `[[x,y], ...]` 0..1 정규화 좌표)

---

## 7. Google Colab AI Few-Shot 브릿지

| Method | Endpoint | 설명 |
| --- | --- | --- |
| `GET` | `/api/projects/{project_id}/ai-bridge/export` | 50자 참조 PNG(128×128) + `manifest.json` + `MOA_Type_Colab_AI_Bridge.ipynb` ZIP 다운로드 |
| `POST` | `/api/projects/{project_id}/ai-bridge/import` | Colab 생성 PNG ZIP(`U+XXXX.png` 또는 `가.png`) 업로드 → `vtracer` 일괄 벡터화 저장 |
