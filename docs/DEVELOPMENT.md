# 개발자 가이드 (Development Guide)

이 문서는 MOA Type (모아) 로컬 개발 환경 설정, 디렉터리 규칙, 핵심 확장 포인트를 정리합니다.

---

## 1. 사전 요구 사항

- **Python 3.12** (`>=3.11,<3.13`) — `skia-pathops` / `vtracer` / `opencv-python-headless` 사전 빌드 휠 호환성 보장
- **[uv](https://docs.astral.sh/uv/)** — 빠른 가상환경 및 `uv.lock` 재현 관리
- **Node.js 22+** 및 **npm** — React 19 + Vite 8 + Tailwind CSS v4 빌드

---

## 2. 로컬 개발 환경 구성

### 백엔드 (FastAPI)

```powershell
cd backend
uv sync --python 3.12
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

- API 서버: `http://localhost:8000`
- Swagger UI: `http://localhost:8000/docs`
- 런타임 저장 위치: `backend/data/` (`.gitignore`에 의해 Git 추적 제외)

### 프론트엔드 (Vite Dev Server)

```powershell
cd frontend
npm install
npm run dev
```

- 개발 서버: `http://localhost:5173`
- `frontend/vite.config.ts`가 `/api/*` 요청을 `http://127.0.0.1:8000`으로 자동 프록시합니다.
- Windows에서는 프로젝트 루트의 `start-dev.bat`으로 백엔드와 프론트엔드를 한 번에 실행할 수 있습니다.

---

## 3. 자주 쓰는 명령어

| 목적 | 디렉터리 | 명령어 |
| --- | --- | --- |
| 백엔드 전체 테스트 | `backend/` | `uv run pytest -v` |
| 특정 테스트 모듈 실행 | `backend/` | `uv run pytest tests/test_sentence_extractor.py -v` |
| 프론트엔드 타입 검사 | `frontend/` | `npx tsc --noEmit` |
| 프론트엔드 린트 (`oxlint`) | `frontend/` | `npm run lint` |
| 프론트엔드 로컬 프로덕션 빌드 | `frontend/` | `npm run build` |
| GitHub Pages 정적 데모 빌드 | `frontend/` | `$env:VITE_BASE_PATH="/moa-type/"; $env:VITE_STATIC_DEMO="true"; npm run build` |

---

## 4. 코드베이스 탐색 가이드

### Backend (`backend/app/`)

| 파일/폴더 | 역할 |
| --- | --- |
| `main.py` | FastAPI 라우트, LAN QR 생성, 프로덕션 `frontend/dist` SPA 서빙 |
| `models.py` | `StrokeData`, `GlyphRecord`, `StyleDNA`, `StyleSettings`, `ProjectMeta`, `BuildRequest/Result` |
| `storage.py` | 원자적 파일 저장, 자동 스냅샷 백업, `.hfont.zip` 내보내기/복원 |
| `hangul/charset.py` | 11,172자 유니코드 매핑, KS X 1001(2,350자), 2,780자, 30/50 대표 글자 |
| `hangul/layout_rules.json` | 8벌식 초·중·종성 슬롯 좌표 및 비율 규칙표 |
| `hangul/composer.py` | 8벌식 문맥 판별, 자소 슬롯 변환(Thin-bar 가드 포함), 음절 조합 |
| `hangul/extractor.py` | 골든 5줄 문장 획 분리, 67자소 파생 합성, `StyleDNA` 계측, `calt` 대체 획 추출 |
| `hangul/demo_seed.py` | 초기 스타터 프로젝트용 175개 데모 글리프 시드 생성기 |
| `engine/geometry.py` | 폴리곤·SVG 파싱, `skia-pathops` Boolean Union, 굵기·기울기·흔들림 변환 |
| `engine/compiler.py` | Subset WOFF2(`compile_preview_woff2`), Full TTF/OTF/WOFF2(`compile_full_font`), `GSUB calt`/`kern` |
| `engine/validator.py` | Windows/macOS/HWP 호환성 100점 자동 검증기 |
| `engine/specimen.py` | ReportLab A4 시편 PDF 및 Pillow 30자 QA 시트 PNG 렌더러 |
| `scanner/template_pdf.py` | ArUco 마커 + 하늘색 가이드 포함 A4 PDF 5종 생성기 |
| `scanner/processor.py` | OpenCV 원근 보정(자동/수동 4모서리), 그림자 제거 이진화, `vtracer` 벡터화 |
| `ai_bridge/colab_bridge.py` | 50자 참조 PNG + `MOA_Type_Colab_AI_Bridge.ipynb` 패키징 및 AI ZIP 벡터 임포트 |

### Frontend (`frontend/src/`)

| 파일/폴더 | 역할 |
| --- | --- |
| `App.tsx` | `BrowserRouter` (`basename` 지원), Public/Atelier 라우트 정의, 전역 모달·토스트 |
| `context/StudioContext.tsx` | 프로젝트/글리프/스타일/문장 초안 전역 상태 및 `⌘K` 단축키 바인딩 |
| `api.ts` & `demoFallback.ts` | REST API 호출 래퍼 및 GitHub Pages 정적 데모 모드 자동 전환 어댑터 |
| `components/DrawingCanvas.tsx` | `PointerEvents` + `perfect-freehand` 가변 필압 캔버스 (팜 리젝션, Undo/Redo) |
| `layouts/AtelierLayout.tsx` | 접이식 좌측 레일, 진행률 배지, 모바일 하단 퀵 도크 |
| `pages/*` | 9개 독립 라우트 페이지 (`Landing`, `Projects`, `Overview`, `Sentence`, `Glyphs`, `Playground`, `Scan`, `Export`, `AiBridge`) |

---

## 5. 주요 확장 포인트

- **새로운 문장 프리셋 추가**: `backend/app/hangul/extractor.py`의 `SENTENCE_PRESETS`에 추가한 뒤 `frontend/public/demo/catalog.json`도 함께 갱신합니다.
- **8벌식 슬롯 미세 조정**: `backend/app/hangul/layout_rules.json`의 벌별 박스 비율을 수정하고 `tests/test_hangul_charset.py`와 30자 QA 시트로 충돌 여부를 확인합니다.
- **시편 목업 추가**: `frontend/src/pages/PlaygroundPage.tsx`의 `SpecimenMode` (`free` / `waterfall` / `inuse`)에 새 뷰를 추가하고 `compileText`에 목업 문구를 포함해 Subset WOFF2가 누락 없이 렌더링되도록 합니다.
- **환경 변수**:
  - `BUILD_MODE=composite` (백엔드): 전체 빌드의 기본 모드를 초경량 Composite 모드로 전환
  - `VITE_BASE_PATH` (프론트엔드): 서브경로 배포 시 Vite `base` 경로 지정 (기본 `/`, GitHub Pages `/moa-type/`)
  - `VITE_STATIC_DEMO=true` (프론트엔드): 초기 부트스트랩부터 백엔드 호출 없이 정적 데모 어댑터 활성화
