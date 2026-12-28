# Ortho Issue & Feature Roadmap Tracker

Pelacakan backlog fitur, peningkatan alur kerja, dan polish visual untuk **Ortho**.
Setiap milestone yang sudah lulus `blood check`, `blood test`, verifikasi browser, serta di-commit & push ke `origin/main` ditandai `[x]`.

---

## Roadmap Aktif (Berurutan)

### #002 — Milestone 1: Precision CAD Workflow & Kolom Struktur
- **Status:** Done
- **Target:**
  - [x] **Kolom Praktis & Struktur (`Column`: `KP 15×15`, `K1 20×20`, `K2 25×25`):**
    - Model `Column` & `ColumnKind` pada `PlanDoc`, perintah `PlaceColumn`, `DeleteColumn`, `AutoPlaceColumns` (deteksi sudut & pertemuan T/X dinding struktural + jarak bentang > 3.5 m).
    - Render blok kolom solid di Canvas Web Studio, SVG/PNG, PDF Lembar 1, dan DXF (`LAYER: S-COLS`).
    - Hitung volume kolom praktis/struktur otomatis di RAB (`col_kp_15`, `col_k1_20`, `col_k2_25`).
  - [x] **Alat `REC` (Ruang Persegi 2-Klik):** Perintah `AddWallRect` (kernel + Web Studio tool + CLI/command bar `REC`).
  - [x] **Alat `FILLET / EXTEND` & `MIRROR`:** Perintah `FilletWalls` (sambungkan 2 dinding bertemu siku/perpotongan), `MirrorPlan` (cermin horizontal/vertikal seluruh denah).
  - [x] **Dimensi Manual (`ManualDim`) & Anotasi Elevasi/Catatan (`Note`):** Perintah `AddManualDim`, `DeleteManualDim`, `AddNote`, `DeleteNote` + render di Canvas, SVG/PNG, PDF, DXF.
  - [x] **Dynamic Input (Gaya AutoCAD):** Ketik angka panjang langsung (mis. `350` atau `300x400` + `Enter`) saat menarik dinding atau persegi tanpa pindah fokus ke command bar bawah.
  - [x] Layer toggle baru (`COLS`, `NOTE`) + unit test kernel + verifikasi browser.

### #003 — Milestone 2: RAB Pro & Ekspor CSV/Excel
- **Status:** Done
- **Target:**
  - [x] Override harga satuan material/upah per proyek (`price_overrides` tersimpan di `.ortho.json`) dengan edit inline langsung di tab RAB Web Studio + tombol reset ke standar wilayah.
  - [x] Item struktur & finishing tambahan di RAB: sloof beton, ring balok, plafon gypsum, dan estimasi luas atap.
  - [x] Ekspor tabel RAB & Jadwal Bukaan ke `.csv` via `pkg/csv` (`ortho export ... csv`, Wasm bridge, dan tombol `CSV` di Web Studio).

### #004 — Milestone 3: Layer MEP (Kelistrikan & Plumbing) + PDF Lembar 3
- **Status:** Done
- **Target:**
  - [x] Model `MepNode` (lampu, saklar tunggal/ganda, stop kontak, MCB, kran air, floor drain, septictank) & `MepRun` (jalur kabel/pipa) di `PlanDoc`.
  - [x] Simbol teknis MEP di Canvas, DXF (`E-LITE`/`E-WIRE`/`P-WATR`/`P-WAST`), dan **Lembar 3/3 PDF** (*Denah Kelistrikan & Plumbing*).
  - [x] Aturan linter baru: `ARCH007` (ruang tanpa titik lampu/stop kontak) & `ARCH008` (kamar mandi tanpa floor drain).
  - [x] Hitungan titik instalasi listrik & plumbing otomatis di RAB.

### #005 — Milestone 4: Multi-Lantai & Preview Isometrik 2.5D
- **Status:** Done
- **Target:**
  - [x] Dukungan multi-lantai (`Lantai 1`, `Lantai 2`, dst.) + preset turnkey `tipe70` (Rumah 2 Lantai 81 m2) + ghost underlay lantai di bawahnya untuk keselarasan kolom & tangga.
  - [x] Total RAB gabungan lintas lantai (termasuk Dak Beton Bertulang `t=12cm`) + switcher lantai & tombol `+Lt` di topbar Web Studio.
  - [x] Mode tampilan **Isometrik 2.5D Cutaway** interaktif langsung dari wall-graph (drag orbit, `-45°`/`+45°`, potongan Cutaway/Penuh, akses tangga pada linter `ARCH002`).

### #006 — Milestone 5: AI Copilot MCP Guide & Packaging + Polish Swiss UI (#001)
- **Status:** Done
- **Target:**
  - [x] Panduan siap pakai & konfigurasi `ortho mcp` untuk klien MCP (Claude Desktop / Cursor / Antigravity) di `MCP.md` + uji skenario end-to-end (`MemFs` 2 lantai + override RAB + switch lantai + lint + export PDF/CSV).
  - [x] Pembaruan tool MCP agar mencakup kolom, catatan, override RAB, MEP, multi-lantai, dan format `csv`.

---

## Roadmap Fase 2 (v0.2 — Suite Gambar Kerja & Presentasi)

### #007 — Milestone 2.1: Tampak Depan & Potongan Otomatis + PDF Lembar 4/4
- **Status:** Done
- **Target:**
  - [x] Engine proyeksi pure-Blood (`crates/ortho_export/elevation.blood`) untuk **Tampak Depan (Front Elevation)** & **Potongan A–A (Cross-Section)** lintas lantai + profil atap (Pelana / Limasan / Datar) + garis elevasi (`+/-0.00`, `+3.20`, `+6.40`, puncak atap).
  - [x] Mode tampilan **`TAMPAK`** di Web Studio (`2D | TAMPAK | ISO 2.5D`, shortcut `4`) dengan pilihan Tampak Depan, Potongan A–A, dan jenis atap.
  - [x] Upgrade Paket Tukang PDF 1.7 menjadi **4 Lembar** (`Lembar 4/4: Tampak Depan & Potongan A-A`) + validasi `pkg/pdf`.

### #008 — Milestone 2.2: Ekspor 3D Nyata (`.OBJ` / `.GLB`) + Simulasi Matahari ISO 2.5D
- **Status:** Done
- **Target:**
  - [x] Generator mesh 3D pure-Blood (`crates/ortho_export/mesh3d.blood`) dengan bukaan pintu/jendela berlubang nyata (sill, lintel, kaca, kolom, plat lantai, atap).
  - [x] Ekspor **Wavefront `.OBJ`** dan **Binary glTF 2.0 `.GLB`** di CLI, Wasm, MCP, dan tombol Web Studio (`3D GLB` / `OBJ`).
  - [x] Simulasi **Matahari & Bayangan** (`07:00`–`17:00` + arah Utara `U:0°/90°/180°/270°`) di mode **ISO 2.5D**.

### #009 — Milestone 2.3: Impor & Tracing Denah (`Image Trace` + `Import DXF R12`)
- **Status:** Done
- **Target:**
  - [x] Parser **DXF R12 Importer** (`crates/ortho_geom/dxf_import.blood`) membaca segmen dinding `LINE` & `TEXT` langsung ke wall-graph planar Ortho + uji unit DXF (`ortho import-dxf`, Wasm `importDxf`, dan tombol `Buka`).
  - [x] **Image Underlay & Kalibrasi Skala 2-Titik (`TRACE`)** di Web Studio (unggah PNG/JPG denah, klik 2 titik + panjang cm, drag posisi, slider opasitas).

### #010 — Milestone 2.4: Generator Denah Parametrik Otomatis & Komparasi RAB (Opsi A vs B)
- **Status:** Done
- **Target:**
  - [x] Generator denah parametrik pure-Blood (`crates/ortho_core/generator.blood`) menghasilkan 3 variasi layout valid (0 error linter) dari ukuran lahan, jumlah kamar, lantai, dan carport (CLI `ortho generate`, MCP `plan_generate`, Wasm `ortho_wasm_generate`, dan modal Wizard `Auto` di Web Studio).
  - [x] **Komparasi Varian RAB (Baseline A vs Saat Ini B)** di tab RAB Web Studio dengan selisih biaya Rupiah per item & grand total (persisted di `localStorage`).

### #011 — Milestone 2.5: Offline-First PWA & Release Packaging
- **Status:** Done
- **Target:**
  - [x] Web App Manifest (`web/manifest.webmanifest`), ikon vektor Swiss (`web/icon.svg`), dan Service Worker offline-first (`web/sw.js`) untuk instalasi PWA & eksekusi Wasm lokal tanpa internet.
  - [x] Skrip build rilis otomatis (`scripts/build-release.ps1`) memaketkan `release/ortho-v0.2.0-windows-x64.zip` + SHA-256, serta pembaruan `README.md` & `MCP.md`.

---

## Roadmap Fase 3 (v0.3 — Struktur, 3D Interaktif & Manajemen Proyek)

### #012 — Milestone 3.1: Grid As Bangunan (`A-B-C` / `1-2-3`) & Denah Fondasi/Sloof + PDF Lembar 5/5
- **Status:** Done
- **Target:**
  - [x] Engine pure-Blood deteksi **Structural Grid As (`A`, `B`, `C` & `1`, `2`, `3`)** + **Denah Fondasi** (Batu Kali menerus di bawah dinding struktur + Footplat/Cakar Ayam di bawah kolom `K1`/`K2` / bangunan bertingkat + Sloof) di `crates/ortho_export/structure.blood`.
  - [x] Item RAB Pondasi otomatis (**Galian Tanah Pondasi**, **Urugan Pasir Bawah Pondasi**, **Pasangan Batu Kali**, dan **Pondasi Footplat Beton Bertulang** untuk kolom struktur).
  - [x] Toggle layer **`AS`** & **`FOND`** di Web Studio + layer DXF (`S-GRID`, `S-FNDN`) + upgrade **Paket Tukang PDF 1.7 menjadi 5 Lembar** (*Lembar 5/5: Denah Fondasi, Sloof & Grid As*).

### #013 — Milestone 3.2: Rencana Atap, Overstek & Rangka Baja Ringan Detail
- **Status:** Done
- **Target:**
  - [x] Engine pure-Blood **Rencana Atap** (overstek `80cm`, garis nok/jurai/kuda-kuda sesuai `Pelana`/`Limasan`/`Datar`, arah aliran air) di `crates/ortho_export/structure.blood` + layer **`ATAP`** di Canvas & DXF (`S-ROOF`).
  - [x] Breakdown RAB rangka atap detail: **Kanal C75 Baja Ringan** (batang), **Reng Baja Ringan** (batang), **Listplank GRC** (`m'`), dan **Penutup Atap** (`m2`) / **Dak Beton + Waterproofing** untuk atap datar.

### #014 — Milestone 3.3: Viewport 3D Real-Time (WebGL Orbit + Walkthrough Klien)
- **Status:** Done
- **Target:**
  - [x] Mode **`3D`** (`2D | TAMPAK | ISO | 3D`, shortcut `5`) berbasis WebGL murni (`web/viewer3d.ts`) yang mem-parse dan merender langsung Binary glTF 2.0 `.GLB` dari Blood Wasm tanpa CDN/server luar.
  - [x] Orbit 360° mulus, Cutaway per lantai (`Atap Penuh` / `Tanpa Atap` / `Potong Lt.1` / `Potong Lt.2`), simulasi matahari real-time (`07:00`–`17:00`), dan mode **Walkthrough (`WASD` + `Q/E`)** orang pertama di dalam rumah.

### #015 — Milestone 3.4: Jadwal Pelaksanaan & Kurva-S Otomatis (RAB → Timeline Tukang)
- **Status:** Done
- **Target:**
  - [x] Engine pure-Blood **Schedule & S-Curve (`crates/ortho_rab/schedule.blood`)**: konversi otomatis RAB per kategori ke durasi minggu, bobot `%` (jumlah tepat `100.0%`), estimasi jumlah tukang/kenek, dan tabel Kurva-S mingguan.
  - [x] Tab inspektor **`Jadwal`** di Web Studio dengan grafik Kurva-S SVG Swiss, kartu termin pembayaran (`DP 30%`, `T2 35%`, `T3 30%`, `Retensi 5%`), Gantt bar 7 tahapan, serta ekspor **Jadwal Proyek CSV** (`ortho_wasm_export_schedule_csv`).

### #016 — Milestone 3.5: Library Modul Ruang Siap Pakai, Share Link Klien & Rilis v0.3.0
- **Status:** Done
- **Target:**
  - [x] **Modul Ruang Instan (`EditCmd.PlaceRoomModule`)**: paket *Kamar Mandi 1.5×2m*, *Dapur 2.5×2m*, dan *Kamar Tidur 3×3m* (dinding + bukaan + furnitur + MEP dalam 1 klik & 1 langkah Undo) tersedia di tool `FURN`, tab `Properti`, CLI & MCP.
  - [x] **Shareable Read-Only Link** (`#share=gz:...` terkompresi via `CompressionStream` gzip + base64url di browser, 100% tanpa backend) + banner mode pratinjau klien dengan tombol `Duplikat & Edit`.
  - [x] Update `scripts/build-release.ps1` ke **v0.3.0**, `sw.js` cache `ortho-v0.3.0`, `README.md`, `MCP.md`, dan verifikasi paket rilis lengkap.

---

## Backlog Polish Visual

### #001 — Visual Polish: Swiss International UI Refinement
- **Status:** Done (Diselesaikan bersama Milestone 5)
- **Area:** `web/index.html`, `web/styles.css`, `web/app.ts`
- **Summary:**
  - [x] Improve typographic rhythm, micro-spacing, and responsive breakpoints on smaller laptop screens (`<= 1280px` & `<= 1040px`).
  - [x] Refine custom geometric tool icons and active/hover affordances in the left rail and top masthead.
  - [x] Add Light (Archival Paper `#F4F4F0`) / Dark (Drafting Slate `#141517`) Swiss theme toggle (`#btn-theme`, tersimpan di `localStorage`) dengan adaptasi kanvas 2D & ISO 2.5D penuh.
  - [x] Polish zoom-adaptive canvas typography hierarchy so room labels stay legible at every zoom level.
