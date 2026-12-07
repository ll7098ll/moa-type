# 시스템 아키텍처 (Architecture)

MOA Type (모아) v3.0은 **백엔드 서버 없이 100% 순수 Rust + WebAssembly로 동작하는 로컬 우선(Local-First) 한글 폰트 공방**입니다. Cargo 워크스페이스를 코어 폰트 공학 크레이트(`moa-engine`)와 Leptos 0.7 웹 앱(`moa-web`)으로 깔끔하게 분리했습니다.

---

## 1. 전체 시스템 구조

```mermaid
flowchart LR
  subgraph Browser["User Browser (Zero Server · 100% Local WebAssembly)"]
    direction TB
    subgraph UI["crates/moa-web (Leptos 0.7 CSR + Trunk)"]
      Pages["8개 스튜디오 페이지\nLanding · Projects · Overview · Sentence\nGlyphs · Playground · Scanner · Export"]
      Canvas["DrawingCanvas\nHTML5 Canvas + PointerEvents"]
      State["StudioState\nHash Router · localStorage · FontFace Loader"]
      Pages --> State
      Canvas --> State
    end

    subgraph Engine["crates/moa-engine (Pure Rust Core)"]
      Freehand["freehand.rs\n가변 필압 리본 · RDP 단순화"]
      Hangul["hangul.rs · composer.rs\n8벌식 11,172자 조합 · Thin-bar 가드"]
      Extract["extractor.rs\n골든 5줄 분리 · 67자소 합성 · Style DNA"]
      Scan["scanner.rs\n3×3 Homography · 이진화 · 윤곽선 추적"]
      Ttf["ttf.rs\nSFNT TrueType 컴파일러\n(Flatten & Composite)"]
      Val["validator.rs\n100점 바이너리 검증기"]
    end

    State --> Engine
    Canvas --> Freehand
    Ttf -- "<20ms Subset TTF" --> FontFace["document.fonts\n(Web Font Loading API)"]
    Ttf -- "Full .ttf Blob" --> Download["브라우저 즉시 다운로드\n(Windows · macOS · HWP)"]
    State <--> LS[("localStorage\n& .moa.json 백업")]
  end
```

---

## 2. 한글 8벌식 조합 및 TrueType 바이너리 컴파일 파이프라인

```mermaid
flowchart TD
  A["손글씨 입력\n(골든 5줄 / 자소 공방 / 브라우저 스캔)"] --> B["freehand.rs / scanner.rs\n0..1000 Em-Square 폐곡선 윤곽선 생성"]
  B --> C["composer.rs + layout_rules.json\n초성 8벌 · 중성 4벌 · 종성 4벌 슬롯 배치\n(Pro 344 > Quick 67 > Override 우선순위)"]
  C --> D["geometry.rs\nStyle DNA 종횡비 · 기울기 · Jitter · CW 와인딩 보정"]
  D --> E{"빌드 모드"}
  E -- "실시간 미리보기 (<20ms)" --> F["Subset TrueType (.ttf)\n→ document.fonts FontFace 즉시 로드"]
  E -- "Flatten (최대 호환)" --> G["Simple Glyphs (glyf)\nKS X 1001 2,511자 ~931KB"]
  E -- "Composite (초경량)" --> H["Compound Glyphs (glyf)\n현대 한글 전체 11,172자 ~644KB"]
  G --> I["SFNT 어셈블러\nhead · hhea · maxp · OS/2(Wansung) · hmtx · cmap · loca · name(EN/KO) · post · kern"]
  H --> I
  I --> J["validator.rs (100점 바이너리 검증) & 즉시 다운로드"]
```

### 핵심 기술 설계

- **외부 폰트 라이브러리 0개 (`ttf.rs`)**: `fontTools`나 `opentype.js` 없이 Rust에서 OpenType/TrueType 바이너리 스펙(빅엔디안 테이블 정렬, 4바이트 패딩, 테이블별 체크섬, `head.checkSumAdjustment = 0xB1B0AFBA - total`)을 직접 직렬화합니다.
- **시계 방향(CW) 와인딩 강제 (`geometry.rs`)**: TrueType Non-Zero Winding 규칙에 맞춰 모든 외곽선을 Y-up 기준 시계 방향으로 정규화해, 획이 교차하더라도 속이 비는(Self-Intersection) 현상 없이 매끄럽게 렌더링됩니다.
- **Composite 11,172자 초경량화**: 기본 자소 컴포넌트를 `(0, 0)` 원점 기준으로 한 번만 `glyf`에 수록하고, 11,172개 한글 음절은 TrueType Compound Glyph(`F2Dot14` 스케일 + `dx/dy` 오프셋)로 참조하여 전체 한글 폰트 용량을 **~644KB**까지 압축합니다.
- **Windows · macOS · 아래아한글(HWP) 표준 준수**: `OS/2` 버전 4에 `ulCodePageRange1` bit 19 (**Korean Wansung**)을 활성화하고, `name` 테이블에 영문(`0x0409`)과 한국어(`0x0412`) UTF-16BE 레코드를 정렬 수록합니다.

---

## 3. 브라우저 영속성 및 프라이버시

- 모든 프로젝트 메타(`moa_rust_projects_v1`)와 글리프(`moa_rust_glyphs_v1_<id>`)는 사용자의 브라우저 `localStorage`에만 저장됩니다.
- 외부 서버 통신은 UI 웹 폰트(CDN) 로드 외에는 **0건**이며, 손글씨 획·스캔 사진·생성된 `.ttf` 바이너리는 단 1바이트도 외부로 전송되지 않습니다.
