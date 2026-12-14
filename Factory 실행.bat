@echo off
title Factory Game Server
cd /d "%~dp0"

rem If the server is already running, just open the browser
netstat -ano | findstr ":8126 " | findstr "LISTENING" >nul
if %errorlevel%==0 (
  start "" "http://localhost:8126"
  exit /b
)

echo.
echo   Starting Factory...  http://localhost:8126
echo   Keep this window open while playing. Closing it stops the game server.
echo.

start "" cmd /c "timeout /t 2 >nul & start "" http://localhost:8126"

where py >nul 2>nul
if %errorlevel%==0 (
  py -m http.server 8126
) else (
  python -m http.server 8126
)

echo.
echo   Could not start the server. Please check that Python is installed.
pause
