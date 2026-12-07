# 변경 기록 (Changelog)

이 문서는 MOA Type (모아)의 주요 버전별 변경 사항을 기록합니다.

## [2.1.0] — 2026-12-07

### 브랜드 & 스튜디오 리디자인 (MOA Type · 모아)
- 공식 브랜드 아이덴티티 **MOA Type (모아)** 수립 (`BRAND.md`) 및 Em-Square 모아쓰기 심볼 SVG 세트(`frontend/public/brand/`) 적용.
- 단일 화면 구조를 **Public Zone**(`/`, `/projects`)과 **Atelier Studio Zone**(`/studio/:projectId/*`) 멀티페이지 아키텍처로 개편.
- 접이식 스튜디오 레일(`AtelierLayout`), 전역 커맨드 팔레트(`⌘K` / `Ctrl+K`), 새 서체 생성 모달(`NewProjectModal`), 프로젝트별 문장 초안 영속화(`localStorage` + 메모리 캐시) 추가.
- **라이브 시편실(`PlaygroundPage`)** 신설: 자유 입력, 워터폴(16px~72px), 실사용 목업(책·포스터), `calt`/`kern` 실시간 토글, 클릭 즉시 개별 글자 덮어쓰기 지원.

### GitHub 공개 & Pages 배포 대응
- GitHub Pages 정적 호스팅을 위한 `VITE_BASE_PATH` / `VITE_STATIC_DEMO` 지원 및 `frontend/src/demoFallback.ts` 브라우저 체험 어댑터 추가.
- 실제 MOA Type 엔진으로 빌드한 17KB 데모 폰트(`frontend/public/demo/moa-demo.woff2`)와 정적 카탈로그 번들링.
- 개발 문서 체계(`docs/ARCHITECTURE.md`, `API_REFERENCE.md`, `DEVELOPMENT.md`, `USER_GUIDE.md`, `TESTING.md`, `DEPLOYMENT.md`), `CONTRIBUTING.md`, `SECURITY.md`, `THIRD_PARTY_NOTICES.md`, CI/Pages GitHub Actions 워크플로 추가.

## [2.0.0] — 2026-12-07

### Golden 5-Line & Style DNA 엔진
- 한글 2줄 + 영문 소문자/대문자 팬그램 + 숫자·기호 **골든 5줄(Golden 5-Line)** 입력 체계 및 자동 자소 분리기(`backend/app/hangul/extractor.py`) 구현.
- 필체 종횡비·여백감·기울기·초성/종성 비율·영문 광학 기준선을 계측하는 **Style DNA** 분석기 도입.
- 한글 비례폭(Proportional Hangul), 자동 페어 커닝(`kern`), 반복 글자 자연 변형 **OpenType `GSUB calt`** 테이블 컴파일 지원.
- 골든 5줄 전용 ArUco A4 종이 템플릿 PDF 추가.

## [1.0.0] — 2026-12-07

### 초기 전체 파이프라인 (M1–M4)
- 8벌식 자소 조합 엔진(`layout_rules.json`), Quick 67 / Pro 344 → KS X 1001(2,350자)·2,780자·현대 한글 전체(11,172자) 컴파일러 구현.
- `skia-pathops` Boolean Union 윤곽선 정리, Flatten/Composite 빌드 모드, `<300ms` Subset WOFF2 실시간 미리보기.
- ArUco 4모서리 원근 보정 + 수동 4모서리 폴백 + `vtracer` 자동 벡터화 종이 스캔 파이프라인.
- Windows·macOS·아래아한글(HWP) 호환성 자동 검증기(Font Validator), A4 시편 PDF, 30자 QA 시트, `.hfont.zip` 백업/복원, Google Colab AI Few-Shot 브릿지.
