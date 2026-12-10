$logs = Join-Path (Split-Path -Parent $PSScriptRoot) 'backend\.local\connection-monitor'
New-Item -ItemType Directory -Force -Path $logs | Out-Null
New-Item -ItemType File -Force -Path (Join-Path $logs 'stop') | Out-Null
Write-Host 'Monitor stop requested. The backend, database and scanners remain running.'
