@echo off
chcp 65001 >nul
echo ========================================================
echo   MOA Type (모아) — 100%% Pure Rust WebAssembly Foundry
echo ========================================================
echo.
cd /d "%~dp0crates\moa-web"
where trunk >nul 2>&1
if errorlevel 1 (
  echo [오류] trunk가 설치되어 있지 않습니다.
  echo 설치: cargo install --locked trunk
  pause
  exit /b 1
)
echo 로컬 개발 서버를 시작합니다: http://127.0.0.1:8080
trunk serve --open
