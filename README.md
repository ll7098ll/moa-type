<div align="center">

![MOA Type (모아) Banner](./docs/assets/banner.svg)

# MOA Type (모아)

**몇 줄의 획을 모아, 11,172자 한글·영문 활자를 짓는 로컬 우선(Local-First) 손글씨 폰트 공방**  
*Gather Your Strokes. Cast Your Typeface — Local-First Korean (11,172) & English Handwriting Foundry*

![Python](https://img.shields.io/badge/Python-3.12_FastAPI-3776AB?style=flat-square&logo=python&logoColor=white) ![React](https://img.shields.io/badge/React-19_TypeScript-3178C6?style=flat-square&logo=react&logoColor=61DAFB) ![Tests](https://img.shields.io/badge/Tests-18_Pytest_Pass-059669?style=flat-square) [![License: MIT](https://img.shields.io/badge/License-MIT-2554FF?style=flat-square)](./LICENSE) [![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-FF5C28?style=flat-square&logo=githubpages&logoColor=white)](https://ll7098ll.github.io/moa-type/)

[🌐 라이브 데모](https://ll7098ll.github.io/moa-type/) · [✨ 핵심 기능](#-핵심-기능) · [🏗️ 아키텍처 & 흐름](#️-아키텍처-및-워크플로) · [📖 상세 문서](#-상세-안내-및-가이드)

</div>

---

## ✨ 핵심 기능

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/icons/f1.svg" width="32" align="left" hspace="10" alt="이중 손글씨 입력 채널 (디지털 필기 + A4 종이 스캔)" />
      <strong>이중 손글씨 입력 채널 (디지털 필기 + A4 스캔)</strong><br/><br/>
      <code>PointerEvents</code> + <code>perfect-freehand</code> 가변 필압 캔버스(태블릿 LAN QR 즉시 연동)와 ArUco 마커 A4 종이 스캔 + <code>vtracer</code> 자동 벡터화를 지원합니다.
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/icons/f2.svg" width="32" align="left" hspace="10" alt="골든 5줄 &amp; 8벌식 자소 조합 엔진 (11,172자)" />
      <strong>골든 5줄 &amp; 8벌식 자소 조합 엔진 (11,172자)</strong><br/><br/>
      5줄 문장 또는 기본 67자소만 작성하면 8벌식 <code>layout_rules.json</code>과 Style DNA·<code>calt</code> 문맥 변형으로 현대 한글 11,172자 및 영문·숫자·기호를 완성합니다.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/icons/f3.svg" width="32" align="left" hspace="10" alt="실시간 Subset WOFF2 시편 &amp; 스타일 튜너" />
      <strong>실시간 Subset WOFF2 시편 &amp; 스타일 튜너</strong><br/><br/>
      입력 문장만 <code>&lt;300ms</code>로 컴파일해 책·포스터·워터폴 목업에서 획 굵기·기울기·자간·흔들림(Jitter)을 실시간 조정하고 개별 글자를 즉시 덮어씁니다.
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/icons/f4.svg" width="32" align="left" hspace="10" alt="100점 표준 검증 &amp; TTF·OTF·WOFF2 패키지" />
      <strong>100점 표준 검증 &amp; TTF·OTF·WOFF2 패키지</strong><br/><br/>
      <code>skia-pathops</code> 윤곽선 정리와 Windows·macOS·아래아한글(HWP) <code>OS/2</code> 호환성 자동 검증, A4 시편 PDF, 30자 QA 시트 및 선택형 Colab AI 브릿지를 제공합니다.
    </td>
  </tr>
</table>

---

## 🏗️ 아키텍처 및 워크플로

<div align="center">

![MOA Type (모아) Architecture & Workflow](./docs/assets/architecture.svg)

</div>

---

## 📖 상세 안내 및 가이드

외장 GPU나 유료 구독 없이 일반 PC(8GB RAM / CPU)에서 **다섯 줄의 손글씨 문장 또는 67개 기본 자소 입력만으로 현대 한글 11,172자 + 영문·숫자·기호가 모두 포함된 설치 가능한 폰트(`.ttf`, `.otf`, `.woff2`)**를 제작하는 로컬 우선(Local-First) 활자 공방입니다.

### 주요 기능 요약

| 영역 | 지원 범위 |
| --- | --- |
| **문장 작성 (Golden 5-Line)** | 한글 2줄 + 영문 소문자 26자 + 대문자 26자 + 숫자·기호 22자에서 자소 분리·Style DNA·반복 글자 `calt` 자동 추출 |
| **자소·글자 공방** | Quick 67자소, Pro 8벌식 344자소, ASCII·문장부호 108자, 개별 한글 음절 직접 덮어쓰기(Override) |
| **종이 템플릿 스캔** | ArUco 마커 A4 PDF 5종 출력 → OpenCV 자동 원근 보정(실패 시 수동 4모서리 지정) + 그림자 제거 + `vtracer` 벡터화 |
| **태블릿 QR 연동** | 같은 Wi-Fi의 아이패드(Apple Pencil)·갤럭시탭(S-Pen)에서 QR 스캔으로 현재 필기실 즉시 연결 |
| **라이브 시편 & 튜너** | `<300ms` Subset WOFF2 컴파일, 자유 입력·워터폴·실사용(책/포스터) 목업, 굵기·기울기·자간·비례폭·커닝 실시간 조정 |
| **빌드 & 자동 검증** | `skia-pathops` Boolean Union, Flatten / Composite(11,172자 TTF ~680KB) 모드, `OS/2 Wansung` 100점 검증, A4 시편 PDF & 30자 QA 시트 |
| **백업 & AI 확장** | 빌드 전 자동 스냅샷, `.hfont.zip` 내보내기/복원, Google Colab T4 50자 Few-Shot Diffusion 브릿지 (`.ipynb` 포함) |

### 실행 환경 비교 (웹 데모 vs 로컬 실행)

| 구분 | GitHub Pages 웹 데모 (`ll7098ll.github.io/moa-type`) | 로컬 PC 실행 (`start.bat` / `uvicorn`) |
| --- | --- | --- |
| **스튜디오 UI·필기 캔버스·시편** | 브라우저 `localStorage` + 내장 데모 WOFF2로 즉시 체험 | 실시간 FastAPI 엔진 연동 (`<300ms` 동적 WOFF2) |
| **11,172자 TTF·OTF·WOFF2 빌드** | 미지원 (로컬 실행 안내) | **전체 지원** (`fontTools` + `skia-pathops` + 100점 검증) |
| **ArUco A4 종이 스캔 & PDF** | 미지원 (로컬 실행 안내) | **전체 지원** (`OpenCV` + `vtracer` + `ReportLab`) |
| **태블릿 LAN QR · `.hfont.zip` · AI 브릿지** | 미지원 (로컬 실행 안내) | **전체 지원** (로컬 네트워크 100% 프라이버시 유지) |

---

## 🚀 빠른 실행 (Local Quick Start)

### 요구 사항

- **Python 3.12** (`>=3.11,<3.13`) 및 **[uv](https://docs.astral.sh/uv/)** (백엔드)
- **Node.js 22+** 및 **npm** (프론트엔드 빌드/개발 시)

### 1. Windows 원클릭 실행 (권장)

저장소를 내려받은 뒤 프로젝트 루트에서 **`start.bat`** 을 더블클릭하면 프론트엔드와 FastAPI 로컬 서버(`http://localhost:8000`)가 자동으로 실행됩니다.

```powershell
git clone https://github.com/ll7098ll/moa-type.git
cd moa-type
.\start.bat
```

### 2. 개발 모드 실행 (Hot Reload)

`start-dev.bat` 실행 시 백엔드(`http://localhost:8000`)와 Vite 프론트엔드(`http://localhost:5173`)가 각각 핫리로드 모드로 열립니다.

### 3. 수동 설치 및 실행

```powershell
# 1) 백엔드 의존성 설치 및 실행
cd backend
uv sync --python 3.12
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# 2) 프론트엔드 의존성 설치 및 개발 서버 실행 (새 터미널)
cd frontend
npm install
npm run dev
```

---

## 🛠️ 기술 스택 & 프로젝트 구조

- **Backend**: Python 3.12 (`uv`) · FastAPI · Pydantic v2 · `fontTools` · `brotli` · `skia-pathops` · OpenCV (`opencv-python-headless`) · `vtracer` · ReportLab · Pillow · `qrcode`
- **Frontend**: React 19 · React Router · Vite 8 · TypeScript · Tailwind CSS v4 · `perfect-freehand` · Lucide React

```text
moa-type/
├── README.md                    # 프로젝트 개요 및 빠른 시작
├── BRAND.md                     # MOA Type (모아) 공식 브랜드 CI 가이드라인
├── PLAN.md                      # Deep-Tier PRE-FLIGHT 개발 계획서 및 회고
├── start.bat                    # Windows 원클릭 실행기 (로컬 + 태블릿 LAN 접속)
├── start-dev.bat                # 개발용 핫리로드 실행기
├── backend/                     # Python 3.12 + FastAPI 로컬 폰트 엔진
│   ├── app/
│   │   ├── hangul/              # 유니코드 11,172 / KS X 1001, 8벌식 layout_rules.json, 문장 추출기, 데모 시드
│   │   ├── engine/              # skia-pathops 윤곽선 정리, TTF/OTF/WOFF2 컴파일러, Validator, 시편 PDF
│   │   ├── scanner/             # ArUco A4 템플릿 PDF 생성기, OpenCV 원근 보정 + vtracer 벡터화
│   │   ├── ai_bridge/           # Google Colab 50자 데이터셋 + .ipynb 익스포트/임포트
│   │   ├── storage.py           # 원자적 JSON 저장 + 자동 스냅샷 백업 + .hfont.zip
│   │   └── main.py              # REST API + LAN QR + SPA 정적 프론트엔드 서빙
│   └── tests/                   # pytest 단위·통합·E2E 테스트 (18/18 PASS)
├── frontend/                    # React 19 + Vite + TypeScript + Tailwind CSS v4 스튜디오 UI
│   ├── public/                  # 파비콘, 브랜드 SVG, GitHub Pages 정적 데모 자산(demo/)
│   └── src/
│       ├── context/             # StudioContext (프로젝트·글리프·스타일·문장 초안 영속 상태)
│       ├── layouts/             # PublicLayout (소개/서재), AtelierLayout (접이식 레일 + ⌘K)
│       ├── pages/               # Landing, Projects, Overview, Sentence, Glyphs, Playground, Scan, Export, AiBridge
│       ├── components/          # BrandMark, DrawingCanvas, CommandPalette, NewProjectModal, QrCompanionModal
│       ├── api.ts               # FastAPI 클라이언트 (정적 배포 시 demoFallback 자동 전환)
│       └── demoFallback.ts      # GitHub Pages용 브라우저 localStorage 체험 어댑터
├── docs/                        # 아키텍처, API 명세, 사용자·개발·테스트·배포 문서 및 SVG 도식
└── .github/                     # CI 검증, GitHub Pages 자동 배포 워크플로, 이슈·PR 양식
```

---

## ✅ 검증 (Verification)

```powershell
# 백엔드 전체 테스트 (18개 단위·통합·E2E)
cd backend
uv run pytest -v

# 프론트엔드 타입 검사, 린트, 프로덕션 빌드
cd ..\frontend
npx tsc --noEmit
npm run lint
npm run build
```

자세한 테스트 케이스와 측정 지표는 [테스트 안내 (docs/TESTING.md)](./docs/TESTING.md)에서 확인할 수 있습니다.

---

## 📚 상세 문서 (Documentation)

| 카테고리 | 문서 링크 | 설명 |
| --- | --- | --- |
| **문서 허브** | [docs/README.md](./docs/README.md) | 전체 문서 색인 및 Mermaid 도식 안내 |
| **사용자 가이드** | [docs/USER_GUIDE.md](./docs/USER_GUIDE.md) | 골든 5줄 작성, 종이 스캔, 자소 공방, 시편 튜닝, 폰트 설치 방법 |
| **시스템 아키텍처** | [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | 8벌식 조합 엔진, Style DNA, `skia-pathops` 컴파일 파이프라인, 데이터 흐름 |
| **API 레퍼런스** | [docs/API_REFERENCE.md](./docs/API_REFERENCE.md) | FastAPI REST 엔드포인트 전체 요청/응답 규격 |
| **개발자 가이드** | [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) | 개발 환경 구성, 디렉터리 규약, 모듈 확장 포인트 |
| **테스트 & 품질** | [docs/TESTING.md](./docs/TESTING.md) | 18개 pytest 스위트, Font Validator 기준, 프론트엔드 검증 절차 |
| **배포 가이드** | [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) | 로컬 LAN 실행(`start.bat`) 및 GitHub Pages 정적 배포 구조 |
| **브랜드 & 기획** | [BRAND.md](./BRAND.md) · [PLAN.md](./PLAN.md) | 공식 브랜드 CI 가이드 및 Deep-Tier PRE-FLIGHT 개발 계획서 |

---

## 🤝 기여 · 보안 · 라이선스

[기여 안내](./CONTRIBUTING.md) · [보안 안내](./SECURITY.md) · [변경 기록](./CHANGELOG.md) · [외부 라이브러리 및 출처](./THIRD_PARTY_NOTICES.md)

이 프로젝트의 소스 코드는 [MIT License](./LICENSE)를 따릅니다. MOA Type을 사용해 제작한 손글씨 폰트 파일의 저작권은 전적으로 폰트를 작성한 사용자 본인에게 귀속됩니다.
