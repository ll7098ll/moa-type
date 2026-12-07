# 배포 가이드 (Deployment Guide)

MOA Type (모아)는 **로컬 PC 실행(완전 기능)**과 **GitHub Pages 정적 배포(인터랙티브 웹 데모)**의 이중 배포 구조를 지원합니다.

---

## 1. 이중 배포 아키텍처

```mermaid
flowchart TB
  Repo["GitHub Repository\n(ll7098ll/moa-type · main)"] --> Local["로컬 PC 실행\n(start.bat / uvicorn)"]
  Repo --> Actions["GitHub Actions\n(.github/workflows/deploy-pages.yml)"]

  subgraph LocalEnv["Local Full Engine (http://localhost:8000)"]
    L1["frontend/dist (정적 번들)"]
    L2["FastAPI + fontTools + skia-pathops + OpenCV"]
    L3["Wi-Fi LAN QR (태블릿 Apple Pencil / S-Pen)"]
    L1 <--> L2
    L3 <--> L2
  end

  subgraph PagesEnv["GitHub Pages (https://ll7098ll.github.io/moa-type/)"]
    P1["VITE_BASE_PATH=/moa-type/\nVITE_STATIC_DEMO=true"]
    P2["frontend/dist + 404.html + .nojekyll"]
    P3["demoFallback.ts + localStorage + moa-demo.woff2"]
    P1 --> P2 --> P3
  end

  Local --> LocalEnv
  Actions --> PagesEnv
```

---

## 2. 로컬 프로덕션 실행 (`start.bat`)

로컬 환경에서는 FastAPI(`backend/app/main.py`)가 API 엔드포인트와 `frontend/dist/` 정적 파일, 그리고 SPA 딥링크 폴백을 단일 포트(`8000`)에서 함께 서빙합니다.

1. 프론트엔드 프로덕션 빌드 생성 (최초 1회 또는 UI 수정 후):
   ```powershell
   cd frontend
   npm ci
   npm run build
   ```
2. 루트에서 `start.bat` 실행 (또는 수동으로 `cd backend && uv run uvicorn app.main:app --host 0.0.0.0 --port 8000`).
3. 브라우저에서 `http://localhost:8000` 접속.
4. 태블릿 연동 시 상단 **태블릿 QR** 버튼을 클릭해 같은 Wi-Fi의 아이패드/갤럭시탭에서 접속 (Windows 방화벽 인바운드 포트 `8000` 허용 필요).

---

## 3. GitHub Pages 정적 배포 (CI/CD)

`main` 브랜치에 푸시하거나 GitHub Actions 탭에서 **Deploy to GitHub Pages** 워크플로를 수동 실행(`workflow_dispatch`)하면 자동 배포됩니다.

### 배포 파이프라인 (`.github/workflows/deploy-pages.yml`)

1. Node.js 22 환경에서 `frontend/` 의존성 설치 (`npm ci`).
2. 다음 환경 변수로 Vite 정적 번들 생성:
   - `VITE_BASE_PATH="/moa-type/"` — 서브경로(`/moa-type/`)에서 JS/CSS/파비콘/데모 자산 경로 해석
   - `VITE_STATIC_DEMO="true"` — `api.ts`가 `/api/*` 404 요청 없이 즉시 `demoFallback.ts`로 동작
3. SPA 딥링크 새로고침 지원을 위해 `dist/index.html`을 `dist/404.html`로 복사하고 `dist/.nojekyll` 생성.
4. `actions/upload-pages-artifact@v3` 및 `actions/deploy-pages@v4`로 `https://ll7098ll.github.io/moa-type/` 게시.

### GitHub 저장소 설정 확인 사항

- **Settings → Pages → Build and deployment → Source**: `GitHub Actions`로 설정
- **정적 데모 자산 갱신**: `backend/app/hangul/`의 카탈로그나 데모 시드가 변경된 경우 `frontend/public/demo/`의 `catalog.json`, `demo-glyphs.json`, `moa-demo.woff2`를 재생성하여 커밋합니다. (`.gitignore`에 `!frontend/public/demo/*.woff2` 예외가 등록되어 있습니다.)

---

## 4. 롤백 절차

- **GitHub Pages 롤백**: GitHub **Actions → Deploy to GitHub Pages**에서 이전 정상 커밋의 워크플로를 재실행하거나 `git revert <commit>` 후 `main`에 푸시합니다.
- **로컬 프로젝트 데이터 복구**: `backend/data/backups/<project_id>/`에 빌드 전 자동 생성된 `.hfont.zip` 스냅샷을 서체 서재(`/projects`)의 **.hfont.zip 복원** 버튼으로 불러옵니다.
