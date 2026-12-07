# 기여 안내 (Contributing)

MOA Type (모아)에 관심 가져주셔서 감사합니다. 버그 제보, 한글 8벌식 조합 품질 개선, 새로운 시편 목업, 문서 보완 등 모든 기여를 환영합니다.

## 이슈 제보

기능 제안과 버그 제보는 `.github/ISSUE_TEMPLATE/`의 이슈 양식을 사용해 주세요. 버그 제보 시 다음 정보를 함께 적어 주시면 재현과 수정이 빨라집니다.

- 실행 환경 (OS, Python 버전, Node.js 버전, 브라우저/태블릿 기종)
- 로컬 실행(`start.bat`)인지 GitHub Pages 웹 데모인지 여부
- 재현 순서, 예상 동작, 실제 동작
- 가능하면 최소 재현 데이터 (개인 원본 `.hfont.zip` 대신 최소 자소/스크린샷)

## 개발 환경 시작

자세한 환경 구성과 구조는 [개발자 가이드](./docs/DEVELOPMENT.md)와 [시스템 아키텍처](./docs/ARCHITECTURE.md)를 먼저 확인해 주세요.

```powershell
# 백엔드
cd backend
uv sync --python 3.12
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# 프론트엔드 (새 터미널)
cd frontend
npm install
npm run dev
```

## 변경 기준

- **로컬 우선(Local-First) 원칙 유지**: 필수 기능에 외부 유료 API나 클라우드 강제 로그인을 도입하지 않습니다.
- **데이터 무결성 보장**: 프로젝트 저장(`storage.py`)은 원자적 쓰기(`tmp -> replace`)와 자동 스냅샷 백업 원칙을 유지합니다.
- **한글 폰트 표준 준수**: 컴파일러 변경 시 `OS/2` Wansung 코드페이지, 한/영 `name` 테이블, `cmap`, `.notdef`, `skia-pathops` 윤곽선 정합성을 함께 검증합니다.
- **정적 데모 호환성 유지**: 프론트엔드 API 변경 시 GitHub Pages용 `frontend/src/demoFallback.ts` 동작이 깨지지 않도록 동기화합니다.
- **빌드·런타임 산출물 커밋 금지**: `backend/data/`, `frontend/dist/`, `.venv/`, `node_modules/`, 로컬에서 생성한 개인 폰트 파일은 커밋하지 않습니다.

## Pull Request 전 필수 검증

```powershell
# 1. 백엔드 전체 테스트 (18개)
cd backend
uv run pytest -v

# 2. 프론트엔드 타입 검사, 린트, 로컬/GitHub Pages 빌드
cd ..\frontend
npx tsc --noEmit
npm run lint
npm run build
```

PR 본문에는 **해결한 문제**, **변경 요약**, **실행한 검증 명령과 결과**, UI 변경 시 **전후 스크린샷**을 포함해 주세요.
