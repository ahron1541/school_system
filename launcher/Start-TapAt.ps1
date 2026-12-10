param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$title = 'TAP-AT Client Cvsu Imus'
$root = Split-Path -Parent $PSScriptRoot
$mutex = New-Object System.Threading.Mutex($false, 'Local\TapAtCvSUImusLauncher')
$owned = $false
try {
    try { $owned = $mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $owned = $true }
    if (-not $owned) {
        [System.Windows.Forms.MessageBox]::Show('The launcher is already checking startup. Please wait.', $title) | Out-Null
        exit 0
    }
    $node = Get-Command node.exe -ErrorAction SilentlyContinue
    if (-not $node) { throw 'Node.js is not installed or is not on PATH. Ask school IT to install Node.js 22.13 or newer.' }
    $arguments = @((Join-Path $PSScriptRoot 'start.cjs'))
    if ($CheckOnly) { $arguments += '--check' }
    $output = & $node.Source @arguments
    $result = ($output -join "`n") | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $result.status -eq 'error') { throw $result.message }
    if ($CheckOnly) { [System.Windows.Forms.MessageBox]::Show($result.message, $title) | Out-Null }
    else { Start-Process -FilePath $result.url }
} catch {
    [System.Windows.Forms.MessageBox]::Show($_.Exception.Message, $title, 'OK', 'Error') | Out-Null
    exit 1
} finally {
    if ($owned) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
