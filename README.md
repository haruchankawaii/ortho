# Ortho (Fase 27)

Software drafting arsitektur 2D, 2.5D & **3D Studio Pro WebGL2 PBR Watertight Zero-Lag** dengan **Blueprint Studio 2D & Garis 3D Tanpa Perabotan (6 Lembar Cyanotype `#0A3678` / Plotter Hitam-Putih + 3D WebGL2 Hidden-Line Wireframe)**, **Direct 3D Wall & Opening Editing + Suasana/Lampu Kelvin (`2700K`/`4000K`/`6000K`) + Kompas Matahari Tropis**, **Mode Renovasi (`BuildPhase`: Baru / Eksisting / Bongkar + RAB Bongkaran Otomatis)**, **3D X-Ray Struktur & MEP**, **Roof & Courtyard Engine**, **50 Aset 3D Skala 1:1 (Blender GLB + Thumbnail Studio Asli)**, **Custom 3D Object & Architectural Massing Builder**, **Alat Ukur Laser 3D & Bookmark Kamera**, **Panorama 360° Offline Client Showcase `.HTML`**, **Paket PBG/IMB & Interior 12 Lembar PDF 1.7**, **Excel `.XLSX` 6-Sheet Berumus Hidup**, **Open-BIM `.IFC` Round-Trip**, dan **AI-Native MCP (14 Tools)**, dibangun 100% menggunakan bahasa pemrograman **Blood (`v0.0.26`)**.

## Fitur Terbaru (Fase 27: Blueprint Studio 2D & Garis 3D Tanpa Perabotan + Direct 3D Edit)

- **Engine Blueprint Pure-Blood 2D & Garis 3D Tanpa Perabotan (`#087`):**
  - Generator pure-Blood (`crates/ortho_export/blueprint.blood` + Wasm `ortho_wasm_export_blueprint_svg` & `ortho_wasm_export_blueprint_pdf`) menghasilkan **6 lembar Blueprint arsitektur murni tanpa perabotan lepas**: `BP-01 Denah Arsitektur 2D` (dinding arsir 45°, bukaan `P1/J1`, kolom `KP/K1/K2`, tangga struktural, Grid As `A-1`, dimensi), `BP-02 Garis 3D Isometrik` (2 sudut pandang 3D wireframe *hidden-line* bebas furnitur), `BP-03 Tampak 4 Sisi & Potongan`, `BP-04 Fondasi & Rencana Atap`, `BP-05 Instalasi MEP`, dan `BP-06 Denah Bongkar-Pasang Renovasi`.
  - Mendukung 2 tema cetak standar: **Biru Cyanotype Klasik** (`#0A3678` + garis putih `#F4F8FF` + Grid As cyan `#7DD3FC`) dan **Hitam-Putih Teknis (Plotter)** dengan kop gambar, skala cetak, dan stempel studio.
- **Mode Tampilan `Blueprint` Interaktif di 2D, Tampak/Potongan, ISO & 3D WebGL2 Wireframe (`#088`):**
  - Tombol **`Blueprint`** 1-klik di toolbar langsung mengubah kanvas 2D, Tampak/Potongan, ISO 2.5D, maupun **Viewport 3D WebGL2** ke mode Cyanotype `#0A3678` tanpa perabotan lepas, pohon, maupun kendaraan.
  - Di **3D WebGL2**: ekstraksi rusuk tajam (*sharp edge extraction* tanpa garis diagonal) + *hidden-line depth occlusion*, bisa di-orbit 360°, dipotong Live Section Box, dan dipadukan dengan garis **Struktur & MEP X-Ray** (`+ Garis Struktur`).
- **Blueprint Studio Sheet Previewer & Ekspor Selektif (`#089`):**
  - Modal **`Blueprint Studio`** (`#blueprint-modal`) menampilkan pratinjau vektor langsung untuk keenam lembar, toggle **Biru Cyanotype** vs **Hitam-Putih**, pilihan kertas **A4/A3 Landscape**, centang lembar selektif, serta unduh **PDF**, **SVG**, dan **PNG HD (`2376x1680`)** melalui pop-up konfirmasi `#download-modal`.
- **Direct 3D Architectural Editing, Suasana Lampu & Kompas Matahari (`#090`):**
  - Klik dinding langsung di 3D (`#v3d-mat-bar`) untuk melihat panjang/tinggi dinding, memasang **`+ Pintu`**, **`+ Jendela`**, atau **`+ Arch`** langsung di ruang kosong dinding, serta mengubah **Arch Top**, **Fase Renovasi**, atau menghapus bukaan pada dinding tersebut.
  - Preset suasana 1-klik (`Pagi 08:30`, `Siang 12:30`, `Golden 16:45`, `Malam 20:00`), pengatur suhu lampu interior (`2700K` / `4000K` / `6000K`), serta **Kompas Hadap Rumah (`Utara 0°` / `Timur 90°` / `Selatan 180°` / `Barat 270°`)** & deklinasi matahari **Juni (Utara) vs Desember (Selatan)**.
- **Mode Renovasi & 3D X-Ray Struktur/MEP (`#083` sampai `#086`):**
  - Tandai dinding, bukaan pintu/jendela, maupun objek Custom 3D sebagai **Baru**, **Eksisting** (dipertahankan, Rp 0 bangun ulang), atau **Bongkar** (otomatis menghitung biaya **Bongkaran Dinding**, **Bongkaran Kusen**, dan **Angkutan Buang Puing** di RAB, Kurva-S, & Belanja SNI).
  - Tersedia tombol 1-klik **Set Eksisting** untuk mengubah seluruh lantai aktif menjadi baseline renovasi, kode warna standar renovasi pada kanvas 2D & PDF Lembar 1 (abu-abu untuk `Eksisting`, merah putus-putus untuk `Bongkar`, hitam tegas untuk `Baru`), serta filter 3D **Hasil Renov** vs **Kondisi Lama** vs **Semua Fase**.
- **3D X-Ray Struktur & Jalur MEP (`#085`, `#086`):**
  - Generator mesh 3D X-Ray murni Blood (`export_glb_xray` / `ortho_wasm_export_glb_xray`) merender **Footplat Cakar Ayam**, **Fondasi Batu Kali**, **Sloof**, seluruh kolom **`KP/K1/K2`**, **Ring Balok**, rangka kuda-kuda **Baja Ringan C75**, pipa **Air Bersih** (biru), **Air Kotor + Bio Septictank** (hijau), dan **Conduit Listrik + Panel MCB/Titik Lampu** (oranye).
  - Tombol **`X-Ray`** 1-klik di toolbar 3D mengubah dinding dan pelat rumah menjadi kaca transparan teknis lengkap dengan filter layer **`Struktur`**, **`Pipa Air`**, dan **`Listrik`**.
- **Roof & Courtyard Engine (`#079`):**
  - Atur langsung **kemiringan atap** (`12°` sampai `40°`), **lebar overstek** (`30 cm` sampai `150 cm`), dan **lubang inner courtyard / taman dalam** (`Atap L/U`) lewat Studio 3D (`#v3d-mat-bar`) atau tab `Info`, tersinkron penuh ke 3D PBR, Rencana Atap 2D, Tampak 4 Sisi, dan hitungan RAB baja ringan C75/reng/genteng.
- **Exterior & Landscape Studio: 50 Aset 3D Skala 1:1 + Gaya Pagar & Carport 1-Klik (`#080`):**
  - Katalog 50 aset 3D skala `1:1` dunia nyata (`web/assets/models/*.glb`, Blender 4.5.17 LTS, semua `Ymin=0`, glTF 2.0 murni tanpa Draco), termasuk 10 aset eksterior terbaru: Mobil SUV Modern, Motor Matic, Kolam Ikan Koi Minimalis (dengan animasi riak air & refleksi langit otomatis), Set Meja Kursi Teras Rotan, Stasiun BBQ Outdoor, Pergola Kisi Aluminium, Pohon Kamboja Bali, Pohon Palem Tropis, Lampu Taman Bollard 3000K (menyala otomatis di Mode Malam), dan Modul Pagar Kisi Kayu 2m.
  - Ganti gaya pagar depan (*Kisi Kayu*, *Batu Andesit*, *Roster Beton*, *Tanpa Pagar/Terbuka*) & perkerasan carport (*Andesit*, *Paving*, *Beton*, *Grass Block*) dalam 1 klik.
- **3D Realism v2, Alat Ukur Laser 3D, Bookmark Kamera & Panorama 360° Offline (`#081`, `#082`):**
  - Cavity & Contact AO sudut lebih tegas, animasi riak air + refleksi langit golden-hour pada kaca & kolam koi, **Alat Ukur Laser 3D** (`Ukur 3D`, klik 2 titik langsung di 3D untuk jarak & beda tinggi `ΔZ`), serta hingga 6 **Bookmark Kamera Proyek** tersimpan di `.ortho.json`.
  - **Client Showcase `.HTML` Mandiri Offline** kini menyertakan **Viewer Panorama 360° Interaktif** (geser/sentuh untuk menengok 360° di HP/laptop tanpa internet) di samping denah vektor, foto render 3D, daftar ruangan, dan toggle RAB Bangunan vs + Interior 1:1.
- **Custom 3D Object & Architectural Massing Builder (`#075` sampai `#078`):**
  - 7 bentuk 3D parametrik (`Box`, `Cylinder`, `Arch`, `Wedge`, `Slats`, `Skylight`, `WallNiche` ber-LED 3000K), 7 template cepat 1-klik, **Bukaan Arch Top**, **Library Rakitan Custom Pribadi** (`localStorage` + `.JSON`), serta estimasi RAB kategori `Custom 3D` dan ekspor Open-BIM `IFCBUILDINGELEMENTPROXY`.
- **Suite Gambar Kerja & Keuangan Lengkap:**
  - **12 Lembar PDF 1.7** (PBG/IMB + Proposal + RCP Plafon + Pola Lantai/Interior), **Excel `.XLSX` 6-Sheet Berumus Hidup** (`RAB Rekap`, `Belanja SNI`, `Kurva-S`, `Jadwal Bukaan`, `BBS Besi SNI`, **`Interior 1:1`**), **Tampak Interior 4 Sisi**, **Simulator Budget/KPR/Rumah Tumbuh 2 Tahap**, **Open-BIM `.IFC` Round-Trip**, **Linter `ARCH001..009`, `STR001..004`, `PBG`, `Iklim`, `INT001`**, dan **AI-Native MCP v4.6 Server (14 Tools)** (lihat [MCP.md](MCP.md)).

## Cara Menjalankan & Build Rilis

```powershell
# 1. Jalankan Ortho sebagai Aplikasi Desktop Windows mandiri (klik ganda Ortho.bat)
.\Ortho.bat

# 2. Build & uji seluruh 64 blood test
blood check --all-errors
blood lint
blood test

# 3. Atau jalankan server lokal pengembangan
bun web\server.ts
# Buka http://localhost:4173
```
