<#
.SYNOPSIS
  One-command manager for the LocalMind backend chain:
  Ollama (:11434) -> FastAPI (:8000) -> adb reverse -> phone app.

.DESCRIPTION
  - Starts Ollama if it is not listening.
  - Starts uvicorn (FastAPI) if not listening and -BackendDir is given.
  - Verifies /api/health (reports mongodb + ollama status).
  - Sets up adb reverse tcp:8000 tcp:8000 when a USB device is attached so
    the app can reach the server as http://localhost:8000.
  - Prints the PC LAN IP for the optional Wi-Fi (no-cable) setup.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\dev-server.ps1

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\dev-server.ps1 -BackendDir "D:\Path\To\FastAPI_Backend"
#>
param(
  [string]$BackendDir = "",
  [string]$UvicornApp = "main:app",
  [int]$Port = 8000,
  [int]$OllamaPort = 11434
)

$ErrorActionPreference = 'Continue'

function Test-Port([int]$p) {
  $c = New-Object Net.Sockets.TcpClient
  try { $c.Connect('127.0.0.1', $p); return $c.Connected } catch { return $false } finally { $c.Close() }
}

Write-Host "=== LocalMind dev-server manager ===" -ForegroundColor Cyan

# 1) Ollama -----------------------------------------------------------------
if (Test-Port $OllamaPort) {
  Write-Host "[OK] Ollama already running on :$OllamaPort" -ForegroundColor Green
} else {
  Write-Host "[..] Starting 'ollama serve' on :$OllamaPort ..."
  Start-Process -WindowStyle Hidden -FilePath "ollama" -ArgumentList "serve"
  Start-Sleep -Seconds 5
}
if (Test-Port $OllamaPort) {
  try {
    $tags = (Invoke-WebRequest -Uri "http://127.0.0.1:$OllamaPort/api/tags" -UseBasicParsing -TimeoutSec 10).Content | ConvertFrom-Json
    $names = @($tags.models | ForEach-Object { $_.name }) -join ', '
    Write-Host "[OK] Ollama models: $names" -ForegroundColor Green
    if (-not $names) {
      Write-Host "[!!] No models pulled yet. Try: ollama pull llama3.2:1b" -ForegroundColor Yellow
    }
  } catch {
    Write-Host "[!!] Ollama is up but /api/tags failed: $($_.Exception.Message)" -ForegroundColor Yellow
  }
} else {
  Write-Host "[!!] Ollama did NOT start. Is 'ollama' installed and on PATH? (https://ollama.com)" -ForegroundColor Red
}

# 2) FastAPI ----------------------------------------------------------------
if (Test-Port $Port) {
  Write-Host "[OK] FastAPI already listening on :$Port" -ForegroundColor Green
} else {
  if ($BackendDir -and (Test-Path $BackendDir)) {
    Write-Host "[..] Starting uvicorn $UvicornApp (0.0.0.0:$Port) in $BackendDir ..."
    $uvicornCmd = "uvicorn $UvicornApp --host 0.0.0.0 --port $Port --reload"
    Start-Process -WorkingDirectory $BackendDir -FilePath "powershell" -ArgumentList @('-NoExit', '-Command', $uvicornCmd)
    Start-Sleep -Seconds 7
  } else {
    Write-Host "[!!] FastAPI not running. Start it manually, or pass -BackendDir 'D:\path\to\backend' -UvicornApp 'main:app'" -ForegroundColor Yellow
  }
}

# 3) Health -----------------------------------------------------------------
try {
  $health = (Invoke-WebRequest -Uri "http://127.0.0.1:$Port/api/health" -UseBasicParsing -TimeoutSec 8).Content
  Write-Host "[OK] /api/health -> $health" -ForegroundColor Green
} catch {
  Write-Host "[!!] /api/health unreachable on :$Port ($($_.Exception.Message))" -ForegroundColor Red
}

# 4) USB reverse tunnel -----------------------------------------------------
$adb = Get-Command adb -ErrorAction SilentlyContinue
if ($adb) {
  $attached = (adb devices) | Select-String -Pattern '\tdevice'
  if ($attached) {
    adb reverse "tcp:$Port" "tcp:$Port" | Out-Null
    Write-Host "[OK] adb reverse tcp:$Port active - app can use http://localhost:$Port" -ForegroundColor Green
  } else {
    Write-Host "[!!] No USB device attached. Plug the phone in and re-run this script." -ForegroundColor Yellow
  }
} else {
  Write-Host "[!!] adb not found on PATH (needed for the USB tunnel)." -ForegroundColor Yellow
}

# 5) Wi-Fi alternative ------------------------------------------------------
$lan = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254*' } | Select-Object -First 1).IPAddress
if ($lan) {
  Write-Host "[i] Wi-Fi option (no cable): phone on the same network can use http://${lan}:$Port" -ForegroundColor Cyan
}

Write-Host ""
Write-Host "App side: Profile -> Server Connection -> http://localhost:$Port -> Probe" -ForegroundColor Cyan
