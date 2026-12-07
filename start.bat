@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ==================================================
echo   HandFont Studio - 내 손글씨 폰트 제작 스튜디오
echo ==================================================

if not exist "frontend\dist\index.html" (
    echo [1/2] 프론트엔드 프로덕션 빌드 중...
    pushd frontend
    call npm install
    call npm run build
    popd
)

echo [2/2] 로컬 서버 시작 중 (http://localhost:8000) ...
start "" http://localhost:8000
pushd backend
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000
popd
endlocal
