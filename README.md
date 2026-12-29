# Ortho (Fase 29)

Software drafting arsitektur 2D, 2.5D & **3D Studio Pro WebGL2 PBR Watertight Zero-Lag** dengan **Menu Klik Kanan Kontekstual 2D & Multi-Select Align/Distribute**, **Tangga 3D Dinamis 3 Gaya (`concrete` / `floating` / `industrial`) + Railing Miring & Simbol `NAIK` Bernomor**, **Auto-Furnish Pro 1-Klik Berbasis Tema (4 Gaya x 50 Aset 1:1 GLB) + Isi Seluruh Rumah**, **Blueprint Studio Multi-Lantai (`BP-01A`..`BP-01B`) + Rantai Dimensi 3-Lapis + Label Dimensi/Elevasi/Grid-As Live di 3D Blueprint WebGL2**, **Sistem Ikon Swiss *Ortho Drafting Glyphs***, **Dual-Viewport Layar Belah `2D + 3D` Live Sync**, **4 Bukaan Arsitektur Modern Pro**, **Kuas Material 3D & Galeri 4 Sudut HD**, **Paket PBG/IMB 12 Lembar PDF 1.7**, **Excel `.XLSX` 6-Sheet Berumus Hidup**, **Open-BIM `.IFC` Round-Trip**, dan **AI-Native MCP v5.0 (15 Tools)**, dibangun 100% menggunakan bahasa pemrograman **Blood (`v0.0.26`)**.

## Fitur Terbaru (Fase 29: CAD Pro Workflow, Tangga 3D Dinamis, Auto-Furnish Pro & Blueprint Pro)

- **Menu Klik Kanan Kontekstual 2D & Multi-Select Align/Distribute (`#096`):**
  - Klik kanan singkat di kanvas 2D membuka menu kontekstual **`#ctx-menu-2d`** berikon *Ortho Drafting Glyphs* yang menyesuaikan target di bawah kursor (Dinding, Bukaan, Furnitur/Custom 3D, Ruangan, atau Area Kosong), sementara **klik kanan tahan / klik-tengah scroll / 2 jari touchpad** menggeser kamera 2D mulus tanpa mengganggu menu.
  - Saat memilih 2+ furnitur/kolom di `Multi-Select`, bar **Ratakan (`Align`: Kiri/Tengah-X/Kanan/Atas/Tengah-Y/Bawah)** & **Sebar Merata (`Distribute X/Y`)** muncul instan di baris kontrol 2D.
  - Baris pemilihan mode tampilan (`2D | Tampak | ISO | 3D | 2D+3D | Blueprint`) dikunci tetap di baris pertama (`.viewport-mode-bar`, pergeseran `0px`) dengan ikon Swiss kustom (`web/icons.ts`).
- **Tangga 3D Dinamis 3 Gaya & Simbol `NAIK` Bernomor (`#097`):**
  - Pilihan gaya tangga langsung di kernel Blood (`stair_style`: **`concrete`** Beton Minimalis + railing kaca miring, **`floating`** Kayu Melayang + railing kaca, **`industrial`** Stringer Baja + Kayu + railing besi) tersinkron ke 3D WebGL2, panel `Studio 3D`, & tab `Info`.
  - Simbol tangga di 2D & Blueprint `BP-01` dilengkapi garis potong diagonal, nomor anak tangga (`1`, `8`, `15`), dan panah arah **`NAIK`**.
- **Auto-Furnish Pro 1-Klik Berbasis Tema + Isi Seluruh Rumah (`#098`):**
  - 4 tema interior terkurasi (**Japandi**, **Tropis Modern**, **Industrial**, **Keluarga Lengkap**) yang menyusun 50 aset 1:1 `.GLB` per ruang secara otomatis bebas tabrakan (validasi Area Hijau & jalur ayun pintu), ditambah tombol **`Isi Rumah`** 1-klik untuk mengisi seluruh lantai aktif sekaligus.
- **Blueprint 3D Live Labels & Multi-Story Blueprint Studio (`#099`):**
  - Overlay HUD vektor tajam (`#cad-canvas-3d-hud`) terproyeksi 60 FPS di atas Viewport 3D Blueprint WebGL2: menampilkan dimensi luar (`W` x `D` meter), elevasi datum vertikal (`-0.82 FND`, `±0.00 LT.1`, `+3.20 LT.2`, `+ATAP`), gelembung Grid As (`A-B-C` / `1-2-3`), serta label 4 lapis saat *Bedah 3D Exploded Axonometric*.
  - `Blueprint Studio` (`#blueprint-modal`) mendukung pemilih **`Cakupan Lantai & Pratinjau`** (`Semua Lantai -> BP-01A/BP-01B`, `Lantai Aktif`, atau pratinjau per lantai) serta rantai dimensi 3-lapis bebas tabrakan pada `BP-01` (Bukaan/Pilar -> Bay Struktur -> Total Terluar).

## Fitur Fase 28 & Inti Lainnya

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

# 2. Build & uji seluruh blood test (68/68)
blood check --all-errors
blood lint
blood test

# 3. Atau jalankan server lokal pengembangan
bun web\server.ts
# Buka http://localhost:4173
```
