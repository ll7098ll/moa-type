# 기여 안내 (Contributing)

MOA Type (모아)에 관심 가져주셔서 감사합니다. Rust 코어 폰트 엔진 최적화, 한글 8벌식 조합 품질 개선, Leptos UI 개선, 문서 보완 등 모든 기여를 환영합니다.

## 개발 환경 시작

```bash
rustup target add wasm32-unknown-unknown
cargo install --locked trunk

# 엔진 테스트
cargo test -p moa-engine -- --nocapture

# 로컬 웹 개발 서버
cd crates/moa-web
trunk serve --open
```

자세한 구조는 [개발자 가이드](./docs/DEVELOPMENT.md)와 [시스템 아키텍처](./docs/ARCHITECTURE.md)를 확인해 주세요.

## 변경 기준

- **100% Pure Rust & Zero Server 유지**: 모든 핵심 기능은 외부 백엔드 서버 없이 브라우저 WebAssembly 안에서 동작해야 합니다.
- **한글 TrueType 표준 준수**: `moa-engine/src/ttf.rs` 수정 시 SFNT 체크섬, `OS/2` Korean Wansung(bit 19), 한/영 `name` (`0x0409`/`0x0412`), `cmap` Format 4, `loca`/`glyf` 무결성을 함께 검증합니다.
- **빌드 산출물 커밋 금지**: `target/`, `crates/moa-web/dist/`, 로컬에서 생성한 `.ttf` 파일은 커밋하지 않습니다.

## Pull Request 전 필수 검증

```bash
cargo test -p moa-engine -- --nocapture
cargo check --target wasm32-unknown-unknown -p moa-web
cd crates/moa-web && trunk build --release --public-url /moa-type/
```
