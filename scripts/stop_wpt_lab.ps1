$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
$pidDir = Join-Path $root ".logs\pids"

function Stop-RecordedService([string]$name, [string]$requiredCommand) {
    $pidFile = Join-Path $pidDir ($name + ".pid")
    if (-not (Test-Path $pidFile)) {
        Write-Output "$name is not recorded as running."
        return
    }

    $rawId = (Get-Content -LiteralPath $pidFile -Raw).Trim()
    $processId = 0
    if (-not [int]::TryParse($rawId, [ref]$processId)) {
        throw "Invalid PID file: $pidFile"
    }
    $processInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $processId"
    if ($null -eq $processInfo) {
        Remove-Item -LiteralPath $pidFile
        Write-Output "$name was already stopped."
        return
    }
    if ($processInfo.CommandLine -notlike "*$requiredCommand*") {
        throw "PID $processId no longer belongs to the recorded $name service; refusing to stop it."
    }

    Stop-Process -Id $processId -Force
    Remove-Item -LiteralPath $pidFile
    Write-Output "Stopped $name (PID $processId)."
}

Stop-RecordedService "frontend" "vite.js"
Stop-RecordedService "backend" "uvicorn"
