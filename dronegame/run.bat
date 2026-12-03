@echo off
cd /d "%~dp0"
echo 서버 시작: http://localhost:8000
start "" http://localhost:8000
python -m http.server 8000
