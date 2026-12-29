@echo off
setlocal
cd /d D:\
netstat -ano | findstr ":8000" >nul
if errorlevel 1 (
  start "" python -m http.server 8000 --directory D:\
  timeout /t 2 /nobreak >nul
)
start "" "http://localhost:8000/latihan%20hermes/latihan%20cpns%20versi%202/"