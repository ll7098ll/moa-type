# MOA Type (모아) — Brand Identity Guidelines

> **"몇 줄의 획을 모아, 나의 활자를 짓다."**  
> *"Gather your strokes. Cast your typeface."*

---

## 1. Brand Core (브랜드 본질)

- **공식 국문명**: **모아** (서브 표기: 모아 타입 / 모아 활자 공방)
- **공식 영문명**: **MOA Type** (축약 심볼/코드명: **MOA**)
- **네이밍 유래**: 한글의 가장 과학적인 창제 원리인 **‘모아쓰기(Moasseugi)’**에서 출발했습니다. 흩어진 몇 줄의 손글씨 획에서 초성·중성·종성 자소와 Style DNA를 추출하고, 8벌식 조합 알고리즘으로 정교하게 **모아** 11,172자의 온전한 활자로 주조한다는 의미를 담았습니다.
- **포지셔닝**: **Swiss-Korean Neo Type Foundry** — 외장 GPU나 클라우드 종속 없이 일반 PC에서 누구나 프로급 11,172자 한글·영문 폰트를 직접 짓는 로컬 우선(Local-First) 활자 공방.
- **핵심 키워드**: `모아쓰기(Modular)` · `정밀함(Precision)` · `로컬 주권(Local-First)` · `손끝의 개성(Personal Craft)`

---

## 2. CI Symbol & Logo System (심볼 및 로고)

### 2.1 Em-Square 모아쓰기 심볼 구조
`64 × 64` 정사각형 엠스퀘어(Em-square, 모서리 `rx=15`) 안에 한글 모아쓰기의 3요소와 벡터 앵커를 배치했습니다.

| 조형 요소 | 컬러 | 상징 의미 |
|---|---|---|
| 좌상단 **ㅁ 블록** | Pure White `#FFFFFF` | **초성(L)** — 글자의 첫인상과 활자 격자 프레임 |
| 우측 **세로 획(ㅣ)** | Foundry Cobalt `#2554FF` | **중성(V)** — 정밀한 벡터 곡선과 수직 리듬 |
| 좌하단 **가로 받침(ㅡ)** | Anchor Orange `#FF5C28` | **종성(T)** — 안정적인 무게중심과 창작의 불꽃 |
| 우하단 **원형 노드** | Vector Teal `#14B8A6` | **베지어 앵커 & Style DNA** — 필체를 완성하는 정밀 제어점 |

### 2.2 로고 에셋 목록
- `frontend/public/favicon.svg` — 브라우저 파비콘 (16px~64px 최적화)
- `frontend/public/brand/moa-icon.svg` — 기본 컬러 앱 아이콘 (라이트/공용)
- `frontend/public/brand/moa-icon-dark.svg` — 코발트 반전 앱 아이콘 (다크 배경용)
- `frontend/public/brand/moa-icon-mono.svg` — 모노크롬 흑백 아이콘 (인쇄·시편 PDF용)
- `frontend/public/brand/moa-wordmark.svg` — 가로형 표준 시그니처 (`MOA Type · 모아`, 라이트용)
- `frontend/public/brand/moa-wordmark-dark.svg` — 가로형 표준 시그니처 (다크용)

### 2.3 최소 여백 및 금지 규정
- **최소 여백(Clearspace)**: 심볼 내부 앵커 노드 지름(`10u`) 이상을 사방에 확보합니다.
- **최소 크기**: 웹 UI 아이콘 `20px`, 파비콘 `16px`.
- **금지**: 심볼 비율 왜곡, 임의 그라데이션 적용, 4개 내부 자소 컬러의 임의 치환 금지.

---

## 3. Color System (컬러 테마)

### 3.1 Surface & Neutral Palette
| 토큰명 | 컬러명 | HEX | 용도 |
|---|---|---|---|
| `--color-paper` | Studio Paper | `#F4F5F8` | 메인 캔버스 배경 (눈이 편안한 쿨 스튜디오 톤) |
| `--color-surface` | Pure White | `#FFFFFF` | 카드, 작업 패널, 필기 원고지 바탕 |
| `--color-surface-muted` | Muted Slate | `#E9ECF2` | 보조 탭 트랙, 배지, 비활성 영역 |
| `--color-hairline` | Studio Hairline | `#DCE1EB` | 1px 경계선, 구분선, 입력 필드 테두리 |
| `--color-obsidian` | Deep Obsidian | `#0B0D12` | 다크 프리뷰 배경, 모달 오버레이 |
| `--color-ink` | Type Graphite | `#111318` | 주 텍스트, 기본 버튼, 필기 잉크 |
| `--color-ink-2` | Steel Ink | `#4B5565` | 보조 본문, 레이블 |
| `--color-ink-3` | Muted Ink | `#7D8799` | 캡션, 단축키 힌트, 메타데이터 |

### 3.2 Brand Accent & Hangul Jamo Semantic Trio
| 토큰명 | 컬러명 | HEX | Soft HEX | 용도 |
|---|---|---|---|---|
| `--color-brand` | **Foundry Cobalt** | `#2554FF` | `#EDF2FF` | 주 브랜드 액센트, Primary CTA, **초성(L)** |
| `--color-brand-dark` | Deep Cobalt | `#1B42D8` | — | Primary Hover 상태 |
| `--color-anchor` | **Anchor Orange** | `#FF5C28` | `#FFF1EB` | 보조 액센트, 강조 배지, **중성(V)** |
| `--color-anchor-dark` | Deep Anchor | `#DF4515` | — | Anchor Hover 상태 |
| `--color-teal` | **Vector Teal** | `#0D9488` | `#E6F7F5` | 성공·검증 통과(100/100), **종성(T)** |
| `--color-ochre` | Draft Ochre | `#D97706` | `#FEF3C7` | 경고, 데모 시드 표시 |

---

## 4. Typography (타이포그래피)

| 역할 | 폰트 스택 | 용도 |
|---|---|---|
| **UI & 본문** | `Pretendard Variable`, `Pretendard`, sans-serif | 전체 인터페이스, 버튼, 설명 텍스트 |
| **영문 워드마크 & 디스플레이** | `Space Grotesk`, `Pretendard`, sans-serif | `MOA Type` 로고타입, 히어로 영문 헤드라인 |
| **시편·문학 프리뷰** | `Gowun Batang`, `Noto Serif KR`, serif | 감성 국문 헤드라인, 실시간 시편 폴백 |
| **기술 수치 & 코드포인트** | `JetBrains Mono`, monospace (`tabular-nums`) | `U+AC00`, `11,172`, `WOFF2 ms`, `⌘K` |

---

## 5. Voice & Copywriting (보이스 & 톤)

- **명쾌하고 신뢰감 있는 장인의 어조**: 과장된 AI 마케팅 용어 대신, 실제 타이포그래피·활자 공방의 구체적 수치와 언어를 사용합니다.
- **표준 표기**:
  - 브라우저 타이틀: `MOA Type (모아) — 몇 줄의 획을 모아, 11,172자의 활자를 짓다`
  - 기본 제작자 메타데이터: `MOA Type Studio`
  - 시편 PDF 푸터: `Cast with MOA Type (모아)  |  License: ...`
  - A4 스캔 템플릿 헤더: `MOA Type (모아) ArUco Grid`
  - 프로젝트 백업 파일: `.hfont.zip` (기존 호환성 유지를 위해 확장자는 유지)
