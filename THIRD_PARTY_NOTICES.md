# 외부 라이브러리 및 출처 (Third-Party Notices)

MOA Type (모아) v3.0은 순수 Rust 크레이트와 오픈소스 웹 폰트로 구성됩니다.

## Rust Crates (`crates/moa-engine`, `crates/moa-web`)

| 크레이트 | 용도 | 라이선스 |
| --- | --- | --- |
| [Leptos](https://leptos.dev/) (`0.7`) | 순수 Rust WebAssembly 반응형 웹 UI 프레임워크 (CSR) | MIT |
| [wasm-bindgen](https://github.com/rustwasm/wasm-bindgen) / `js-sys` / `web-sys` | Rust ↔ 브라우저 DOM·Canvas·FontFace·Blob 바인딩 | MIT / Apache-2.0 |
| [serde](https://serde.rs/) / `serde_json` | 프로젝트·글리프·8벌식 규칙 직렬화 및 `.moa.json` 백업 | MIT / Apache-2.0 |
| [Trunk](https://trunkrs.dev/) | Rust WebAssembly 번들러 및 로컬 개발 서버 | MIT / Apache-2.0 |

## UI 웹 폰트 (CDN)

- **Pretendard Variable** (SIL OFL 1.1) — UI 국문/영문 본문
- **Space Grotesk** (SIL OFL 1.1) — 영문 워드마크 및 디스플레이
- **Gowun Batang** (SIL OFL 1.1) — 시편 폴백 세리프
- **JetBrains Mono** (SIL OFL 1.1) — 코드포인트 및 기술 수치
