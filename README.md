# Ortho (Fase 28)

Software drafting arsitektur 2D, 2.5D & **3D Studio Pro WebGL2 PBR Watertight Zero-Lag** dengan **Dual-Viewport Layar Belah `2D + 3D` Live Sync**, **4 Bukaan Arsitektur Modern Pro (`DoorBifold`, `DoorPivot`, `WindowCorner`, `LouverVent`)**, **Kuas Material 3D (*Eyedropper + Paint Brush*) & Batch Render Galeri 4 Sudut HD**, **Blueprint Studio ISO 128/5456/5457 DED 6 Lembar (Cyanotype `#0A3678` / Plotter Hitam-Putih + 3D WebGL2 Ortho Translucent Glass & Exploded Axonometric)**, **Direct 3D Wall & Opening Editing + Suasana/Lampu Kelvin (`2700K`/`4000K`/`6000K`) + Kompas Matahari Tropis**, **Mode Renovasi (`BuildPhase`: Baru / Eksisting / Bongkar + RAB Bongkaran Otomatis)**, **3D X-Ray Struktur & MEP**, **Roof & Courtyard Engine**, **50 Aset 3D Skala 1:1 (Blender GLB + Thumbnail Studio Asli)**, **Custom 3D Object & Architectural Massing Builder**, **Alat Ukur Laser 3D & Bookmark Kamera**, **Panorama 360° & Galeri 4 Sudut Offline Client Showcase `.HTML`**, **Paket PBG/IMB & Interior 12 Lembar PDF 1.7**, **Excel `.XLSX` 6-Sheet Berumus Hidup**, **Open-BIM `.IFC` Round-Trip**, dan **AI-Native MCP v5.0 (15 Tools)**, dibangun 100% menggunakan bahasa pemrograman **Blood (`v0.0.26`)**.

## Fitur Terbaru (Fase 28: Dual-Viewport Live 2D+3D, Bukaan Pro, Kuas 3D & MCP v5.0)

- **Dual-Viewport Layar Belah `2D + 3D` Live Sync (`#092`):**
  - Mode **`2D+3D`** (shortcut `6`) membelah ruang kerja menjadi kanvas drafting 2D di kiri dan Viewport 3D PBR/Blueprint WebGL2 di kanan secara bersamaan, dilengkapi pembatas vertikal Swiss yang dapat digeser bebas (`28%` sampai `72%`, tersimpan di `localStorage`).
  - Sinkronisasi *real-time* 2 arah: menggambar/menggeser dinding, bukaan, kolom, atau furnitur di 2D langsung memperbarui 3D di kanan, dan memilih/mengedit dinding, bukaan, atau material di 3D langsung memperbarui 2D & RAB secara instan.
- **4 Bukaan Arsitektur Modern Pro (`#093`):**
  - Penambahan 4 jenis bukaan modern pada kernel Blood (`OpeningKind`): **`DoorBifold`** (*Pintu Lipat Taman*, `PL`), **`DoorPivot`** (*Pintu Pivot Utama + Sidelight Kaca*, `PP`), **`WindowCorner`** (*Jendela Kaca Sudut*, `JS`), dan **`LouverVent`** (*Jalusi / Kisi Tropis*, `JL`).
  - Tersinkron penuh ke simbol 2D presisi, proyeksi Tampak/Potongan, geometri 3D PBR (`mesh3d.blood`), Blueprint 2D/3D, ekspor DXF/SVG/PDF/IFC, perhitungan WFR cahaya alami & ventilasi silang (`climate.blood`), jadwal bukaan & harga satuan SNI (`rab.blood`), serta UI Web Studio (`DOOR`/`WIN`/`VENT`, `#opening-editor`, & `#v3d-mat-bar`).
- **Kuas Material 3D (*Eyedropper + Paint Brush*) & Batch Render Galeri 4 Sudut HD (`#094`):**
  - Tombol **`Kuas 3D`** di Viewport 3D mengaktifkan mode pengecatan kilat: pilih finishing dinding/cat RGB/material lantai (atau ambil sampel langsung dari dinding/lantai lewat **Ambil / Eyedropper**), lalu klik beruntun ke banyak dinding atau lantai di 3D dalam 1 klik per elemen.
  - Tombol **`Galeri 4x`** (`#gallery-modal`) merender otomatis 4 sudut pandang arsitektur (*Fasad Hero*, *Sudut 3/4 Eksterior*, *Bird-Eye Massa*, *Interior Ruang Utama*), menyediakan unduh foto satuan maupun **Lembar Kontak 2x2 HD (`1920x1080` PNG)** via pop-up konfirmasi `#download-modal`, serta menanamkannya ke **Client Showcase `.HTML`**.
- **AI-Native MCP v5.0 (15 Tools) & CLI Blueprint/X-Ray/Renovasi (`#095`):**
  - Perluasan CLI `ortho export` dan MCP `plan_export` untuk **`blueprint_pdf`** (6 lembar ISO DED, tema `cyanotype`/`mono`, kertas `A4`/`A3`), **`blueprint_svg`** (lembar spesifik), dan **`glb_xray`** (mesh 3D X-Ray struktur & MEP).
  - Tool MCP ke-15 **`plan_renovation`** mengembalikan ringkasan fase (`New` / `Existing` / `Demolish`) lintas lantai lengkap dengan rincian biaya bongkaran, angkutan puing, pekerjaan baru, dan total RAB renovasi (lihat [MCP.md](MCP.md)).

## Fitur Unggulan Inti

- **Blueprint Studio 2D & Garis 3D ISO 128/5456/5457 DED (`#087` sampai `#090`):**
  - 6 lembar Blueprint bebas perabotan (`BP-01` Denah DED, `BP-02` Dual-Panel See-Through + 4-Tier Exploded Axonometric, `BP-03` Tampak & Potongan, `BP-04` Fondasi & Rencana Atap, `BP-05` Instalasi MEP, `BP-06` Renovasi Bongkar-Pasang) dalam tema Biru Cyanotype (`#0A3678`) atau Plotter Hitam-Putih.
  - Mode `Blueprint` interaktif di Viewport 3D WebGL2 menggunakan proyeksi **ISO 5456 Parallel Orthographic**, selubung kaca biru tembus pandang (*Fresnel translucent shell*), auto-load 3-tier struktur (`Footplat`, `Sloof`, `Kolom`, `Ring Balok`, `Kuda-Kuda C75`) + `MEP`, dan mode **Bedah 3D (4-Tier Exploded Axonometric)**.
- **Direct 3D Editing, Mode Renovasi & 3D X-Ray (`#083` sampai `#086`, `#090`):**
  - Pasang & ubah pintu/jendela/arch/fase renovasi langsung di dinding 3D, preset pencahayaan 1-klik (`Pagi`, `Siang`, `Golden Hour`, `Malam`), suhu lampu `2700K`/`4000K`/`6000K`, Kompas Matahari Tropis (`U/T/S/B`, Juni vs Desember), serta 3D X-Ray `Struktur` / `Pipa Air` / `Listrik`.
- **Roof & Courtyard Engine, 50 Aset 1:1 GLB, Custom 3D & Panorama 360° (`#075` sampai `#082`):**
  - Pengaturan kemiringan atap (`12°` sampai `40°`), overstek (`30` sampai `150 cm`), lubang *inner courtyard*, 50 aset 3D skala `1:1` (Blender 4.5.17 LTS + thumbnail studio asli), 7 bentuk Custom 3D parametrik, Laser Ukur 3D, 6 Bookmark Kamera, dan Client Showcase `.HTML` offline dengan Panorama 360° + Galeri 4 Sudut.
- **Suite Gambar Kerja & Keuangan Lengkap:**
  - **12 Lembar PDF 1.7**, **Excel `.XLSX` 6-Sheet Berumus Hidup**, **Open-BIM `.IFC` Round-Trip**, **Linter `ARCH001..009`, `STR001..004`, `PBG`, `Iklim`, `INT001`**, dan **AI-Native MCP v5.0 (15 Tools)**.

## Cara Menjalankan & Uji

```powershell
# 1. Jalankan Ortho sebagai Aplikasi Desktop Windows mandiri (klik ganda Ortho.bat)
.\Ortho.bat

# 2. Build & uji seluruh blood test (66/66)
blood check --all-errors
blood lint
blood test

# 3. Atau jalankan server lokal pengembangan
bun web\server.ts
# Buka http://localhost:4173
```
