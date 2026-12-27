@echo off
cd /d "%~dp0"
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*widget.pyw*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
timeout /t 1 >nul
del /q position.json 2>nul
where pyw >nul 2>nul && (start "" pyw "%~dp0widget.pyw") || (start "" pythonw "%~dp0widget.pyw")
echo Position reset. Widget restarted.
timeout /t 2 >nul
