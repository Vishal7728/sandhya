@echo off
setlocal
cd /d "%~dp0"

echo Starting Sandhya Voice-Locked Laptop AI in background tray mode...
powershell.exe -NoProfile -NonInteractive -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -like '*Run-Sandhya.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"

start "" /min powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0backend\Run-Sandhya.ps1" -Port 8765 -Tray

rem Wait up to 8 seconds for local server readiness
powershell.exe -NoProfile -NonInteractive -Command "for ($i=0; $i -lt 25; $i++) { try { $r = Invoke-RestMethod 'http://localhost:8765/api/health' -TimeoutSec 1; if ($r.ok) { exit 0 } } catch {}; Start-Sleep -Milliseconds 300 }"

if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" (
  start "" "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --app=http://localhost:8765
) else (
  start "" "http://localhost:8765"
)
