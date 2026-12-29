$buildTools = (Get-ChildItem -Path "$env:LOCALAPPDATA\Android\Sdk\build-tools" | Sort-Object Name -Descending | Select-Object -First 1).FullName
$zipalign = Join-Path $buildTools "zipalign.exe"
$apksigner = Join-Path $buildTools "apksigner.bat"
$baseApk = "D:\Project_MCA_SEM3\LocalMindMobile\android\app\build\outputs\apk\release\app-release.apk"
$workDir = "D:\Project_MCA_SEM3\LocalMindMobile"
$alignedApk = Join-Path $workDir "aligned_phase2.apk"
$finalApk = Join-Path $workDir "Localmind.apk"

Write-Host "Build tools: $buildTools"

# Zipalign
& $zipalign -p -f 4 $baseApk $alignedApk

# Sign
$keystore = "D:\Project_MCA_SEM3\LocalMindMobile\android\app\debug.keystore"
& $apksigner sign --ks $keystore --ks-pass pass:android --key-pass pass:android --out $finalApk $alignedApk

Write-Host "APK signed successfully at $finalApk"
Remove-Item $alignedApk -ErrorAction SilentlyContinue
