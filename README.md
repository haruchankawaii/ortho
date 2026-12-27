# Ortho

Software drafting arsitektur 2D mirip AutoCAD dengan **Semantic Wall-Graph**, **Live Parametric RAB (Rupiah presisi)**, **Architectural Linter real-time**, **Export Paket Tukang (PDF 1.7 / PNG HD / SVG / DXF R12)**, dan **AI-Native MCP Server** — dibangun 100% di atas bahasa pemrograman **Blood (`v0.0.25`)**.

## Arsitektur Workspace

- `crates/ortho_core` (`caps: []`) — Model data integer-milimeter (`PtMm`), dokumen `.ortho.json`, preset rumah Indonesia (`tipe45`, `tipe36`, `studio`, `empty`), command & Undo/Redo `History`.
- `crates/ortho_geom` (`caps: []`) — Kernel geometri planar: auto-split dinding berpotongan, migrasi bukaan, *clean wall miter*, ekstraksi ruangan otomatis (Shoelace exact `m²`), OSNAP 5-prioritas, dan parser command line AutoCAD (`W 400<0`, `@0,300`, `D 90`, `WN 120`, `O 300`, `TR`, `DI`).
- `crates/ortho_lint` (`caps: []`) — Architectural Linter real-time menggunakan `pkg/graph` (deteksi benturan bukaan pintu `ARCH001`, ruang terisolasi `ARCH002`, batas bukaan `ARCH003`, ventilasi alami `ARCH004`, lebar pintu `ARCH005`, luas ruang `ARCH006`).
- `crates/ortho_rab` (`caps: []`) — Mesin estimasi RAB & Jadwal Bukaan eksak menggunakan `pkg/decimal` dengan katalog harga regional (`jabodetabek`, `jateng`, `jatim`, `bali`, `sumatera`).
- `crates/ortho_export` (`caps: []`) — Pipeline **Paket Tukang**:
  - **PDF 1.7 Vektor 2 Lembar** (Lembar 1: Denah Kerja berskala + Kop Gambar + Daftar Luas; Lembar 2: Jadwal Pintu/Jendela + Rincian RAB) dengan kompresi `FlateDecode` (`std.compress.deflate`), diverifikasi otomatis via `pkg/pdf`.
  - **SVG 1.1** & **PNG HD 300 DPI** (menggunakan CAD Stroke Font SHX-Simplex + `pkg/svg` + `pkg/image`).
  - **ASCII DXF R12** (kompatibel AutoCAD, QCAD, LibreCAD, FreeCAD, SketchUp).
- `crates/ortho_mcp` — Server MCP AI-native berbasis `pkg/mcp` + `pkg/mcp/stdio`.
- `crates/ortho_wasm` — Target WebAssembly (`wasm32-unknown-unknown`) yang mengekspos seluruh kernel Blood ke antarmuka browser.
- `src/main.blood` — CLI native (`ortho.exe`).
- `web/` — Antarmuka studio CAD interaktif 60 FPS berbasis `ortho.wasm` (dijalankan dengan Bun).

## Cara Menjalankan

```powershell
# 1. Jalankan seluruh unit test, property test, dan validasi PDF/PNG
blood test

# 2. Build CLI & MCP server native Windows
blood build ortho.main -o dist/ortho.exe

# 3. Build engine WebAssembly untuk Web Studio
blood build ortho_wasm --target wasm32 --emit cdylib -o web/public/ortho.wasm

# 4. Jalankan Ortho Web Studio di browser
bun web/server.ts
# Buka http://localhost:4173
```

## Contoh Perintah CLI

```powershell
.\dist\ortho.exe preset tipe45 rumah.ortho.json
.\dist\ortho.exe inspect rumah.ortho.json
.\dist\ortho.exe lint rumah.ortho.json
.\dist\ortho.exe rab rumah.ortho.json jateng
.\dist\ortho.exe export rumah.ortho.json pdf paket-tukang.pdf A4
.\dist\ortho.exe export rumah.ortho.json png denah-wa.png
.\dist\ortho.exe export rumah.ortho.json dxf denah.dxf
.\dist\ortho.exe mcp
```
