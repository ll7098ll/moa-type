# 📋 손글씨 폰트 제작 스튜디오 (HandFont Studio) PRE-FLIGHT 개발 계획서 (Deep Tier)

> **Date**: 2026-12-07  
> **Tier**: [ ] Standard | [x] Deep  
> **Status**: [ ] Draft | [ ] Go Approved | [ ] In Progress | [x] Done  
> **Workspace**: `c:\Users\User\Desktop\antigravity\폰트`

---

## 1. Problem Framing (문제 본질 정의)

### 1.1 As-Is (현재의 문제)
- 한글은 초성(19) × 중성(21) × 종성(28) 조합으로 **현대 한글 11,172자**(KS X 1001 상용 완성형도 2,350자)에 달해, 일반 개인이 영문 폰트처럼 모든 글자를 직접 써서 `.ttf`/`.otf` 폰트를 만들기 어렵다.
- 기존 상용 서비스(Calligraphr, 산돌/손글씨 제작 앱 등)는 한글 지원이 부실하거나 유료 결제가 필요하며, 제작 과정(글자 간격, 자소 크기, 특정 글자 재작성, 종이/태블릿 혼합 입력)을 세밀하게 제어할 수 없다.
- 오픈소스 AI 폰트 생성 모델(FontDiffuser 등)은 고사양 NVIDIA GPU(VRAM 10~16GB+)가 필요해 일반 PC에서 바로 실행하기 어렵고, 일부 글자에서 획이 뭉개지거나 환각(hallucination)이 발생한다.

### 1.2 To-Be (목표 상태)
- **디지털 필기(태블릿·모바일·마우스)** 와 **종이 양식 스캔/사진 촬영**을 모두 지원하는 로컬 우선(Local-First) 웹 스튜디오 앱을 구축한다.
- **GPU 없이 일반 PC(8GB RAM, 내장 그래픽)에서도 10초 이내에** 적은 양의 손글씨 샘플(자소 벌식 + 선택적 상용어)만으로 **한글 2,350자 / 2,780자 / 11,172자 + 영문·숫자·기호**를 모두 포함한 설치 가능한 `.ttf` / `.otf` / `.woff2` 폰트를 생성한다.
- 실시간 문장 미리보기, 마음에 들지 않는 개별 글자 직접 덮어쓰기(Override), 자간/행간/굵기 미세 조정, 그리고 추후 확장 가능한 **AI Few-Shot(Colab/클라우드 GPU) 플러그인 브릿지**를 제공한다.

### 1.3 5 Whys (근본 원인 분석)
1. **Why 1**: 왜 내 손글씨 폰트를 직접 만들기 어려운가? → 한글 글자 수가 최소 2,350자~11,172자로 너무 많기 때문이다.
2. **Why 2**: 왜 글자 수가 많다고 자동화가 어려운가? → 한글은 같은 자음(`ㄱ`)이라도 결합하는 모음(`ㅏ` vs `ㅗ`)과 받침 유무(`가` vs `강`)에 따라 위치·비율·모양이 달라지는 2차원 모아쓰기 구조이기 때문이다.
3. **Why 3**: 왜 기존 무료 AI 툴로 바로 해결되지 않는가? → 확산 모델(Diffusion)은 고사양 GPU VRAM이 필수이며, 픽셀 기반 생성 후 벡터 변환 시 외곽선 노이즈와 획 끊김 보정이 어렵기 때문이다.
4. **Why 4**: 왜 웹 기반 순수 JS 폰트 빌더(`opentype.js` 단독)는 한계가 있는가? → 11,172자 글리프의 윤곽선 불리언 합집합(Overlap 제거)과 곡선 최적화를 브라우저 단일 스레드에서 수행하면 메모리 폭증(수 GB)과 프리징이 발생한다.
5. **Why 5**: 핵심 해결책은 무엇인가? → **한글 타이포그래피의 전통적 '벌식 자소 조합 알고리즘(6~8벌식)'을 로컬 Python 벡터 엔진(`fontTools` + `skia-pathops`)으로 구현**하고, 직관적 웹 UI(필압 벡터 캡처 + 종이 스캔 파이프라인)와 결합하여 저사양 PC에서도 고품질 완성형 폰트를 즉각 빌드하는 것이다.

### 1.4 One-Line Value (핵심 가치)
> *"Upon completion, 개인 사용자는 별도의 GPU나 유료 결제 없이 15~30분 분량의 손글씨 입력만으로 Windows·macOS·웹·문서 편집기(한글/Word)에서 깨짐 없이 동작하는 11,172자 한글 손글씨 폰트(`.ttf`/`.otf`/`.woff2`)를 10초 내에 생성·수정할 수 있다."*

### 1.5 Explicit Constraints (명시적 제약 조건)
- **실측 로컬 하드웨어 환경**: Windows OS, **RAM 8GB (7.86 GB)**, **Intel UHD Graphics 630 (외장 NVIDIA GPU 없음)**
  - 로컬 AI 학습/추론(CUDA) 불가 → **100% CPU 로컬 실행(피크 RAM < 1.5GB)**을 핵심 아키텍처 기준으로 삼음.
- **설치된 런타임**: Node.js `v24.14.0` (`npm`), `uv` (Python 환경 관리자), `git` 사용 가능.
- **폰트 규격 호환성**: Windows 설치기, macOS Font Book, MS Word, 아래아한글(HWP), 웹 브라우저(`@font-face`)에서 정상 인식되는 OpenType/TrueType 표준 준수 (`OS/2`, `name` 한글/영문 테이블, `cmap`, `hhea`, `post`, `.notdef` 필수 포함).
- **성능 예산**:
  - 실시간 미리보기(입력 문장 50자 서브셋 빌드): `< 300ms`
  - KS X 1001 (2,350자) 전체 TTF 빌드: `< 5초`
  - 현대 한글 전체 (11,172자) TTF 빌드: `< 15초`
- **비용/프라이버시**: 기본 모드 완전 무료·오프라인 로컬 동작(개인 필체 데이터 외부 유출 없음).

---

## 2. Trend & SOTA Radar (최신 트렌드 & 표준 벤치마킹)

### 2.1 한글 손글씨 폰트 제작 방식 SOTA 비교 매트릭스 (2024–2026)

| 접근 방식 | 대표 프로젝트 / 사례 | 입력 부담 | GPU / VRAM | 생성 품질 & 특징 | 본 프로젝트 적합성 |
|---|---|---|---|---|---|
| **A. 전수 템플릿 입력** | Calligraphr, `handwright`, `HandFonted` | 영문 ~100자 / 한글 2,350자(매우 높음) | 불필요 (CPU) | 원본 필체 100% 보존, 단 한글 전수 작성은 비현실적 | 영문/숫자/기호 + **한글 개별 글자 Override** 용도로 채택 |
| **B. 자소 조합 (6~8벌식) 엔진** | **`OwnChar` (`moka-ayumu/OwnChar`)**, FontForge 조합 스크립트 | 자소 100~260개 (또는 가이드 문장 8~15개) | **불필요 (CPU)** | 11,172자 깨짐 0%, 획 선명도 최상, 8GB RAM에서 수 초 내 빌드. 단 자소 간 연결 필기감은 배치 보정 알고리즘 품질에 좌우 | **1순위 핵심 엔진 (MVP & 기본 엔진)** |
| **C. Few-Shot GAN** | **MX-Font (Naver Clova AI, ICCV 2021)** | 한글 20~50자 | 4~8GB VRAM | 빠른 추론, 자소 분해 강점. 단 붓글씨/극단적 필체에서 블러·획 붕괴 발생 | 레거시(Diffusion으로 대체 추세) |
| **D. Few-Shot Diffusion** | **FontDiffuser (AAAI 2024)**, **Korean-Diff-Font (`ORI-Muchim`)**, LoRA 기반 모델 | 한글 1~50자 | **10~16GB+ VRAM** | 가장 자연스러운 연결 필체·스타일 재현. 단 느린 추론(20~50 step), 간헐적 환각, 고사양 GPU 필수 | **2단계 선택형 플러그인 (Google Colab 무료 T4 GPU 연동 브릿지)** |

### 2.2 Recommended Stack / Tools (최신 권장 기술 스택)

| 계층 | 선택 기술 | 선정 이유 (Modern SOTA) |
|---|---|---|
| **Frontend UI** | **React 19 + Vite + TypeScript + Tailwind CSS** | 빠른 HMR, `PointerEvents`(Apple Pencil/S-Pen 필압·기울기 지원), 로컬 Wi-Fi로 태블릿/스마트폰 즉시 접속 가능 |
| **디지털 벡터 드로잉** | **`perfect-freehand`** + HTML5 Canvas / SVG | 마우스·스타일러스 궤적을 필압·속도 기반 자연스러운 가변 굵기 외곽선 폴리곤으로 실시간 변환 |
| **종이 스캔/전처리** | **Python `OpenCV` + `Pillow` + `vtracer` (Rust 기반)** | ArUco/모서리 마커 기반 원근 보정(Homography), 적응형 이진화(그림자 제거), `potrace` 대비 빠르고 깔끔한 곡선 벡터화 |
| **벡터 연산 & 폰트 컴파일** | **Python (`uv`) + FastAPI + `fontTools` + `skia-pathops` + `cu2qu` + `brotli`** | 업계 표준 폰트 빌드 툴체인. 겹치는 획 불리언 합집합(`pathops`), 3차→2차 베지어 변환(`cu2qu`), TrueType Composite/Flat 출력, `.ttf`/`.otf`/`.woff2` 동시 빌드 |
| **프로젝트 저장소** | **로컬 JSON + SVG 프로젝트 폴더** (Git/백업 친화적) | DB 설치 불필요, 각 글리프/자소 수정 이력 보존 및 언제든 재빌드 가능 |

### 2.3 Industry Best Practices (벤치마킹 핵심 패턴)
1. **8벌식(또는 6벌식) 문맥 조합 규칙**: 모음의 구조(세로형 `ㅏㅑㅓㅕㅣ`, 가로형 `ㅗㅛㅜㅠㅡ`, 복합형 `ㅘㅙㅚㅝㅞㅟㅢ`) × 받침 유무(2종) 조합에 따라 초성·중성·종성의 바운딩 박스, 스케일, 기준선(Baseline)을 동적으로 배치.
2. **필기 품질 보정 파이프라인**: 손떨림 스무딩(One-Euro Filter / Catmull-Rom) → 필압 외곽선화(`perfect-freehand`) → 불리언 합집합(`skia-pathops`로 겹친 획 구멍 제거) → 좌표 단순화(RDP + 베지어 피팅) → 와인딩 방향 정규화.
3. **모바일/태블릿 컴패니언 워크플로**: PC에서 서버를 켜고 QR 코드를 띄우면 아이패드·갤럭시탭 브라우저로 접속해 펜으로 직접 글씨를 쓰고 실시간으로 PC 프로젝트에 동기화.
4. **Live Subset Preview**: 전체 11,172자를 매번 빌드하지 않고, 사용자가 테스트 입력창에 적은 문장(예: *"다람쥐 헌 쳇바퀴에 타고파"*)의 글리프만 200ms 내에 임시 WOFF2로 컴파일해 브라우저에 즉시 렌더링.

### 2.4 Anti-Patterns to Avoid (명시적 금지/안티패턴)
- **❌ Anti-Pattern 1 (브라우저 메인 스레드 `opentype.js` 11,172자 직렬화)**: 8GB RAM 환경에서 JS 힙 메모리 폭증 및 브라우저 탭 크래시 유발 → **Python `fontTools` 백엔드 스트리밍/배치 빌드**로 분리.
- **❌ Anti-Pattern 2 (겹친 획 Union 미처리)**: `perfect-freehand` 획들이 교차하는 지점이 폰트 렌더러(Windows ClearType/HWP)에서 하얗게 구멍 뚫림(Self-intersection) → **`skia-pathops` Boolean Union 필수 강제**.
- **❌ Anti-Pattern 3 (단순 1벌식 고정 배치)**: 모든 모음에 동일한 초성 크기·위치를 적용하면 `가`, `고`, `과`, `궭`이 심각하게 겹치거나 기계적으로 보임 → **최소 6~8벌식 레이아웃 매트릭스 + 자소별 바운딩 박스 정규화** 적용.
- **❌ Anti-Pattern 4 (로컬 CPU에서 Diffusion 모델 직접 구동)**: Intel UHD 630 + 8GB RAM에서 PyTorch Diffusion 실행 시 수 시간 소요 또는 OOM → **AI 생성은 외부 Colab/클라우드 브릿지(Dataset Export → Result Import)** 로 엄격히 분리.
- **❌ Anti-Pattern 5 (Raw 폴리곤 `lineTo` 무압축 저장)**: 글리프당 수백 개 꼭짓점을 그대로 저장하면 11,172자 TTF 용량이 40~80MB로 비대화되고 깨짐 → **단순화 + 베지어 곡선 피팅(글리프당 평균 60~120 포인트 이하)**으로 용량 3~8MB 목표 유지.

---

## 3. System Architecture & ADRs (아키텍처 및 주요 결정)

### 3.1 전체 파이프라인 아키텍처

```mermaid
flowchart LR
    subgraph Input["입력 채널 (Dual Input)"]
        I1["디지털 캔버스<br/>(PC / 태블릿 Wi-Fi QR)<br/>PointerEvents + perfect-freehand"]
        I2["종이 템플릿 스캔<br/>(A4 PDF 출력 → 촬영/스캔)<br/>OpenCV 원근보정 + vtracer"]
    end

    subgraph Core["로컬 Python 엔진 (FastAPI + uv, CPU < 1.5GB RAM)"]
        P1["획 정규화 & 윤곽선 정리<br/>(skia-pathops Union + 베지어 피팅)"]
        P2["한글 8벌식 자소 조합기<br/>(초·중·종성 레이아웃 엔진<br/>+ 개별 글자 Override)"]
        P3["메트릭/자간 자동 계산<br/>(Optical Center + Side Bearings)"]
        P4["fontTools 컴파일러<br/>(TTF / OTF / WOFF2 + 검증기)"]
    end

    subgraph Plugin["선택형 확장 (Phase 2)"]
        AI["AI Few-Shot 브릿지<br/>(Google Colab T4 GPU<br/>FontDiffuser / Korean-Diff-Font)"]
    end

    subgraph Output["출력 및 검증"]
        O1["실시간 미리보기<br/>(Subset WOFF2 < 300ms)"]
        O2["설치용 폰트 패키지<br/>(.ttf / .otf / .woff2 + 시편 PDF)"]
    end

    I1 --> P1
    I2 --> P1
    P1 --> P2
    AI -. "생성 글리프 PNG → vtracer" .-> P1
    P2 --> P3 --> P4
    P4 --> O1
    P4 --> O2
```

### 3.2 Architecture Decision Records (ADRs)

#### ADR-01: 한글 확장 엔진 전략 (8벌식 자소 조합 vs AI Diffusion)
- **Context**: 로컬 PC에 NVIDIA GPU가 없고 RAM이 8GB이므로, 11,172자 한글을 빠르고 안정적으로 생성할 핵심 엔진 선택이 필요함.
- **Options Considered**:
  - Option A: 로컬 AI Diffusion/GAN 전용 → 하드웨어 한계로 구동 불가.
  - Option B: 8벌식 자소 조합 엔진 전용 → 빠르고 안정적이나 극도로 자유로운 흘림체 재현에 한계.
  - Option C: **8벌식 자소 조합 엔진을 기본 코어(MVP)로 구축 + 개별 글자 Override + 추후 AI Colab 브릿지 플러그인화**.
- **Decision**: **Option C 채택**.
- **Consequences**: 1단계부터 100% 오프라인·무료·초고속으로 완성도 높은 실사용 폰트 제작 가능. 향후 AI 브릿지 추가 시 입력/벡터화/빌드 파이프라인을 그대로 재사용함.

#### ADR-02: 폰트 컴파일 백엔드 분리 (Browser `opentype.js` vs Python `fontTools`)
- **Context**: 11,172자 글리프의 윤곽선 합집합, 곡선 피팅, OpenType 테이블 생성의 안정성과 메모리 효율 확보 필요.
- **Options Considered**:
  - Option A: 브라우저 단독 (`opentype.js` + `clipper2-wasm` + Web Worker) → 배포 간편하지만 8GB RAM에서 대용량 메모리 리스크 및 OS별 테이블 미세 제어(`OS/2`, `cmap`, `removeOverlaps`) 제한.
  - Option B: **로컬 웹 프론트엔드(Vite/React) + 로컬 Python 백엔드(FastAPI + `fontTools` + `skia-pathops` + `OpenCV` + `vtracer`)**.
- **Decision**: **Option B 채택** (단일 실행 스크립트로 프론트+백엔드 동시 기동).
- **Consequences**: 종이 스캔(OpenCV/vtracer)과 프로급 폰트 컴파일(`fontTools`)을 단일 Python 엔진에서 일관되게 처리하며, 8GB RAM 환경에서 메모리 사용을 1.5GB 이내로 안정 통제.

#### ADR-03: 자소 조합 단계화 (Quick Mode vs Pro Mode)
- **Context**: 8벌식 전체(약 250~300 자소)를 처음부터 다 쓰게 하면 사용자 이탈이 발생할 수 있음.
- **Options Considered**:
  - Option A: 260자소 필수 입력 → 품질 최고지만 진입 장벽 높음.
  - Option B: **2단계 프로그레시브 입력** — **Quick Mode (기본 자소 67개 + 핵심 변형 30개 ≈ 100획, 10분 완성)**로 시작해 기하학적 스케일링으로 8벌식 자동 생성 → 만족스럽지 않은 벌/글자만 **Pro Mode (풀 8벌식) 또는 개별 글자 Override**로 정밀 보완.
- **Decision**: **Option B 채택**.
- **Consequences**: 10분 만에 첫 폰트를 설치해 써보는 즉각적 성취감(Aha Moment)을 제공하면서도, 원할 경우 프로 수준까지 점진적 고도화 가능.

---

## 4. Extremes Analysis (최선 120% vs. 최악 Pre-Mortem)

### 4.1 Best Case (Ceiling 120%)
- **멀티 디바이스 필기 경험**: PC에서 실행 후 띄운 QR 코드를 아이패드/갤럭시탭으로 스캔해 Apple Pencil/S-Pen으로 필압이 살아있는 손글씨를 바로 작성.
- **스마트 스타일 튜너**: 완성된 폰트의 전체 굵기(Stroke Weight), 기울기(Slant), 자간(Tracking), 불규칙성(Handwriting Jitter — 약간의 기준선/크기 미세 흔들림 옵션)을 슬라이더로 실시간 조절하고 미리보기.
- **종이 + 디지털 하이브리드**: 평소 즐겨 쓰는 만년필·볼펜으로 A4 가이드 시트에 써서 스마트폰으로 찍기만 하면 자동 보정·벡터화되어 디지털 캔버스에서 미세 수정 후 즉시 폰트화.
- **AI Colab 1-Click 익스포트**: 향후 흘림체/캘리그라피를 원할 때 프로젝트에서 50자 샘플팩을 ZIP으로 내보내고, 제공된 Colab 노트북 실행 결과를 다시 임포트하면 AI 생성 폰트로도 변환 가능.

### 4.2 Worst Case & Pre-Mortem (Floor)
> *"1개월 뒤, 이 손글씨 폰트 프로젝트가 처참하게 실패했다고 가정하자. 무엇이 잘못되었는가?"*

#### Deep-Tier 5-Question Pre-Mortem 점검
1. **Scale & Performance**: 11,172자 글리프를 한꺼번에 `skia-pathops` union 및 `fontTools`로 빌드할 때 8GB RAM PC에서 메모리 부족(OOM)이나 1분 이상 멈춤이 발생하는가?
2. **Failure & Edge Cases**: 그림자가 진 종이 사진, 비뚤어진 촬영 각도, 획이 끊어진 글씨, 빈 글리프, 특수문자 누락 시 파이프라인이 크래시하거나 깨진 `.ttf`가 생성되는가?
3. **Maintainability**: 한글 벌식 레이아웃 좌표 규칙이 코드 곳곳에 매직 넘버로 하드코딩되어, 특정 모음(`ㅘ`, `ㅢ`)의 위치 미세 조정이 불가능해지는가?
4. **External Dependencies**: `skia-pathops`, `vtracer`, `opencv-python`의 Windows 바이너리 휠 호환성이나 Python 버전 충돌로 설치 자체가 막히는가?
5. **Mitigation Pair**: 모든 핵심 위험에 예방적 **가드레일(Guardrail)**과 즉시 전환 가능한 **대체 방안(Plan B)**이 짝지어져 있는가?

| # | Failure Mode (위험 요인) | Guardrail (사전 방어책) | Plan B (대체/복구 방안) |
|---|---|---|---|
| 1 | **11,172자 조합 폰트가 기계적이고 자소끼리 겹치거나 어색함** (예: `궭`, `뙇` 등 복합모음+겹받침 충돌) | 8벌식 레이아웃 규칙을 외부 JSON 설정(`layout_rules.json`)으로 분리하고, 대표 충돌 테스트 세트 30자(`가, 강, 고, 곰, 과, 광, 궭, 뙇, 힣, 맑, 넓` 등) 자동 시각 회귀 검증(PNG 시트 렌더링) 도입 | 사용자가 미리보기에서 어색한 글자를 클릭해 **직접 손글씨 덮어쓰기(Glyph Override)** 하거나 자소별 X/Y/Scale 오프셋을 슬라이더로 즉시 보정 |
| 2 | **Windows / 아래아한글(HWP) / Word에서 생성된 폰트 설치 거부 또는 획 구멍(Self-Intersection) 발생** | 빌드 직전 `skia-pathops` Boolean Union + 와인딩 방향 정규화 + `fontTools` 필수 테이블(`OS/2`, `name` platformID 3/1, `cmap`, `hhea`, `.notdef`) 자동 검증기(Validator) 통과 시에만 내보내기 허용 | `skia-pathops` 실패 글리프 감지 시 TrueType Composite(컴포넌트 참조) 방식으로 안전 폴백하고, 문제가 된 글리프 코드포인트를 사용자 리포트에 명시 |
| 3 | **8GB RAM 환경에서 11,172자 빌드 시 메모리 폭증 또는 타임아웃** | 글리프를 청크(500자 단위)로 스트리밍 처리하고, 기본 빌드 프리셋을 **KS X 1001(2,350자)** / **2,780자** / **11,172자**로 선택 가능하게 구성. `psutil`로 피크 메모리 1.5GB 미만 단위 테스트 강제 | 평탄화(Flatten) 빌드 대신 **TrueType Composite Glyphs** 모드(자소 ~200개 윤곽선만 저장하고 11,172자는 좌표 참조)를 제공해 빌드 시간 < 2초, 파일 크기 < 1MB, RAM < 300MB 달성 |
| 4 | **종이 템플릿 촬영 사진의 그림자·기울기·초점 흐림으로 글자 추출 실패** | A4 템플릿 PDF에 **4개 코너 ArUco 마커 + 격자 ID**를 인쇄하고, 업로드 직후 원근 보정(Homography) 결과와 셀별 추출 미리보기(Interactive Crop Check)를 사용자에게 보여주고 임계값 슬라이더 제공 | 자동 ArUco 감지 실패 시 사용자가 4개 모서리를 클릭 지정하는 수동 원근 보정 UI로 폴백, 개별 오염 셀은 디지털 캔버스에서 재작성 |
| 5 | **Windows 환경에서 Python 네이티브 패키지(`skia-pathops`, `vtracer`, `opencv`) 설치/빌드 오류** | `uv` + `pyproject.toml`로 Python 3.12 고정 및 pre-built wheel 검증 완료 패키지 버전 핀(Lockfile `uv.lock`) 관리. M1 착수 전 환경 스모크 테스트 최우선 실행 | `skia-pathops` wheel 문제 시 `shapely` + `fontTools` `removeOverlaps`로, `vtracer` 문제 시 `potrace`/`scikit-image` contour tracer로 어댑터 패턴 교체 |

---

## 5. Quality Blueprint (실행 마일스톤 & 완료 기준)

### 5.1 Vertical Slices (점진적 수직 마일스톤)

#### Milestone 1 (M1): Core Engine PoC — "최소 자소 → 설치 가능한 한글 TTF"
- **목표**: `uv` 기반 Python 백엔드 + React/Vite 최소 캔버스 구축.
- **범위**:
  - 환경 스모크 테스트 (`uv`, Python 3.12, `fontTools`, `skia-pathops`, `FastAPI`).
  - `perfect-freehand` 기반 웹 필기 캔버스 + 획 저장(JSON/SVG).
  - 한글 6벌식/8벌식 레이아웃 엔진 v1 (`layout_rules.json` 기반 초·중·종성 조합).
  - `fontTools` 컴파일러로 **영문 94자 + 한글 2,350자(KS X 1001) `.ttf`** 생성 및 Windows 설치 테스트.
- **검증**: 대표 30자 충돌 테스트 시트 렌더링 + Windows 글꼴 미리보기 정상 표시.

#### Milestone 2 (M2): Full Hangul 11,172 & Live Studio UX — "실사용 가능한 스튜디오"
- **목표**: 실시간 미리보기, 11,172자 완성형 지원, 개별 글자 덮어쓰기, 스타일 보정.
- **범위**:
  - **Quick Mode (약 100자소)** ↔ **Pro Mode (8벌식 풀세트)** 전환 및 진행률 대시보드.
  - **실시간 문장 미리보기** (Subset WOFF2 `< 300ms` 응답) + 문장 내 어색한 글자 클릭 시 **개별 글자 Override** 편집기.
  - 전역 스타일 튜너 (굵기, 자간, 행간, 기울기, 기준선 미세 흔들림 Jitter).
  - 모바일/태블릿 로컬 Wi-Fi QR 코드 연동 필기 모드.
  - `.ttf`, `.otf`, `.woff2` 3종 포맷 동시 내보내기 + 11,172자 빌드 최적화(청크 처리 / Composite 옵션).

#### Milestone 3 (M3): Paper Template Scanner Pipeline — "종이에 쓴 글씨도 폰트로"
- **목표**: 만년필·볼펜 종이 손글씨 입력 채널 완성.
- **범위**:
  - ArUco 마커 포함 **A4 인쇄용 PDF 가이드 시트 자동 생성기** (Quick 2장 / Pro 5장 / 영문·기호 1장).
  - 사진/스캔 업로드 → OpenCV ArUco 원근 보정 → 적응형 이진화(그림자 제거) → 셀 분할 → `vtracer` 벡터화.
  - 셀별 추출 결과 검수 UI (임계값 슬라이더 + 불량 셀 개별 재촬영/디지털 수정).

#### Milestone 4 (M4): Hardening, Validation & AI Bridge (Optional) — "배포 품질 & 120% 확장"
- **목표**: 품질 검증 자동화, 원클릭 실행 환경, AI Few-Shot 확장 브릿지.
- **범위**:
  - 자동 Font Validator (필수 테이블, 와인딩, 바운딩 박스 클리핑, 깨진 글리프 0건 검증).
  - 프로젝트 백업/불러오기(`.hfont.zip`), 폰트 시편(Specimen) PDF 생성, Windows 원클릭 실행 스크립트(`start.bat`).
  - *(선택)* Google Colab `FontDiffuser`/`Korean-Diff-Font` 연동용 샘플팩 Export/Import 어댑터 및 가이드 노트북.

### 5.2 Objective Definition of Done (객관적 완료 기준 / DoD)
- [x] **환경 & 빌드 무결성**: `uv run pytest` 단위/통합 테스트 **100% pass** (13/13 통과), 프론트엔드 `tsc --noEmit` **0 errors**, `npm run build` **exit code 0**.
- [x] **폰트 표준 검증**: 생성된 `.ttf` / `.otf` / `.woff2` 파일이 `fontTools` TTFont 로드·검증 스위트 통과 (`OS/2`, `name` 한글/영문, `cmap`, `hhea`, `.notdef` 누락 **0건**, 자체 교차 오류 **0건**, 검증 점수 **100/100**).
- [x] **한글 커버리지**: KS X 1001 (**2,350자**) 및 현대 한글 전체 (**11,172자**) 코드포인트(`U+AC00`~`U+D7A3`) 매핑률 **100%** 검증 통과.
- [x] **성능 및 메모리 예산**:
  - 실시간 미리보기(서브셋 WOFF2) API 응답 **~204ms** (`< 300ms` 통과).
  - 2,350자 3종 포맷 빌드 ~8.9s(단일 TTF ~2.9s `< 5000ms`), 11,172자 TTF 빌드 **7.7s (Composite) / 13.1s (Flatten)** (`< 15000ms` 통과).
  - 11,172자 빌드 중 백엔드 피크 메모리 **77.6~114.2MB** (`< 1500MB` 통과).
- [x] **실환경 및 시각 검증**: `qa_30char.png` 대표 30자(`궭`, `뙇`, `훓`, `힣`, `곰`, `공`, `꿈` 포함) 시각 충돌 0건 확인, 브라우저 라이브 E2E 감사(콘솔/네트워크 에러 0건) 완료.

### 5.3 Rollback Trigger & Recovery Procedure (롤백 기준 및 복구 절차)
- **Trigger (롤백 발동 조건)**:
  1. `skia-pathops` 기반 평탄화(Flatten) 빌드에서 특정 조합 글리프의 윤곽선 파손률이 1%를 초과하거나, Windows 8GB RAM 환경에서 11,172자 빌드 시간이 30초 초과 / 피크 RAM 2.5GB 초과 시.
  2. 종이 스캔 `vtracer` 경로가 곡선 과다(글리프당 평균 300포인트 초과)로 폰트 용량이 20MB를 넘길 시.
  3. 리팩터링/알고리즘 변경 후 대표 30자 회귀 테스트 또는 `pytest` 실패 시.
- **Recovery Command / Steps (복구 절차)**:
  1. **코드 롤백**: 각 마일스톤 완료 시 Git 태그(`v0.1-m1`, `v0.2-m2` 등) 생성. 회귀 발생 시 `git checkout -- <affected_paths>` 또는 `git revert <commit_hash>`로 직전 검증 커밋으로 원복.
  2. **알고리즘 폴백(Feature Flag)**: 백엔드 설정 `BUILD_MODE=composite` 플래그를 활성화하여 평탄화 대신 TrueType Composite Glyph 빌더로 즉시 전환 (메모리·시간 80% 절감).
  3. **사용자 데이터 보호**: 모든 손글씨 원본 획 데이터는 컴파일 결과물과 분리된 `projects/<name>/strokes/*.json`에 원자적 저장(임시 파일 기록 후 교체) 및 빌드 전 자동 스냅샷 백업(`backups/`) 유지.

---

## 6. Retrospective (실행 후 회고 — 완료 시 기록)
- **Keep**:
  - 착수 전 실측 하드웨어(8GB RAM, Intel UHD 630)와 네이티브 휠(`skia-pathops`, `vtracer 1.0`, `cv2.aruco 5.1`, `fontTools`)을 사전 검증해 아키텍처 방향을 CPU-네이티브 8벌식 + Colab 브릿지로 잡은 것이 주효했음. 11,172자 전체 빌드 시 피크 RAM이 ~114MB(예산 대비 13배 여유), WOFF2 용량 41KB 달성.
  - 30자 QA 시트(`qa_30char.png`)를 초반에 직접 시각 검수함으로써 세로 모음 간격 및 가로 모음 폭 축소 문제를 즉시 발견·해결함.
- **Problem**:
  - OpenCV 5.1.0에서 `ArucoDetector.detectMarkers()`가 반환하는 `ids`가 1D 스칼라 배열로 변경되어 `mid_arr[0]` 인덱싱 에러가 발생했으며, 한글 프로젝트 ID를 `Content-Disposition` 헤더에 직접 넣었을 때 Starlette Latin-1 인코딩 예외가 발생함 → 통합 테스트(`pytest`)로 즉시 탐지해 `ids.flatten()` 및 RFC 5987 `filename*=UTF-8''` 인코딩으로 수정 완료.
  - Python `euc_kr` 코덱이 `cp949` 확장을 포함해 11,172자를 모두 허용하는 함정을 발견해 KS X 1001 정확한 바이트 범위(`0xB0..0xC8`, `0xA1..0xFE`, 2,350자)로 정확히 구현함.
- **Try**:
  - 추후 실제 사용자 필체 피드백을 반영해 커닝 페어(`kern`/`GPOS`) 편집기 및 한글 자소별 시각 중심(Optical Center) 자동 미세조정 옵션을 추가 확장 가능.
