# Ortho

Software drafting arsitektur 2D & 2.5D bergaya AutoCAD dengan **Semantic Wall-Graph**, **Live Parametric RAB Pro (Rupiah presisi + Komparasi A/B + CSV Excel)**, **Architectural & MEP Linter real-time**, **Multi-Lantai + ISO 2.5D Simulasi Matahari**, **Tampak & Potongan Otomatis (`TAMPAK`)**, **Ekspor 4-Lembar PDF 1.7 ("Paket Tukang") / PNG HD / SVG / DXF R12 / 3D `.OBJ` & `.GLB`**, **DXF R12 Import + Image Tracing**, **Parametric Auto-Layout Generator**, **Offline-First PWA**, dan **AI-Native MCP Server** — dibangun 100% di atas bahasa pemrograman **Blood (`v0.0.25`)**.

## Fitur Utama (v0.2)

- **Precision CAD Workflow & Struktur:** Dinding berantai dengan auto-split planar & migrasi bukaan, `REC` ruang persegi 2-klik, **Dynamic Input** gaya AutoCAD (`350`, `300x400` + `Enter`), `FILLET / EXTEND`, `OFFSET`, `MIRROR`, **Kolom Praktis & Struktur (`KP`, `K1`, `K2`) + Auto-Kolom**, dimensi interior manual (`DIM`), dan penanda elevasi (`+/-0.00`, `-0.05`).
- **Parametric Auto-Layout Generator (`Auto`) & Komparasi RAB A/B:** Masukkan ukuran lahan (`m`), jumlah kamar tidur, lantai (`1–2`), dan carport untuk langsung menghasilkan **3 variasi denah valid (`0 ERR`)** dengan atap & spesifikasi berbeda, lengkap dengan tombol **Simpan Opsi A** untuk melihat selisih biaya Rupiah per item & total secara live.
- **Tampak Depan & Potongan A-A Otomatis (`TAMPAK`, shortcut `4`):** Proyeksi otomatis lintas lantai dari wall-graph lengkap dengan pilihan profil atap (**Pelana / Limasan / Datar**) dan garis elevasi, otomatis tercetak ke **PDF Lembar 4/4**.
- **Ekspor 3D Nyata (`.OBJ` & `.GLB`) + Simulasi Matahari ISO 2.5D (`3`):** Generator mesh 3D pure-Blood dengan bukaan pintu/jendela berlubang nyata, 5 material PBR pada Binary glTF 2.0 `.GLB`, serta slider jam matahari (`07:00`–`17:00`) dan rotasi Utara (`U:0°/90°/180°/270°`).
- **Impor DXF R12 & Image Tracing (`TRAC`, shortcut `U`):** Buka file `.dxf` langsung menjadi wall-graph Ortho, atau unggah foto/PNG denah brosur dan lakukan **kalibrasi skala 2-titik** sebelum dijiplak ke skala milimeter.
- **RAB Pro & Ekspor CSV/Excel (`pkg/decimal` + `pkg/csv`):** Menghitung dinding neto, keramik/granit (+waste & konversi dus), cat, bukaan, kolom, sloof, ring balok, dak beton lantai atas, plafon, atap, serta MEP — dengan override harga satuan per proyek dan ekspor `.csv`.
- **Layer MEP (Kelistrikan & Plumbing) + Linter `ARCH001`–`ARCH008`:** Audit otomatis berbasis `pkg/graph` untuk benturan pintu, aksesibilitas ruang/tangga, ventilasi SNI, titik lampu/stop kontak, dan floor drain kamar mandi.
- **Export Paket Tukang 4 Lembar PDF 1.7:**
  - *Lembar 1/4*: Denah Kerja berskala 1:100/1:50 + arsir dinding 45° + simbol furnitur + kolom + elevasi + Kop Gambar.
  - *Lembar 2/4*: Jadwal Pintu/Jendela & Rincian RAB Exact Decimal.
  - *Lembar 3/4*: Denah Kelistrikan & Plumbing (MEP) + Rekap Titik & Panjang Pipa/Kabel.
  - *Lembar 4/4*: Tampak Depan & Potongan A–A Otomatis.
- **Swiss International Studio UI (Light & Dark Mode) + Offline-First PWA:** Dapat diinstal sebagai aplikasi desktop/mobile offline via `manifest.webmanifest` & Service Worker (`sw.js`) dengan seluruh mesin geometri berjalan lokal di `ortho.wasm`.
- **AI-Native MCP Server:** Integrasi langsung ke agen AI via `ortho mcp` — lihat [MCP.md](MCP.md).

## Arsitektur Workspace

- `crates/ortho_core` (`caps: []`) — Model integer-milimeter (`PtMm`), `.ortho.json`, multi-floor `FloorLayer`, MEP, kolom, override RAB, preset (`tipe45`, `tipe70`, `tipe36`, `studio`, `empty`), **Parametric Generator** (`generator.blood`), dan Undo/Redo `History`.
- `crates/ortho_geom` (`caps: []`) — Kernel geometri planar, auto-split, miter, room detection, OSNAP 5-prioritas, fillet/mirror/auto-kolom, **DXF R12 Importer** (`dxf_import.blood`), dan parser command line AutoCAD.
- `crates/ortho_lint` (`caps: []`) — Linter arsitektur & MEP (`ARCH001`–`ARCH008`) berbasis `pkg/graph`.
- `crates/ortho_rab` (`caps: []`) — Estimasi RAB eksak lintas lantai via `pkg/decimal` + katalog 5 wilayah + override kustom.
- `crates/ortho_export` (`caps: []`) — Penulis PDF 1.7 4-lembar (`FlateDecode`), Auto-Elevation & Cross-Section (`elevation.blood`), 3D `.OBJ` & `.GLB` (`mesh3d.blood`), SVG 1.1, PNG HD (`pkg/svg` + `pkg/image` + SHX Stroke Font), DXF R12, dan CSV (`pkg/csv`).
- `crates/ortho_mcp` — Server MCP stdio berbasis `pkg/mcp` + `pkg/mcp/stdio`.
- `crates/ortho_wasm` — Target `wasm32` untuk Ortho Web Studio.
- `crates/ortho_cli` — CLI native Windows (`dist/ortho.exe`).
- `web/` — Antarmuka Web Studio PWA 60 FPS (TypeScript + Canvas 2D / Tampak / ISO 2.5D + Service Worker + Bun).
- `scripts/build-release.ps1` — Skrip otomatis build, test, regenerasi sampel, dan pemaketan rilis portable `.zip`.

## Cara Menjalankan & Build Rilis

```powershell
# 1. Build, uji 28 test, & paketkan rilis portable v0.2.0 dalam 1 perintah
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
