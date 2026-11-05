$ErrorActionPreference = "Stop"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "     BUILDING LOCALMIND ANDROID APK                      " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

$MobileDir = "D:\Project_MCA_SEM3\LocalMindMobile"
Set-Location $MobileDir
$BundleFile = Join-Path $MobileDir "android\app\src\main\assets\index.android.bundle"
$AssetsDir = Join-Path $MobileDir "android\app\src\main\res"

# 1. Compile fresh production React Native Hermes JS bundle
Write-Host "`n[Step 1/2] Bundling React Native application code (Hermes)..." -ForegroundColor Yellow
New-Item -ItemType Directory -Force -Path (Split-Path $BundleFile) | Out-Null
npx react-native bundle --platform android --dev false --entry-file index.js --bundle-output $BundleFile --assets-dest $AssetsDir

if (-not (Test-Path $BundleFile)) {
    throw "Failed to generate $BundleFile"
}
$bundleSize = (Get-Item $BundleFile).Length
Write-Host " -> Bundle compiled successfully: $([math]::Round($bundleSize / 1MB, 2)) MB ($bundleSize bytes)" -ForegroundColor Green

# 2. Run the APK assemble, patch, zipalign & signing pipeline
Write-Host "`n[Step 2/2] Running APK packaging, patching & signing pipeline..." -ForegroundColor Yellow
python assemble_localmind_apk.py
if ($LASTEXITCODE -ne 0) {
    throw "APK assembly pipeline failed with exit code $LASTEXITCODE"
}
