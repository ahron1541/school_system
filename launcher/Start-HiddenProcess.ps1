param([Parameter(Mandatory = $true)][string]$Payload)
$ErrorActionPreference = 'Stop'
$launch = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Payload)) | ConvertFrom-Json
# Unlike CREATE_NO_WINDOW / DETACHED_PROCESS, Start-Process gives PostgreSQL
# a real hidden console that its worker processes can inherit.
$child = Start-Process -FilePath $launch.executable -ArgumentList $launch.arguments -WorkingDirectory $launch.cwd -WindowStyle Hidden -RedirectStandardOutput $launch.stdout -RedirectStandardError $launch.stderr -PassThru
@{ pid = $child.Id } | ConvertTo-Json -Compress
