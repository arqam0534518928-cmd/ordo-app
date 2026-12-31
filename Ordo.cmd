@echo off
setlocal
cd /d "%~dp0"
set NEXT_TELEMETRY_DISABLED=1
powershell.exe -NoProfile -Command ^
  "$ErrorActionPreference='Stop';" ^
  "$url='http://127.0.0.1:3000';" ^
  "function Test-Ordo { try { return (Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2).Content.Contains('ORDO') } catch {return $false} };" ^
  "if (!(Test-Ordo)) {" ^
  "  $node=(Get-Command node.exe -ErrorAction SilentlyContinue).Source;" ^
  "  if (!$node) { $runtime=Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' | Sort-Object { [version]$_.Version } -Descending | Select-Object -First 1; $node=Join-Path $runtime.InstallLocation 'dependencies\node\bin\node.exe' };" ^
  "  $next='node_modules/next/dist/bin/next';" ^
  "  if (!(Test-Path $next)) { throw 'Install dependencies first with npm ci.' };" ^
  "  if (!(Test-Path '.next/BUILD_ID')) { & $node $next build --webpack; if ($LASTEXITCODE) { exit 1 } };" ^
  "  $server=Start-Process -FilePath $node -ArgumentList $next,'start','-H','127.0.0.1','-p','3000' -WindowStyle Hidden -PassThru;" ^
  "  for ($n=0; $n -lt 20; $n++) { Start-Sleep -Milliseconds 400; if (Test-Ordo) {break}; if ($server.HasExited) {break} };" ^
  "  if (!(Test-Ordo)) { throw 'Could not start Ordo. Check port 3000.' }" ^
  "};" ^
  "if ($env:ORDO_CHECK_ONLY -ne '1') { Start-Process $url }"
if errorlevel 1 pause
