# Build from a clean checkout with the Windows runtime and dependencies installed.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (git status --porcelain) { throw 'Commit or review all pending changes before packaging.' }
$base = (Get-Location).Path
$version = (Get-Content -LiteralPath package.json -Raw | ConvertFrom-Json).version
$version = ([version] $version).ToString(2)
$target = [IO.Path]::GetFullPath((Join-Path $base "..\VuDat-Agent-$version-Windows.zip"))
$assets = @('runtime/node.exe', 'runtime/clip/vision_model_quantized.onnx', 'VuDat-DienNhap.exe', 'VuDat-Lich.exe')
$files = @(& git -c core.quotepath=false ls-files) + $assets
foreach ($dir in 'node_modules','runtime/clip/node_modules') {
  $files += Get-ChildItem -LiteralPath $dir -Force -File -Recurse | ForEach-Object { $_.FullName.Substring($base.Length+1).Replace('\','/') }
}
$zip = [IO.Compression.ZipFile]::Open($target,[IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($name in $files | Sort-Object -Unique) {
    if ($name -match '(?i)(^|/)(\.git|\.env|\.npmrc|TrinhDuyet|Anh-cho-dang|Lich|data\.json|Cookies)(/|$)|\.(key|pem|pfx|vudat|sqlite|log|zip)$') {throw "Private path $name"}
    $file = Get-Item -LiteralPath $name
    if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) {throw "Unexpected link $name"}
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$file.FullName,"VuDat-Agent/$name",[IO.Compression.CompressionLevel]::Fastest)
  }
  [void]$zip.CreateEntry('VuDat-Agent/Anh-cho-dang/')
} finally { $zip.Dispose() }
Get-FileHash -LiteralPath $target | Format-List
