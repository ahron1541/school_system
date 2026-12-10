param([switch]$Desktop)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$destination = $root
if ($Desktop) { $destination = [Environment]::GetFolderPath('Desktop') }
$file = Join-Path $destination 'TAP-AT Client Cvsu Imus.lnk'
if (Test-Path -LiteralPath $file) { throw "Shortcut already exists: $file. It was not overwritten." }
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($file)
$shortcut.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$shortcut.Arguments = '-NoProfile -ExecutionPolicy RemoteSigned -WindowStyle Hidden -File "' + (Join-Path $PSScriptRoot 'Start-TapAt.ps1') + '"'
$shortcut.WorkingDirectory = $root
$shortcut.IconLocation = (Join-Path $root 'frontend\public\favicon.ico') + ',0'
$shortcut.Description = 'Open CvSU Imus school entry and records. Run on the school server computer.'
$shortcut.WindowStyle = 7
$shortcut.Save()
Write-Output "Created: $file"
