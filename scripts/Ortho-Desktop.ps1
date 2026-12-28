<#
.SYNOPSIS
  Launch Ortho Studio as a standalone native desktop app window on Windows (borderless --app mode).
.DESCRIPTION
  Ensures the local Ortho Wasm server is running on port 4173 and opens Microsoft Edge or Chrome
  in standalone application window mode (100% offline-first, zero browser chrome).
#>
param(
    [int]$Port = 4173
)

$ErrorActionPreference = "SilentlyContinue"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir
$Url = "http://localhost:$Port"

function Test-OrthoPort([int]$p) {
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $ar = $client.BeginConnect("127.0.0.1", $p, $null, $null)
        $ok = $ar.AsyncWaitHandle.WaitOne(250, $false)
        if ($ok -and $client.Connected) { $client.Close(); return $true }
        $client.Close()
    } catch {}
    return $false
}

if (-not (Test-OrthoPort $Port)) {
    $BunExe = Join-Path $env:USERPROFILE ".bun\bin\bun.exe"
    if (-not (Test-Path $BunExe)) {
        $cmd = Get-Command bun -ErrorAction SilentlyContinue
        if ($cmd) { $BunExe = $cmd.Source }
    }
    $ServerTs = Join-Path $RepoRoot "web\server.ts"
    if ((Test-Path $BunExe) -and (Test-Path $ServerTs)) {
        Start-Process -FilePath $BunExe -ArgumentList "`"$ServerTs`"" -WorkingDirectory $RepoRoot -WindowStyle Hidden
        for ($i = 0; $i -lt 30; $i++) {
            Start-Sleep -Milliseconds 200
            if (Test-OrthoPort $Port) { break }
        }
    }
}

$BrowserCandidates = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe"
)

$AppBrowser = $BrowserCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($AppBrowser) {
    Start-Process -FilePath $AppBrowser -ArgumentList "--app=$Url", "--window-size=1440,900"
} else {
    Start-Process $Url
}
