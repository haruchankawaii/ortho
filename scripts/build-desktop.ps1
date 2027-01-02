<#
.SYNOPSIS
    Build a standalone Windows GUI. Only Blood and LLVM are needed at build time.
#>
param([switch]$SkipBuild)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $Root
try {
    New-Item -ItemType Directory -Force -Path dist,target | Out-Null
    $raw = Join-Path $Root 'target\OrthoStudio.raw.exe'
    $app = Join-Path $Root 'dist\OrthoStudio.exe'
    if (!$SkipBuild) {
        blood --frozen build ortho_desktop.main --release -o $raw
        if ($LASTEXITCODE) { throw "Blood desktop build failed" }
    }
    # The Windows UI runtime provides its own native event loop.
    llvm-objcopy --subsystem=windows $raw $app
    if ($LASTEXITCODE) { throw "Cannot set the GUI subsystem" }

    # Embed six PNG icon sizes in the PE. These two outlines match web/icon.svg
    # and the paths drawn in crates/ortho_desktop/view.blood.
    Add-Type -AssemblyName System.Drawing
    if (!('OrthoIconWriter' -as [type])) {
        Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class OrthoIconWriter {
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern IntPtr BeginUpdateResource(string file, bool deleteAll);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern bool UpdateResource(IntPtr update, IntPtr type, IntPtr name, ushort lang, byte[] buf, uint count);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern bool EndUpdateResource(IntPtr update, bool discard);
}
"@
    }
    $sizes = 16,24,32,48,64,256
    $points = [System.Drawing.PointF[]]@(
        [System.Drawing.PointF]::new(0,9),[System.Drawing.PointF]::new(9,0),
        [System.Drawing.PointF]::new(32,0),[System.Drawing.PointF]::new(24,8),
        [System.Drawing.PointF]::new(12,8),[System.Drawing.PointF]::new(8,12),
        [System.Drawing.PointF]::new(8,19),[System.Drawing.PointF]::new(0,27)
    )
    $opposite = [System.Drawing.PointF[]]@(
        foreach ($point in $points) { [System.Drawing.PointF]::new(32-$point.X,32-$point.Y) }
    )
    $brush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(228,58,33))
    $ico = [System.IO.MemoryStream]::new()
    $group = [System.IO.MemoryStream]::new()
    $a = [System.IO.BinaryWriter]::new($ico)
    $b = [System.IO.BinaryWriter]::new($group)
    $images = [System.Collections.Generic.List[byte[]]]::new()
    $handle = [OrthoIconWriter]::BeginUpdateResource($app,$false)
    if (!$handle.ToInt64()) { throw 'Cannot open generated executable for icon resources' }
    $discard = $true
    try {
        foreach ($writer in $a,$b) {
            $writer.Write([uint16]0)
            $writer.Write([uint16]1)
            $writer.Write([uint16]$sizes.Count)
        }
        $offset = 6 + 16*$sizes.Count
        foreach ($size in $sizes) {
            $im = [System.Drawing.Bitmap]::new($size,$size)
            $g = [System.Drawing.Graphics]::FromImage($im)
            $png = [System.IO.MemoryStream]::new()
            try {
                $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
                $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
                $g.ScaleTransform($size/32,$size/32)
                $g.FillPolygon($brush,$points)
                $g.FillPolygon($brush,$opposite)
                $im.Save($png,[System.Drawing.Imaging.ImageFormat]::Png)
                $data = $png.ToArray()
                $images.Add($data)
                if ($size -eq 256) { [IO.File]::WriteAllBytes((Join-Path $Root 'dist\Ortho.png'),$data) }
            } finally { $png.Dispose(); $g.Dispose(); $im.Dispose() }
            foreach ($writer in $a,$b) {
                $writer.Write([byte]($size%256))
                $writer.Write([byte]($size%256))
                $writer.Write([uint16]0)
                $writer.Write([uint16]1)
                $writer.Write([uint16]32)
                $writer.Write([uint32]$data.Length)
            }
            $a.Write([uint32]$offset)
            $offset += $data.Length
            $b.Write([uint16]$images.Count)
            if (![OrthoIconWriter]::UpdateResource($handle,[IntPtr]3,[IntPtr]$images.Count,0,$data,$data.Length)) { throw 'Writing RT_ICON failed' }
        }
        foreach ($bytes in $images) { $a.Write($bytes) }
        # Store the exact, reviewed GLBs in the executable, in Blood catalogue order.
        $catalog = Get-Content -Raw -LiteralPath "web/assets/catalog.json" | ConvertFrom-Json
        $manifest = Get-Content -Raw -LiteralPath "crates/ortho_desktop/catalog.blood"
        $ids = [regex]::Matches($manifest, 'Asset \{ id: "([a-z0-9_]+)"')
        if ($catalog.Count -ne $ids.Count -or $ids.Count -ne 50) { throw 'Incomplete native asset catalogue' }
        # A single offset table keeps the resource directory within one page.
        # There is one end sentinel after the last little-endian uint32 offset.
        $tiles = [System.Collections.Generic.List[byte[]]]::new()
        $offsets = [System.Collections.Generic.List[byte]]::new()
        $nextOffset = [uint32](4*($ids.Count+1))
        for ($i=0; $i -lt $ids.Count; $i++) {
            $key = $ids[$i].Groups[1].Value
            if ($catalog[$i].id -ne $key) { throw "Asset order mismatch at $key" }
            $bytes = [IO.File]::ReadAllBytes((Join-Path $Root "web/assets/models/$key.glb"))
            if (![OrthoIconWriter]::UpdateResource($handle,[IntPtr]10,[IntPtr](1000+$i),0,$bytes,$bytes.Length)) {
                throw "Cannot embed $key"
            }
            $preview = [IO.File]::ReadAllBytes((Join-Path $Root "web/assets/thumbs/$key.webp"))
            $offsets.AddRange([BitConverter]::GetBytes([uint32]$nextOffset))
            $tiles.Add($preview)
            $nextOffset += $preview.Length
        }
        $offsets.AddRange([BitConverter]::GetBytes([uint32]$nextOffset))
        foreach ($tile in $tiles) { $offsets.AddRange($tile) }
        if (![OrthoIconWriter]::UpdateResource($handle,[IntPtr]10,[IntPtr]2000,0,$offsets.ToArray(),$offsets.Count)) {
            throw 'Cannot embed catalogue previews'
        }
        [IO.File]::WriteAllBytes((Join-Path $Root 'dist\Ortho.ico'),$ico.ToArray())
        if (![OrthoIconWriter]::UpdateResource($handle,[IntPtr]14,[IntPtr]1,0,$group.ToArray(),$group.Length)) { throw 'Writing RT_GROUP_ICON failed' }
        $discard = $false
    } finally {
        $a.Dispose()
        $b.Dispose()
        $brush.Dispose()
        if (![OrthoIconWriter]::EndUpdateResource($handle,$discard)) {
            $code = [Runtime.InteropServices.Marshal]::GetLastWin32Error()
            throw [ComponentModel.Win32Exception]::new($code, "Writing desktop resources failed (Win32 $code)")
        }
    }
    Write-Host "Ortho desktop built at $app"
} finally { Pop-Location }
