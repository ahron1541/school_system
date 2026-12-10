$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$logs = Join-Path $root 'backend\.local\connection-monitor'
New-Item -ItemType Directory -Force -Path $logs | Out-Null
$node = (Get-Command node -ErrorAction Stop).Source
Start-Process -FilePath $node -ArgumentList ('"' + (Join-Path $PSScriptRoot 'connection-monitor.cjs') + '"') -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logs 'console.log') -RedirectStandardError (Join-Path $logs 'error.log')
Write-Host "Monitor requested. Current readings: $logs\latest.json"
