# 변경 기록 (Changelog)

이 문서는 MOA Type (모아)의 주요 버전별 변경 사항을 기록합니다.

## [3.0.0] — 2026-12-07

### 100% Pure Rust + Leptos WebAssembly 전면 재작성
- **서버리스 완전 독립 아키텍처**: 기존 Python(FastAPI) 백엔드와 React/TypeScript 프론트엔드를 **100% 순수 Rust Cargo 워크스페이스(`crates/moa-engine` + `crates/moa-web`)**로 전면 재작성했습니다.
- **`moa-engine` 순수 Rust 폰트 공학 엔진**:
  - 외부 C/Python 라이브러리 없이 SFNT/TrueType(`.ttf`) 바이너리 컴파일러(`head`, `hhea`, `maxp`, `OS/2` Korean Wansung bit 19, `hmtx`, `cmap` Format 4, 32-bit `loca`, `glyf` Flatten/Composite, 한/영 UTF-16BE `name`, `post`, `kern`) 자체 구현.
  - 8벌식 한글 조합기(`layout_rules.json`), 골든 5줄 문장 자소 분리·파생 합성·Style DNA 계측(`extractor.rs`), 가변 필압 리본 생성기(`freehand.rs`), 3×3 Homography 브라우저 종이 스캐너(`scanner.rs`), 100점 바이너리 Font Validator(`validator.rs`) 구현.
  - `fontTools` 바이너리 라운드트립 및 FreeType(Pillow) 실제 한글 렌더링 교차검증 통과 (`KS X 1001 Flatten` 931KB / `11,172자 Composite` 644KB, 모두 100/100점).
- **`moa-web` 100% Rust Leptos 0.7 WebAssembly UI**:
  - GitHub Pages(`https://ll7098ll.github.io/moa-type/`) 하나만으로 실시간 `<20ms` Subset `.ttf` 시편 미리보기, 골든 5줄 작성, 자소 공방, 종이 스캔, 실제 설치 가능한 `.ttf` 컴파일·다운로드 및 `.moa.json` 백업/복원까지 완결.
- **CI/CD 전환**: GitHub Actions `ci.yml` 및 `deploy-pages.yml`을 Rust `cargo test` + `wasm32-unknown-unknown` + `Trunk` 릴리스 빌드로 전환.

## [2.1.0] — 2026-12-07
- 공식 브랜드 아이덴티티 **MOA Type (모아)** 수립 (`BRAND.md`) 및 Em-Square 심볼 세트 제작.
- Public Zone + Atelier Studio Zone 멀티페이지 아키텍처, 문서 체계, GitHub Pages 초기 공개.

## [2.0.0] — 2026-12-07
- Golden 5-Line 문장 입력, Style DNA 계측, 비례폭 한글 및 커닝 도입.

## [1.0.0] — 2026-12-07
- 초기 8벌식 한글 조합 엔진 및 종이 스캔 프로토타입 구현.
