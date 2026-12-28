# Ortho

Software drafting arsitektur 2D, 2.5D & **3D WebGL Real-Time** bergaya AutoCAD dengan **Semantic Wall-Graph**, **Live Parametric RAB Pro + Komparasi A/B + Kurva-S Jadwal Pelaksanaan**, **Grid As Bangunan & Denah Fondasi**, **Rencana Atap Baja Ringan**, **Tampak & Potongan Otomatis**, **Paket Tukang 5 Lembar PDF 1.7**, **Ekspor 3D `.GLB`/`.OBJ`**, **DXF R12 Import + Image Tracing**, **Auto-Layout Generator**, **Modul Ruang Instan**, **Share Link Klien (Tanpa Backend)**, **Offline-First PWA**, dan **AI-Native MCP Server** — dibangun 100% di atas bahasa pemrograman **Blood (`v0.0.25`)**.

## Fitur Utama (v0.3)

- **Precision CAD Workflow, Struktur & Modul Ruang Instan:** Dinding berantai dengan auto-split planar & migrasi bukaan, `REC` ruang persegi 2-klik, **Dynamic Input** (`350`, `300x400` + `Enter`), `FILLET / EXTEND`, `OFFSET`, `MIRROR`, **Kolom (`KP`, `K1`, `K2`) + Auto-Kolom**, dimensi manual (`DIM`), elevasi (`+/-0.00`), serta **Stamp Modul Ruang Instan** (Kamar Mandi 1.5×2m, Dapur 2.5×2m, Kamar Tidur 3×3m — dinding + bukaan + furnitur + MEP dalam 1 klik & 1 langkah Undo).
- **Grid As Bangunan (`A-B-C` / `1-2-3`), Denah Fondasi & Rencana Atap Baja Ringan:** Deteksi otomatis sumbu struktur (`AS`), overlay pondasi **Batu Kali + Sloof + Footplat Cakar Ayam** (`FOND`), overlay **Rencana Atap & Overstek 80cm + Kuda-Kuda Baja Ringan** (`ATAP`), dan layer DXF `S-GRID`, `S-FNDN`, `S-ROOF`.
- **Viewport 3D Real-Time WebGL (`3D`, shortcut `5`) & ISO 2.5D (`3`):** Zero-dependency WebGL renderer yang mem-parse langsung Binary glTF 2.0 `.GLB` dari Blood Wasm secara offline, mendukung **orbit 360°**, **potongan cutaway per lantai**, **simulasi matahari real-time (`07:00`–`17:00`)**, dan **mode Walkthrough orang pertama (`WASD` + `Q/E`)**.
- **RAB Pro Exact Decimal + Komparasi A/B + Jadwal Pelaksanaan & Kurva-S (`Jadwal`):** Menghitung fondasi (galian, pasir, batu kali, footplat), struktur (kolom, sloof, ring balok, dak beton), dinding neto, lantai (+waste & dus), rangka atap rinci (**batang Kanal C75, batang Reng, m² penutup atap, m' Listplank**), plafon, cat, bukaan, & MEP — lengkap dengan **override harga satuan**, **Baseline A vs B**, **grafik Kurva-S SVG**, **rekomendasi termin pembayaran**, **Gantt 7 tahapan**, serta ekspor **RAB CSV** & **Kurva-S CSV**.
- **Parametric Auto-Layout Generator (`Auto`) & Share Link Klien (`Share`):** Buat 3 variasi denah valid (`0 ERR`) langsung dari ukuran lahan/kamar/lantai, dan bagikan denah + 3D + RAB ke klien lewat **URL terkompresi gzip (`#share=...`)** Read-Only tanpa backend/login.
- **Impor DXF R12 & Image Tracing (`TRAC`, shortcut `U`):** Buka `.dxf` langsung menjadi wall-graph Ortho, atau unggah foto/PNG denah brosur dan kalibrasi skala 2-titik.
- **Export Paket Tukang 5 Lembar PDF 1.7:**
  - *Lembar 1/5*: Denah Kerja berskala 1:100/1:50 + Grid As + arsir dinding 45° + furnitur + kolom + elevasi + Kop Gambar.
  - *Lembar 2/5*: Jadwal Pintu/Jendela & Rincian RAB Exact Decimal (termasuk Fondasi & Rangka Atap).
  - *Lembar 3/5*: Denah Kelistrikan & Plumbing (MEP) + Rekap Titik & Panjang Pipa/Kabel.
  - *Lembar 4/5*: Tampak Depan & Potongan A–A Otomatis.
  - *Lembar 5/5*: Denah Fondasi (Batu Kali, Sloof 15×20, Footplat Cakar Ayam) & Grid As Bangunan.
- **Swiss International Studio UI (Light & Dark Mode) + Offline-First PWA:** Dapat diinstal sebagai aplikasi offline (`manifest.webmanifest` + `sw.js`).
- **AI-Native MCP Server:** Integrasi langsung ke agen AI via `ortho mcp` — lihat [MCP.md](MCP.md).

## Arsitektur Workspace

- `crates/ortho_core` (`caps: []`) — Model integer-milimeter (`PtMm`), `.ortho.json`, multi-floor `FloorLayer`, MEP, kolom, override RAB, preset (`tipe45`, `tipe70`, `tipe36`, `studio`, `empty`), **Parametric Generator** (`generator.blood`), `PlaceRoomModule`, dan Undo/Redo `History`.
- `crates/ortho_geom` (`caps: []`) — Kernel geometri planar, auto-split, miter, room detection, OSNAP 5-prioritas, fillet/mirror/auto-kolom/modul ruang, **DXF R12 Importer** (`dxf_import.blood`), dan parser command line AutoCAD.
- `crates/ortho_lint` (`caps: []`) — Linter arsitektur & MEP (`ARCH001`–`ARCH008`) berbasis `pkg/graph`.
- `crates/ortho_rab` (`caps: []`) — Estimasi RAB eksak lintas lantai via `pkg/decimal` (fondasi, struktur, baja ringan C75/reng, MEP) + **Schedule & S-Curve** (`schedule.blood`).
- `crates/ortho_export` (`caps: []`) — Penulis PDF 1.7 **5-lembar** (`FlateDecode`), Structural Grid & Roof Plan (`structure.blood`), Auto-Elevation & Cross-Section (`elevation.blood`), 3D `.OBJ` & `.GLB` (`mesh3d.blood`), SVG 1.1, PNG HD, DXF R12 (`S-GRID`, `S-FNDN`, `S-ROOF`), dan CSV RAB + Kurva-S (`pkg/csv`).
- `crates/ortho_mcp` — Server MCP stdio berbasis `pkg/mcp` + `pkg/mcp/stdio`.
- `crates/ortho_wasm` — Target `wasm32` untuk Ortho Web Studio.
- `crates/ortho_cli` — CLI native Windows (`dist/ortho.exe`).
- `web/` — Web Studio PWA 60 FPS (Canvas 2D / Tampak / ISO 2.5D / **WebGL 3D `viewer3d.ts`** + Share Link + Service Worker + Bun).
- `scripts/build-release.ps1` — Skrip otomatis build, test, regenerasi sampel, dan pemaketan rilis portable `.zip` v0.3.0.

## Cara Menjalankan & Build Rilis

```powershell
# 1. Build, uji 32 test, & paketkan rilis portable v0.3.0 dalam 1 perintah
powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1

# 2. Atau jalankan secara manual untuk pengembangan
blood check --all-errors
blood test
blood build ortho_cli.main -o dist\ortho.exe
blood build ortho_wasm --target wasm32 --emit cdylib -o web\public\ortho.wasm
bun web\server.ts
# Buka http://localhost:4173
```

## Contoh Perintah CLI

```powershell
.\dist\ortho.exe preset tipe70 rumah-2lt.ortho.json
.\dist\ortho.exe generate 7 13 2 1 auto-7x13.ortho.json
.\dist\ortho.exe import-dxf sketsa.dxf imported.ortho.json
.\dist\ortho.exe inspect rumah-2lt.ortho.json
.\dist\ortho.exe lint rumah-2lt.ortho.json
.\dist\ortho.exe rab rumah-2lt.ortho.json jateng
.\dist\ortho.exe export rumah-2lt.ortho.json pdf paket-tukang.pdf A4
.\dist\ortho.exe export rumah-2lt.ortho.json csv rab-boq.csv
.\dist\ortho.exe export rumah-2lt.ortho.json glb rumah-3d.glb
.\dist\ortho.exe export rumah-2lt.ortho.json obj rumah-3d.obj
.\dist\ortho.exe export rumah-2lt.ortho.json png denah-wa.png
.\dist\ortho.exe export rumah-2lt.ortho.json dxf denah.dxf
.\dist\ortho.exe mcp
```
