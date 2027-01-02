<p align="center">
  <img src="docs/assets/ortho-banner.svg" alt="Ortho: Local-First Architectural CAD & BIM Studio" width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Kernel-Blood_0.0.30-111111?style=flat-square" alt="Blood 0.0.30" />
  <img src="https://img.shields.io/badge/Desktop-Windows_x64-E43A21?style=flat-square" alt="Windows x64 native" />
  <img src="https://img.shields.io/badge/Web_Studio-WASM_%2B_WebGL2-0A3678?style=flat-square" alt="Web Studio WASM + WebGL2" />
  <img src="https://img.shields.io/badge/Assets-50_GLB_1%3A1-111111?style=flat-square" alt="50 1:1 GLB Assets" />
  <img src="https://img.shields.io/badge/Web_UI-ID_%2F_EN-111111?style=flat-square" alt="Web Studio Indonesian and English" />
  <img src="https://img.shields.io/badge/AI_Copilot-MCP_v5.3_(20_Tools)-E63312?style=flat-square" alt="MCP v5.3 20 Tools" />
</p>

<p align="center">
  <a href="#tangkapan-layar">Tangkapan Layar</a> &middot;
  <a href="#fitur-utama">Fitur Utama</a> &middot;
  <a href="#arsitektur-sistem">Arsitektur</a> &middot;
  <a href="#cara-menjalankan">Cara Menjalankan</a> &middot;
  <a href="#cli-dan-ai-mcp">CLI &amp; MCP</a> &middot;
  <a href="#pintasan-keyboard">Pintasan Keyboard</a>
</p>

---

**Ortho** adalah studio drafting arsitektur, estimasi biaya dan pemeriksaan denah lokal. Di Windows, `Ortho.bat` membuka **OrthoStudio.exe**, aplikasi desktop Blood 0.0.30 dengan UI native serta katalog 3D tertanam. [Panduan desktop](docs/desktop.md) menjelaskan kontrol dan cakupan fitur. [Inventaris 50 aset](docs/native-assets.md) mencatat hasil pemeriksaan Blender.

Web Studio tetap tersedia melalui `Ortho-Web.bat` dengan WebAssembly, WebGL dan Bun. Bagian fitur Web Studio di bawah mencakup alat yang belum seluruhnya tersedia di desktop. CLI dan server MCP tetap menggunakan `ortho.exe`.

Desktop dan Web Studio menggunakan grafik dinding yang sama untuk menghasilkan model 3D, estimasi biaya, pemeriksaan denah dan gambar kerja.

> [!NOTE]
> **Disclaimer Pengembangan Aktif:** Ortho akan terus menerima pembaruan secara sangat dinamis. Bahasa pemrograman **Blood** (`v0.0.30`) saat ini masih berstatus eksperimental dan belum mencapai rilis stabil sepenuhnya, sehingga struktur kernel, API internal, format berkas proyek, dan fungsionalitas Ortho dapat berubah cepat mengikuti perkembangan kompiler serta ekosistem Blood.

---

## Tangkapan Layar

### Ortho Studio untuk Windows

![Potongan pada ketinggian 1,35 m di aplikasi desktop](docs/screenshots/desktop-section.png)

[Tampak luar](docs/screenshots/desktop-exterior.png) · [Detail interior](docs/screenshots/desktop-interior.png) · [Kontrol dan ekspor](docs/desktop.md)

![Denah vila dan katalog visual dengan ukuran setiap model](docs/screenshots/desktop-catalog.png)

Tekan **F** untuk melihat katalog. Pilih furnitur, tekan **R** untuk memutarnya lalu klik denah. Tekan **2** untuk meninjau hasilnya di model 3D.

### Web Studio

<p align="center">
  <img src="docs/screenshots/01-hero-3d-pbr.png" alt="Ortho 3D PBR Studio Exterior View" width="100%" />
  <br />
  <sub><strong>3D Studio Pro WebGL2 PBR:</strong> Rendering fasad rumah 2 lantai (Tipe 70) dengan bayangan real-time, pencahayaan matahari tropis, estimasi RAB langsung, dan panel audit 0 error.</sub>
</p>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/02-dual-2d-3d.png" alt="Dual-Viewport 2D and 3D Live Split View" width="100%" />
      <br />
      <strong>Dual-Viewport 2D + 3D Sinkron Langsung</strong><br />
      <sub>Layar belah interaktif yang dapat digeser (<code>28%</code> sampai <code>72%</code>). Menggambar atau menggeser dinding di 2D langsung memperbarui model 3D dan RAB di sisi kanan.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/03-blueprint-3d-hud.png" alt="3D Blueprint Cyanotype with Live HUD Labels" width="100%" />
      <br />
      <strong>Blueprint 3D ISO 128/5456 + Live HUD</strong><br />
      <sub>Proyeksi paralel ortografis dengan selubung tembus pandang, rangka struktur 3 lapis, jalur MEP, elevasi datum vertikal, dimensi terluar, dan gelembung Grid As.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/04-blueprint-studio-ded.png" alt="Blueprint Studio 7-Sheet DED Detail Struktur" width="100%" />
      <br />
      <strong>Blueprint Studio DED 7 Lembar (<code>BP-01</code>..<code>BP-07</code>)</strong><br />
      <sub>Generator gambar kerja bebas perabotan dengan pratinjau multi-lantai, tema Cyanotype atau Plotter monokrom, margin cetak PDF, dan detail penulangan <code>1:20</code> + BBS SNI.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/05-walk-interior-radar.png" alt="3D Walkthrough Pro Interior with Mini-Map Radar" width="100%" />
      <br />
      <strong>3D Walkthrough Pro 60 FPS + Mini-Map Radar</strong><br />
      <sub>Jelajah interior berfurnitur 1:1 (Auto-Furnish Pro tema Tropis) dengan pintu 3D buka-tutup interaktif, radar posisi kamera <code>RADAR LT.1</code>, dan RAB gabungan bangunan + interior.</sub>
    </td>
  </tr>
</table>

---

## Fitur Utama

### 1. Drafting 2D, Geometri Lanjutan & Lahan

| Kemampuan | Rincian Teknis |
|---|---|
| **Grafik Dinding Presisi (`PtMm`)** | Koordinat bilangan bulat milimeter (`1000 = 1 m`), Dynamic Input gaya CAD (`350`, `300x400`), Ortho (`F8`), Polar (`F10`), OSNAP (`F3`), Offset, Trim, Mirror, dan Fillet siku/lengkung. |
| **Dinding Lengkung & Fillet Radius** | Parameter `arc_bulge_mm` (`SetWallArc`, `FilletWallsRadius` preset `0 / R60 / R100`) tersinkron ke panjang busur eksak RAB, poligon 10-segmen 2D/DXF/SVG/PDF, dan ekstrusi 3D 12-segmen tertutup rapat. |
| **Kavling Poligon & Kontur Miring** | Preset lahan `Persegi`, `Trapesium`, `Ngantong`, dan `Hook` dengan grip sudut `K1..Kn` yang dapat digeser langsung di 2D. Kemiringan lahan (`slope_front_back_mm`) menghasilkan kontur tanah 3D, dinding penahan tanah (*Talud*) 3D, dan item RAB talud batu kali otomatis. |
| **10 Jenis Bukaan Arsitektur** | Mendukung pintu standar, ganda, geser, arch, jendela, serta 4 bukaan modern pro (`DoorBifold`, `DoorPivot`, `WindowCorner`, `LouverVent`) yang tersinkron ke simbol 2D, tampak, 3D PBR, WFR iklim, dan jadwal bukaan. |
| **Tangga Dinamis 3 Gaya & Custom 3D** | Gaya tangga `concrete`, `floating`, dan `industrial` lengkap dengan penomoran anak tangga + panah `NAIK` di 2D/Blueprint. Tersedia pula 7 bentuk Custom 3D parametrik untuk kanopi, dak, kisi, dan aksen fasad bebas. |
| **Alur Kerja Kanvas Cepat & Bilingual ID/EN** | Menu klik kanan kontekstual 2D (`#ctx-menu-2d`), **Copy / Paste / Duplicate lintas lantai (`Ctrl+C/V/D`)**, **Solo Layer Isolation** (Struktur / MEP / Arsitektur), **Command Palette (`Ctrl+Shift+P`)**, **Bilingual UI instan (`ID` / `EN`)**, Multi-Select Align/Distribute, geser kanvas via klik kanan tahan / klik-tengah / 2 jari touchpad, Image Trace kalibrasi 2 titik, serta impor `.DXF` dan `.IFC`. |

### 2. 3D Studio Pro 60 FPS, Interior 1:1 & Walkthrough

| Kemampuan | Rincian Teknis |
|---|---|
| **Mesin Optimasi Walk View 60 FPS** | Frame coalescing `requestAnimationFrame`, Frustum Culling per aset GLB, pengurutan Early-Z depan-ke-belakang, pre-cache uniform WebGL tanpa alokasi matriks per frame, Adaptive DPR saat bergerak (`0.76x` + bayangan 1-tap, pulih tajam + SSAO/Bloom dalam `130ms` saat diam), serta profil grafis `Tinggi`, `Seimbang 60 FPS`, dan `Cepat`. |
| **50 Aset 1:1 Blender `.GLB` + Auto-Furnish Pro** | Katalog 50 model 1:1 berthumbnail studio asli dengan validasi area kosong (Hijau/Merah) agar furnitur tidak saling menembus. Fitur Auto-Furnish Pro menyediakan 4 tema (`Japandi`, `Tropis Modern`, `Industrial`, `Keluarga Lengkap`) dengan tombol `Isi Rumah` 1-klik. |
| **3D Walkthrough Multi-Lantai, Void Mezzanine & Custom PBR** | Pemotongan dak lantai 3D nyata untuk ruang `floor_void` / mezzanine + railing kaca otomatis, **Walk View naik-turun tangga antar lantai** + tombol pindah lantai `Lt.1`/`Lt.2` di `RADAR`, **Custom PBR Texture Uploader** (foto keramik/marmer/HPL tiled + terbungkus `.ortho.zip`), serta **Busur Matahari 3D + Shadow Study Timelapse (`06:00`..`18:00`)**. |
| **Direct 3D Editing, Section Box & Kuas Material** | Pasang/edit bukaan dan fase renovasi langsung di dinding 3D, **Live 3D Section Box 6-sisi** (X/Y/Z dengan rim potongan & sinkronisasi ke Potongan 2D), ubah material dinding/lantai lewat `Kuas 3D`, desain **plafon bertingkat per ruang** (*Drop+LED*, *Coffered*, *Kayu*, *Rata*) + saklar lampu ruangan, simulasi Kompas Matahari Tropis, serta render `Galeri 4x` HD dan Client Showcase `.HTML` offline. |
| **Parametric Built-In Millwork (`m'`) & Site Pro** | Builder *built-in* dinamis (`Kitchen Set`, `Wardrobe Plafon Penuh`, `Backdrop TV Fluted`) yang menyesuaikan panjang dinding (`0.8..8.0 m`) dengan harga RAB per meter lari (`m'`), ditambah **Site & Outdoor Living Pro** (Kolam Renang, Kanopi Carport 3 gaya, Gerbang Geser, dan Jalan Setapak Batu Andesit). |

### 3. Blueprint Studio DED 7 Lembar & Ekspor Multi-Format

| Format Keluaran | Cakupan Dokumen |
|---|---|
| **Blueprint Studio DED (`BP-01`..`BP-07`)** | 7 lembar gambar kerja bebas perabotan dalam tema Cyanotype (`#0A3678`) atau Plotter hitam-putih, mendukung cetak multi-lantai (`BP-01A/BP-01B`) dan margin PDF (`5 / 10 / 18 mm`): `BP-01` Denah DED berdimensi 3 lapis, `BP-02` Dual-Panel See-Through + Exploded Axonometric dengan vector Hidden-Line clipping, `BP-03` Tampak & Potongan berarsiran material SNI, `BP-04` Fondasi & Rencana Atap, `BP-05` Instalasi MEP, `BP-06` Renovasi Bongkar-Pasang, dan `BP-07` Detail Struktur skematis `NTS` (*Footplat, Sloof, Kolom K1/KP, Ring Balok & Dak* + BBS). |
| **Paket PBG / Kontraktor PDF 1.7** | 12 lembar utama PDF vektor (A4/A3) dengan lampiran otomatis untuk jadwal bukaan dan baris RAB yang tidak muat. Data dikompresi `deflate` langsung dari kernel Blood dan diverifikasi secara otomatis oleh unit test `pkg/pdf`. |
| **Excel `.XLSX` 6-Sheet Berumus** | Workbook siap pakai berisi rumus hidup untuk Ringkasan Proyek, RAB Bangunan, BOQ Paket Interior 1:1, Daftar Belanja Toko Bangunan AHSP SNI, Bar Bending Schedule (`BBS 12 m`), dan Jadwal Pelaksanaan Kurva-S. |
| **Pertukaran CAD & Open-BIM** | Ekspor/impor **DXF R12** berlapis standar (`A-WALL`, `A-DOOR`, `S-COLS`, `S-GRID`, `S-FNDN`, `E-LITE`, `P-WATR`), **Open-BIM `.IFC` (IFC4)** round-trip, **SVG**, **PNG HD**, **`.OBJ`**, **`.GLB`**, dan **`glb_xray`** (3D X-Ray Struktur & MEP). |

### 4. RAB SNI Real-Time, Audit Otomatis & Renovasi

| Modul | Rincian Teknis |
|---|---|
| **Kalkulasi RAB Parametrik** | Perhitungan biaya bangunan dan `+ Interior 1:1` berbasis koefisien wilayah Indonesia (Jabodetabek, Jawa Barat, Jawa Tengah, Jawa Timur, Bali, dll.), override harga satuan per item, perbandingan Baseline Opsi A vs B, serta pemisahan otomatis antara Material dan Upah Tukang. |
| **Audit Real-Time Terpadu & Engineering SNI** | Linter arsitektur (`ARCH001`..`ARCH009`), **Struktur SNI 2847** (`STR001`..`STR004`: *floating column*, bentang > `4.5 m`, sizing awal Kolom, Balok Induk `L/12`, Balok Anak `L/15`, Pelat `L/30`, & Footplat), tata ruang PBG (`KDB`, `KLB`, `KDH`, `GSB`), iklim tropis (`WFR >= 10%`, ventilasi silang), pencahayaan **SNI 03-6575 (Lux)**, **HVAC AC (`BTU/h` & PK per ruang), Toren Air & Septic SNI 2398 (`SEP001`)**, daya PLN + grup MCB PUIL, dan kolisi interior (`INT001`). |
| **Proposal Komersial, 5-Tahap Termin & `.ortho.zip`** | Generator **Proposal Penawaran & Jadwal 5 Termin (`.HTML` siap cetak PDF)** dengan Fee Kontraktor, Contingency & PPN, simpan snapshot revisi + **Visual Diff 2D**, serta kemas proyek, revisi, tekstur kustom, & aset `.GLB` ke dalam 1 berkas portabel **`.ortho.zip`**. |
| **Mode Renovasi & Bongkaran** | Penandaan elemen `New`, `Existing`, atau `Demolish` untuk memisahkan pekerjaan eksisting, pekerjaan baru, biaya bongkaran, dan angkutan puing di kalkulasi RAB maupun lembar `BP-06`. |

---

## Arsitektur Sistem

Seluruh inti komputasi Ortho terpisah secara ketat dari lapisan I/O dan antarmuka. Enam crate inti (`ortho_core`, `ortho_geom`, `ortho_lint`, `ortho_rab`, `ortho_export`, `ortho_wasm`) berjalan dengan deklarasi kemampuan murni **`caps: []`** tanpa ketergantungan OS atau FFI eksternal.

```mermaid
flowchart LR
    subgraph Kernel["Pure Blood Kernel (caps: [], Blood 0.0.30)"]
        CORE["ortho_core\nPlanDoc, EditCmd, Undo/Redo, Presets, Generator"]
        GEOM["ortho_geom\nPtMm i64, Room Cycle, Grid As, Curved Walls, DXF/IFC Import"]
        RAB["ortho_rab\nDecimal SNI RAB, AHSP Shopping, BBS, S-Curve, Renovation"]
        LINT["ortho_lint\nARCH001-009, STR001-004, PBG, Climate WFR, MEP, INT001"]
        EXP["ortho_export\n12-Sh PDF 1.7, 7-Sh Blueprint DED, XLSX, IFC, DXF, GLB/OBJ"]
        CORE --> GEOM
        GEOM --> RAB
        GEOM --> LINT
        GEOM --> EXP
        RAB --> EXP
        LINT --> EXP
    end

    subgraph Targets["Runtime & Distribution"]
        DESK["ortho_desktop\n(Blood UI, dist/OrthoStudio.exe, 50 GLB)"]
        WASM["ortho_wasm\n(wasm32 cdylib -> web/public/ortho.wasm)"]
        WEB["web/ Studio\n(2D Canvas + WebGL2 PBR/Blueprint + 50 GLB)"]
        CLI["ortho_cli\n(dist/ortho.exe native CLI)"]
        MCP["ortho_mcp\n(MCP v5.3 stdio server, 20 tools)"]
    end

    EXP --> DESK
    EXP --> WASM
    WASM --> WEB
    EXP --> CLI
    EXP --> MCP
    MCP --> CLI
```

### Invarian Rekayasa Kernel

| Invarian | Implementasi di Ortho |
|---|---|
| **Pure Sans-I/O (`caps: []`)** | Enam crate inti dapat dikompilasi identik ke `wasm32` maupun biner x64 tanpa kode bersyarat lintas platform. |
| **Geometri Milimeter Eksak (`i64`)** | Seluruh titik memakai `PtMm { x: i64, y: i64 }` untuk mencegah galat pembulatan *floating-point* saat snapping dan deteksi poligon ruang. |
| **Aritmetika Biaya Desimal Eksak** | Seluruh hitungan Rupiah RAB dan BOQ menggunakan `pkg/decimal` (`Decimal`), bukan `f32`/`f64`. |
| **PDF Terverifikasi Mandiri** | Setiap berkas PDF 1.7 yang dihasilkan `ortho_export` diuji kembali dalam `blood test` memakai `pkg/pdf.parse_doc`, `pdf.check_doc`, dan ekstraksi teks. |

---

## Cara Menjalankan

### Prasyarat

- **Blood Toolchain `v0.0.30`** (untuk build kernel, CLI, dan menjalankan unit test)
- **LLVM** dengan `llvm-objcopy` di PATH untuk membangun executable Windows. Paket desktop siap pakai cukup dijalankan langsung.
- **Bun** untuk bundling TypeScript dan server pengembangan Web Studio
- Browser modern dengan dukungan **WebGL2** dan **WebAssembly** untuk Web Studio (`Ortho-Web.bat`)

### 1. Menjalankan Studio Lokal

```powershell
# Bangun versi desktop Windows dari source
.\scripts\build-desktop.ps1

# Jalankan aplikasi desktop
.\Ortho.bat

# Atau buka Web Studio
.\Ortho-Web.bat

# Server pengembangan Web Studio
bun web\server.ts
# Buka http://localhost:4173
```

### 2. Verifikasi & Kompilasi dari Kode Sumber

```powershell
# 1. Periksa tipe, linter Blood, dan jalankan seluruh unit test
blood check --all-errors
blood lint
blood test

# 2. Kompilasi kernel WebAssembly untuk Web Studio
blood build ortho_wasm --target wasm32 --emit cdylib -o web/public/ortho.wasm

# 3. Kompilasi biner native Windows CLI & server MCP
blood build ortho_cli.main -o dist/ortho.exe
bun build web/app.ts --outdir web/public --target browser --minify

# 4. Regresi WASM dan editor (tes editor memerlukan Playwright dan Chromium)
bun scripts/placement_catalog.ts --check
bun test tests/wasm.test.ts tests/layouts.test.ts tests/placement.test.ts
node tests/editor.cjs
```

### Generator dan penempatan

Generator mempertahankan ukuran lahan, jumlah kamar, jumlah lantai dan kebutuhan carport. Rentang pola saat ini mencakup lebar 5–100 m, kedalaman 8–100 m, 1–4 kamar tidur dan 1–2 lantai. Setiap opsi diperiksa pada semua lantai. Hasil kosong berarti belum ada pola yang lolos untuk permintaan itu. File tujuan CLI dan MCP tetap utuh jika pencarian gagal.

Pratinjau dan perintah penempatan memakai profil **Hunian 600 mm**. Profil ini menyediakan 600 mm untuk akses pintu dan bordes, 450 mm di depan lemari dan kabinet dapur, serta 200 mm di depan jendela pada ketinggian yang beririsan. Pemeriksaan memakai jejak persegi panjang berotasi dan rentang tinggi objek. Uji jalur mencari rantai penghalang yang memisahkan pintu di satu ruang. Profil ini merupakan asumsi perancangan awal. Pemeriksaan persyaratan aksesibilitas proyek tetap diperlukan.

Perintah cermin (`X`) berlaku untuk seluruh lantai dan batas lahan. Posisi perangkat MEP, potongan dan kamera tersimpan ikut berubah. Aset asimetris menyimpan arah pencerminan dalam `mirrored_x`, yang bernilai `false` untuk dokumen lama.

Sesudah mengubah ukuran katalog, jalankan `bun scripts/placement_catalog.ts` sebelum membangun ulang mesin. Perintah ini memperbarui tabel dimensi Blood dari `web/assets/catalog.json`.

### Harga proyek dan skala cetak

Harga interior disimpan di `price_overrides` dengan awalan `interior:`. Perintah `plan_apply` menerima `{"SetInteriorPrice":{"asset_id":"shower_tray","unit_price_idr":1234567}}` sebagai nilai `cmd`. Nilai `0` berarti tanpa biaya. Nilai `null` mengembalikan harga katalog. Di Excel, lembar `Interior 1-1` merujuk ke total `RAB Rekap` dan menjumlahkannya dengan total aset.

Cetak Blueprint PDF pada 100%. Denah, fondasi dan atap, MEP, serta renovasi memakai skala yang tercetak di setiap lembar. Tanda `AUTO` menunjukkan skala pengganti saat pilihan awal tidak muat. Gunakan batang skala pada SVG. Gambar skematis bertanda `NTS` tidak memiliki skala ukur.

---

## CLI dan AI MCP

Biner `dist/ortho.exe` memungkinkan otomasi perancangan, audit, dan ekspor dokumen dari terminal maupun agen AI.

```powershell
# Buat denah dari 8 preset (tipe45, tipe70, ruko2lt, hook8x14, villa, tipe36, studio, empty)
dist\ortho.exe preset tipe70 rumah.ortho.json

# Hasilkan denah parametrik valid dari ukuran lahan (lebar m, panjang m, kamar tidur, lantai)
dist\ortho.exe generate 8 15 3 2 desain.ortho.json

# Inspeksi ruang, audit linter, dan hitung RAB wilayah tertentu
dist\ortho.exe inspect rumah.ortho.json
dist\ortho.exe lint rumah.ortho.json
dist\ortho.exe lint rumah.ortho.json --json
dist\ortho.exe rab rumah.ortho.json jabodetabek

# Ekspor Paket PBG 12 Lembar PDF, Blueprint DED Cyanotype, Excel 6-Sheet, IFC4, atau 3D X-Ray GLB
dist\ortho.exe export rumah.ortho.json pdf paket-pbg.pdf A3
dist\ortho.exe export rumah.ortho.json blueprint_pdf blueprint-ded.pdf A3 cyanotype
dist\ortho.exe export rumah.ortho.json xlsx rab-boq.xlsx
dist\ortho.exe export rumah.ortho.json ifc model.ifc
dist\ortho.exe export rumah.ortho.json glb_xray struktur-mep.glb

# Impor gambar CAD/BIM eksisting ke format .ortho.json
dist\ortho.exe import-dxf denah.dxf hasil-dxf.ortho.json
dist\ortho.exe import-ifc model.ifc hasil-ifc.ortho.json
```

Untuk menghubungkan Ortho ke klien AI (**Claude Desktop**, **Cursor**, **Antigravity**) melalui **20 tool MCP v5.3** (`plan_preset`, `plan_generate`, `plan_apply`, `plan_pbg`, `plan_climate`, `plan_lighting`, `plan_structure`, `plan_renovation`, `plan_export`, dll.), lihat panduan lengkap di **[MCP.md](MCP.md)**.

---

## Pintasan Keyboard

| Pintasan / Aksi | Fungsi |
|---|---|
| `S` / `W` / `B` | Pilih (`SEL`), Gambar Dinding (`WALL`), Ruang Persegi (`REC`) |
| `D` / `J` / `V` | Pintu (`DOOR`), Jendela (`WIN`), Ventilasi / Boven (`VENT`) |
| `F` / `C` / `L` | Furnitur & Aset 1:1 (`FURN`), Kolom (`COL`), Titik MEP (`MEP`) |
| `I` / `N` / `O` / `E` / `X` / `M` / `U` / `T` | Dimensi, Catatan, Offset, Fillet, Mirror, Ukur Jarak, Image Trace, Trim/Hapus |
| `2` / `3` / `4` / `5` / `6` | Pindah mode tampilan: `2D`, `ISO 2.5D`, `Tampak`, `3D`, `Dual 2D+3D` |
| `F3` / `F8` / `F10` / `G` / `Z` | Toggle `OSNAP`, `ORTHO`, `POLAR`, Grid, dan Fit / Reset Kamera |
| **Klik Kanan (2D)** | Buka menu kontekstual sesuai target (Dinding, Bukaan, Furnitur, Ruang, Kanvas) |
| **Klik Kanan Tahan / Klik-Tengah / 2 Jari Touchpad** | Geser (*pan*) kamera kanvas 2D secara langsung |
| `W` `A` `S` `D` + `Q` `E` (Mode `Walk` 3D) | Jalan, geser samping, naik/turun ketinggian mata; klik pintu 3D atau ruang di `RADAR` |
| `Ctrl+K` / `Ctrl+B` / `Ctrl+Z` / `Ctrl+Y` | Buka panel AI Copilot, Sembunyikan/Tampilkan Sidebar Kanan, Undo, dan Redo |

---

## Struktur Proyek & Pelacakan

```text
ortho/
├── crates/
│   ├── ortho_core/      # Model dokumen, command pattern, undo/redo, 8 preset, generator denah
│   ├── ortho_geom/      # Wall-graph PtMm, deteksi ruang, dinding lengkung, Grid As, impor DXF/IFC
│   ├── ortho_rab/       # Kalkulator RAB Decimal SNI, AHSP belanja, BBS, Kurva-S, renovasi
│   ├── ortho_lint/      # Auditor ARCH, STR SNI 2847, PBG, Iklim Tropis WFR, PLN/MCB, INT001
│   ├── ortho_export/    # Eksportir PDF 1.7 (12 lembar), Blueprint DED (7 lembar), XLSX, IFC, DXF, GLB/OBJ
│   ├── ortho_wasm/      # Bridge wasm32 (caps: []) ke browser studio
│   ├── ortho_desktop/   # Studio Windows native, viewport, dialog dan I/O
│   ├── ortho_cli/       # Biner command-line native Windows
│   └── ortho_mcp/       # Server Model Context Protocol v5.0 (15 tools via stdio)
├── web/                 # Studio UI Swiss (Canvas 2D, WebGL2 PBR/Blueprint, 50 aset GLB, PWA)
├── docs/                # Banner identitas vektor & tangkapan layar dokumentasi
├── scripts/             # Build desktop Windows, pemrosesan Blender dan utilitas
├── Ortho.bat            # Peluncur 1-klik aplikasi desktop Windows
├── MCP.md               # Referensi integrasi AI Copilot & daftar 15 tool MCP v5.0
└── ISSUES.md            # Riwayat milestone (Fase 1 sampai Fase 30) & pelacakan backlog
```

Riwayat seluruh fase pengembangan dan daftar backlog lanjutan terdokumentasi di **[ISSUES.md](ISSUES.md)**.
