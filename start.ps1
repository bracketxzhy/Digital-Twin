$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path $python)) {
    throw 'Virtual environment not found. Run: py -m venv .venv'
}
$three = Join-Path $PSScriptRoot 'frontend\node_modules\three\build\three.module.js'
if (-not (Test-Path $three)) {
    npm.cmd --prefix frontend ci
    if ($LASTEXITCODE -ne 0) { throw 'Failed to install the frontend dependencies.' }
}
& $python -m uvicorn backend.app.web:app --host 127.0.0.1 --port 8000
