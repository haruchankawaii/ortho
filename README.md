# Ortho (Fase 26)

Software drafting arsitektur 2D, 2.5D & **3D Studio Pro WebGL2 PBR Watertight Zero-Lag** dengan **Mode Renovasi (`BuildPhase`: Baru / Eksisting / Bongkar + RAB Bongkaran Otomatis + Tampilan Sebelum vs Sesudah)**, **3D X-Ray Struktur & MEP (Fondasi Footplat/Batu Kali, Sloof, Kolom, Ring Balok, Baja Ringan C75, Pipa Air Bersih/Kotor & Conduit Listrik)**, **Roof & Courtyard Engine (Kemiringan, Overstek & Atap L/U)**, **50 Aset 3D Skala 1:1 (Blender GLB)**, **Custom 3D Object & Architectural Massing Builder (7 Bentuk Parametrik + Bukaan Arch Top + Library Rakitan Pribadi)**, **Alat Ukur Laser 3D & Bookmark Kamera Proyek**, **Panorama 360° Interaktif pada Client Showcase `.HTML` Offline**, **Paket PBG/IMB & Interior 12 Lembar PDF 1.7**, **Excel `.XLSX` 6-Sheet Berumus Hidup**, **Open-BIM `.IFC` Round-Trip**, dan **AI-Native MCP (14 Tools)**, dibangun 100% menggunakan bahasa pemrograman **Blood (`v0.0.26`)**.

## Fitur Terbaru (Fase 26: Mode Renovasi & 3D X-Ray Struktur/MEP)

- **Mode Renovasi & RAB Bongkaran Otomatis (`#083`, `#084`):**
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

# 2. Build, uji 60 blood test, & paketkan rilis portable v4.6.0 dalam 1 perintah
powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1

# 3. Atau jalankan server lokal pengembangan
bun web\server.ts
# Buka http://localhost:4173
```
