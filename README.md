# Ortho (v4.5)

Software drafting arsitektur 2D, 2.5D & **3D Studio Pro WebGL2 PBR Watertight Zero-Lag** dengan **Custom 3D Object & Architectural Massing Builder (7 Bentuk Parametrik + Bukaan Arch Top + Library Rakitan Pribadi)**, **40 Aset 3D Skala 1:1 (Blender GLB)**, **Tema Gaya Arsitektur 1-Klik & Detail Fasad 3D Realistis**, **Cat & Accent Wall 1-Klik per Ruangan**, **Tampak Dinding Interior 4 Sisi per Ruang**, **Simulator Target Budget, KPR & Rumah Tumbuh 2 Tahap**, **Ekspor Client Showcase `.HTML` Mandiri Offline**, **Auto-Furnish 1-Klik Anti-Tabrakan**, **Klik Dimensi 2D**, **Mode Presentasi Klien Full-Screen + Tur Kamera Fly-Through**, **Reflected Ceiling Plan (RCP)**, **Paket PBG/IMB & Interior 12 Lembar PDF 1.7**, **Excel `.XLSX` 6-Sheet Berumus Hidup**, **Open-BIM `.IFC` Round-Trip**, dan **AI-Native MCP v4.5 (14 Tools)**, dibangun 100% menggunakan bahasa pemrograman **Blood (`v0.0.25`)**.

## Fitur Utama (v4.5.0)

- **Custom 3D Object & Architectural Massing Builder (`#075` sampai `#078`):**
  - Buat dan modifikasi bagian bangunan unik langsung dari tab **`Aset -> Buat Custom 3D`** dengan 7 bentuk 3D parametrik (`Box`, `Cylinder`, `Arch`, `Wedge`, `Slats`, `Skylight`, `WallNiche` ber-LED 3000K) + 7 template cepat 1-klik (*Kanopi Beton*, *Kisi Kayu*, *Meja Bar Cor*, *Pilar Bulat*, *Portal Arch*, *Skylight Kaca*, *Relung LED*).
  - Atur ukuran bebas `P x L x T` cm, elevasi `Z` cm, rotasi, 9 material PBR, atau cat RGB bebas; geser, putar (`R`), duplikasi, dan hapus langsung di kanvas 2D maupun Viewport 3D (`#v3d-mat-bar`).
  - **Bukaan Arch Top (`#077`):** ubah pintu, jendela, atau archway menjadi bukaan melengkung (spandrel + kusen lengkung halus di 3D PBR, label `[ARCH]` di 2D, serta lengkungan pada Tampak 4 Sisi & Tampak Interior).
  - **Library Rakitan Custom Pribadi (`#077`) & RAB Custom 3D (`#078`):** simpan gabungan beberapa objek custom ke `localStorage`, ekspor/impor `.JSON` (lewat modal konfirmasi), pasang ulang 1-klik dalam 1 Undo, dengan hitungan volume/luas `Custom 3D` otomatis pada RAB, Kurva-S, `.GLB`/`.OBJ`, Open-BIM `IFCBUILDINGELEMENTPROXY`, serta AI MCP (`PlaceCustomSolid`, `SetOpeningArchTop`).
- **Tema Gaya Arsitektur 1-Klik & Detail Fasad 3D Realistis (`#071`):**
  - 4 tema gaya 1-klik (*Tropis Bali*, *Japandi*, *Industrial*, *Skandinavia*) di Studio 3D, tab `Info`, CLI, dan MCP yang menyelaraskan dinding, aksen fasad, atap, sopie-sopie, kusen, plafon, dan lantai utama lintas lantai dalam 1 Undo.
  - Detail fasad 3D ringan (`< 600 KB` GLB): plint batu bawah eksterior, lis tali-air antar lantai atas, trim kickplate pintu utama, dan lampu dinding fasad (*wall sconce* up-down 3000K) yang menyala otomatis pada Mode Malam.
- **40 Aset 3D Skala 1:1 (Blender 4.5.17 LTS) + Cat & Accent Wall 1-Klik per Ruangan (`#072`):**
  - 40 aset 3D skala `1:1` dunia nyata (`web/assets/models/*.glb`, total `1.78 MB`, glTF 2.0 murni tanpa Draco) termasuk Kitchen Set Sudut L, Sofa L-Shape, Backdrop TV Wall-Panel, Meja Makan 6 Kursi, Ranjang Tingkat Anak, Foyer, Meja Belajar + Rak, Taman Kering Indoor, Gazebo Mini, dan Vertical Garden.
  - **Cat Seluruh Dinding Ruang** & **Accent Wall 1-Klik** (*Fluted Panel* / *Kisi Kayu Jati*) dari editor ruang 2D maupun bar lantai 3D, ditambah **Auto-Furnish 1-Klik Anti-Tabrakan**, **Klik Langsung Dimensi 2D**, dan **Klik Lantai Langsung di 3D (Bebas Area Merah/Hijau)**.
- **Tampak Dinding Interior (4 Sisi) & Simulator Target Budget / KPR / Rumah Tumbuh 2 Tahap (`#073`):**
  - Sub-mode **Tampak Interior Ruang (4 Sisi: Utara, Selatan, Timur, Barat)** di mode `Tampak` menampilkan elevasi bukaan, furnitur 1:1 (AC `+2.35m`, TV, kitchen set, water heater `+1.85m`), titik MEP (saklar `+1.25m`, stop kontak `+0.40m`, kran `+1.10m`), dan garis plafon RCP untuk panduan tukang interior.
  - Sub-tab **`Budget & KPR`** di tab `RAB`: status target anggaran, saran substitusi material hemat berbasis data RAB SNI nyata, kalkulator anuitas KPR (DP %, tenor, bunga, syarat gaji aman DSR 33%), dan pemisahan **Skema Rumah Tumbuh 2 Tahap**.
- **Mode Presentasi Full-Screen, Client Showcase `.HTML` Offline, 12 Lembar PDF 1.7 & Excel 6-Sheet Berumus (`#069`, `#070`, `#074`):**
  - **Client Showcase Mandiri (`.HTML`):** satu berkas HTML5 Swiss offline berisi denah vektor presisi, foto 3D aktif, daftar ruangan, toggle Bangunan Saja vs + Interior 1:1, dan tombol cetak PDF untuk dikirim langsung ke klien.
  - **12 Lembar PDF 1.7** (termasuk Proposal Opsi Paket Interior, RCP Plafon, & Pola Lantai/Interior), **Excel `.XLSX` 6-Sheet Berumus Hidup** (`RAB Rekap`, `Belanja SNI`, `Kurva-S`, `Jadwal Bukaan`, `BBS Besi SNI`, **`Interior 1:1`**), **Open-BIM `.IFC` Round-Trip**, **Linter `ARCH001..009`, `STR001..004`, `PBG`, `Iklim`, `INT001`**, dan **AI-Native MCP v4.5 Server (14 Tools)** (lihat [MCP.md](MCP.md)).

## Cara Menjalankan & Build Rilis

```powershell
# 1. Jalankan Ortho sebagai Aplikasi Desktop Windows mandiri (klik ganda Ortho.bat)
.\Ortho.bat

# 2. Build, uji 57 blood test, & paketkan rilis portable v4.5.0 dalam 1 perintah
powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1

# 3. Atau jalankan server lokal pengembangan
bun web\server.ts
# Buka http://localhost:4173
```
