# Compiles src/scr-launcher.cs into assets/FuguangScreensaver.scr. The shim is
# what Windows runs from its own screen saver settings; it forwards /s to the
# real app path recorded next to the .scr file.
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root "src\scr-launcher.cs"
$output = Join-Path $root "assets\FuguangScreensaver.scr"

$csc = @(
  "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe",
  "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $csc) {
  Write-Error ".NET Framework csc.exe not found; cannot build the .scr shim."
  exit 1
}

New-Item -ItemType Directory -Force -Path (Split-Path -Parent $output) | Out-Null
& $csc /nologo /target:winexe /platform:anycpu /optimize+ "/out:$output" $source
if ($LASTEXITCODE -ne 0) {
  Write-Error "csc failed with exit code $LASTEXITCODE"
  exit $LASTEXITCODE
}

Write-Host "wrote $output"
