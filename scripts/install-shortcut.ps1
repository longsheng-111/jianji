# 将打包好的「简记」安装到当前用户目录，并创建桌面与开始菜单快捷方式。
# 只写入当前用户目录，不需要管理员权限。
param(
  [string]$SourceDir = (Join-Path $PSScriptRoot '..\release\JianJi-win32-x64'),
  [string]$ShortcutName = '简记'
)
$ErrorActionPreference = 'Stop'

$source = (Resolve-Path -LiteralPath $SourceDir).Path
$sourceExe = Join-Path $source 'JianJi.exe'
if (-not (Test-Path -LiteralPath $sourceExe -PathType Leaf)) {
  throw "找不到打包后的程序：$sourceExe。请先执行 npm run package。"
}

$programsDir = [System.IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'Programs'))
$installDir = [System.IO.Path]::GetFullPath((Join-Path $programsDir 'JianJi'))
if (-not $installDir.StartsWith($programsDir + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "安装目录校验失败：$installDir"
}

Write-Host "正在安装简记到：$installDir"
New-Item -ItemType Directory -Path $programsDir -Force | Out-Null
if (Test-Path -LiteralPath $installDir) {
  # 仅清理本应用自己的安装目录，更新到当前构建。
  Remove-Item -LiteralPath $installDir -Recurse -Force
}
New-Item -ItemType Directory -Path $installDir -Force | Out-Null
Copy-Item -Path (Join-Path $source '*') -Destination $installDir -Recurse -Force

$installedExe = Join-Path $installDir 'JianJi.exe'
if (-not (Test-Path -LiteralPath $installedExe -PathType Leaf)) {
  throw "安装后未找到可执行文件：$installedExe"
}

$wsh = New-Object -ComObject WScript.Shell
function New-JianJiShortcut([string]$LinkPath) {
  $parent = Split-Path -Parent $LinkPath
  if (-not (Test-Path -LiteralPath $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
  $shortcut = $wsh.CreateShortcut($LinkPath)
  $shortcut.TargetPath = $installedExe
  $shortcut.WorkingDirectory = $installDir
  $shortcut.IconLocation = "$installedExe,0"
  $shortcut.Description = '简记 · 生活记账 —— 简单记录，清楚生活'
  $shortcut.WindowStyle = 1
  $shortcut.Save()
}

$desktop = [Environment]::GetFolderPath('Desktop')
$desktopLink = Join-Path $desktop "$ShortcutName.lnk"
New-JianJiShortcut $desktopLink

$startPrograms = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
$startLink = Join-Path $startPrograms "$ShortcutName.lnk"
New-JianJiShortcut $startLink

Write-Host "已安装程序：$installedExe"
Write-Host "已创建桌面快捷方式：$desktopLink"
Write-Host "已创建开始菜单快捷方式：$startLink"
