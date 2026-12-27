@echo off
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*widget.pyw*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
echo Clawd widget closed.
timeout /t 2 >nul
