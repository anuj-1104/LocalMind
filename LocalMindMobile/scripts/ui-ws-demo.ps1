# UI demo: detach then re-attach a document in a workspace, via adb + uiautomator
$ErrorActionPreference = 'Continue'

function Get-Ui {
  adb -s emulator-5554 shell uiautomator dump /sdcard/ui.xml | Out-Null
  return (adb -s emulator-5554 shell cat /sdcard/ui.xml)
}

function Tap-Desc($xml, $pattern) {
  $regex = 'content-desc="' + $pattern + '"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"'
  $m = [regex]::Match($xml, $regex)
  if ($m.Success) {
    $x = [int]((([int]$m.Groups[1].Value) + ([int]$m.Groups[3].Value)) / 2)
    $y = [int]((([int]$m.Groups[2].Value) + ([int]$m.Groups[4].Value)) / 2)
    Write-Output ("tap '{0}' at {1},{2}" -f $pattern, $x, $y)
    adb -s emulator-5554 shell input tap $x $y
    return $true
  }
  return $false
}

$xml = Get-Ui

Write-Output '--- 1. open Manage Documents sheet ---'
if (Tap-Desc $xml 'Manage documents in [^"]*') { Start-Sleep -Seconds 2; $xml = Get-Ui }

Write-Output '--- 2. tap REMOVE (detach) ---'
if (Tap-Desc $xml 'Remove [^"]*') { Start-Sleep -Seconds 4; $xml = Get-Ui } else { Write-Output 'REMOVE not found' }

Write-Output '--- 3. state after detach ---'
[regex]::Matches($xml, 'text="([^"]{2,60})"') | ForEach-Object { $_.Groups[1].Value } |
  Where-Object { $_ -match 'chunk|Removed|Added|DAA|document' } | Select-Object -First 8
[regex]::Matches($xml, 'content-desc="(Add|Remove) [^"]+"') | ForEach-Object { Write-Output ("btn: " + $_.Value) }

Write-Output '--- 4. tap ADD (re-attach) ---'
if (Tap-Desc $xml 'Add [^"]*') { Start-Sleep -Seconds 4; $xml = Get-Ui } else { Write-Output 'ADD not found' }

Write-Output '--- 5. state after re-attach ---'
[regex]::Matches($xml, 'text="([^"]{2,60})"') | ForEach-Object { $_.Groups[1].Value } |
  Where-Object { $_ -match 'chunk|Removed|Added|DAA|document' } | Select-Object -First 8
[regex]::Matches($xml, 'content-desc="(Add|Remove) [^"]+"') | ForEach-Object { Write-Output ("btn: " + $_.Value) }

Write-Output '--- 6. close sheet, check workspace card count ---'
adb -s emulator-5554 shell input keyevent 4
Start-Sleep -Seconds 2
$xml = Get-Ui
[regex]::Matches($xml, 'text="[^"]*documents[^"]*"') | ForEach-Object { Write-Output ("card: " + $_.Value) }
