# 개발자 가이드 (Development Guide)

MOA Type (모아) v3.0의 순수 Rust + Leptos WebAssembly 로컬 개발 환경과 확장 방법을 안내합니다.

---

## 1. 사전 요구 사항

- **Rust `stable`** (`rustup`)
- **WebAssembly 타깃**: `rustup target add wasm32-unknown-unknown`
- **[Trunk](https://trunkrs.dev/)**: `cargo install --locked trunk` (또는 GitHub Releases 사전 빌드 바이너리)

> Node.js, npm, Python 없이 **오직 Rust + Trunk만으로** 전체 빌드·테스트·로컬 실행이 가능합니다.

---

## 2. 로컬 실행 및 자주 쓰는 명령어

| 목적 | 명령어 |
| --- | --- |
| 코어 엔진 전체 테스트 | `cargo test -p moa-engine -- --nocapture` |
| 실물 `.ttf` 샘플 생성 (KS X 1001 & 11,172) | `cargo run --release -p moa-engine --example emit_samples -- .` |
| WASM 프론트엔드 타입·컴파일 체크 | `cargo check --target wasm32-unknown-unknown -p moa-web` |
| 로컬 핫리로드 개발 서버 (`127.0.0.1:8080`) | `cd crates/moa-web && trunk serve --open` |
| GitHub Pages용 릴리스 WASM 빌드 | `cd crates/moa-web && trunk build --release --public-url /moa-type/` |

### Windows 사용자 참고 (한글 경로 / MinGW)
- 한글이 포함된 폴더 경로에서 Windows GNU `ld`를 사용할 경우 `CARGO_TARGET_DIR=%TEMP%\moa-type-target`처럼 ASCII 임시 경로를 지정하면 링크 오류를 방지할 수 있습니다.
- Windows에서 Visual Studio Build Tools 없이 빌드하려면 `x86_64-pc-windows-gnullvm` + `llvm-mingw` 조합을 권장합니다.

---

## 3. 워크스페이스 구조

- **`crates/moa-engine`**: 플랫폼 독립 순수 Rust 라이브러리 (`wasm32` / Linux / macOS / Windows 공용).
  - `data/ksx1001.txt`와 `data/layout_rules.json`은 `include_str!`로 컴파일 타임에 바이너리에 내장되므로 런타임 파일 I/O가 필요 없습니다.
- **`crates/moa-web`**: Leptos 0.7 CSR WebAssembly 바이너리.
  - `src/state.rs`: Hash 라우터(`#/`, `#/projects`, `#/studio/:id/:tab`), `localStorage` 영속화, Web Font Loading API(`FontFace`) 동적 로더, `Blob` 다운로드 헬퍼.
  - `src/components/drawing_canvas.rs`: `PointerEvents` + `CanvasRenderingContext2d` + `moa_engine::stroke_to_contour` 실시간 렌더링.
  - `style/main.css`: `BRAND.md` 디자인 토큰 1:1 반영 (외부 CSS 빌드 도구 불필요).

---

## 4. 확장 포인트

- **8벌식 슬롯 튜닝**: `crates/moa-engine/data/layout_rules.json`을 수정하고 `cargo test -p moa-engine`으로 11,172자 빌드·검증을 확인합니다.
- **새 OpenType 테이블 추가**: `crates/moa-engine/src/ttf.rs`의 `assemble_sfnt()`에 4바이트 태그와 인코더 함수를 추가하면 자동 정렬·4바이트 패딩·체크섬 계산에 포함됩니다.
- **새 스튜디오 페이지 추가**: `crates/moa-web/src/state.rs`의 `StudioTab` 열거형에 탭을 추가하고 `src/pages/`에 Leptos 컴포넌트를 등록합니다.
