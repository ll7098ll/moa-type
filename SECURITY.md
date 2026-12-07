# 보안 안내 (Security Policy)

## 100% 브라우저 로컬(Local-First WebAssembly) 프라이버시 원칙

MOA Type (모아) v3.0은 백엔드 서버가 없는 순수 Rust WebAssembly 애플리케이션으로, 사용자의 손글씨 획 데이터, 업로드한 종이 스캔 사진, 생성된 `.ttf` 폰트 바이너리를 외부 서버로 단 1바이트도 전송하지 않습니다.

- 모든 연산(자소 분리, 8벌식 조합, 3×3 Homography 원근 보정, TrueType 바이너리 컴파일, 100점 검증)은 브라우저 WebAssembly 메모리 샌드박스 내부에서만 수행됩니다.
- 프로젝트와 글리프는 사용자 브라우저의 `localStorage`에만 저장되며, `.moa.json` 내보내기/복원 시 `serde_json` 엄격 스키마 검증을 거칩니다.

## 취약점 제보

보안 취약점을 발견하신 경우 공개 이슈에 익스플로잇이나 민감한 데이터를 올리지 마시고, GitHub 저장소의 **Security → Advisories → Report a vulnerability**를 통해 비공개로 제보해 주세요.
