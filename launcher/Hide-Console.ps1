param([Parameter(Mandatory = $true)][int]$ProcessId, [switch]$InspectOnly)
$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class TapAtConsole {
    [DllImport("kernel32.dll", SetLastError=true)] public static extern bool AttachConsole(uint processId);
    [DllImport("kernel32.dll")] public static extern bool FreeConsole();
    [DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow();
    [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr window);
}
'@
# The launcher calls this only for its own freshly spawned detached process.
# Attach to that process's console, never search by title or hide VS Code.
[TapAtConsole]::FreeConsole() | Out-Null
try {
    if (-not [TapAtConsole]::AttachConsole([uint32]$ProcessId)) {
        if ([Runtime.InteropServices.Marshal]::GetLastWin32Error() -eq 6) {
            if ($InspectOnly) { '{"hasConsole":false,"visible":false}' }
            exit 0
        }
        throw 'Could not access the background process console.'
    }
    $window = [TapAtConsole]::GetConsoleWindow()
    if ($InspectOnly) {
        @{ hasConsole = ($window -ne [IntPtr]::Zero); visible = ($window -ne [IntPtr]::Zero -and [TapAtConsole]::IsWindowVisible($window)) } | ConvertTo-Json -Compress
        return
    }
    if ($window -ne [IntPtr]::Zero) {
        [TapAtConsole]::ShowWindowAsync($window, 0) | Out-Null
        for ($i = 0; $i -lt 20 -and [TapAtConsole]::IsWindowVisible($window); $i++) { Start-Sleep -Milliseconds 50 }
        if ([TapAtConsole]::IsWindowVisible($window)) { throw 'The background console could not be hidden.' }
    }
} finally { [TapAtConsole]::FreeConsole() | Out-Null }
