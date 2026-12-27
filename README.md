# Ortho

Software drafting arsitektur 2D & 2.5D bergaya AutoCAD dengan **Semantic Wall-Graph**, **Live Parametric RAB Pro (Rupiah presisi + CSV Excel)**, **Architectural & MEP Linter real-time**, **Multi-Lantai + Preview Isometrik 2.5D**, **Export Paket Tukang 3 Lembar PDF 1.7 / PNG HD / SVG / DXF R12 / CSV**, dan **AI-Native MCP Server** — dibangun 100% di atas bahasa pemrograman **Blood (`v0.0.25`)**.

## Fitur Utama

- **Precision CAD Workflow & Struktur:** Dinding berantai dengan auto-split planar & migrasi bukaan, `REC` ruang persegi 2-klik, **Dynamic Input** gaya AutoCAD (`350`, `300x400` + `Enter`), `FILLET / EXTEND`, `OFFSET`, `MIRROR`, **Kolom Praktis & Struktur (`KP`, `K1`, `K2`) + Auto-Kolom**, dimensi interior manual (`DIM`), dan penanda elevasi (`+/-0.00`, `-0.05`).
- **Simbol Arsitektur 2D & Arsir Potongan Dinding 45°:** Single source of truth di kernel Blood untuk Web Studio, SVG, PNG HD, dan PDF.
- **RAB Pro & Ekspor CSV/Excel (`pkg/decimal` + `pkg/csv`):** Menghitung dinding neto (dikurangi bukaan), keramik/granit (+waste & konversi dus), cat, bukaan, kolom praktis/struktur, sloof, ring balok, dak beton lantai atas, plafon, atap, serta instalasi listrik & plumbing — lengkap dengan **override harga satuan per proyek** dan ekspor `.csv`.
- **Layer MEP (Kelistrikan & Plumbing) + Linter `ARCH001`–`ARCH008`:** Titik lampu, saklar, stop kontak, panel MCB, kran air, floor drain, septictank, dan jalur kabel/pipa, diaudit otomatis oleh `pkg/graph` (benturan pintu, aksesibilitas ruang/tangga, ventilasi SNI, titik lampu/stop kontak, floor drain kamar mandi).
- **Multi-Lantai & Preview Isometrik 2.5D:** Dukungan `Lantai 1`, `Lantai 2`, dst. (termasuk preset turnkey `tipe70`), *ghost underlay* lantai bawah, RAB gabungan lintas lantai, serta pratinjau **Axonometric 2.5D Cutaway** interaktif (orbit & zoom).
- **Export Paket Tukang 3 Lembar PDF 1.7:**
  - *Lembar 1/3*: Denah Kerja berskala 1:100/1:50 + arsir dinding + simbol furnitur + kolom + elevasi + Kop Gambar.
  - *Lembar 2/3*: Jadwal Pintu/Jendela & Rincian RAB Exact Decimal.
  - *Lembar 3/3*: Denah Kelistrikan & Plumbing (MEP) + Rekap Titik & Panjang Pipa/Kabel.
- **Swiss International Studio UI (Light & Dark Drafting Mode):** Antarmuka bersih tanpa clutter dengan mode *Archival Paper* (Terang) dan *Drafting Slate* (Gelap).
- **AI-Native MCP Server:** Integrasi langsung ke agen AI via `ortho mcp` — lihat [MCP.md](MCP.md).

## Arsitektur Workspace

- `crates/ortho_core` (`caps: []`) — Model integer-milimeter (`PtMm`), `.ortho.json`, multi-floor `FloorLayer`, MEP, kolom, override RAB, preset (`tipe45`, `tipe70`, `tipe36`, `studio`, `empty`), dan Undo/Redo `History`.
- `crates/ortho_geom` (`caps: []`) — Kernel geometri planar, auto-split, miter, room detection, OSNAP 5-prioritas, fillet/mirror/auto-kolom, dan parser command line AutoCAD.
- `crates/ortho_lint` (`caps: []`) — Linter arsitektur & MEP (`ARCH001`–`ARCH008`) berbasis `pkg/graph`.
- `crates/ortho_rab` (`caps: []`) — Estimasi RAB eksak lintas lantai via `pkg/decimal` + katalog 5 wilayah + override kustom.
- `crates/ortho_export` (`caps: []`) — Penulis PDF 1.7 3-lembar (`FlateDecode`), SVG 1.1, PNG HD (`pkg/svg` + `pkg/image` + SHX Stroke Font), DXF R12, dan CSV (`pkg/csv`).
- `crates/ortho_mcp` — Server MCP stdio berbasis `pkg/mcp` + `pkg/mcp/stdio`.
- `crates/ortho_wasm` — Target `wasm32` untuk Ortho Web Studio.
- `crates/ortho_cli` — CLI native Windows (`dist/ortho.exe`).
- `web/` — Antarmuka Web Studio 60 FPS (TypeScript + Canvas 2D / 2.5D + Bun).

## Cara Menjalankan

```powershell
# 1. Jalankan pengecekan kompiler & seluruh test (termasuk validasi PDF, PNG, CSV, MCP)
blood check --all-errors
blood test

# 2. Build CLI & MCP server native
blood build ortho_cli.main -o dist\ortho.exe

# 3. Build WebAssembly & bundle Web Studio
blood build ortho_wasm --target wasm32 --emit cdylib -o web\public\ortho.wasm
bun build web\app.ts --outdir web\public --target browser --sourcemap=inline

# 4. Jalankan Ortho Web Studio
bun web\server.ts
# Buka http://localhost:4173
```

## Contoh Perintah CLI

```powershell
.\dist\ortho.exe preset tipe70 rumah-2lt.ortho.json
.\dist\ortho.exe inspect rumah-2lt.ortho.json
.\dist\ortho.exe lint rumah-2lt.ortho.json
.\dist\ortho.exe rab rumah-2lt.ortho.json jateng
.\dist\ortho.exe export rumah-2lt.ortho.json pdf paket-tukang.pdf A4
.\dist\ortho.exe export rumah-2lt.ortho.json csv rab-boq.csv
.\dist\ortho.exe export rumah-2lt.ortho.json png denah-wa.png
.\dist\ortho.exe export rumah-2lt.ortho.json dxf denah.dxf
.\dist\ortho.exe mcp
```
