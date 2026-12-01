$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root ".venv\Scripts\python.exe"
$vite = Join-Path $root "frontend\node_modules\vite\bin\vite.js"
$logDir = Join-Path $root ".logs"
$pidDir = Join-Path $logDir "pids"

if (-not (Test-Path $python)) { throw "Run setup_windows.bat first; Python virtual environment is missing." }
if (-not (Test-Path $vite)) { throw "Run setup_windows.bat first; Vite dependencies are missing." }
New-Item -ItemType Directory -Force -Path $pidDir | Out-Null

$backendOut = Join-Path $logDir "backend.out.log"
$backendErr = Join-Path $logDir "backend.err.log"
$frontendOut = Join-Path $logDir "frontend.out.log"
$frontendErr = Join-Path $logDir "frontend.err.log"

$backend = Start-Process -FilePath $python `
    -ArgumentList @("-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", "8000") `
    -WorkingDirectory $root -PassThru `
    -RedirectStandardOutput $backendOut -RedirectStandardError $backendErr
Set-Content -LiteralPath (Join-Path $pidDir "backend.pid") -Value $backend.Id

$node = (Get-Command node.exe -ErrorAction Stop).Source
$frontend = Start-Process -FilePath $node `
    -ArgumentList ('"{0}" --host 127.0.0.1' -f $vite) `
    -WorkingDirectory $root -PassThru `
    -RedirectStandardOutput $frontendOut -RedirectStandardError $frontendErr
Set-Content -LiteralPath (Join-Path $pidDir "frontend.pid") -Value $frontend.Id

$ready = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) {
    try {
        $response = Invoke-WebRequest -Uri "http://127.0.0.1:5173" -TimeoutSec 2 -UseBasicParsing
        if ($response.StatusCode -eq 200) { $ready = $true; break }
    } catch { Start-Sleep -Seconds 1 }
}
if (-not $ready) { throw "Frontend did not become ready. Check .logs for details." }
Start-Process "http://127.0.0.1:5173"
Write-Output "WPT-PFC Project is running at http://127.0.0.1:5173"
