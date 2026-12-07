# 외부 라이브러리 및 출처 (Third-Party Notices)

MOA Type (모아)는 다음의 오픈소스 라이브러리와 웹 폰트를 활용합니다. 각 구성 요소의 저작권과 라이선스는 원저작자에게 귀속됩니다.

## Backend (Python)

| 패키지 | 용도 | 라이선스 |
| --- | --- | --- |
| [FastAPI](https://fastapi.tiangolo.com/) / Starlette / Uvicorn | 로컬 REST API 및 정적 SPA 서빙 | MIT / BSD-3-Clause |
| [Pydantic](https://docs.pydantic.dev/) | 데이터 모델 및 요청/응답 스키마 검증 | MIT |
| [fontTools](https://github.com/fonttools/fonttools) | TrueType/OpenType/WOFF2 컴파일, `GSUB`/`kern`/`OS/2` 테이블 생성 | MIT |
| [Brotli](https://github.com/google/brotli) | WOFF2 압축 인코딩 | MIT |
| [skia-pathops](https://github.com/fonttools/skia-pathops) | 겹친 획 Boolean Union 및 Self-Intersection 제거 | BSD-3-Clause |
| [OpenCV (`opencv-python-headless`)](https://opencv.org/) | ArUco 마커 검출, 원근 보정, 그림자 제거 이진화 | Apache-2.0 |
| [vtracer](https://github.com/visioncortex/vtracer) | 스캔/AI 래스터 이미지를 부드러운 베지어 SVG 경로로 벡터화 | MIT / Apache-2.0 |
| [ReportLab](https://www.reportlab.com/) | A4 스캔 템플릿 PDF 및 폰트 시편 PDF 생성 | BSD |
| [Pillow](https://python-pillow.org/) & [NumPy](https://numpy.org/) | 30자 QA 시트 렌더링 및 수치 연산 | HPND / BSD-3-Clause |
| [qrcode](https://github.com/lincolnloop/python-qrcode) & [psutil](https://github.com/giampaolo/psutil) | 태블릿 LAN 연동 QR 생성 및 빌드 메모리 계측 | BSD-3-Clause |

## Frontend (TypeScript / React)

| 패키지 | 용도 | 라이선스 |
| --- | --- | --- |
| [React](https://react.dev/) & [React Router](https://reactrouter.com/) | 멀티페이지 스튜디오 UI 및 클라이언트 라우팅 | MIT |
| [Vite](https://vite.dev/) & [Tailwind CSS](https://tailwindcss.com/) | 초고속 번들링 및 디자인 토큰 기반 스타일링 | MIT |
| [perfect-freehand](https://github.com/steveruizok/perfect-freehand) | 가변 필압·스트림라인 손글씨 폴리곤 윤곽선 생성 | MIT |
| [Lucide React](https://lucide.dev/) | UI 아이콘 세트 | ISC |

## UI 웹 폰트 (CDN)

- **Pretendard Variable** (SIL OFL 1.1) — UI 국문/영문 본문
- **Space Grotesk** (SIL OFL 1.1) — 영문 워드마크 및 디스플레이
- **Gowun Batang** (SIL OFL 1.1) — 시편 폴백 세리프
- **JetBrains Mono** (SIL OFL 1.1) — 코드포인트 및 기술 수치
