<#
.SYNOPSIS
    Package a verified native Windows build and test it outside the source tree.
#>
param(
    [string]$Destination = 'release\Ortho-Desktop-Windows-x64.zip'
)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
try {
    if (Test-Path -LiteralPath $Destination) { throw "Choose a new archive path with -Destination. File exists: $Destination" }
    $files = @(
        'dist\OrthoStudio.exe', 'dist\Ortho.ico',
        'docs\desktop.md', 'docs\native-assets.md',
        'samples\rumah-tipe45.ortho.json', 'samples\rumah-tipe70-2lt.ortho.json'
    )
    $parent = Split-Path -Parent $Destination
    if ($parent) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
    $stage = Join-Path 'target' ('portable-' + [Guid]::NewGuid().ToString('N'))
    Compress-Archive -LiteralPath $files -DestinationPath $Destination -CompressionLevel Optimal
    Expand-Archive -LiteralPath $Destination -DestinationPath $stage
    foreach ($file in $files) {
        $copy = Join-Path $stage (Split-Path -Leaf $file)
        if ((Get-FileHash -LiteralPath $file).Hash -ne (Get-FileHash -LiteralPath $copy).Hash) {
            throw "File changed during packaging: $file"
        }
    }
    $exe = Join-Path $stage 'OrthoStudio.exe'
    $check = Start-Process -FilePath (Resolve-Path $exe) -WorkingDirectory (Resolve-Path $stage) -ArgumentList '--check-assets' -WindowStyle Hidden -Wait -PassThru
    if ($check.ExitCode -ne 0) { throw "Embedded catalogue did not load. Exit $($check.ExitCode)" }
    Write-Host "Verified $Destination in $stage"
    Get-FileHash -LiteralPath $Destination -Algorithm SHA256
} finally { Pop-Location }
