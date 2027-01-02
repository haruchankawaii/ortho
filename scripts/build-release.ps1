<#
.SYNOPSIS
  Build, test, and package a portable Ortho v4.6.0 Windows x64 release bundle.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1
#>
param(
    [string]$Version = "4.6.0",
    [switch]$SkipSamples
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

$env:PATH = "$env:LOCALAPPDATA\Programs\Blood\bin;$env:USERPROFILE\scoop\apps\llvm\current\bin;$env:USERPROFILE\scoop\shims;$env:USERPROFILE\.bun\bin;" + $env:PATH

Write-Host "==> [1/6] Running blood check --all-errors" -ForegroundColor Cyan
blood check --all-errors
if ($LASTEXITCODE -ne 0) { throw "blood check failed (exit $LASTEXITCODE)" }

Write-Host "==> [2/6] Running full workspace blood test suite" -ForegroundColor Cyan
blood test
if ($LASTEXITCODE -ne 0) { throw "blood test failed (exit $LASTEXITCODE)" }

Write-Host "==> [3/6] Building native CLI & MCP server (dist\ortho.exe)" -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path "dist" | Out-Null
blood build ortho_cli.main -o dist\ortho.exe
if ($LASTEXITCODE -ne 0) { throw "blood build ortho_cli failed" }

& (Join-Path $PSScriptRoot "build-desktop.ps1")
if ($LASTEXITCODE) { throw "Native desktop build failed" }

Write-Host "==> [4/6] Building Blood WebAssembly kernel (web\public\ortho.wasm) & Web Studio JS" -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path "web\public" | Out-Null
blood build ortho_wasm --target wasm32 --emit cdylib -o web\public\ortho.wasm
if ($LASTEXITCODE -ne 0) { throw "blood build ortho_wasm failed" }

bun build web\app.ts --outdir web\public --target browser --minify
if ($LASTEXITCODE -ne 0) { throw "bun build web/app.ts failed" }

if (-not $SkipSamples) {
    Write-Host "==> [5/6] Regenerating reference samples in samples/" -ForegroundColor Cyan
    New-Item -ItemType Directory -Force -Path "samples" | Out-Null
    .\dist\ortho.exe preset tipe45 samples\rumah-tipe45.ortho.json
    .\dist\ortho.exe preset tipe70 samples\rumah-tipe70.ortho.json
    .\dist\ortho.exe preset villa samples\villa-tropis-bali.ortho.json
    .\dist\ortho.exe export samples\rumah-tipe45.ortho.json pdf samples\paket-tukang-A4.pdf A4
    .\dist\ortho.exe export samples\rumah-tipe70.ortho.json pdf samples\paket-tukang-tipe70-A4.pdf A4
    .\dist\ortho.exe export samples\rumah-tipe45.ortho.json csv samples\rab-boq.csv
    .\dist\ortho.exe export samples\rumah-tipe70.ortho.json xlsx samples\rab-lengkap.xlsx
    .\dist\ortho.exe export samples\rumah-tipe70.ortho.json ifc samples\rumah-tipe70.ifc
    .\dist\ortho.exe export samples\rumah-tipe70.ortho.json obj samples\rumah-tipe70-3d.obj
    .\dist\ortho.exe export samples\rumah-tipe70.ortho.json glb samples\rumah-tipe70-3d.glb
    .\dist\ortho.exe export samples\villa-tropis-bali.ortho.json glb samples\villa-tropis-bali-3d.glb
    if ($LASTEXITCODE -ne 0) { throw "sample export failed" }
} else {
    Write-Host "==> [5/6] Skipping sample regeneration (-SkipSamples)" -ForegroundColor Yellow
}

Write-Host "==> [6/6] Packaging portable release archive" -ForegroundColor Cyan
$BundleName = "ortho-v$Version-windows-x64"
$StageRoot = Join-Path $RepoRoot "release\stage\$BundleName"
$ZipPath = Join-Path $RepoRoot "release\$BundleName.zip"

if (Test-Path $StageRoot) { Remove-Item -Recurse -Force $StageRoot }
if (Test-Path $ZipPath) { Remove-Item -Force $ZipPath }
New-Item -ItemType Directory -Force -Path (Join-Path $StageRoot "web\public") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $StageRoot "samples") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $StageRoot "scripts") | Out-Null

Copy-Item "dist\ortho.exe" (Join-Path $StageRoot "ortho.exe")
Copy-Item "Ortho.bat" (Join-Path $StageRoot "Ortho.bat")
Copy-Item "Ortho-Web.bat" (Join-Path $StageRoot "Ortho-Web.bat")
Copy-Item "dist\OrthoStudio.exe" (Join-Path $StageRoot "OrthoStudio.exe")
Copy-Item "dist\Ortho.ico" (Join-Path $StageRoot "Ortho.ico")
New-Item -ItemType Directory -Force -Path (Join-Path $StageRoot "docs") | Out-Null
Copy-Item "docs\desktop.md","docs\native-assets.md" (Join-Path $StageRoot "docs")
Copy-Item "scripts\Ortho-Desktop.ps1" (Join-Path $StageRoot "scripts\Ortho-Desktop.ps1")
Copy-Item "README.md" (Join-Path $StageRoot "README.md")
Copy-Item "MCP.md" (Join-Path $StageRoot "MCP.md")
Copy-Item "ISSUES.md" (Join-Path $StageRoot "ISSUES.md")

foreach ($wf in @("index.html", "styles.css", "server.ts", "manifest.webmanifest", "icon.svg", "sw.js")) {
    Copy-Item (Join-Path "web" $wf) (Join-Path $StageRoot "web\$wf")
}
Copy-Item "web\public\ortho.wasm" (Join-Path $StageRoot "web\public\ortho.wasm")
Copy-Item "web\public\app.js" (Join-Path $StageRoot "web\public\app.js")
if (Test-Path "web\assets") {
    Copy-Item "web\assets" (Join-Path $StageRoot "web\assets") -Recurse -Force
}
Copy-Item "samples\*" (Join-Path $StageRoot "samples\") -Force

Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($StageRoot, $ZipPath, [System.IO.Compression.CompressionLevel]::Optimal, $true)
$Hash = (Get-FileHash -Algorithm SHA256 $ZipPath).Hash
$SizeKB = [math]::Round((Get-Item $ZipPath).Length / 1KB, 1)

Write-Host ""
Write-Host "Release bundle ready:" -ForegroundColor Green
Write-Host "  Archive : $ZipPath ($SizeKB KB)"
Write-Host "  SHA-256 : $Hash"
