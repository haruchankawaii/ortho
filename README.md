# Ortho (v1.0)

Software drafting arsitektur 2D, 2.5D & **3D Photorealistic PBR WebGL Ultra-Ringan** bergaya AutoCAD dengan **Semantic Wall-Graph**, **Direct Wall/Opening Drag + Marquee Multi-Select**, **Lahan Poligon Bebas & Dinding Lengkung**, **Palet Material Per Dinding (Sinkron 2D + 3D + RAB)**, **Audit PBG Otomatis (`KDB`/`KLB`/`KDH`/`GSB`)**, **Tampak 4 Sisi + Potongan A–A & B–B**, **Live Parametric RAB Pro + Komparasi A/B + Katalog Harga AHSP CSV + Kurva-S**, **Paket Tukang & Proposal Klien 6 Lembar PDF 1.7**, **Manajer Multi-Proyek + Snapshot Revisi + Blok Kustom**, **Offline-First PWA**, dan **AI-Native MCP v1.0** — dibangun 100% di atas bahasa pemrograman **Blood (`v0.0.25`)**.

## Fitur Utama (v1.0.0)

- **Kebebasan Drafting CAD Pro & Direct Manipulation:** Dinding berantai + **dinding lengkung (`Lengkung`)**, **lahan poligon bebas** (persegi / trapesium / hook), `REC` 2-klik, **Dynamic Input** (`350`, `300x400`), **Marquee Multi-Select** (Window L→R & Crossing R→L) + `Shift+Click`, **direct wall drag**, **direct opening slide & resize grips**, transformasi massal (`Geser`, `Salin`, `Putar 90°`, `Array x3`), `FILLET`, `OFFSET`, `MIRROR`, bukaan lengkap (`DoorSingle`, `DoorDouble`, `DoorSliding`, `Archway`, `Window`, `Vent`), `floor_void` (lubang tangga tanpa plat), **Kolom (`KP`, `K1`, `K2`) + Auto-Kolom**, serta **Modul Ruang Instan & Modul Kustom (`Simpan Blok`)**.
- **Viewport 3D Photorealistic Ultra-Ringan (`3D`, shortcut `5`):** Engine WebGL PBR **Cook-Torrance GGX** tanpa CDN/tekstur unduhan — **2048×2048 PCF Soft Shadows**, **Physical Sky Dome + Solar Disc**, **ACES Filmic Tone Mapping**, shader prosedural 12 material (granit 60×60+nat, plester, kayu jati, genteng gelombang, bata ekspos, andesit, kaca reflektif Fresnel, rumput), 12 model furnitur 3D + tangga 13 anak tangga + pagar halaman (file `.GLB` 2 lantai hanya **~296 KB**), **Lampu Malam Otomatis dari Layer MEP (`06:00`–`22:00`)**, 4 preset kamera (`Eksterior`, `Bird-Eye`, `Belakang`, `Interior Walk WASD`), dan **1-Klik `Foto HD` (`1920×1080` PNG)**.
- **Audit Kepatuhan PBG (`KDB`, `KLB`, `KDH`, `GSB`) & Linter Real-Time (`ARCH001`–`ARCH008`, `PBG001`–`PBG004`):** Validasi otomatis tata ruang Indonesia beserta garis batas **GSB** di kanvas 2D, tabrak ayun pintu, keterjangkauan ruang/tangga, ventilasi, titik lampu/stop kontak, dan floor drain kamar mandi.
- **Tampak 4 Sisi Penuh + Potongan A–A & B–B (`TAMPAK`, shortcut `4`):** Proyeksi otomatis lintas lantai untuk **Tampak Depan, Belakang, Samping Kiri, Samping Kanan** (tampilan grid `2×2`), serta **Potongan A–A (Melintang)** & **Potongan B–B (Memanjang)** lengkap dengan garis potongan `A—A` & `B—B` di Denah 2D.
- **Grid As Bangunan (`A-B-C` / `1-2-3`), Denah Fondasi & Rencana Atap Baja Ringan:** Overlay `AS`, `FOND` (Batu Kali + Sloof + Footplat Cakar Ayam), `ATAP` (Overstek 80cm + Kuda-Kuda Kanal C75 & Reng), dan layer DXF `S-GRID`, `S-FNDN`, `S-ROOF`.
- **RAB Pro Exact Decimal + Katalog Harga AHSP CSV + Komparasi A/B + Kurva-S (`Jadwal`):** Estimasi lintas lantai berbasis `pkg/decimal` termasuk cladding dinding (`finish_brick_exposed`, `finish_wood_slats`, `finish_andesite`), **Impor/Ekspor Katalog Harga AHSP (`.csv`/`.json`)**, **Baseline A vs B**, **Kurva-S SVG**, **Termin 30/35/30/5%**, dan Gantt 7 tahapan.
- **Export Paket Tukang & Proposal Klien 6 Lembar PDF 1.7 (`Export PDF` / `Proposal PDF`):**
  - *Lembar 1/6*: Denah Kerja berskala 1:100/1:50 + Grid As + arsir 45° + furnitur + kolom + elevasi + Kop Gambar.
  - *Lembar 2/6*: Jadwal Pintu/Jendela & Rincian RAB Exact Decimal.
  - *Lembar 3/6*: Denah Kelistrikan & Plumbing (MEP) + Rekap Titik & Pipa/Kabel.
  - *Lembar 4/6*: Tampak Depan & Potongan A–A Otomatis.
  - *Lembar 5/6*: Denah Fondasi (Batu Kali, Sloof 15×20, Footplat Cakar Ayam) & Grid As Bangunan.
  - *Lembar 6/6*: **Proposal Proyek Klien** — 4 kartu KPI, tabel kepatuhan PBG, **grafik Kurva-S vektor**, rekomendasi termin 4 tahap, jadwal 7 tahap, & kolom tanda tangan Klien/Perancang.
- **Multi-Proyek Workspace Manager, Snapshot Revisi & Share Link Klien:** Simpan/buka/duplikat banyak proyek lokal (`Proyek`), simpan snapshot `Rev 1 / Rev 2 / Final` dengan perbandingan selisih RAB, bagikan link pratinjau Read-Only terkompresi gzip (`Share`), dan gunakan offline sebagai **PWA** (`sw.js`).
- **AI-Native MCP v1.0 Server:** 10 tool MCP siap pakai (`plan_preset`, `plan_generate`, `plan_inspect`, `plan_apply`, `plan_lint`, `plan_pbg`, `plan_rab`, `plan_schedule`, `plan_set_material`, `plan_export`) — lihat [MCP.md](MCP.md).

## Arsitektur Workspace

- `crates/ortho_core` (`caps: []`) — Model integer-milimeter (`PtMm`), `.ortho.json`, `lot_polygon`, `WallFinish`, multi-floor `FloorLayer`, MEP, kolom, override RAB, preset (`tipe45`, `tipe70`, `tipe36`, `studio`, `empty`), **Parametric Generator** (`generator.blood`), `PlaceRoomModule`, dan Undo/Redo `History`.
- `crates/ortho_geom` (`caps: []`) — Kernel geometri planar, auto-split, miter, room detection, `MoveWall`, `TransformSelection`, `AddArcWall`, OSNAP 5-prioritas, fillet/mirror/auto-kolom, **DXF R12 Importer** (`dxf_import.blood`), dan command parser.
- `crates/ortho_lint` (`caps: []`) — Linter arsitektur & MEP (`ARCH001`–`ARCH008`) via `pkg/graph` + **PBG Compliance Engine** (`pbg.blood`, `PBG001`–`PBG004`).
- `crates/ortho_rab` (`caps: []`) — Estimasi RAB eksak lintas lantai via `pkg/decimal` + **Schedule & S-Curve** (`schedule.blood`).
- `crates/ortho_export` (`caps: []`) — Penulis **PDF 1.7 6-lembar** (`FlateDecode`), Structural Grid & Roof Plan (`structure.blood`), **6-View Elevations & Sections** (`elevation.blood`), **12-Material PBR 3D `.OBJ`/`.GLB`** (`mesh3d.blood`), SVG 1.1, PNG HD, DXF R12, dan CSV RAB + Kurva-S (`pkg/csv`).
- `crates/ortho_mcp` — Server MCP v1.0 stdio berbasis `pkg/mcp` + `pkg/mcp/stdio`.
- `crates/ortho_wasm` — Target `wasm32` untuk Ortho Web Studio.
- `crates/ortho_cli` — CLI native Windows (`dist/ortho.exe`).
- `web/` — Web Studio PWA 60 FPS (Canvas 2D / 4-Side Tampak / ISO 2.5D / **WebGL PBR 3D `viewer3d.ts`** + Workspace Manager + Custom Blocks + AHSP CSV + Service Worker + Bun).
- `scripts/build-release.ps1` — Skrip otomatis build, test, regenerasi sampel, dan pemaketan rilis portable `.zip` v1.0.0.

## Cara Menjalankan & Build Rilis

```powershell
# 1. Build, uji semua blood test, & paketkan rilis portable v1.0.0 dalam 1 perintah
powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1

# 2. Atau jalankan secara manual untuk pengembangan
blood check --all-errors
blood test
blood build ortho_cli.main -o dist\ortho.exe
blood build ortho_wasm --target wasm32 --emit cdylib -o web\public\ortho.wasm
bun build web\app.ts --outdir web\public --target browser --sourcemap=inline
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
.\dist\ortho.exe export rumah-2lt.ortho.json pdf paket-tukang-6lembar.pdf A4
.\dist\ortho.exe export rumah-2lt.ortho.json csv rab-boq.csv
.\dist\ortho.exe export rumah-2lt.ortho.json glb rumah-3d-pbr.glb
.\dist\ortho.exe export rumah-2lt.ortho.json obj rumah-3d.obj
.\dist\ortho.exe export rumah-2lt.ortho.json png denah-wa.png
.\dist\ortho.exe export rumah-2lt.ortho.json dxf denah.dxf
.\dist\ortho.exe mcp
```
