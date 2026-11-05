$buildTools = (Get-ChildItem -Path "$env:LOCALAPPDATA\Android\Sdk\build-tools" | Sort-Object Name -Descending | Select-Object -First 1).FullName
$aapt = Join-Path $buildTools "aapt.exe"
$zipalign = Join-Path $buildTools "zipalign.exe"
$apksigner = Join-Path $buildTools "apksigner.bat"
$baseApk = "D:\Project_MCA_SEM3\LocalMindMobile\android\app\build\outputs\apk\release\app-release.apk"
$mainDir = "D:\Project_MCA_SEM3\LocalMindMobile\android\app\src\main"
$workDir = "D:\Project_MCA_SEM3\LocalMindMobile"
$tempApk = Join-Path $workDir "temp_phase2.apk"
$alignedApk = Join-Path $workDir "aligned_phase2.apk"
$finalApk = Join-Path $workDir "Localmind.apk"
$bundle = "assets/index.android.bundle"

Write-Host "Build tools: $buildTools"
Copy-Item $baseApk $tempApk -Force

# Change into mainDir where 'assets/index.android.bundle' exists relative to current dir
Push-Location $mainDir
& $aapt r $tempApk $bundle
& $aapt a $tempApk $bundle
Pop-Location

# Zipalign
& $zipalign -p -f 4 $tempApk $alignedApk

# Sign
$keystore = "D:\Project_MCA_SEM3\LocalMindMobile\android\app\debug.keystore"
& $apksigner sign --ks $keystore --ks-pass pass:android --key-pass pass:android --out $finalApk $alignedApk

Write-Host "APK signed successfully at $finalApk"
Remove-Item $tempApk -ErrorAction SilentlyContinue
Remove-Item $alignedApk -ErrorAction SilentlyContinue
