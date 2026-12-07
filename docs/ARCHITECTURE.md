# 시스템 아키텍처 (Architecture)

MOA Type (모아)는 **로컬 우선(Local-First) 웹 애플리케이션**으로, React 19 기반의 멀티페이지 스튜디오 UI와 Python 3.12 + FastAPI 기반의 네이티브 폰트 공학 엔진을 분리·결합한 구조입니다. 정적 호스팅(GitHub Pages)에서는 내장 어댑터(`demoFallback.ts`)를 통해 백엔드 없이도 UI와 필기·시편을 체험할 수 있습니다.

---

## 1. 전체 시스템 구조

```mermaid
flowchart LR
  subgraph Client["Frontend (React 19 + Vite 8 + Tailwind CSS v4)"]
    direction TB
    Public["Public Zone\n(/, /projects)"]
    Atelier["Atelier Studio Zone\n(/studio/:id/*)"]
    Canvas["DrawingCanvas\n(PointerEvents + perfect-freehand)"]
    Ctx["StudioContext\n(Projects · Glyphs · Style · Drafts)"]
    Api["api.ts"]
    Demo["demoFallback.ts\n(localStorage + moa-demo.woff2)"]
    Public --> Ctx
    Atelier --> Ctx
    Canvas --> Ctx
    Ctx --> Api
    Api -. "Static Demo / Offline" .-> Demo
  end

  subgraph Server["Backend (Python 3.12 + FastAPI)"]
    direction TB
    Main["main.py (REST API + LAN QR + SPA)"]
    Hangul["hangul/\n8벌식 조합 · 문장 추출 · Style DNA"]
    Engine["engine/\nskia-pathops · fontTools · Validator · Specimen"]
    Scanner["scanner/\nReportLab ArUco PDF · OpenCV · vtracer"]
    Ai["ai_bridge/\nColab 50자 Pack + .ipynb"]
    Store["storage.py\nAtomic JSON · Snapshots · .hfont.zip"]

    Main --> Hangul
    Main --> Engine
    Main --> Scanner
    Main --> Ai
    Main --> Store
  end

  Api -- "HTTP /api/* (Local / Wi-Fi LAN)" --> Main
  Store --> Disk[("backend/data/\nprojects · exports · backups")]
```

### 계층별 책임

1. **프레젠테이션 계층 (`frontend/src/layouts/`, `pages/`, `components/`)**
   - **Public Zone (`PublicLayout`)**: 브랜드 소개 및 실시간 히어로 시편(`LandingPage`), 프로젝트 서재 및 `.hfont.zip` 복원(`ProjectsPage`).
   - **Atelier Zone (`AtelierLayout`)**: 접이식 좌측 레일, 모바일 하단 도크, `⌘K` 커맨드 팔레트, 태블릿 QR 모달을 공유하며 7개 작업실(`Overview`, `Sentence`, `Glyphs`, `Playground`, `Scan`, `Export`, `AiBridge`)을 제공합니다.
2. **상태 및 통신 계층 (`frontend/src/context/StudioContext.tsx`, `api.ts`, `demoFallback.ts`)**
   - 프로젝트 메타, 글리프 맵, 실시간 스타일 튜너 파라미터(디바운스 자동 저장), 문장 작성 초안(`localStorage` 이중 보관)을 중앙 관리합니다.
   - `VITE_STATIC_DEMO=true` 또는 로컬 API 연결 불가 시 `demoFallback.ts`로 자동 전환됩니다.
3. **도메인 엔진 계층 (`backend/app/hangul/`, `engine/`, `scanner/`, `ai_bridge/`)**
   - FastAPI 라우터와 비즈니스/기하/컴파일 엔진을 분리하여 `pytest`로 독립 단위 검증이 가능하도록 설계했습니다.
4. **영속성 계층 (`backend/app/storage.py`)**
   - 모든 프로젝트 JSON 및 글리프 파일은 임시 파일 기록 후 `os.replace()`로 **원자적 저장(Atomic Write)**하여 갑작스러운 종료 시 파일 손상을 방지합니다.
   - 폰트 빌드 직전 자동으로 스냅샷 백업을 생성합니다.

---

## 2. 한글 8벌식 조합 및 폰트 컴파일 파이프라인

```mermaid
flowchart TD
  A["손글씨 입력\n(골든 5줄 / Quick 67 / Pro 344 / 스캔)"] --> B{"문장 입력 여부"}
  B -- "Yes" --> C["extractor.py\n초·중·종성 획 Role 분리\n쌍자음·복합모음 자동 합성\nStyle DNA 계측 + calt 변형 수집"]
  B -- "No" --> D["직접 자소 / 개별 음절 저장"]
  C --> E["Glyph Store (1000×1000 Em-Square)"]
  D --> E
  E --> F["composer.py + layout_rules.json\n초성 8벌 · 중성 4벌 · 종성 4벌 슬롯 배치\n(Thin-bar 왜곡 방지 가드레일 적용)"]
  F --> G["geometry.py (skia-pathops)\nBoolean Union (Self-Intersection 구멍 제거)\n획 굵기·기울기·흔들림(Jitter)·Style DNA 반영"]
  G --> H{"출력 모드"}
  H -- "실시간 미리보기 (<300ms)" --> I["Subset WOFF2\n(입력 문장 글자만 즉시 컴파일)"]
  H -- "프로덕션 빌드" --> J["Flatten / Composite 컴파일\nTTF · OTF · WOFF2\nOS/2 Wansung · 한/영 name · kern · GSUB calt"]
  J --> K["validator.py (100점 검증)\nspecimen.py (A4 시편 PDF + 30자 QA PNG)"]
```

### 핵심 설계 포인트

- **한글 유니코드 분해·조합 (`backend/app/hangul/charset.py`)**: 현대 한글 음절 범위 `U+AC00`–`U+D7A3`(11,172자)을 초성 19 × 중성 21 × 종성 28로 무손실 분해·조합하며, KS X 1001(2,350자) 및 확장 실용 2,780자 프리셋을 제공합니다.
- **8벌식 문맥 배치 (`backend/app/hangul/composer.py`, `layout_rules.json`)**:
  - 중성 형태(세로형 `ㅏ/ㅣ`, 가로형 `ㅗ/ㅜ`, 혼합형 `ㅘ/ㅢ`)와 받침 유무에 따라 초성 8벌·중성 4벌·종성 4벌 슬롯 박스를 동적 계산합니다.
  - Pro 344 문맥 자소가 있으면 최우선 사용하고, 없으면 기본 Quick 67 자소를 슬롯에 맞게 비례 배치합니다. 이때 세로획 `ㅣ`나 가로획 `ㅡ` 같은 얇은 획이 과도하게 눌리지 않도록 aspect guard를 적용합니다.
- **Style DNA & OpenType `calt` (`extractor.py`, `compiler.py`)**:
  - 작성된 문장에서 글자 종횡비, 여백 밀도, 가로획 기울기, 초성/종성 비율, 영문 대문자 광학 기준선을 계측해 `ProjectMeta.style_dna`에 저장합니다.
  - 반복 등장하는 글자의 대체 획(`alternates`)을 수집하여 OpenType `GSUB calt` 테이블로 컴파일하므로, 같은 글자가 연달아 나올 때 자연스러운 손글씨 변화를 만듭니다.
- **Flatten vs Composite 빌드 모드**:
  - `flatten`: 모든 음절 윤곽선을 단일 경로로 병합해 모든 OS/문서 프로그램과 최대 호환성을 확보합니다.
  - `composite`: 자소 컴포넌트를 TrueType Composite Glyph로 참조해 11,172자 전체 TTF 용량을 ~680KB(WOFF2 ~41KB) 수준으로 경량화하고 빌드 속도를 크게 높입니다.

---

## 3. ArUco 종이 스캔 및 벡터화 파이프라인

```mermaid
flowchart LR
  P1["A4 PDF 생성\n(template_pdf.py · ReportLab)\n4모서리 ArUco 마커 + 하늘색 가이드"] --> P2["사용자 펜 작성\n& 사진/스캔 업로드"]
  P2 --> P3{"OpenCV ArUco\n4모서리 자동 검출"}
  P3 -- "성공" --> P4["자동 원근 보정\n(getPerspectiveTransform)"]
  P3 -- "실패 (조명/가림)" --> P5["수동 4모서리 클릭 폴백\n(manual_corners_json)"]
  P5 --> P4
  P4 --> P6["하늘색 가이드 억제\n+ 그림자 제거 이진화"]
  P6 --> P7["셀별 잉크 비율 검사\n(빈 칸 자동 스킵)"]
  P7 --> P8["vtracer 베지어 SVG 벡터화\n→ 프로젝트 글리프 일괄 저장"]
```

---

## 4. 저장소 및 데이터 모델

```text
backend/data/
├── projects/
│   └── <project_id>/
│       ├── project.json       # ProjectMeta (이름, 한/영 패밀리명, StyleSettings, StyleDNA)
│       └── glyphs/
│           ├── L_00.json      # 초성/중성/종성/ASCII/개별 덮어쓰기 GlyphRecord
│           └── ...
├── exports/
│   └── <build_id>/            # .ttf, .otf, .woff2, *_specimen.pdf, qa_30char.png
└── backups/
    └── <project_id>/          # 빌드 전 자동 스냅샷 .hfont.zip
```

- 좌표계는 프론트엔드 캔버스와 백엔드 컴파일러 간 일관성을 위해 **1000×1000 Em-Square** 정규화 좌표를 사용하며, 컴파일 단계에서 TrueType/CFF 업엠(UPM 1000, Ascender 800, Descender -200) Y축 반전 변환을 수행합니다.
