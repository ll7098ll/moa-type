# MOA Type (모아) 문서 허브

MOA Type (모아) **v3.0 — 100% Pure Rust + Leptos WebAssembly** 버전의 사용법, 시스템 아키텍처, `moa-engine` API, 개발·테스트·배포 절차를 정리한 문서 허브입니다.

## 목적별 문서 색인

| 문서 | 대상 독자 | 핵심 내용 |
| --- | --- | --- |
| [프로젝트 README](../README.md) | 전체 | 프로젝트 소개, 핵심 기능, 빠른 시작, 검증 요약 |
| [사용자 가이드](USER_GUIDE.md) | 폰트 제작자 | 골든 5줄, 자소 공방, 브라우저 종이 스캔, 시편 튜닝, OS별 `.ttf` 설치 |
| [시스템 아키텍처](ARCHITECTURE.md) | 개발자 / 아키텍트 | `moa-engine` + `moa-web` Cargo 워크스페이스, 8벌식 조합, 순수 Rust TrueType 바이너리 설계 |
| [엔진 API 레퍼런스](API_REFERENCE.md) | Rust 개발자 | `moa-engine` 공개 함수·구조체·데이터 모델 규격 |
| [개발자 가이드](DEVELOPMENT.md) | 기여자 | Rust + `wasm32-unknown-unknown` + Trunk 개발 환경, 모듈 구조, 확장 포인트 |
| [테스트 및 품질 보증](TESTING.md) | QA / 기여자 | `cargo test` 스위트, `fontTools`/FreeType 교차검증, 100점 바이너리 Font Validator |
| [배포 가이드](DEPLOYMENT.md) | 운영자 | GitHub Actions Rust WASM 빌드 및 GitHub Pages 자동 배포 |
| [브랜드 가이드](../BRAND.md) | 디자이너 / 개발자 | Em-Square 심볼, 컬러 토큰, 타이포그래피, 보이스 & 톤 |
| [기여 안내](../CONTRIBUTING.md) · [보안 안내](../SECURITY.md) | 기여자 | PR 검증 기준, 100% 브라우저 로컬 프라이버시 원칙 |
| [변경 기록](../CHANGELOG.md) · [외부 출처](../THIRD_PARTY_NOTICES.md) | 전체 | 버전별 변경 이력 및 Rust 크레이트/웹 폰트 라이선스 |
