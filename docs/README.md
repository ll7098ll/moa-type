# MOA Type (모아) 문서 허브

MOA Type (모아)의 사용법, 시스템 아키텍처, REST API 규격, 개발·테스트·배포 절차를 한곳에서 탐색할 수 있는 출발점입니다. 현재 문서는 **v2.1 (Golden 5-Line · Style DNA · Atelier Multi-Page · Static Web Demo)** 소스를 기준으로 작성되었습니다.

## 목적별 문서 색인

| 문서 | 대상 독자 | 핵심 내용 |
| --- | --- | --- |
| [프로젝트 README](../README.md) | 전체 | 프로젝트 소개, 핵심 기능, 빠른 시작, 검증 요약 |
| [사용자 가이드](USER_GUIDE.md) | 폰트 제작자 | 골든 5줄 작성, 종이 스캔, 자소 공방, 라이브 시편, OS별 폰트 설치 |
| [시스템 아키텍처](ARCHITECTURE.md) | 개발자 / 아키텍트 | 전체 계층 구조, 8벌식 조합 규칙, Style DNA, 컴파일·검증 파이프라인 |
| [API 레퍼런스](API_REFERENCE.md) | 프론트/백엔드 개발자 | FastAPI 전체 엔드포인트 경로, 요청/응답 JSON 스키마, 상태 코드 |
| [개발자 가이드](DEVELOPMENT.md) | 기여자 | 로컬 환경 구성(`uv` + `Vite`), 디렉터리 구조, 코딩 규약, 확장 포인트 |
| [테스트 및 품질 보증](TESTING.md) | QA / 기여자 | 18개 `pytest` 스위트, Font Validator 100점 기준, 프론트엔드 정적 검증 |
| [배포 가이드](DEPLOYMENT.md) | 운영자 / 사용자 | Windows 로컬 원클릭(`start.bat`), LAN QR 설정, GitHub Pages CI/CD |
| [브랜드 가이드](../BRAND.md) | 디자이너 / 개발자 | Em-Square 심볼, 컬러 토큰, 타이포그래피, 보이스 & 톤 |
| [개발 계획 및 회고](../PLAN.md) | 아키텍트 | Deep-Tier PRE-FLIGHT 계획, Pre-Mortem 리스크 매트릭스, 마일스톤 |
| [기여 안내](../CONTRIBUTING.md) | 기여자 | 이슈/PR 기준, 커밋 규칙, 필수 검증 절차 |
| [보안 안내](../SECURITY.md) | 보안 검토자 | Local-First 프라이버시 원칙, 경로·ZIP 검증 가드레일, 취약점 제보 |
| [변경 기록](../CHANGELOG.md) | 전체 | 버전별 주요 기능 및 아키텍처 변경 이력 |
| [외부 출처](../THIRD_PARTY_NOTICES.md) | 법무 / 전체 | 사용된 오픈소스 라이브러리 및 웹 폰트 라이선스 고지 |

## 주요 도식 위치

| 도식 | 위치 |
| --- | --- |
| 4단계 핵심 워크플로 (SVG) | [README — 아키텍처 및 워크플로](../README.md#️-아키텍처-및-워크플로) |
| 전체 시스템 계층 & 통신 구조 (Mermaid) | [ARCHITECTURE — 전체 시스템 구조](ARCHITECTURE.md#1-전체-시스템-구조) |
| 한글 8벌식 조합 및 컴파일 파이프라인 (Mermaid) | [ARCHITECTURE — 한글 8벌식 조합 및 폰트 컴파일](ARCHITECTURE.md#2-한글-8벌식-조합-및-폰트-컴파일-파이프라인) |
| ArUco 종이 스캔 & 폴백 흐름 (Mermaid) | [ARCHITECTURE — 종이 스캔 파이프라인](ARCHITECTURE.md#3-aruco-종이-스캔-및-벡터화-파이프라인) |
| 로컬 실행 vs GitHub Pages 정적 배포 흐름 (Mermaid) | [DEPLOYMENT — 이중 배포 아키텍처](DEPLOYMENT.md#1-이중-배포-아키텍처) |
