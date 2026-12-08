<div align="center">

![MOA Type (모아) Banner](./docs/assets/banner.svg)

# MOA Type (모아)

**서버도 설치도 없이, 100% Rust WebAssembly로 브라우저에서 11,172자 한글 TrueType(`.ttf`)을 직접 짓는 활자 공방**  
*Gather Your Strokes. Cast Your Typeface — 100% Pure Rust + Leptos WebAssembly Korean (11,172) Font Foundry*

![Rust](https://img.shields.io/badge/Rust-100%25_WASM-DEA584?style=flat-square&logo=rust&logoColor=white) ![Leptos](https://img.shields.io/badge/UI-Leptos_0.7_CSR-EF4444?style=flat-square&logo=webassembly&logoColor=white) ![Tests](https://img.shields.io/badge/Tests-Cargo_%2B_fontTools_100%2F100-059669?style=flat-square) [![License: MIT](https://img.shields.io/badge/License-MIT-2554FF?style=flat-square)](./LICENSE) [![Live App](https://img.shields.io/badge/Live_App-GitHub_Pages-FF5C28?style=flat-square&logo=githubpages&logoColor=white)](https://ll7098ll.github.io/moa-type/)

[🌐 브라우저에서 바로 폰트 만들기](https://ll7098ll.github.io/moa-type/) · [✨ 핵심 기능](#-핵심-기능) · [🔄 아키텍처](#-아키텍처-및-워크플로) · [🚀 빠른 시작](#-바로-사용하기--로컬-개발-quick-start) · [📁 프로젝트 구조](#-기술-스택--프로젝트-구조)

</div>

---

## ✨ 핵심 기능

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/icons/f1.svg" width="32" align="left" hspace="10" alt="100% Rust 필압 캔버스 &amp; 브라우저 종이 스캔" />
      <strong>100% Rust 필압 캔버스 &amp; 브라우저 종이 스캔</strong><br/><br/>
      <code>PointerEvents</code> + 순수 Rust 가변 필압 리본 엔진(<code>freehand.rs</code>)으로 마우스·Apple Pencil·S-Pen 필기를 지원하며, 사진 4모서리 3×3 Homography 원근 보정 &amp; 벡터화(<code>scanner.rs</code>)까지 브라우저 안에서 완결합니다.
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/icons/f2.svg" width="32" align="left" hspace="10" alt="골든 5줄 &amp; 8벌식 자소 조합 엔진 (11,172자)" />
      <strong>골든 5줄 &amp; 8벌식 자소 조합 엔진 (11,172자)</strong><br/><br/>
      5줄 문장 또는 기본 67자소만 작성하면 8벌식 <code>layout_rules.json</code>, 쌍자음·복합모음 자동 합성, Style DNA 계측으로 현대 한글 11,172자 및 영문·숫자·기호를 완성합니다.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/icons/f3.svg" width="32" align="left" hspace="10" alt="초고속 WASM 실시간 시편 &amp; 스타일 튜너" />
      <strong>초고속 WASM 실시간 시편 &amp; 스타일 튜너</strong><br/><br/>
      입력 문장만 <code>&lt;20ms</code>로 Subset TrueType을 컴파일해 브라우저 <code>FontFace</code>에 즉시 로드하며, 굵기·기울기·자간·흔들림(Jitter) 조절과 클릭 즉시 개별 글자 덮어쓰기를 제공합니다.
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/icons/f4.svg" width="32" align="left" hspace="10" alt="순수 Rust TrueType(.ttf) 컴파일러 &amp; 100점 검증" />
      <strong>순수 Rust TrueType(<code>.ttf</code>) 컴파일러 &amp; 100점 검증</strong><br/><br/>
      외부 서버 없이 브라우저에서 직접 <code>OS/2</code> Korean Wansung(bit 19), 한/영 UTF-16BE <code>name</code>, <code>cmap</code>, <code>kern</code>, Flatten/Composite(11,172자 ~644KB) <code>.ttf</code>를 빌드·검증하고 즉시 다운로드합니다.
    </td>
  </tr>
</table>

---

## 🔄 아키텍처 및 워크플로

<div align="center">

![MOA Type (모아) Architecture & Workflow](./docs/assets/architecture.svg)

</div>

---

## 📌 프로젝트 개요

**MOA Type (모아) v3.0**은 백엔드 서버와 JavaScript/Python 런타임 의존성을 완전히 제거하고, **코어 폰트 공학 엔진(`moa-engine`)과 전체 스튜디오 웹 UI(`moa-web`, Leptos 0.7)를 100% 순수 Rust + WebAssembly로 구현**한 로컬 우선(Local-First) 한글 활자 공방입니다.

방문자는 [https://ll7098ll.github.io/moa-type/](https://ll7098ll.github.io/moa-type/)에 접속하는 것만으로 **로그인·서버 전송·대기 시간 없이** 자기 손글씨로 Windows·macOS·아래아한글(HWP)에 바로 설치되는 `.ttf` 폰트를 제작해 다운로드할 수 있습니다.

### 주요 기능 요약

| 영역 | 지원 범위 |
| --- | --- |
| **문장 작성실 (Golden 5-Line)** | 한글 2줄 + 영문 소문자/대문자 팬그램 + 숫자·기호에서 초·중·종성 자동 분리, 67자소 파생 합성, Style DNA 계측 |
| **자소·글자 공방** | Quick 67자소, Pro 8벌식 344자소, ASCII·한국어 문장부호 108자, 개별 한글 음절 직접 덮어쓰기(Override) |
| **브라우저 종이 서식 스캔실** | A4 PDF 서식 다운로드(Quick 67 · 골든 5줄 · 영문/기호 · Pro 344) → 사진/스캔 업로드 → 4모서리 마커 자동 원근 보정(수동 4점 폴백) + 파란색 가이드 제거 + 벡터 윤곽선 추출 |
| **라이브 시편실 & 튜너** | `<20ms` Rust WASM Subset TTF 컴파일, 자유 입력·워터폴(16~72px)·실사용 목업(책/포스터), 굵기·기울기·자간·흔들림 실시간 조정 |
| **순수 Rust `.ttf` 컴파일러** | SFNT 체크섬, `head`, `hhea`, `maxp`, `OS/2` Wansung bit 19, `hmtx`, `cmap` Format 4, 32-bit `loca`, `glyf`(Flatten & Composite ~644KB), 한/영 `name`(0x0409/0x0412), `post`, `kern` |
| **100점 바이너리 검증 & 백업** | 빌드 직후 6개 표준 항목 자동 검증 + 30자 충돌 QA 실물 렌더링, `localStorage` 영속화 및 `.moa.json` 백업/복원 |

---

## 🚀 바로 사용하기 & 로컬 개발 (Quick Start)

### 1. 설치 없이 바로 사용 (GitHub Pages)
👉 **[https://ll7098ll.github.io/moa-type/](https://ll7098ll.github.io/moa-type/)** 에서 즉시 실행됩니다. 모든 손글씨 데이터와 컴파일 연산은 100% 사용자 브라우저 메모리 안에서만 처리됩니다.

### 2. 로컬에서 Rust로 빌드 및 실행

#### 요구 사항
- **Rust** (`stable`) + **`wasm32-unknown-unknown`** 타깃
- **[Trunk](https://trunkrs.dev/)** (`cargo install --locked trunk`)

```bash
# 1. 저장소 클론 및 WASM 타깃 추가
git clone https://github.com/ll7098ll/moa-type.git
cd moa-type
rustup target add wasm32-unknown-unknown

# 2. 코어 폰트 엔진 단위·통합 테스트 실행
cargo test -p moa-engine -- --nocapture

# 3. 로컬 웹 개발 서버 실행 (http://127.0.0.1:8080)
cd crates/moa-web
trunk serve --open
```

Windows에서는 루트의 **`start.bat`** 을 더블클릭해 바로 실행할 수도 있습니다.

---

## 🛠️ 기술 스택 & 프로젝트 구조

- **Language & Runtime**: **100% Rust (Edition 2021)** → **WebAssembly (`wasm32-unknown-unknown`)**
- **Core Font Engine (`crates/moa-engine`)**: `serde`, `serde_json` (외부 C/C++/Python 폰트 라이브러리 의존성 0개 — SFNT/TrueType 바이너리 컴파일러·8벌식 조합기·Homography 스캐너·Validator 자체 구현)
- **Web UI (`crates/moa-web`)**: `Leptos 0.7` (CSR), `wasm-bindgen`, `web-sys`, `Trunk`, Swiss-Korean Neo Type Foundry CSS (`BRAND.md`)

```text
moa-type/
├── Cargo.toml                       # Rust Cargo Workspace (moa-engine + moa-web)
├── README.md                        # 프로젝트 개요 및 빠른 시작
├── BRAND.md                         # MOA Type (모아) 공식 브랜드 CI 가이드라인
├── PLAN.md                          # PRE-FLIGHT 개발 계획서 및 회고
├── start.bat                        # Windows 원클릭 Trunk 로컬 실행기
├── crates/
│   ├── moa-engine/                  # 순수 Rust 코어 폰트 공학 엔진 (네이티브 테스트 & WASM 공용)
│   │   ├── data/                    # ksx1001.txt (2,350자), layout_rules.json (8벌식 슬롯 규칙)
│   │   ├── examples/emit_samples.rs # KS X 1001 Flatten & 11,172 Composite 실물 .ttf 추출 예제
│   │   └── src/
│   │       ├── models.rs            # StrokeData, GlyphRecord, StyleDNA, ProjectMeta, ValidationReport
│   │       ├── hangul.rs            # 유니코드 11,172 분해/조합, KS X 1001/2780, Quick 67, Pro 344, 골든 5줄
│   │       ├── freehand.rs          # 순수 Rust 가변 필압 캘리그라피 리본 & RDP 단순화
│   │       ├── geometry.rs          # 슬롯 변환(Thin-bar 가드), StyleDNA·기울기·흔들림, CW 와인딩 보정
│   │       ├── composer.rs          # 8벌식 문맥 판별, Pro/Quick/Override 우선순위, 비례폭 계산
│   │       ├── extractor.rs         # 골든 5줄 초·중·종성 분리, 쌍자음/복합모음 합성, StyleDNA 계측
│   │       ├── demo_seed.rs         # 175자 스타터 손글씨 절차적 시드
│   │       ├── ttf.rs               # TrueType(.ttf) 바이너리 컴파일러 (Flatten/Composite, OS/2, name, cmap, kern)
│   │       ├── validator.rs         # 100점 바이너리 TTF 검증기 (SFNT 체크섬, Wansung, 한/영 name, cmap)
│   │       └── scanner.rs           # 3×3 Homography 원근 보정, 그림자 제거 이진화, 윤곽선 벡터화
│   └── moa-web/                     # 100% Rust Leptos 0.7 WebAssembly 스튜디오 UI
│       ├── index.html & Trunk.toml  # Trunk 번들링 및 웹 폰트 로드
│       ├── style/main.css           # BRAND.md 기반 Swiss-Korean Neo Type Foundry 디자인 시스템
│       ├── public/                  # 파비콘 및 브랜드 SVG 심볼
│       └── src/
│           ├── state.rs             # Hash 라우터, localStorage 영속화, 동적 FontFace 로더, 파일 다운로드
│           ├── components/          # BrandMark, DrawingCanvas(필압 캔버스), Public/Atelier 레이아웃, 모달(⌘K)
│           └── pages/               # Landing, Projects, Overview, Sentence, Glyphs, Playground, Scanner, Export
├── docs/                            # 아키텍처, API 명세, 사용자·개발·테스트·배포 문서 및 SVG 도식
└── .github/                         # Rust CI 검증, GitHub Pages 자동 배포 워크플로, 이슈·PR 양식
```

---

## ✅ 검증 (Verification)

```bash
# 1. 코어 엔진 단위·통합 테스트 (11,172 라운드트립, <20ms 시편, KS X 1001 Flatten, 11,172 Composite, 스캐너)
cargo test -p moa-engine -- --nocapture

# 2. Leptos WebAssembly 타깃 타입·빌드 검증
cargo check --target wasm32-unknown-unknown -p moa-web

# 3. 프로덕션 WebAssembly 번들 빌드
cd crates/moa-web
trunk build --release --public-url /moa-type/
```

`moa-engine`이 생성한 실물 `.ttf` 바이너리(`KS X 1001 Flatten` 931KB / `11,172자 Composite` 644KB)는 Python `fontTools` 바이너리 라운드트립과 FreeType(Pillow) 한글 실물 렌더링 교차검증까지 100/100점으로 통과했습니다. 자세한 내용은 [테스트 안내 (docs/TESTING.md)](./docs/TESTING.md)를 참고하세요.

---

## 📚 상세 문서 (Documentation)

| 카테고리 | 문서 링크 | 설명 |
| --- | --- | --- |
| **문서 허브** | [docs/README.md](./docs/README.md) | 전체 문서 색인 및 Mermaid 도식 안내 |
| **사용자 가이드** | [docs/USER_GUIDE.md](./docs/USER_GUIDE.md) | 골든 5줄 작성, 자소 공방, 종이 스캔, 시편 튜닝, OS별 `.ttf` 설치 방법 |
| **시스템 아키텍처** | [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | `moa-engine` + `moa-web` Rust WASM 구조, 8벌식 조합 및 TrueType 바이너리 설계 |
| **엔진 API 레퍼런스** | [docs/API_REFERENCE.md](./docs/API_REFERENCE.md) | `moa-engine` Rust 공개 API 및 데이터 모델 규격 |
| **개발자 가이드** | [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) | Rust/Trunk 개발 환경 구성, 디렉터리 규약, 확장 포인트 |
| **테스트 & 품질** | [docs/TESTING.md](./docs/TESTING.md) | `cargo test` 스위트, `fontTools`/FreeType 교차검증, 100점 Font Validator 기준 |
| **배포 가이드** | [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) | GitHub Actions Rust WASM 빌드 및 GitHub Pages 자동 배포 |
| **브랜드 & 기획** | [BRAND.md](./BRAND.md) · [PLAN.md](./PLAN.md) | 공식 브랜드 CI 가이드 및 PRE-FLIGHT 개발 계획서 |

---

## 🤝 기여 · 보안 · 라이선스

[기여 안내](./CONTRIBUTING.md) · [보안 안내](./SECURITY.md) · [변경 기록](./CHANGELOG.md) · [외부 라이브러리 및 출처](./THIRD_PARTY_NOTICES.md)

이 프로젝트의 소스 코드는 [MIT License](./LICENSE)를 따릅니다. MOA Type을 사용해 제작한 손글씨 폰트(`.ttf`)의 저작권은 전적으로 폰트를 작성한 사용자 본인에게 귀속됩니다.
