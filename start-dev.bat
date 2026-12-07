@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo [Dev Mode] 백엔드(8000) + 프론트엔드 Vite(5173) 동시 실행...
start "HandFont Backend" cmd /k "cd /d "%~dp0backend" && uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload"
timeout /t 2 /nobreak >nul
start "HandFont Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"
timeout /t 2 /nobreak >nul
start "" http://localhost:5173
endlocal
