@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  start "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:8000"
  py -m http.server 8000
) else (
  where python >nul 2>nul
  if errorlevel 1 (
    echo Python is required. Install Python or run: python -m http.server 8000
    pause
    exit /b 1
  )
  start "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:8000"
  python -m http.server 8000
)
endlocal
