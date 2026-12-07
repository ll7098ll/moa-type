# 보안 안내 (Security Policy)

## 로컬 우선(Local-First) 프라이버시 원칙

MOA Type (모아)는 사용자의 손글씨 획 데이터, 스캔 이미지, 생성된 폰트 파일을 외부 서버로 전송하지 않는 로컬 우선 구조로 설계되었습니다.

- **로컬 실행 모드**: 모든 API 요청은 사용자 PC의 `localhost:8000` (또는 사용자가 직접 QR로 연결한 같은 Wi-Fi LAN 내 기기)에서만 처리됩니다.
- **GitHub Pages 웹 데모 모드**: 브라우저 `localStorage`에만 데모 프로젝트와 획이 저장되며 외부 API로 데이터를 업로드하지 않습니다.
- **선택형 Colab AI 브릿지**: 사용자가 직접 데이터셋 ZIP을 내려받아 Google Colab에 올리는 수동 브릿지 방식으로, 앱이 자동으로 외부 클라우드에 파일을 전송하지 않습니다.

## 보안 가드레일

- **경로 탐색(Path Traversal) 방지**: `storage.py` 및 `/api/exports/{build_id}/{filename}` 엔드포인트는 `Path.name` 정규화와 루트 경로 포함 검사를 수행합니다.
- **ZIP 복원 검증**: `.hfont.zip` 및 AI 생성 글리프 ZIP 임포트 시 예상 파일 형식과 메타데이터 스키마(Pydantic)를 검증합니다.
- **LAN 접속 주의**: `start.bat` 실행 시 태블릿 QR 연동을 위해 `0.0.0.0:8000`에 바인딩됩니다. 신뢰할 수 있는 사설 Wi-Fi 환경에서만 사용하고, 공용 Wi-Fi에서는 `127.0.0.1` 바인딩을 권장합니다.

## 취약점 제보

보안 취약점을 발견하신 경우 공개 이슈에 익스플로잇 코드나 민감한 파일을 올리지 마시고, GitHub 저장소의 **Security → Advisories → Report a vulnerability** 기능을 통해 비공개로 제보해 주세요.

제보 시 다음 항목을 포함해 주시면 신속히 검토하겠습니다.
- 영향받는 파일 경로 또는 API 엔드포인트
- 최소 재현 절차 및 예상 보안 영향
- 실행 환경(OS, Python/Node 버전)
