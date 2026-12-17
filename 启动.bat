@echo off
chcp 65001 >nul
cd /d "%~dp0"
netstat -ano | findstr ":5173 " | findstr LISTENING >nul
if %errorlevel%==0 (
  start "" http://localhost:5173
  exit
  )
start "" cmd /c "timeout /t 2 >/dev/null & start "" http://localhost:5173"
node server.js
