# 修复便携版目录权限（Windows）
# 症状：双击 FuguangScreensaver.exe 完全没反应；事件日志里是 0xc0000409 / 0x80000003；
#       %APPDATA%\FuguangScreensaver 目录根本没有生成。
# 原因：目录（或它继承的上级目录）带了 Low 完整性级别。Electron 的 Chromium 子进程
#       在 Low IL 下会因为沙箱初始化失败直接 break，于是表现为"秒退、什么都没有"。
# 用法：
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\fix-permissions.ps1 -Path "D:\...\邦布屏保"
param(
  [Parameter(Mandatory = $true)][string]$Path
)

$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $Path)) {
  Write-Error "找不到目录：$Path"
  exit 1
}

$resolved = (Resolve-Path -LiteralPath $Path).Path
$who = "$env:USERDOMAIN\$env:USERNAME"

Write-Host "修复目录：$resolved"
Write-Host "当前用户：$who"

# 1. 去掉继承来的特殊权限，给当前用户完全控制，再放开给普通用户读取执行
& icacls $resolved /inheritance:r | Out-Null
& icacls $resolved /grant:r "$who:(OI)(CI)F" "SYSTEM:(OI)(CI)F" "Administrators:(OI)(CI)F" "Authenticated Users:(OI)(CI)M" "Users:(OI)(CI)RX" | Out-Null

# 2. 把完整性级别抬回 Medium（Low 会让 Electron 起不来）
& icacls $resolved /setintegritylevel '(OI)(CI)Medium' /T /C | Out-Null

Write-Host "完成。现在再双击 FuguangScreensaver.exe 试试。"
Write-Host "如果还不行，把 %APPDATA%\FuguangScreensaver\app.log 发出来。"
