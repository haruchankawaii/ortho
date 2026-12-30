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

## Roadmap Fase 4–7 (v0.4 → v1.0 — Kebebasan Drafting Pro, 3D Photorealistic & Ekosistem Produksi)

### #017 — Milestone 4.1: Direct Wall/Opening Drag, Multi-Select & Transformasi Massal
- **Status:** Done
- **Target:**
  - [x] Kernel `EditCmd`: `MoveWall` (geser dinding sejajar bersama ujung vertex & kolom sudut), `TransformSelection` (Move / Copy / Rotate / Linear Array / Delete untuk kumpulan wall/fixture/column/note/mep).
  - [x] Interaksi kanvas 2D: **Marquee Box Selection** (Window L→R & Crossing R→L) + `Shift+Click`, **drag dinding langsung**, **drag pintu/jendela langsung sepanjang dinding** + **grip tarik lebar bukaan**, serta toolbar `Geser` / `Salin` / `Putar 90°` / `Array x3` / `Hapus`.

### #018 — Milestone 4.2: Geometri Lahan Poligon Bebas, Dinding Lengkung, Void/Balkon & Bukaan Lengkap
- **Status:** Done
- **Target:**
  - [x] Poligon batas lahan bebas (`lot_polygon` + `SetLotPolygon` untuk lahan trapesium/hook/miring + `lot_area_mm2()`), `AddArcWall` (dinding lengkung bersegmen halus), `floor_void` (Void tanpa plat/ubin + simbol silang X), `floor_parket_oak`, `floor_teras_batu`, `floor_paving`, `floor_rumput`.
  - [x] Bukaan lengkap di Web Studio & kernel: `DoorSingle`, `DoorDouble`, `DoorSliding`, `Archway`, `Window`, `Vent`.

### #019 — Milestone 4.3: Palet Material & Cat Per Dinding / Per Ruang (Sinkron 2D + 3D + RAB)
- **Status:** Done
- **Target:**
  - [x] Enum `WallFinish` (`PlasterWhite`, `WarmCream`, `ExposedConcrete`, `TerracottaBrick`, `WoodSlats`, `AndesiteStone`) pada `Wall` + `PlanDoc.roof_finish` (`terracotta`, `charcoal`, `slate`) + `SetWallFinish` / `SetRoofFinish` + item RAB cladding otomatis (`finish_brick_exposed`, `finish_wood_slats`, `finish_andesite`).
  - [x] Pemilih swatch material 6 warna (`#wall-finish-swatches`) di editor dinding & sinkronisasi otomatis ke tampilan 2D, 3D, dan RAB.

### #020 — Milestone 5.1: Detail Mesh 3D Arsitektur, Furnitur 3D & Tangga Nyata (`mesh3d.blood`)
- **Status:** Done
- **Target:**
  - [x] Upgrade `mesh3d.blood` pure-Blood ke **12 Material PBR**: kusen & daun pintu 3D (terbuka 22° + handle), kusen & mullion jendela, 12 model furnitur 3D proporsional (kasur+bantal, sofa, meja+4 kursi, kabinet dapur, sanitair, mobil), anak tangga 3D nyata (13 anak tangga + railing), serta plint teras, rumput & pagar halaman (`.GLB` 2 lantai hanya 296 KB).

### #021 — Milestone 5.2: WebGL2 Procedural PBR, 2048px Soft Shadows & Physical Sky Dome
- **Status:** Done
- **Target:**
  - [x] Shader Cook-Torrance GGX PBR dengan tekstur prosedural *zero-download* (nat granit 60×60, acian plester, serat kayu, profil genteng, bata ekspos, andesit, rumput).
  - [x] Directional Sun Shadow Map (`2048×2048` RGBA-packed + 9-tap PCF soft shadows auto-cached), Contact/Plinth AO, Physical Sky Dome + Solar Disc, Fresnel reflective glass, dan ACES Filmic Tone Mapping.

### #022 — Milestone 5.3: Pencahayaan Malam Otomatis dari Layer MEP, Kamera Preset & Photo Render HD
- **Status:** Done
- **Target:**
  - [x] Slider waktu `06:00`–`22:00`; titik `LightPoint` dari layer MEP 2D lintas lantai otomatis menyala sebagai lampu *warm-white 3000K* interior saat senja/malam (`>= 18:00`).
  - [x] Preset kamera instan (`Eksterior`, `Bird-Eye`, `Belakang`, `Interior Walk`) + tombol **Foto HD** (`1920×1080` PNG render langsung dari WebGL).

### #023 — Milestone 6.1: Audit Kepatuhan PBG / Tata Ruang Otomatis (`KDB`, `KLB`, `KDH`, `GSB`)
- **Status:** Done
- **Target:**
  - [x] Engine pure-Blood `crates/ortho_lint/pbg.blood` + aturan linter `PBG001`–`PBG004` + overlay garis zona **GSB** di kanvas 2D + kartu status kepatuhan PBG di tab `Audit`.

### #024 — Milestone 6.2: Tampak 4 Sisi Penuh (Depan/Belakang/Kiri/Kanan) + Potongan A–A & B–B
- **Status:** Done
- **Target:**
  - [x] Perluasan `elevation.blood` ke 6 proyeksi (Tampak Depan, Belakang, Samping Kiri, Samping Kanan + Potongan A–A horizontal & Potongan B–B vertikal) + tampilan grid `4 Tampak Penuh (2×2)` & `Potongan A–A + B–B` di mode `TAMPAK` + garis penanda potongan `A–A` & `B–B` di Denah 2D.

### #025 — Milestone 6.3: Paket Tukang PDF 6 Lembar & Proposal Penawaran Klien
- **Status:** Done
- **Target:**
  - [x] Upgrade PDF 1.7 ke **6 Lembar** (*Lembar 6/6: ORTHO PROPOSAL — 4 kartu KPI, Ringkasan PBG KDB/KLB/KDH/GSB, Grafik Kurva-S Vektor, Rekomendasi Termin 30/35/30/5%, Tabel 7 Tahap, & Blok Tanda Tangan Klien/Perancang*) + tombol **`Proposal PDF`** di tab `Jadwal` + uji ekstraksi `pkg/pdf` & verifikasi visual sampel 6 lembar.

### #026 — Milestone 7.1: Multi-Proyek Workspace Manager, Riwayat Revisi & Modul Kustom
- **Status:** Done
- **Target:**
  - [x] Manajer banyak proyek lokal (`localStorage` `ortho_workspace_projects_v1` & `ortho_revisions_v1`) dengan modal Swiss **`Proyek`** (Simpan/Buka/Duplikat/Hapus proyek + Snapshot Revisi `Rev 1 / Rev 2 / Final` + delta RAB + Pulihkan) serta **Simpan Seleksi sebagai Modul Kustom (`ortho_custom_blocks_v1`)** yang dapat ditempel ulang secara atomik di proyek mana pun.

### #027 — Milestone 7.2: Katalog Harga AHSP CSV Impor/Ekspor, MCP v1.0 & Rilis v1.0.0
- **Status:** Done
- **Target:**
  - [x] Impor/ekspor katalog harga satuan material AHSP kustom (`Ekspor Harga` `.csv` / `Impor Harga` `.csv` & `.json`) di tab `RAB`, perluasan **MCP v1.0** (`plan_pbg`, `plan_schedule`, `plan_set_material`, ekspor `schedule_csv` & PDF 6 lembar), update PWA `ortho-v1.0.0`, serta paket rilis portable **Ortho v1.0.0** (`scripts/build-release.ps1`).

---

## Roadmap Fase 8–9 (v1.1 → v1.2 — Arsitektur Tropis, 3D Enscape-Lite & Paket PBG/Kontraktor)

### #028 — Milestone 8.1: Elemen Fasad Tropis, Atap Mono-Pitch & Tangga L/U + Auto-Void
- **Status:** Done
- **Target:**
  - [x] Elemen arsitektur tropis baru (`CanopyCarport`, `StairsL`, `StairsU`, `BalconyRailing`, `RosterWall`) lengkap dengan simbol 2D, mesh 3D proporsional, topi-topi jendela otomatis, item RAB otomatis, & dukungan `ARCH002` + Auto-Void lantai atas.
  - [x] Profil atap baru **`miring` (*Atap Miring Satu Arah / Mono-Pitch Minimalis*)** di Denah Atap (`structure.blood`), Tampak 4 Sisi & Potongan (`elevation.blood`), 3D PBR (`mesh3d.blood`), dan RAB.

### #029 — Milestone 8.2: 3D Enscape-Lite — SSAO, Night Bloom & Lansekap Tropis Prosedural
- **Status:** Done
- **Target:**
  - [x] Post-processing WebGL2 **Screen-Space Ambient Occlusion (SSAO)** + **Warm Night Bloom** untuk lampu MEP malam hari tanpa kehilangan 60 FPS.
  - [x] Lansekap 3D prosedural di `mesh3d.blood` (pohon Ketapang Kencana berkanopi, semak pagar, stepping stone taman, trotoar & jalan aspal depan) — `.GLB` 2 lantai hanya **349 KB**.

### #030 — Milestone 8.3: Click-to-Select Material Langsung di 3D & Rekam Video Tur 360° (`.webm`)
- **Status:** Done
- **Target:**
  - [x] Raycast klik dinding/atap langsung di Viewport 3D untuk mengganti cat/cladding/atap secara real-time bersama bar swatch 3D mengambang (`#v3d-mat-bar`) & sinkron RAB instan.
  - [x] Tombol **`360°`** merekam tur orbit 6.5 detik ke `.webm` (`MediaRecorder` + `captureStream`) siap kirim WhatsApp langsung di browser tanpa server.

### #031 — Milestone 9.1: Garis Potongan Interaktif (`A–A` & `B–B`) yang Bisa Digeser di Denah 2D
- **Status:** Done
- **Target:**
  - [x] Field `section_cut_y_mm` & `section_cut_x_mm` + `EditCmd.SetSectionCuts` di kernel, drag langsung penanda merah `A` & biru `B` di Denah 2D dengan update instan ke mode `TAMPAK`, PDF, & Undo/Redo `Ctrl+Z`.

### #032 — Milestone 9.2: Konverter RAB → Daftar Belanja Toko Bangunan (AHSP SNI) & Pemisahan Material vs Upah
- **Status:** Done
- **Target:**
  - [x] Engine pure-Blood `crates/ortho_rab/shopping.blood`: konversi RAB ke satuan belanja nyata (**sak semen 50kg, m³ pasir/split/batu kali/hebel, batang besi Ø10-Ø12 & Ø8 12m + kg, kawat bendrat, multipleks bekisting, pail cat, dus keramik/granit, papan gypsum, batang baja ringan C75/reng, kabel NYM, pipa PVC**) + rasio Material vs Upah Tukang, tab sub-view `Belanja Material`, ekspor `Belanja CSV`, & MCP `plan_shopping` / `shopping_csv`.

### #033 — Milestone 9.3: Paket Gambar Kerja PBG/IMB 8 Lembar PDF 1.7 & Rilis Ortho v1.2.0
- **Status:** Done
- **Target:**
  - [x] Upgrade PDF 1.7 ke **8 Lembar PBG/IMB** (*1. Denah Kerja, 2. Jadwal Bukaan & RAB, 3. MEP, 4. Tampak Depan & Potongan A–A, 5. Tampak Belakang/Samping Kiri/Samping Kanan & Potongan B–B, 6. Denah Fondasi & Grid As, 7. Rencana Atap & 4 Detail Penulangan Beton Bertulang SNI, 8. Proposal Klien, PBG, Kurva-S Vektor, Termin & Ringkasan Belanja SNI*) + verifikasi `pkg/pdf` & rilis portable **Ortho v1.2.0**.

---

## Roadmap Fase 10–11 (v1.3 → v2.0 — 3D Arsitektur Fotorealistis Nyata, Analisis Iklim Tropis & Ekosistem v2.0)

### #034 — Milestone 10.0: Overhaul Total Visual & Geometri 3D Arsitektur (Watertight + Non-Mainan)
- **Status:** Done
- **Target:**
  - [x] **Perbaikan Geometri Eksterior Anti-Bolong (`crates/ortho_export/mesh3d.blood`):**
    - Ekstensi ujung dinding `+ht` agar semua sudut 90°/T **kedap sempurna (zero corner gaps)**.
    - **Plat Dak/Plafon Penuh di Setiap Lantai** menutup 100% tapak lantai di bawahnya (termasuk teras/balkon *setback* Lantai 2 otomatis mendapat dak beton waterproof + parapet + railing kaca tempered — **nol lubang terbuka ke ruang dalam!**).
    - **Kolom Tertanam Rapi** (tidak lagi menonjol belang hitam di dinding plester; hanya kolom bebas/teras yang tampil sebagai pilar arsitektur).
    - **Detail Bukaan & Fasad Arsitektur:** Kusen aluminium ramping recessed, kaca gelap reflektif dengan mullion presisi, *window sill* miring, *topi-topi* eksterior rapi, pintu panel kayu jati + handle panjang modern + kanopi pintu, plafon tritisan kayu miring (*sloped soffit*) di bawah overstek, nok/bubungan atap 3D solid, serta pagar taman + pilar gerbang kayu-beton modern.
    - **Geometri Organik Halus (Anti-Minecraft):** Pohon tropis dengan batang silinder halus & tajuk mahkota polihedral berlapis (*smooth normals*), mobil SUV/sedan kontur aerodinamis dengan roda silinder bulat, dan jalan lingkungan bermarka prosedural + trotoar yang menyatu mulus ke cakrawala.
  - [x] **Overhaul Engine Rendering 3D (`web/viewer3d.ts`):**
    - Kamera **Architectural Eye-Level Lens (`FOV 34°`)** profesional (bukan sudut mainan *dollhouse*), preset kamera arsitektur baru (`Fasad Hero`, `Sudut 3/4`, `Bird-Eye`, `Belakang`, `Interior Walk`).
    - **Procedural Normal/Bump Mapping Multi-Oktaf** nyata (plester, bata ekspos beralur, serat kayu jati, nat granit 60×60, genteng bergelombang, paving block carport, batu andesit, aspal bertekstur + marka jalan).
    - **Kaca Arsitektur Fotorealistis** (refleksi langit + awan + glint matahari + kedalaman interior) & pencahayaan matahari tropis + *bounce light* + cakrawala berkabut halus.

### #035 — Milestone 10.1: Simulasi Pencahayaan Alami & Ventilasi Silang Tropis (`IKLIM`)
- **Status:** Done
- **Target:**
  - [x] Engine pure-Blood `crates/ortho_lint/climate.blood` (WFR pencahayaan alami SNI ≥ 10%, jalur ventilasi silang antar-bukaan, paparan panas Barat, skor kenyamanan tropis 0–100) + overlay `IKLIM` heatmap & panah aliran angin 2D + kartu `Audit` + MCP `plan_climate`.

### #036 — Milestone 10.2: Pin Komentar Review Klien di Share Link (`#share=...`) Tanpa Server
- **Status:** Done
- **Target:**
  - [x] Mode review klien pada URL terkompresi (`#share=gz:...` v2): tempel pin catatan bernomor di kanvas 2D, tandai selesai/terbuka, & salin link balasan tanpa backend/login.

### #037 — Milestone 10.3: Preset Arsitektur Indonesia Lengkap (`ruko2lt`, `hook8x14`, `villa`) & Sinkron PDF
- **Status:** Done
- **Target:**
  - [x] 3 preset siap pakai baru (`ruko2lt`, `hook8x14`, `villa`, 0-ERR lint + PBG pass pada `hook8x14` & `villa`) + ringkasan skor iklim tropis (WFR & Ventilasi Silang) di Proposal PDF Lembar 8/8.

### #038 — Milestone 11.1: Native Disk Save (`Ctrl+S` File System Access) & Windows Desktop Launcher
- **Status:** Done
- **Target:**
  - [x] Buka/simpan langsung ke file lokal `.ortho.json` via File System Access API (`Ctrl+S` menimpa file proyek langsung, `Ctrl+Shift+S` Save As, dengan fallback otomatis) + launcher desktop native Windows (`Ortho.bat` + `scripts/Ortho-Desktop.ps1` mode jendela `--app` mandiri).

### #039 — Milestone 11.2: Smart Copilot Command Drawer (Bahasa Alami → Diff & Delta RAB)
- **Status:** Done
- **Target:**
  - [x] Panel perintah bahasa alami (`web/copilot.ts`, tombol `AI COPILOT` / `Ctrl+K`) di Web Studio yang merangkai perintah `EditCmd` deterministik pada sandbox `PlanDoc` lengkap dengan preview rencana aksi, skor Iklim/PBG, & selisih RAB (`+Rp`/`-Rp`) sebelum diterapkan dalam 1 langkah Undo.

### #040 — Milestone 11.3: Verifikasi Menyeluruh & Rilis Ortho v2.0.0
- **Status:** Done
- **Target:**
  - [x] Uji menyeluruh semua 8 preset, 42 `blood test`, 12 tool MCP v2.0, 8-lembar PDF PBG + Iklim Tropis, 3D ArchViz Fotorealistis Watertight, Smart Copilot, Client Review Pins, Native `Ctrl+S` + Desktop App Launcher (`Ortho.bat`), PWA `ortho-v2.0.0`, dan paket rilis portable **Ortho v2.0.0**.

---

## Roadmap Fase 12–15 (v2.1 → v3.0 — 3D Studio Pro, Swiss Antislop UI, Struktur SNI, XLSX & Open-BIM IFC)

### #041 — Milestone 12.1: 3D Interior Pro, Lubang Void Tangga Nyata, Kolam Renang & Furnitur Lengkap
- **Status:** Done
- **Target:**
  - [x] Objek baru di kernel, simbol 2D, RAB, & 3D: `SwimmingPool` (kolam renang + material `Water` #14), `SlidingGate`, `Wardrobe`, `TvConsole`, `WorkDesk`.
  - [x] Lubang *void* tangga nyata di plat dak antar-lantai 3D (`push_slab_with_cutout`) agar tangga menghubungkan Lantai 1 ke Lantai 2 secara terbuka di mode `Walk`.
  - [x] Detail interior 3D: lampu downlight LED (`Lamp` #15) dari titik MEP `LightPoint`, kabinet dapur atas, dan kolam renang tropis pada preset `villa`.

### #042 — Milestone 12.2: 3D Studio Pro — Shader Air Reflektif, Live Section Box & Tema Lingkungan
- **Status:** Done
- **Target:**
  - [x] Shader air WebGL reflektif & beriak animasi ringan (`mid == 14`) + *emissive* lampu plafon LED (`mid == 15`).
  - [x] Live 3D Section Box (slider potong X & Tinggi Z) + pilihan warna kusen (`Charcoal`, `Putih`, `Kayu Jati`, `Bronze`) + preset latar 3D (`Taman Tropis`, `Studio Putih`).

### #043 — Milestone 12.3: Overhaul UI Swiss International Design & Antislop (Grids, Type Scale 1.25, Whitespace & Reduction)
- **Status:** Done
- **Target:**
  - [x] Sistem tipografi & spasi Swiss ketat (`4/8/16/24/32/48/64px`, skala tipe `1.25`, kontras WCAG AA/AAA terverifikasi `contrast-check.py` pada tema Terang & Gelap).
  - [x] Reduksi kekacauan topbar & toolbar: menu popover **`File ▾`**, **`Ekspor ▾`** (PDF A3/PNG/SVG/DXF/CSV/Skala) & popover **`Layer ▾`** menggantikan 11 tombol sempit, ruang bernapas lega di inspektor, nol em dash (`R-02`), aksesibilitas keyboard penuh (`R-32`, `R-39`).

### #044 — Milestone 13.1: Linter Struktur SNI (`STR001`–`STR004`) & Elevasi Split-Level Nyata
- **Status:** Done
- **Target:**
  - [x] Engine `crates/ortho_lint/structure_lint.blood` mendeteksi *floating column* lintas lantai, bentang dinding > 4.5 m tanpa kolom, sudut tanpa kolom, & rekomendasi dimensi balok SNI (`L/12`) + panel `Audit` + tool MCP `plan_structure`.
  - [x] Elevasi per ruang (`elevation_mm` di `RoomMeta` / `RoomFace` + `SetRoomElevation`) terproyeksi nyata ke 2D, 3D (`mesh3d.blood`), & Potongan A–A/B–B (`elevation.blood`).

### #045 — Milestone 13.2: Polar Tracking (30°/45°/60°) & Preset Kualitas Material 1-Klik
- **Status:** Done
- **Target:**
  - [x] Toggle `F10 POLAR` untuk sudut 15°/30°/45°/60°/90° lengkap dengan garis pandu polar di kanvas 2D + paket kualitas 1-klik (*Ekonomis / Standar / Premium*) di tab `RAB` & Smart Copilot sinkron 2D, 3D, & RAB.

### #046 — Milestone 14.1: Ekspor Excel `.XLSX` Multi-Sheet Berumus Hidup (Pure-Blood) & Custom Studio Logo PDF
- **Status:** Done
- **Target:**
  - [x] Generator `.xlsx` murni (`crates/ortho_export/xlsx_writer.blood`, ZIP IEEE CRC-32 + OpenXML di Blood) dengan 4 sheet (`RAB Rekap`, `Belanja SNI`, `Kurva-S`, `Jadwal Bukaan`) dan rumus hidup `=ROUND(D*F,0)` / `=SUM(...)` + stempel logo studio kustom (`studio_badge` / `SetStudioBadge`) pada Kop PDF Lembar 1 & Proposal Lembar 8.

### #047 — Milestone 15.1: Ekspor Open-BIM `.IFC` (IFC4) & Impor DXF `LWPOLYLINE`/`ARC`
- **Status:** Done
- **Target:**
  - [x] Generator `crates/ortho_export/ifc_writer.blood` (ISO-10303-21 IFC4 STEP multi-lantai: `IFCPROJECT`, `IFCSITE`, `IFCBUILDING`, `IFCBUILDINGSTOREY`, `IFCWALLSTANDARDCASE`, `IFCDOOR`, `IFCWINDOW`, `IFCCOLUMN`, `IFCSLAB`, `IFCSPACE`, & `Pset_OrthoRoom` untuk Revit/ArchiCAD/FreeCAD/BlenderBIM) + upgrade parser DXF mendukung `LWPOLYLINE` & `ARC`.

### #048 — Milestone 15.2: Audit Antislop Delivery Gate Penuh, Uji Lintas Tema & Rilis Ortho v3.0.0
- **Status:** Done
- **Target:**
  - [x] Audit lengkap 4 blok *Antislop Delivery Gate* + `contrast-check.py` (16/16 pasangan Terang & Gelap lulus WCAG AA/AAA minimal `5.50:1`, `0` em-dash), uji klik semua kontrol pada tema Terang/Gelap & breakpoint `1440x900` / `1280x800` / `1024x768` (`0` console/WebGL errors), **47/47 `blood test`**, serta paket rilis portable **Ortho v3.0.0** (`release/ortho-v3.0.0-windows-x64.zip`).

---

## Roadmap Fase 16+ (v3.1 — Perpustakaan Aset 3D Skala 1:1 Dunia Nyata & Multi-GLB Instancing)

### #049 — Milestone 16.0: Perpustakaan 18 Aset 3D Skala 1:1 (Blender GLB), Multi-GLB Instancing & Drag-Drop 2D/3D
- **Status:** Done
- **Target:**
  - [x] Produksi dan validasi visual 18 aset 3D skala `1:1` dunia nyata via **Blender 4.5.17 LTS** (`web/assets/models/*.glb`, total `797 KB`, murni glTF 2.0 tanpa Draco): `bed_king`, `bed_queen`, `bed_single`, `sofa_3seat`, `dining_table_4`, `wardrobe`, `tv_console`, `work_desk`, `kitchen_stove`, `kitchen_sink`, `fridge_double`, `toilet_seated`, `washbasin`, `shower_tray`, `carport_car` (lofted SUV), `ac_split`, `pendant_lamp`, `indoor_plant` + manifest `web/assets/catalog.json`.
  - [x] Engine **Multi-GLB Instancing WebGL2** (`viewer3d.ts` + `export_glb_shell` di `mesh3d.blood`): bangunan parametrik (dinding, plat, atap, tangga, kolam, bukaan 9-slice) tetap dinamis mengikuti ukuran real-time, sementara seluruh furnitur & aset interior dirender dari `.GLB` 1:1 dengan casting bayangan `2048px` PCF & pencahayaan PBR penuh.
  - [x] Tab Katalog Visual **`Aset`** dengan filter kategori, **Drag & Drop langsung ke kanvas 2D & viewport 3D**, **Auto-Align ke Dinding/Lantai/Plafon**, serta **Impor Aset `.GLB` Kustom (1:1)**.

### #050 — Milestone 16.1: Auto-Trim Segmen T/X, Penggaris Kanvas, Tukar Bukaan & Klik-Edit Aset 3D
- **Status:** Done
- **Target:**
  - [x] Perintah kernel `EditCmd.TrimWallAt` memotong segmen dinding tepat di perpotongan T/X (hanya membuang bagian yang diklik).
  - [x] Penggaris tepi kanvas 2D (`m`/`cm`) + indikator posisi kursor presisi dan pengubah jenis bukaan langsung di `#opening-editor` (Pintu Tunggal / Ganda / Sliding / Archway / Jendela / Bovenlight).
  - [x] Raycast klik-edit aset 1:1 langsung di Viewport 3D (Putar 90°, Geser 25cm arah mata angin, Duplikat, atau Hapus langsung di 3D).

### #051 — Milestone 16.2: Kalkulator Tangga SNI (`ARCH009`) & Site Plan Kontur (Cut & Fill)
- **Status:** Done
- **Target:**
  - [x] Kalkulator tangga SNI otomatis (jumlah anak tangga, *optrade*, *antrade*, & sudut kemiringan pada `#fixture-editor`) + peringatan linter `ARCH009` bila tangga terlalu curam.
  - [x] Site Plan & Kontur Lahan (`road_side`: Depan / Hook 2 Jalan / Tusuk Sate, saluran drainase keliling, dan kemiringan kontur `slope_front_back_mm` dengan volume Cut & Fill otomatis masuk RAB).

### #052 — Milestone 17.1: Kamera Interior Otomatis per Ruang & Mode Architectural Clay Model
- **Status:** Done
- **Target:**
  - [x] Preset kamera 3D interior otomatis per ruangan dari poligon ruang (1-klik lompat ke *Ruang Tamu*, *Kamar Utama*, *Dapur*, *Kolam*) via `focusRoomInterior`.
  - [x] Mode presentasi **Architectural Clay / Maket Putih** (`uClayMode`) di shader PBR 3D + lampu aksen eksterior taman malam hari.

### #053 — Milestone 17.2: Komparasi 3D Split-Screen (Opsi A vs B) & Ekspor Panorama `360°`
- **Status:** Done
- **Target:**
  - [x] Slider split-screen langsung di Viewport 3D (`Simpan A` + `Split A/B`, `#v3d-split-overlay`) untuk membandingkan Snapshot 3D Opsi A vs desain live B secara real-time.
  - [x] Ekspor gambar panorama `360°` equirectangular (`capturePanorama360Png`, 6-face cubemap projection ke `1600x800` PNG via pop-up konfirmasi unduhan) untuk pratinjau VR klien.

### #054 — Milestone 18.1: Auto-Routing MEP & Kalkulator Daya PLN / Grup MCB
- **Status:** Done
- **Target:**
  - [x] Perintah pure-Blood `EditCmd.AutoRouteMep` menghubungkan otomatis `MCB -> Saklar -> Lampu` serta `Kran/Sanitair -> Floor Drain -> Septictank`.
  - [x] Engine kalkulator daya listrik `VA` & rekomendasi daya PLN (`900 / 1300 / 2200 / 3500 / 5500 VA`) + tabel grup MCB di tab `Audit` & MCP `plan_mep_summary`.

### #055 — Milestone 18.2: Bar Bending Schedule (BBS SNI 2847) & PDF 10 Lembar PBG/IMB
- **Status:** Done
- **Target:**
  - [x] Engine pure-Blood `crates/ortho_rab/bbs.blood` menghitung **Daftar Potong Besi 12m (BBS)** per elemen struktur (Footplat, Sloof, Kolom, Balok Induk, Dak) sebagai **Sheet ke-5** pada ekspor Excel `.XLSX` dan kartu ringkas pada tab `Belanja Material`.
  - [x] Upgrade paket gambar kerja PDF 1.7 ke **10 Lembar PBG/IMB** (Lembar 9: Site Plan, Jalan, GSB & Drainase; Lembar 10: Detail Pintu/Jendela Skala 1:20 & Bar Bending Schedule).

### #056 — Milestone 19.1: Smart Copilot v2 (*Auto-Fix* 1-Klik untuk ARCH / STR / PBG / IKLIM)
- **Status:** Done
- **Target:**
  - [x] Tombol *"Auto-Fix Semua Temuan (1-Klik)"* di Smart Copilot & tab `Audit` (`simulateCopilotAutoFix` di `web/copilot.ts`) yang otomatis memperbaiki *floating column* (`STR001`), kolom bentang > 4.5m (`STR002/003`), pintu menabrak furnitur (`ARCH001`), lampu/stop kontak/floor drain hilang (`ARCH007/008`), tangga curam (`ARCH009`), ruang gelap WFR < 10%, serta auto-routing MEP dengan pratinjau Diff & Delta RAB dalam 1 Undo.

### #057 — Milestone 19.2: Impor `.IFC` (Round-Trip Open-BIM) & Pelacak Realisasi Proyek (Rencana vs Aktual)
- **Status:** Done
- **Target:**
  - [x] Parser pure-Blood `crates/ortho_geom/ifc_import.blood` membaca file `.ifc` (IFC4 `IFCWALLSTANDARDCASE`, `IFCWALL`, `IFCCOLUMN`, `IFCSPACE`) kembali ke `PlanDoc` untuk audit & RAB instan (CLI `ortho import-ifc`, Wasm `ortho_wasm_import_ifc`, tombol Web `Buka .ifc`, & uji round-trip penuh).
  - [x] Sub-tab pelacak realisasi progres mingguan Kurva-S & pengeluaran aktual vs anggaran RAB (`Realisasi Lapangan` di tab `Jadwal` dengan deteksi *overbudget* otomatis tersimpan per proyek).

### #058 — Milestone 19.3: Audit Antislop Delivery Gate Penuh & Rilis Ortho v4.0.0
- **Status:** Done
- **Target:**
  - [x] Verifikasi menyeluruh 51/51 `blood test`, validasi 5-sheet `.XLSX` berumus (Python `zipfile` + XML), audit penuh 4 blok Antislop Delivery Gate (Light & Dark, WCAG AA/AAA, 0 em-dash, 0 console/WebGL error), pembaruan `README.md` / `MCP.md`, dan paket rilis portable **Ortho v4.0.0** (`release/ortho-v4.0.0-windows-x64.zip`).

---

## Roadmap Fase 20 (v4.1 — Interior Studio Pro, Collision Box Area Merah/Hijau & 30 Aset 1:1)

### #059 — Milestone 20.1: Area Box Kolisi Interior (Merah/Hijau Anti-Menyatu) & Direct 3D Mouse Drag
- **Status:** Done
- **Target:**
  - [x] Engine SAT OBB (`checkInteriorPlacement` di `web/assets_catalog.ts`) untuk area box 1:1 setiap benda interior agar mesh/perabotan tidak saling menyatu (layer-aware: lantai/dinding/plafon; penggantian material lantai tetap bebas 100% tanpa bergantung area merah/hijau).
  - [x] Visualisasi real-time **Area Merah (Terisi)** pada seluruh objek eksisting dan **Area Hijau (Kosong) / Merah (Tabrakan)** pada objek yang ditarik di kanvas 2D maupun Viewport 3D (`Pass C` overlay shader + ghost GLB mesh di `web/viewer3d.ts`).
  - [x] **Direct 3D Mouse Drag & Rotate Gizmo** (`+15°`, `+45°`, `+90°`): seret langsung furnitur 1:1 di lantai 3D dengan mouse bersama proteksi anti-menyatu dan auto-snap dinding.

### #060 — Milestone 20.2: Ekspansi Perpustakaan Aset 1:1 Batch 2 (+12 Model Blender GLB -> 30 Aset Total)
- **Status:** Done
- **Target:**
  - [x] Produksi dan validasi visual round-trip 12 aset 1:1 baru via Blender 4.5.17 LTS (`kitchen_island`, `coffee_table_rug`, `bookshelf_credenza`, `laundry_washer`, `vanity_mirror`, `bathtub_freestanding`, `water_heater`, `outdoor_lounge`, `pergola_wood`, `scooter_motorbike`, `palm_pot`, `floor_lamp`, tanpa Draco; total seluruh 30 aset hanya `1.12 MB`) + pembaruan `web/assets/catalog.json` & SVG plan glyphs di `web/assets_catalog.ts`.

### #061 — Milestone 20.3: Reflected Ceiling Plan (RCP / Drop Ceiling + LED Cove) & Upgrade Shader PBR
- **Status:** Done
- **Target:**
  - [x] Mode desain plafon (`drop_cove`, `wood`, `flat`) dengan layer 2D **Plafon (RCP)**, geometri 3D *Drop Ceiling* + *LED Cove Strip* 3000K + *per-room 3D floor veneer* bebas kolisi di `crates/ortho_export/mesh3d.blood`, serta peningkatan shader 3D PBR (refleksi lantai granit/parket, specular interior 3000K, & *floor contact AO* pada aset 1:1).

### #062 — Milestone 20.4: Verifikasi Browser Penuh & Rilis Ortho v4.1.0
- **Status:** Done
- **Target:**
  - [x] Uji browser menyeluruh (Area Merah/Hijau 2D & 3D, ganti lantai bebas, 3D drag, 30 aset GLB, RCP & PBR, Light/Dark, 0 console/WebGL errors, 0 em-dash), 51/51 `blood test`, dan paket rilis **Ortho v4.1.0** (`release/ortho-v4.1.0-windows-x64.zip`).

---

## Roadmap Fase 21 (v4.2 — Interior Studio Pro, PDF 12 Lembar & 3D Zero-Lag)

### #063 — Milestone 21.1: Klik Lantai Langsung di 3D, Putar Sambil Drag (`R`/`Shift+R`), Alignment Guide & Zona Ayun Pintu
- **Status:** Done
- **Target:**
  - [x] Raycast klik lantai ruang langsung di Viewport 3D (`picked3DTarget.kind === "room"`) untuk mengganti material lantai bebas 100% tanpa bergantung Area Merah/Hijau, sinkron instan ke 3D, 2D, dan RAB.
  - [x] Putar furnitur sambil menyeret (`R` +90° / `Shift+R` +15°) pada drag 3D, drag 2D, dan drag katalog aset, disertai *magnetic alignment guide* antar-furnitur (`snapAlignWithFurniture`) dan pratinjau **Zona Ayun Pintu** (`computeDoorSwingZones`) guna mencegah `ARCH001`.

### #064 — Milestone 21.2: Upgrade Paket Gambar Kerja PBG/IMB PDF ke 12 Lembar (RCP Plafon + Pola Lantai & Inventaris Interior)
- **Status:** Done
- **Target:**
  - [x] Lembar 11/12: **Denah Plafon (Reflected Ceiling Plan)** dengan garis *drop ceiling* 38cm, jalur *LED Cove* 3000K, elevasi plafon, dan titik *downlight* (`build_sheet11_rcp_stream`).
  - [x] Lembar 12/12: **Denah Pola & Finishing Lantai + Daftar Inventaris Aset Interior 1:1** per ruangan lintas lantai (`build_sheet12_floor_interior_stream`), lulus uji ekstraksi `pkg/pdf` 12 halaman.

### #065 — Milestone 21.3: Estimasi RAB Paket Interior (BOQ Furnitur) & Material Finishing Baru (Vinyl SPC, Terrazzo, Travertine, Fluted)
- **Status:** Done
- **Target:**
  - [x] Toggle RAB **"Bangunan Saja" vs "+ Paket Interior 1:1"** (`computeInteriorBoq` di `web/assets_catalog.ts` & `#tab-rab`) lengkap dengan tabel BOQ furnitur lintas lantai dan harga satuan editable inline (`ortho_interior_prices_v1`).
  - [x] Material finishing tambahan (*Vinyl SPC 5mm*, *Terrazzo Cor*, *Marmer Travertine 60x60*, dan *Wall Panel Fluted*) sinkron 2D, 3D PBR (`mesh3d.blood`), RAB (`catalog.blood` / `rab.blood`), dan MCP `plan_set_material`.

### #066 — Milestone 21.4: 3D Shell Cache Zero-Lag, Linter Kernel `INT001` & Rilis Ortho v4.2.0
- **Status:** Done
- **Target:**
  - [x] Pemisahan revisi struktur (`computeShellFingerprint`) vs furnitur 1:1 agar geser/putar/pasang furnitur di 3D tidak mengekspor ulang mesh rumah (0ms lag, kamera tetap terkunci).
  - [x] Linter kernel `INT001` (2D SAT OBB pure-Blood di `crates/ortho_lint/lint.blood`) + Smart Copilot Auto-Fix pemisah tabrakan furnitur (`web/copilot.ts`), 52/52 `blood test`, verifikasi browser menyeluruh (`0` error, `0` em-dash, `0` overflow), dan paket rilis **Ortho v4.2.0** (`release/ortho-v4.2.0-windows-x64.zip`).

---

## Roadmap Fase 22 (v4.3 - Warna Kustom Persisten, Auto-Furnish 1-Klik, Excel 6-Sheet & Mode Presentasi)

### #067 - Milestone 22.1: Warna Kustom Dinding, Sopie-Sopie & Kusen Tersimpan Permanen di Kernel & GLB
- **Status:** Done
- **Target:**
  - [x] Field persisten `Wall.paint_rgb`, `PlanDoc.gable_style`, `gable_color_hex`, `frame_color`, `ceiling_style` beserta `EditCmd.SetWallPaint` & `EditCmd.SetArchStyle` (tersimpan di `.ortho.json`, Share Link, Undo/Redo, & ekspor `.GLB`).
  - [x] Pemilih **Cat Bebas (`<input type="color">`)** per dinding di 3D (`#v3d-wall-paint`) maupun tab `Info` (`#wall-edit-paint`), dengan rendering PBR stucco warna kustom tanpa batas jumlah warna.

### #068 - Milestone 22.2: Auto-Furnish Ruang 1-Klik (Anti-Tabrakan) & Klik Dimensi 2D untuk Ubah Panjang Dinding
- **Status:** Done
- **Target:**
  - [x] Tombol **`Isi Ruang Otomatis (Auto-Furnish)`** pada editor ruang 2D (`#btn-auto-furnish`) & bar lantai 3D (`#v3d-room-autofurnish`) yang memilih paket furnitur 1:1 sesuai fungsi ruangan (Kamar Tidur, Ruang Keluarga, Dapur, Kamar Mandi, Teras, Ruang Kerja) dan menempatkannya otomatis memakai SAT OBB Area Merah/Hijau + Zona Ayun Pintu dalam 1 langkah Undo atomik.
  - [x] Klik langsung angka panjang dinding (chain `auto_dims` atau badge dinding terpilih) di kanvas 2D untuk membuka popover presisi `#dim-inline-editor` (cm -> `MoveVertex`).

### #069 - Milestone 22.3: Upgrade Excel `.XLSX` ke 6-Sheet Berumus (+ BOQ Interior) & Sinkron Proposal PDF
- **Status:** Done
- **Target:**
  - [x] Sheet ke-6 **`Interior 1:1`** pada `xlsx_writer.blood` dengan rumus hidup `=D5*E5`, `=SUM(...)`, dan ringkasan lintas-paket Bangunan Saja vs Bangunan + Interior 1:1.
  - [x] Ringkasan opsi **Bangunan Saja vs Bangunan + Interior 1:1** (`OPSI PAKET`) disinkronkan pada Proposal PDF Lembar 8 (`pdf_writer.blood`).

### #070 - Milestone 22.4: Mode Presentasi Klien Full-Screen (Tur Kamera Otomatis) & Rilis Ortho v4.3.0
- **Status:** Done
- **Target:**
  - [x] Mode **Presentasi Layar Penuh** di Viewport 3D (`body.present-mode`, `#v3d-present-hud`: kartu info Swiss minimal, lompat ruang cepat, switch Pagi/Sore/Malam, Foto HD, Escape keluar, dan **Tur Kamera Otomatis Smooth Fly-Through** dengan dukungan `prefers-reduced-motion`).
  - [x] Uji menyeluruh (`blood check`, `53/53 blood test`, validasi 6-sheet `.xlsx` & 12-sheet `.pdf`, audit Antislop + WCAG AA) & paket rilis **Ortho v4.3.0** (`release/ortho-v4.3.0-windows-x64.zip`).

---

## Roadmap Fase 23 (v4.4 - Tema Gaya Arsitektur, 40 Aset Blender 1:1, Tampak Dinding Interior & Showcase HTML Offline)

### #071 - Milestone 23.1: Tema Gaya Arsitektur 1-Klik & Upgrade Detail Fasad 3D Realistis
- **Status:** Done
- **Target:**
  - [x] `EditCmd.ApplyArchTheme` murni Blood (`tropis_bali`, `japandi`, `industrial`, `skandinavia`) yang menyelaraskan dinding, aksen fasad, atap, sopie-sopie, kusen, plafon, dan lantai utama lintas lantai dalam 1 langkah Undo (tersedia di Studio 3D, tab Info, CLI, dan MCP).
  - [x] Upgrade detail fasad 3D ringan (`< 600 KB` GLB): plint batu bawah eksterior (skirting/plinth), lis tali-air antar lantai atas, trim panel pintu utama 3D, serta lampu dinding fasad (*wall sconce* up-down 3000K) yang menyala otomatis di Mode Malam.

### #072 - Milestone 23.2: Batch 3 Aset Blender 1:1 (+10 Aset -> 40 Aset) & Cat/Accent Wall 1-Klik per Ruangan
- **Status:** Done
- **Target:**
  - [x] Produksi 10 aset Blender 4.5.17 LTS skala 1:1 baru (`kitchen_l_set`, `sofa_l_shape`, `tv_wall_panel`, `dining_table_6`, `bunk_bed`, `foyer_shoe_bench`, `study_desk_shelf`, `indoor_dry_garden`, `mini_gazebo`, `vertical_garden`) lengkap dengan preview SVG & harga BOQ Excel/RAB sehingga katalog mencapai **40 aset 1:1** (`1.77 MB` total).
  - [x] Aksi **Cat Seluruh Ruangan / Pasang Accent Wall 1-Klik** (Fluted Panel & Kisi Kayu) pada editor ruang 2D (`#room-editor`) & bar lantai 3D (`#v3d-mat-bar`) dalam 1 Undo atomik.

### #073 - Milestone 23.3: Tampak Dinding Interior (4 Sisi per Ruang) & Simulator Budget / KPR Bertahap
- **Status:** Done
- **Target:**
  - [x] Sub-mode **Tampak Interior Ruang (4 Sisi: Utara, Selatan, Timur, Barat)** di mode `Tampak` menampilkan elevasi bukaan, furnitur 1:1 (AC `+2.35m`, TV, kitchen set, lemari, water heater `+1.85m`), titik MEP (saklar `+1.25m`, stop kontak `+0.40m`, kran `+1.10m`), dan garis plafon RCP untuk panduan tukang interior.
  - [x] Sub-tab **`Budget & KPR`** di tab `RAB`: pembanding target anggaran vs RAB aktif, saran penghematan substitusi material berbasis baris RAB SNI nyata, kalkulator anuitas KPR (DP %, tenor, bunga, syarat DSR 3x), dan pemisahan **Skema Rumah Tumbuh 2 Tahap**.

### #074 - Milestone 23.4: Ekspor Client Showcase `.HTML` Mandiri Offline & Rilis Ortho v4.4.0
- **Status:** Done
- **Target:**
  - [x] Ekspor 1 file **Client Showcase `.HTML` Mandiri Offline** (`#btn-export-showcase`, `buildClientShowcaseHtml()`): denah vektor SVG, foto render 3D, daftar ruangan, rincian RAB SNI + BOQ Interior 1:1 dengan toggle interaktif Bangunan Saja vs + Interior dan tombol cetak PDF (lewat `#download-modal`).
  - [x] Verifikasi menyeluruh (`blood check`, `54/54 blood test`, audit 40 aset zero-overlap, validasi 6-sheet `.xlsx`, WCAG AA `contrast-check.py`, Antislop Delivery Gate) & paket rilis **Ortho v4.4.0** (`release/ortho-v4.4.0-windows-x64.zip`).

---

## Roadmap Fase 24 (v4.5 - Custom 3D Object & Architectural Massing Builder)

### #075 - Milestone 24.1: Kernel Blood `CustomSolid` (Bentuk 3D Bebas Parametrik + Material PBR & Warna RGB)
- **Status:** Done
- **Target:**
  - [x] Tambah entitas `CustomSolid` pada `PlanDoc` & `FloorLayer` (`crates/ortho_core/model.blood`, tersimpan lintas lantai di `.ortho.json`, Share Link, & Undo/Redo) mendukung 7 bentuk arsitektur: `Box`, `Cylinder`, `Arch`, `Wedge`, `Slats`, `Skylight`, dan `WallNiche` (ber-LED 3000K).
  - [x] Tambah `EditCmd.PlaceCustomSolid`, `UpdateCustomSolid`, `DeleteCustomSolid`, dan `SetOpeningArchTop` di `ortho_geom` beserta eksportir mesh PBR 3D (`mesh3d.blood`, mendukung 9 material PBR + warna RGB kustom bebas) serta ekspor `.GLB`, `.OBJ`, dan `.IFC` (`IFCBUILDINGELEMENTPROXY`).

### #076 - Milestone 24.2: Custom 3D Builder UI di 2D & 3D (Buat, Geser, Putar, Atur Elevasi Z & Duplikasi)
- **Status:** Done
- **Target:**
  - [x] Panel **Custom 3D Builder** di tab `Aset` (`Buat Custom 3D`) dengan 7 template cepat 1-klik (*Kanopi Beton*, *Kisi Kayu*, *Meja Bar Cor*, *Pilar Bulat*, *Portal Arch*, *Skylight Kaca*, *Relung LED*), parameter `P x L x T` cm, elevasi `Z` cm, rotasi, material PBR / warna RGB bebas, pasang 1-klik atau klik titik 2D, dan daftar objek terpasang.
  - [x] Seleksi, drag pindah langsung, resize, ubah elevasi `Z`, ubah warna/material, putar (`R`), hapus (`Del`), dan duplikasi `CustomSolid` di kanvas 2D (`#custom-solid-editor`) maupun Viewport 3D (`#v3d-mat-bar`).

### #077 - Milestone 24.3: Bukaan Fasad Unik (Jendela/Pintu Arch & Wall Niche) + Simpan Rakitan Custom ke Katalog Lokal
- **Status:** Done
- **Target:**
  - [x] Dukungan gaya bukaan arsitektur unik (lengkungan *Arch Top* pada pintu/jendela/archway di 3D PBR dengan spandrel + kusen melengkung, denah 2D `[ARCH]`, serta Tampak 4 Sisi & Interior) serta relung dinding dekoratif (*Wall Niche* dengan lampu LED hangat).
  - [x] Fitur **Simpan Objek Custom ke Library Pribadi** (`localStorage` `ortho_custom_lib_v1` + impor/ekspor `.json` via `#download-modal`) agar pengguna bisa menggabungkan beberapa `CustomSolid` (mis. kanopi + pilar + kisi-kisi) dan memakainya ulang dalam 1 klik (1 langkah Undo) di proyek rumah lain.

### #078 - Milestone 24.4: Integrasi MCP/RAB Custom Massing, Audit Menyeluruh & Rilis Ortho v4.5.0
- **Status:** Done
- **Target:**
  - [x] Estimasi volume beton/batu/plester (`m3`), kayu/kisi-kisi (`m2`), skylight kaca (`m2`), dan relung LED (`unit`) untuk `CustomSolid` secara opsional di RAB kategori `Custom 3D` (`crates/ortho_rab/rab.blood`, 100% sinkron dengan Kurva-S & Belanja AHSP SNI) + dukungan AI MCP (`plan_apply` `PlaceCustomSolid` / `UpdateCustomSolid` / `DeleteCustomSolid` / `SetOpeningArchTop`, `plan_inspect` `custom_solid_count`).
  - [x] Uji penuh (`blood check --all-errors`, `57/57 blood test`, validasi E2E Wasm 7 bentuk custom + Arch Top + RAB `Custom 3D`, `.GLB` `< 600 KB`, `.XLSX` 6-sheet, `.PDF` 12-sheet, WCAG AA `contrast-check.py`, Antislop Delivery Gate) & paket rilis **Ortho v4.5.0** (`release/ortho-v4.5.0-windows-x64.zip`).

---

## Roadmap Fase 25 (v4.6 - Roof & Courtyard Engine, Exterior Studio 50 Aset, 3D Realism v2 & Panorama 360)

### #079 - Milestone 25.1: Kontrol Atap Presisi (Sudut Kemiringan, Overstek & Atap Bentuk-L / Courtyard)
- **Status:** Done
- **Target:**
  - [x] Parameter atap real-time pada `PlanDoc` & `EditCmd.SetRoofConfig`: `roof_pitch_deg` (`12` sampai `40` derajat), `roof_overhang_mm` (`300` sampai `1500` mm), dan `roof_courtyard_cut` (lubang inner courtyard / taman terbuka untuk rumah bentuk-L/U).
  - [x] Sinkronisasi penuh ke **3D PBR (`mesh3d.blood`)**, **Rencana Atap 2D (`structure.blood`)**, **Tampak 4 Sisi (`elevation.blood`)**, **RAB baja ringan C75/reng/genteng (`rab.blood`)**, serta kontrol UI langsung di Studio 3D (`#v3d-mat-bar`) & tab `Info`.

### #080 - Milestone 25.2: Exterior & Landscape Studio (Batch 4: +10 Aset Blender 1:1 -> 50 Aset & Gaya Pagar/Carport)
- **Status:** Done
- **Target:**
  - [x] Produksi 10 aset eksterior & lansekap baru di Blender 4.5.17 LTS skala `1:1` (`car_suv_modern`, `motorcycle_scooter`, `fish_pond_koi`, `outdoor_patio_set`, `bbq_grill_station`, `pergola_louvre_alu`, `tree_frangipani`, `tree_palm_tropical`, `garden_lamp_bollard`, `fence_wood_slat_panel`, semua `Ymin=0`) lengkap dengan BOQ Excel/RAB & lampu taman malam 3000K sehingga total katalog mencapai **50 aset 1:1**.
  - [x] Pengatur gaya pagar depan (`wood_slats`, `stone`, `roster`, `none`) & material halaman/carport (`stone`, `paving`, `concrete`, `grass`) 1-klik di Studio 3D (`#v3d-studio-pop`) & tab `Info` + persisten di `PlanDoc` (`EditCmd.SetExteriorStyle`).

### #081 - Milestone 25.3: 3D Studio Realism v2, Pengukur Laser 3D & Bookmark Kamera Proyek
- **Status:** Done
- **Target:**
  - [x] Upgrade shader WebGL2 (`web/viewer3d.ts`, tetap 60 FPS offline): Cavity & Contact Ambient Occlusion (AO) sudut dinding/lantai/plafon + animasi riak air & refleksi langit otomatis untuk material air pada aset Blender 1:1 (`fish_pond_koi`) serta refleksi golden-hour pada kaca.
  - [x] Alat **Ukur Laser 3D** (`#btn-3d-measure`, garis laser 3D Vermilion + guide ΔZ biru saat klik 2 titik langsung di ruang 3D) dan **Bookmark Kamera Proyek** (`CameraBookmark`, `SaveCameraBookmark` / `DeleteCameraBookmark`, hingga 6 sudut tersimpan di `.ortho.json` dan tampil di `#v3d-cam-preset` & Mode Presentasi `#present-cam-strip`).

### #082 - Milestone 25.4: Ekspor Panorama 360 Offline, Pembersihan Warning `blood lint` v0.0.26 & Rilis Ortho v4.6.0
- **Status:** Done
- **Target:**
  - [x] Ekspor **Panorama 360 Equirectangular** (`.PNG` via `#download-modal`) dari posisi ruangan mana saja di Viewport 3D + **Viewer Panorama 360 Interaktif** geser/sentuh (mendukung `prefers-reduced-motion` & putar otomatis) tertanam langsung di **Client Showcase `.HTML`** offline beserta daftar bookmark kamera proyek.
  - [x] Pembersihan seluruh warning nyata `blood lint` pada Blood `0.0.26` (`unused_local` di `mesh3d.blood`/`pdf_writer.blood` & `clone_in_loop` di `pdf_writer.blood`/`pbg.blood`/`bbs.blood` + konfigurasi `blood-lint.json` sehingga `blood lint` lulus bersih dengan exit `0`), uji lengkap (`blood check`, `blood lint`, `60/60 blood test`, audit 50 aset zero-overlap, WCAG AA, Antislop Delivery Gate), & paket rilis **Ortho v4.6.0** (`release/ortho-v4.6.0-windows-x64.zip`).

---

## Roadmap Fase 26 (Mode Renovasi & 3D X-Ray Struktur/MEP)

### #083 - Milestone 26.1: Kernel Blood Status Renovasi (`BuildPhase`) & RAB Renovasi Otomatis
- **Status:** Done
- **Target:**
  - [x] Tambah enum `BuildPhase` (`New`, `Existing`, `Demolish`) pada `Wall`, `Opening`, dan `CustomSolid` (`crates/ortho_core/model.blood`) beserta `EditCmd.SetEntityPhase` & `EditCmd.SetRenoView` (dengan default `New` agar 100% kompatibel dengan proyek lama).
  - [x] Integrasi otomatis ke **RAB Renovasi (`crates/ortho_rab/rab.blood`)**: kecualikan elemen `Existing` dari biaya bangun ulang, hitung biaya **Bongkaran Dinding/Bukaan & Buang Puing (`demo_wall`, `demo_opening`, `demo_debris`)** untuk elemen `Demolish`, dan hitung konstruksi penuh hanya untuk elemen `New` (sinkron ke Kurva-S & Belanja AHSP SNI).

### #084 - Milestone 26.2: Visualisasi Mode Renovasi di 2D, 3D (Sebelum vs Sesudah) & PDF
- **Status:** Done
- **Target:**
  - [x] Kode warna standar gambar renovasi pada kanvas 2D (`Existing` abu-abu netral, `Demolish` merah putus-putus, `New` hitam tegas), Lembar 1 PDF, dan editor status fase cepat di tab `Info` (`#wall-editor`, `#opening-editor`, `#custom-solid-editor`) serta floating bar 3D (`#v3d-mat-bar`).
  - [x] Filter **Tampilan Renovasi 3D** (`Hasil Renovasi`, `Kondisi Lama`, `Semua Fase`) di Studio 3D & tab `Info` + tombol 1-klik `Set Eksisting` sehingga pengguna bisa melihat rumah sebelum vs sesudah renovasi secara instan.

### #085 - Milestone 26.3: Engine 3D X-Ray Struktur & Jalur MEP Pure-Blood
- **Status:** Done
- **Target:**
  - [x] Generator mesh 3D X-Ray murni Blood (`export_glb_xray` di `mesh3d.blood` + Wasm `ortho_wasm_export_glb_xray` + `OrthoEngine.exportGlbXray`): merender rangka struktur asli (footplat cakar ayam, fondasi batu kali menerus, sloof, kolom praktis/struktur `KP/K1/K2`, ring balok, kuda-kuda baja ringan `C75`) + jalur pipa air bersih (biru), pipa air kotor + septictank (hijau), dan conduit kabel listrik + titik MCB/saklar/stop kontak/lampu (oranye).

### #086 - Milestone 26.4: Mode Tampilan `X-Ray 3D` di WebGL2 Viewport & Verifikasi Menyeluruh
- **Status:** Done
- **Target:**
  - [x] Tombol **`X-Ray`** 1-klik di toolbar Viewport 3D (`web/viewer3d.ts`, `web/app.ts`) yang mengubah dinding & plat bangunan menjadi kaca transparan teknis (Fresnel blueprint ghost shell) sambil menampilkan rangka struktur & MEP solid dengan filter layer `Struktur`, `Pipa Air`, dan `Listrik`, plus verifikasi penuh (`blood check`, `blood lint`, `63/63 blood test`, E2E Wasm, WCAG AA, Antislop Delivery Gate).

---

## Roadmap Fase 27 (Blueprint Studio 2D & Garis 3D Tanpa Perabotan, Sheet Previewer & Direct 3D Edit)

### #087 - Milestone 27.1: Engine Blueprint Pure-Blood (2D & Proyeksi Garis 3D Tanpa Perabotan)
- **Status:** Done
- **Target:**
  - [x] Engine pure-Blood (`crates/ortho_export/blueprint.blood` + Wasm `ortho_wasm_export_blueprint_svg` / `ortho_wasm_export_blueprint_pdf`): menghasilkan gambar teknik **Blueprint murni tanpa perabotan lepas** (hanya struktur, dinding berarsir 45°, bukaan pintu/jendela + kode `P1/J1`, kolom `KP/K1/K2`, tangga struktural, dak, atap, grid As `A-1`, dimensi presisi, fondasi, & MEP).
  - [x] Generator **Garis-Garis 3D Isometrik / Aksonometrik (*3D Technical Wireframe Blueprint*)** murni dari bangunan (dinding, kusen, kolom, tangga, atap, rangka struktur, tanpa sofa/kasur/meja/tanaman/mobil) dengan ekstraksi rusuk arsitektur tajam (*sharp edge extraction*) & *hidden-line* rapi.
  - [x] Dukungan 2 tema standar cetak Blueprint: **Biru Cyanotype Klasik** (latar `#0A3678`, garis putih presisi `#F4F8FF`, grid As cyan muda `#7DD3FC`) dan **Plotter Hitam-Putih Teknis** (latar putih, garis tinta hitam).
  - [x] Tambahan lembar **Denah Bongkar-Pasang Renovasi** (legenda Eksisting, Bongkar, Baru + rekap volume bongkaran & puing).

### #088 - Milestone 27.2: Mode Tampilan `Blueprint` Interaktif di 2D, Tampak/Potongan & 3D WebGL2 Wireframe
- **Status:** Done
- **Target:**
  - [x] Mode **`Blueprint`** langsung di layar untuk **2D Denah**, **Tampak 4 Sisi & Potongan A-A/B-B**, serta **3D WebGL2 Wireframe Hidden-Line** (`web/viewer3d.ts`, `web/app.ts`):
    - Otomatis menyembunyikan seluruh perabotan lepas, pohon, dan kendaraan agar fokus 100% pada garis arsitektur & struktur.
    - Di **3D WebGL2**: render *hidden-line technical blueprint* (permukaan terisi warna latar biru Cyanotype agar garis di balik dinding tidak tumpang tindih, tepi dinding/bukaan/kolom/atap/tangga digaris putih tajam beresolusi tinggi, bisa di-orbit 360°, dipotong Section Box, dan dipadukan dengan garis putus-putus Struktur/MEP X-Ray).

### #089 - Milestone 27.3: Blueprint Sheet Previewer Interaktif & Ekspor Paket Blueprint (PDF / PNG / SVG)
- **Status:** Done
- **Target:**
  - [x] Modal **Pratinjau Lembar Blueprint (`Blueprint Studio`)** langsung di aplikasi untuk meninjau susunan lembar kerja lengkap dengan kop gambar, skala cetak (`1:50` / `1:100`), stempel studio, dan daftar lembar sebelum diekspor.
  - [x] Pilih tema cetak (**Biru Cyanotype** vs **Hitam-Putih Teknis**) dan pilih lembar spesifik yang ingin diekspor (Denah Tanpa Furnitur, Tampak 4 Sisi, Potongan A-A/B-B, Fondasi & Grid As, Rencana Atap, MEP, Renovasi Bongkar-Pasang, serta **Lembar Isometrik Garis 3D**), lalu unduh ke **PDF / PNG HD / SVG** melalui konfirmasi `#download-modal`.

### #090 - Milestone 27.4: Direct 3D Architectural Editing, Kompas Matahari Tropis & Verifikasi Penuh
- **Status:** Done
- **Target:**
  - [x] Edit arsitektur langsung dari 3D: klik dinding di 3D untuk memasang/mengubah pintu, jendela, atau Arch Top, melihat dimensi panjang dinding, serta mengatur fase renovasi bukaan langsung di viewport 3D.
  - [x] Preset suasana pencahayaan 1-klik (`Pagi Tropis`, `Siang`, `Golden Hour`, `Malam Warm 3000K`), pengatur suhu lampu interior (`2700K`/`4000K`/`6000K`), & **Kompas Arah Hadap Rumah** (`U/T/S/B` + simulasi posisi matahari Juni vs Desember), dilanjutkan verifikasi menyeluruh (`blood check`, `blood lint`, `blood test`, live browser E2E, WCAG AA, Antislop Delivery Gate).

---

## Roadmap Fase 28 (Dual-Viewport Live 2D+3D, Bukaan Arsitektur Pro, Kuas 3D & MCP v5.0)

### #092 - Milestone 28.1: Dual-Viewport Layar Belah `2D + 3D` Live Sync
- **Status:** Done
- **Target:**
  - [x] Mode **`2D+3D`** (shortcut `6`) membelah viewport menjadi kanvas drafting 2D di kiri dan Viewport 3D PBR/Blueprint WebGL2 di kanan secara bersamaan dengan pembatas vertikal geser (`30%` sampai `70%`, tersimpan di `localStorage`).
  - [x] Sinkronisasi *real-time* 2 arah: menggambar/menggeser dinding, pintu, jendela, kolom, atau furnitur di 2D langsung memperbarui 3D di kanan, dan klik-edit material/bukaan di 3D langsung memperbarui 2D di kiri.

### #093 - Milestone 28.2: 4 Bukaan Arsitektur Modern Pro (Kernel Blood + 2D + Tampak + 3D + RAB)
- **Status:** Done
- **Target:**
  - [x] Tambah 4 jenis bukaan modern pada `OpeningKind` (`crates/ortho_core/model.blood`): **`DoorBifold`** (*Pintu Lipat Kaca Taman*), **`DoorPivot`** (*Pintu Pivot Utama + Sidelight Kaca*), **`WindowCorner`** (*Jendela Kaca Sudut*), dan **`LouverVent`** (*Bukaan Jalusi / Kisi Kayu*) lengkap dengan kode otomatis (`PL`, `PP`, `JS`, `JL`).
  - [x] Sinkron penuh ke simbol 2D presisi, proyeksi Tampak/Potongan, geometri 3D PBR (`mesh3d.blood`), Blueprint 2D/3D, Ekspor DXF/SVG/PDF/IFC, perhitungan WFR cahaya alami (`climate.blood`), jadwal bukaan & harga satuan SNI (`rab.blood`), serta UI Web Studio (`#opening-editor`, `DOOR`/`WIN`, & `#v3d-mat-bar`).

### #094 - Milestone 28.3: Kuas Material 3D (*Eyedropper + Paint Brush*) & Batch Render Galeri 4 Sudut
- **Status:** Done
- **Target:**
  - [x] Mode **Kuas Material 3D (`Kuas 3D`)** langsung di Viewport 3D: pilih material dinding/cat RGB/material lantai (atau ambil lewat *Eyedropper*), lalu klik beruntun ke banyak dinding/ruang di 3D untuk mengecat secara instan dalam 1 klik per elemen.
  - [x] Fitur **Galeri Render 4 Sudut (`Galeri 4x`, `#gallery-modal`)**: render otomatis 4 sudut arsitektur (*Fasad Hero*, *Sudut 3/4*, *Bird-Eye*, *Ruang Utama Interior*), pratinjau grid 2x2, unduh lembar kontak 2x2 HD (`1920x1080` PNG) maupun foto satuan via `#download-modal`, serta tanam otomatis ke **Client Showcase `.HTML`**.

### #095 - Milestone 28.4: Upgrade AI-Native MCP v5.0 & CLI Blueprint/X-Ray/Renovasi + Verifikasi Penuh
- **Status:** Done
- **Target:**
  - [x] Perluas CLI `ortho export` & MCP `plan_export` mendukung format **`blueprint_pdf`**, **`blueprint_svg`**, dan **`glb_xray`** (dengan opsi tema `cyanotype`/`mono` & pilihan lembar), plus tool MCP ke-15 **`plan_renovation`** untuk ringkasan fase renovasi & biaya bongkaran/puing.
  - [x] Uji menyeluruh (`blood check --all-errors`, `blood lint`, `blood test`, live browser E2E, WCAG AA, & 4-Block Antislop Delivery Gate) serta pembaruan `README.md` & `MCP.md`.

---

## Roadmap Fase 29 (Workflow CAD Pro, Tangga/Balkon 3D Dinamis, Auto-Furnish Pro & Blueprint Pro)

### #096 - Milestone 29.1: Menu Klik Kanan Kontekstual 2D (`#ctx-menu-2d`) + Multi-Select Align & Distribute
- **Status:** Done
- **Target:**
  - [x] Menu Klik Kanan Kontekstual 2D (`#ctx-menu-2d`) berikon *Ortho Drafting Glyphs* yang menyesuaikan target di bawah kursor: **Dinding** (ubah panjang presisi, pasang pintu/jendela/lipat/pivot tepat di titik klik, offset sejajar, ganti material, fase renovasi, hapus), **Bukaan** (balik ayun, toggle Arch Top, fase renovasi, hapus), **Furnitur / Custom 3D** (putar +90°/+45°, duplikat di Area Hijau, properti, hapus), **Ruangan** (edit ruang, Auto-Furnish 1:1, fokus kamera 3D ke ruang ini, tambah Pin Review), dan **Area Kosong** (Fit View, ulangi alat terakhir, Undo/Redo, Auto-Kolom, toggle Grid/Ortho/Osnap), sementara klik kanan tahan tetap menggeser kamera 2D.
  - [x] Alat **Ratakan (`Align`: Kiri / Tengah-X / Kanan / Atas / Tengah-Y / Bawah)** & **Sebar Merata (`Distribute X / Y`)** saat memilih 2+ furnitur/kolom di `Multi-Select`.

### #097 - Milestone 29.2: Engine Tangga 3D Dinamis (3 Gaya Arsitektur) + Railing Miring & Nomor Anak Tangga 2D/Blueprint
- **Status:** Done
- **Target:**
  - [x] Tambah 3 gaya tangga arsitektur pada model (`stair_style`: `concrete` Beton Minimalis, `floating` Kayu Melayang, `industrial` Baja + Kayu Industrial) di kernel Blood (`model.blood`, `cmd.blood`, `graph_ops.blood`) + `mesh3d.blood` lengkap dengan railing kaca/besi menyusuri kemiringan anak tangga secara otomatis.
  - [x] Simbol tangga 2D & Blueprint (`BP-01`) dilengkapi garis potong diagonal, nomor anak tangga, dan panah arah **`NAIK`** yang jelas.

### #098 - Milestone 29.3: Auto-Furnish Pro 1-Klik Berbasis Tema (50 Aset 1:1 GLB) + Isi Seluruh Rumah
- **Status:** Done
- **Target:**
  - [x] Upgrade `autoFurnishRoom` (`web/assets_catalog.ts`) dengan 4 gaya interior (**Japandi**, **Tropis Modern**, **Industrial**, **Keluarga Lengkap**) memanfaatkan 50 aset 1:1 GLB (termasuk `sofa_l_shape`, `tv_wall_panel`, `kitchen_l_set`, `kitchen_island`, `bunk_bed`, `study_desk_shelf`, `bathtub_freestanding`, `foyer_shoe_bench`, `fish_pond_koi`, `pergola_louvre_alu`, `tree_frangipani`) dengan proteksi Area Hijau & bebas jalur ayun pintu.
  - [x] Tambah tombol **Isi Seluruh Rumah (1-Klik)** di tab `Aset` / `Info` beserta pemilih gaya interior.

### #099 - Milestone 29.4: Penyempurnaan Lanjutan Blueprint 2D & 3D (Selesaikan Backlog `#091`) + Verifikasi Penuh
- **Status:** Done
- **Target:**
  - [x] **Overlay Label Dimensi, Elevasi (`-0.82`, `±0.00`, `+3.00`/`+3.20`), & Gelembung Grid As (`A-B-C` / `1-2-3`) terproyeksi tajam** di atas Viewport 3D Blueprint WebGL2 (`#cad-canvas-3d-hud` + `viewer3d.onPostRender` + tag 4 lapis saat *Exploded Axonometric*).
  - [x] **Pemilih Cetak Multi-Lantai** di `Blueprint Studio` (`#bp-floors-select`: `Semua Lantai (BP-01A..)` vs `Lantai Aktif` vs pratinjau per lantai) + rantai dimensi luar 3-lapis presisi pada `BP-01` (Tier 1 bukaan & pilar dinding -> Tier 2 bay struktur -> Tier 3 total terluar dengan *stagger* anti-tabrakan) + perbaikan argumen `exportBlueprintPdf`.
  - [x] Verifikasi penuh (`blood check --all-errors`, `blood lint`, `68/68 blood test`, live browser E2E, WCAG AA, & 4-Block Antislop Delivery Gate) + pembaruan `README.md`.

---

## Roadmap Fase 30 (3D Walk 60 FPS Optimization, Geometri Lanjutan, Walkthrough Pro & DED 100%)

### #100 - Milestone 30.1: Optimasi Performa 3D Walk View & Interior 60 FPS (`web/viewer3d.ts`)
- **Status:** Done
- **Area:** `web/viewer3d.ts`, `web/app.ts`
- **Target:**
  - [x] **Frame Coalescing (`requestAnimationFrame`):** Ganti panggilan sinkron `this.render()` pada `mousemove` / `wheel` menjadi `scheduleRender()` berbasis `rAF` agar pergerakan mouse/touchpad tidak menumpuk antrean GPU.
  - [x] **Frustum Culling & Front-to-Back Asset Sorting:** Hitung *bounding sphere* tiap aset 1:1 GLB; lewati aset di belakang/luar frustum kamera (0 draw call) dan urutkan sisanya dari depan ke belakang agar hardware Early-Z GPU membuang overdraw interior.
  - [x] **Pre-Cache Uniform/Attrib Locations & Zero Per-Frame Allocation:** Cache seluruh `gl.getUniformLocation` / `gl.getAttribLocation` sekali saat inisialisasi WebGL dan pakai ulang 1 buffer `Float32Array` untuk transform matriks aset (menghilangkan GC micro-stutter).
  - [x] **Adaptive Dynamic Resolution Scaling + Fast Motion Pass:** Saat bergerak (`WASD` / drag putar kamera di `Walk` atau orbit cepat), turunkan resolusi render adaptif ke `0.76x` + shadow PCF 1-tap & tunda 32-tap post-process SSAO/Bloom sementara, lalu pulihkan ke resolusi penuh tajam (`1.0x` + SSAO/Bloom penuh) dalam `130ms` saat kamera berhenti.
  - [x] **Pemilih Profil Grafis 3D (`Tinggi` / `Seimbang 60 FPS` / `Cepat`)** di menu `Studio 3D` + culling cerdas objek lingkungan luar (`isEnvContext`) saat kamera berada di dalam bangunan tertutup.

### #101 - Milestone 30.2: Kavling Poligon Tak Beraturan & Kontur Tanah Miring (*Site & Terrain Engine*)
- **Status:** Done
- **Target:**
  - [x] Dukungan batas lahan poligon bebas (trapesium, ngantong, sudut *hook* miring, plus *drag* langsung sudut `K1..Kn` di kanvas 2D) di `ortho_core` + pagar keliling poligon 3D di `mesh3d.blood` + kalkulasi luas lahan, KDB, KLB, KDH, dan GSB akurat untuk poligon non-persegi.
  - [x] Parameter kemiringan kontur tanah (`slope_front_back_mm`) tersinkron ke permukaan tanah miring & dinding penahan (*retaining wall / talud*) di 3D PBR (`mesh3d.blood`), poligon kontur tanah miring di Tampak Samping & Potongan B-B (`elevation.blood`), serta volume galian/urugan (*Cut & Fill*) + item **Dinding Penahan Tanah / Talud Batu Kali** di RAB (`rab.blood`).

### #102 - Milestone 30.3: Dinding Lengkung & Sudut Fillet Radius (*Curved Wall CAD Engine*)
- **Status:** Done
- **Target:**
  - [x] Tambah dukungan kelengkungan (`arc_bulge_mm`) pada `Wall` di kernel Blood (`ortho_core`, `ortho_geom`: `SetWallArc`, `FilletWallsRadius`, `wall_arc_length_mm`, `wall_arc_samples`) beserta kontrol lengkung dinding di `#wall-editor`, `#ctx-menu-2d`, dan preset `Radius Fillet (Siku 0 / R60 / R100)` pada alat `FILL` di 2D.
  - [x] Sinkron penuh ke perhitungan panjang busur eksak & volume bata/plester RAB (`wall_length_mm`), poligon 10-segmen mitered (`build_wall_polygons`) untuk 2D, Blueprint, DXF, SVG & PDF, serta ekstrusi lengkung 12-segmen *watertight* di 3D WebGL2 (`mesh3d.blood`).

### #103 - Milestone 30.4: 3D Walkthrough Pro (Mini-Map Radar, Pintu/Jendela Interaktif & Rekam Video Tur Interior)
- **Status:** Done
- **Target:**
  - [x] **Mini-Map Radar 2D (`#walk-minimap-wrap`):** Tampil otomatis di sudut kanan-bawah saat mode `Walk`, menampilkan denah lantai aktif, titik posisi kamera + kerucut pandang 56° *real-time*, status pintu buka/tutup, tombol `Buka/Tutup Pintu`, dan klik ruang untuk teleportasi kamera instan.
  - [x] **Animasi Buka-Tutup Pintu 3D 60 FPS (`InteractiveDoor3D`):** Klik pintu langsung di 3D atau berjalan mendekat (`< 2.25m`) di mode `Walk` untuk membuka daun pintu kayu/kaca geser secara mulus tanpa membangun ulang mesh Wasm.
  - [x] **Perekam Video Tur Sinematik Multi-Ruang (`Video Tur`, `.webm`):** Meluncur mulus menyusuri fasad & ruangan interior (`recordFlyTourVideo`) dengan pintu otomatis terbuka dan konfirmasi unduh via `#download-modal`.

### #104 - Milestone 30.5: Penuntasan Penuh Backlog Blueprint DED `#091` + Verifikasi Penuh
- **Status:** Done
- **Target:**
  - [x] **True Vector Hidden-Line Clipping di `BP-02` SVG/PDF** (`pt_in_iso_poly` + pemisahan segmen depan tegas solid vs garis belakang tersembunyi putus-putus halus secara eksak).
  - [x] **Arsiran Material Potongan Standar SNI pada `BP-03` (Potongan A-A / B-B):** arsiran beton bertulang (diagonal + agregat segitiga), pasangan bata/hebel (diagonal ganda 45°), dan tanah urug 3-garis berselang di bawah garis tanah.
  - [x] **Lembar `BP-07` Detail Penulangan Struktur Skala 1:20** (*Footplat 80x80, Sloof 15x25 + Batu Kali, Kolom K1/KP, Ring Balok 15x20 + Plat Dak 12cm* + rekap live BBS SNI) & kontrol margin cetak kustom (`10mm / 18mm / 5mm`) di `Blueprint Studio`, dilanjutkan verifikasi penuh (`blood check`, `blood lint`, `71/71 blood test`, live browser E2E, WCAG AA, & 4-Block Antislop Delivery Gate).

---

## Roadmap Fase 31 (Lighting Fix, Collapsible Sidebar, Live Section Box Pro, Ceilings & Lux SNI, Millwork `m'`, Site Pro & `.ortho.zip`)

### #105 - Milestone 31.0 & 31.1: Perbaikan Overexposure 3D, Collapsible Sidebar Kanan & Live 3D Section Box 6-Sisi
- **Status:** Done
- **Area:** `web/viewer3d.ts`, `web/app.ts`, `web/index.html`, `web/styles.css`, `web/icons.ts`
- **Target:**
  - [x] **Perbaikan Pencahayaan 3D Idle vs Bergerak:** Kalibrasi ulang ambang bloom `POST_FS` (`0.87..0.955`) + *soft highlight shoulder* dan kurva redaman *point-light* interior `PBR_FS` sehingga transisi bergerak ke diam bebas *white blowout* serta bebas tabrakan antara `#v3d-mat-bar` dan `#walk-minimap-wrap` (`body.walk-minimap-open`).
  - [x] **Minimize / Sembunyikan Sidebar Kanan (`Ctrl+B`):** Tombol utilitas `#btn-toggle-sidebar` di topbar + handle tepi kanan `#btn-restore-sidebar` (tersimpan di `localStorage`) yang memperluas kanvas ke layar penuh (`1376px` pada `1440px`) tanpa klipping.
  - [x] **Live 3D Section Box 6-Sisi (`uClipBox` + `uClipMin`):** Bidang potong bidireksional X/Y/Z dengan sorotan tepi potongan merah arsitektural, preset 1-klik (`Potong Lt.1`, `Potong Lt.2`, `Belah A-A`, `Belah B-B`, `Reset`), dan sinkronisasi 1-klik ke `Potongan A-A / B-B` (`BP-03`).

### #106 - Milestone 31.2: Plafon Bertingkat Per Ruang (*Drop/Coffered/Wood*) & Audit Pencahayaan SNI 03-6575 (Lux)
- **Status:** Done
- **Target:**
  - [x] Tambah `ceiling_style` per ruang pada `RoomMeta` / `RoomFace` (`SetRoomCeiling`: `drop_cove`, `coffered`, `wood`, `flat`) tersinkron ke mesh 3D PBR (`mesh3d.blood`), RAB otomatis (`ceiling_drop_cove` m', `ceiling_wood_slat` m2), Room Editor, dan klik kanan ruang 2D.
  - [x] Modul pure-Blood **`crates/ortho_lint/lighting.blood`** menghitung estimasi **Lux SNI 03-6575** per ruangan (dari `LightPoint` + `PendantLamp` + bonus Cove LED), menghasilkan advisory `LUX001`, sub-tab `Audit -> Cahaya`, serta saklar `Lampu` 1-klik di `Studio 3D` dan `RADAR` Walk View.

### #107 - Milestone 31.3: Parametric Millwork Builder (Kitchen Set, Wardrobe & Backdrop TV Dinamis `m'`)
- **Status:** Done
- **Target:**
  - [x] Entitas pure-Blood `Millwork` (`KitchenSet`, `Wardrobe`, `TvBackdrop` x 4 finishing `HplOak`, `HplWalnut`, `DucoWhite`, `SlateDark`) beserta `PlaceMillwork` / `DeleteMillwork`, simbol 2D arsitektural (`symbols.blood`), ekstrusi 3D PBR multi-material + LED (`mesh3d.blood`), dan kalkulasi RAB otomatis per meter lari (`m'`).
  - [x] Sub-tab **`Built-in m'`** di tab `Aset` dengan pratinjau estimasi RAB langsung + menu klik kanan dinding 2D yang otomatis menempelkan panjang millwork mengikuti panjang dinding.

### #108 - Milestone 31.4: Site & Outdoor Living Pro (Kanopi 3 Gaya, Kolam Renang, Gerbang & Jalan Setapak)
- **Status:** Done
- **Target:**
  - [x] Tambah `canopy_style` (`hollow_glass`, `alderon`, `pergola_wood`, perintah `SetCanopyStyle`) dan `FixtureKind.SteppingPath` (simbol 2D + 3D batu andesit/koral + RAB `fixture_stepping`) serta panel pasang cepat 1-klik di tab `Info` (`+ Kolam Renang`, `+ Kanopi Carport`, `+ Gerbang Geser`, `+ Jalan Setapak`).

### #109 - Milestone 31.5: Riwayat Revisi Proyek (*Visual Diff 2D*), Bundel Portabel `.ortho.zip` & AI MCP v5.1 (16 Tools)
- **Status:** Done
- **Target:**
  - [x] Modal **Riwayat Revisi (`#snapshots-modal`)** untuk menyimpan snapshot berlabel, menghitung selisih RAB/dinding/audit, pulihkan revisi, dan menampilkan **Visual Diff 2D** langsung di kanvas (merah putus-putus = dihapus, hijau = baru).
  - [x] Bundler PKZIP mandiri zero-dependency (`web/zip_bundle.ts`) untuk ekspor & buka 1 berkas portabel **`.ortho.zip`** (mengemas `project.ortho.json`, `snapshots.json`, dan aset `.GLB` kustom) + tool MCP ke-16 **`plan_lighting`** (`72/72 blood test`, live E2E `0` error).

---

## Roadmap Fase 32 (Multi-Story Void & Walk Climbing, Custom PBR Textures & Sun Path, SNI 2847/HVAC/Water, Proposal Termin, CAD Pro & Bilingual ID/EN)

### #110 - Milestone 32.1: Multi-Story Void / Mezzanine 3D Cutout & Walk View Naik-Turun Tangga
- **Status:** Done
- **Area:** `crates/ortho_export/mesh3d.blood`, `web/viewer3d.ts`, `web/app.ts`
- **Target:**
  - [x] Pemotongan dak lantai 3D nyata (`subtract_slab_rect`) untuk seluruh lubang tangga dan ruang `floor_void` lantai atas dengan railing kaca tempered frameless + pegangan kayu jati otomatis hanya di tepi void terbuka (`edge_has_wall_nearby`), menjaga anggaran ukuran GLB < 600 KB.
  - [x] **Multi-Story Walk View Climbing (`StairRamp3D`)** dengan interpolasi elevasi mata halus saat berjalan naik/turun tangga antar lantai + tombol pindah cepat **`Lt.1` / `Lt.2`** di `#walk-minimap-wrap` (`RADAR`) yang memperbarui denah radar lantai aktif.

### #111 - Milestone 32.2: Custom PBR Texture Uploader & Interactive 3D Sun Path / Shadow Study Timelapse
- **Status:** Done
- **Target:**
  - [x] **Custom PBR Texture Uploader** (slot `TEXTURE1` dinding & `TEXTURE2` lantai di `PBR_FS` dengan auto power-of-two `512x512` mipmap + kontrol skala ubin cm) di `Studio 3D`, sekaligus terbungkus & terpulihkan otomatis dalam bundel portabel **`.ortho.zip`**.
  - [x] **Overlay Busur Matahari 3D (`06:00`..`18:00`) + Kompas Utara** (`showSunPath`) dan tombol **`Putar Bayangan`** (*Shadow Study Timelapse* real-time) di `Studio 3D`.

### #112 - Milestone 32.3: Sizing Struktur SNI 2847 Lengkap + Modul Pure-Blood HVAC (BTU/PK) & Air/Septic
- **Status:** Done
- **Target:**
  - [x] Perluasan `StructReport` (`structure_lint.blood`) dengan rekomendasi dimensi awal SNI 2847 untuk Kolom (`K1`/`K2`), Balok Induk (`L/12`), Balok Anak (`L/15`), Pelat Lantai (`L/30`), dan Footplat/Sloof berdasarkan bentang & jumlah lantai.
  - [x] Modul pure-Blood **`crates/ortho_lint/hvac_water.blood`** (`caps: []`): kalkulasi beban pendinginan AC per ruang (`BTU/h` & `0.5..2.5 PK`), kapasitas Toren Air (`SNI 8153`), Water Heater, dan audit jarak Septic Tank (`SNI 2398` / `SEP001`), tampil pada sub-tab **`Audit -> HVAC/Air`**.

### #113 - Milestone 32.4: Proposal Penawaran Komersial & Jadwal 5 Termin Pembayaran (`.HTML`)
- **Status:** Done
- **Target:**
  - [x] Kontrol `Fee Kontraktor (%)`, `Contingency (%)`, `PPN (0/11%)`, dan tabel live **5-Tahap Termin** (`30% / 30% / 25% / 10% / 5%`) di `RAB -> KPR / Finance`, plus ekspor 1-klik **Proposal Penawaran Komersial (`.HTML` siap cetak PDF)** sesuai bahasa aktif (`ID` / `EN`) melalui `#download-modal`.

### #114 - Milestone 32.5: 2D CAD Productivity Pro (`Ctrl+C/V/D`, Solo Layer, Command Palette) & AI MCP v5.2 (18 Tools)
- **Status:** Done
- **Target:**
  - [x] **Copy / Paste / Duplicate (`Ctrl+C`, `Ctrl+V`, `Ctrl+D`)** untuk dinding, furnitur, kolom, & objek Custom 3D (mendukung tempel lintas lantai pada koordinat persis), **Isolasi Solo Layer** (`Semua` / `Solo Struktur` / `Solo MEP` / `Solo Arsitektur`), dan **Command Palette (`Ctrl+Shift+P`)** dengan pencarian fuzzy & navigasi keyboard.
  - [x] Upgrade **MCP v5.2 (18 Tools)** di `crates/ortho_mcp/server.blood`: tambah tool #17 **`plan_hvac_water`** dan #18 **`plan_proposal_terms`** + unit test penuh (`73/73 blood test` PASS).

### #115 - Milestone 32.6: Kompatibilitas Penuh Bahasa Indonesia (`ID`) & Bahasa Inggris (`EN`)
- **Status:** Done
- **Area:** `web/i18n.ts`, `web/index.html`, `web/app.ts`, `web/styles.css`
- **Target:**
  - [x] Modul **`web/i18n.ts`** (`applyLanguageToDom` + `bi(id, en)`) dan tombol switch ringkas **`ID` / `EN`** (`#btn-lang`, tersimpan di `localStorage` `ortho_lang_v1`) yang menerjemahkan topbar, menu File/Ekspor, bar tampilan, layer, tab inspektor, sub-tab Audit/RAB/Jadwal/Aset, modal, Studio 3D, Command Palette, dan ekspor Proposal secara instan tanpa muat ulang halaman.

### #116 - Perbaikan Menyeluruh Logika Tangga, Elevasi Plafon & Penempatan Dekorasi Interior
- **Status:** Done
- **Area:** `crates/ortho_core/model.blood`, `crates/ortho_core/presets.blood`, `crates/ortho_core/generator.blood`, `crates/ortho_geom/graph_ops.blood`, `crates/ortho_export/elevation.blood`, `crates/ortho_export/mesh3d.blood`, `web/viewer3d.ts`, `web/assets_catalog.ts`, `web/app.ts`
- **Target:**
  - [x] **Eliminasi Tangga Naik ke Plafon Lantai Atas & Railing Penutup Mulut Tangga:** Lantai paling atas (`is_top_story`) dan simbol `"Tangga Turun"` tidak lagi mengekstrusi tangga naik menembus plafon; pagar kaca void (`VoidRailRect.open_side`) otomatis terbuka bebas di ujung keluar atas tangga; railing sisi tangga hanya terpasang pada sisi terbuka yang menghadap ruangan; jumlah anak tangga dinamis proporsional SNI (`15..19` anak tangga).
  - [x] **Perbaikan Elevasi Lantai Kumulatif & Plafon Anti-Tembus:** `snapshot_active_layer` dan `collect_stories` kini membaca tinggi dinding aktual lantai (`3400mm` pada `ruko2lt`, `3200mm` pada `tipe70`) sehingga lantai parket & furnitur Lantai 2 tidak lagi menembus plafon Lantai 1; sisi bawah dak beton (`N.y < -0.55`) dirender sebagai plafon gypsum matte bersih (bukan keramik lantai 60x60); drop ceiling/LED cove/downlight otomatis menghindari bukaan lubang tangga.
  - [x] **Penyelarasan Tangga, Orientasi Furnitur & Logika Auto-Furnish Pintar:** Menyelaraskan koordinat tangga Lantai 1 & Lantai 2 pada `tipe70`, `ruko2lt`, dan `generator.blood`; memperbaiki orientasi punggung (`+Y`) semua furnitur preset & `MirrorPlan`; melengkapi `checkInteriorPlacement` + `autoFurnishRoom` dengan zona larangan tangga/void, koridor pintu & archway dua sisi, proteksi jendela untuk furnitur tinggi, serta penyelarasan semantik Sofa -> Meja Kopi -> TV berhadapan & Lampu Gantung di titik fokus ruang (`74/74 blood test` PASS).

---

## Roadmap Fase 33 (Walk Physics, Interior Finishing, 3D MEP Toren/AC, Skylight Cutouts, 3D Hotspots & Bilingual Export)

### #117 - #121 - Milestone 33.1 sampai 33.5: Walk View Physics, Finishing Interior, 3D MEP, Skylight/Void Wizard & MCP v5.3
- **Status:** Done
- **Target:**
  - [x] **Walk View Physics & Zona Clearance 2D (`#117`):** Tabrakan dinding/pintu tertutup dengan wall-sliding (`Fisika`/`Tembus`), pendakian tangga `StairsStraight`/`StairsL`/`StairsU`, dan arsiran biru kobalt zona tangga/void di 2D.
  - [x] **Finishing Interior & Dekorasi Dinding (`#118`):** Plint kayu 85 mm otomatis, tirai linen penuh + rel jendela, cermin LED wastafel, dan lukisan bingkai ganda.
  - [x] **3D MEP & Toren Air Atap (`#119`):** Toren Air SNI 8153 di dak beton servis belakang, kondensor AC outdoor + konduit, pipa riser vertikal X-Ray, dan simbol `TRN`/`AC-OD` pada `BP-05`.
  - [x] **Potongan Skylight Nyata & Wizard Void 1-Klik (`#120`):** Pemotongan atap (`datar`/`miring`/`pelana`/`limasan`) & plafon lintas lantai + tombol `Jadikan Void` dan `+ Skylight Atap`.
  - [x] **Pin Hotspot 3D, Ekspor Bilingual `ID`/`EN` Penuh & MCP v5.3 (`#121`):** Kartu spesifikasi ruang 3D bebas tumpuk, Blueprint/PDF/Client Showcase berbahasa Inggris, dan 20 tool MCP (`76/76 blood test` PASS).

---

## Roadmap Fase 34 (High-Detail 3D Real-Time, Blender Hero Remaster, UI Responsif, Smart Guides, Presisi RAB/Blueprint & Blood 0.0.27)

### #122 - #126 - Milestone 34.1 sampai 34.5: Upgrade Kualitas Visual 3D, Aset Blender, Ergonomi UI & Pembersihan Kernel
- **Status:** Done
- **Target:**
  - [x] **Upgrade Engine 3D (`#122`):** FXAA 3.11 + sharpening ringan pada `POST_FS`, `DEPTH_COMPONENT24` WebGL2 + 12-tap Interleaved-Gradient-Noise Rotated Poisson Disk PCF + normal-offset shadow bias, Dual-Hemisphere IBL + Warm Sun-Bounce GI, **WebGL2 Hardware-Instanced 3D Curved Genteng Roof Tiles** (1 draw call), serta **Konteks Lingkungan Tetangga & Lampu Jalan** toggleable di `Studio 3D`.
  - [x] **Remaster High-Detail 8 Hero Aset 1:1 di Blender 4.5 (`#122b`):** Remaster `carport_car`, `car_suv_modern`, `indoor_plant`, `sofa_3seat`, `bed_king`, `bed_queen`, `toilet_seated`, dan `dining_table_4` beserta thumbnail Cycles `.webp` (3x sampai 5x detail geometri, total 50 GLB hanya `2,62 MB`).
  - [x] **UI Swiss Responsif `1280px`-`1440px`, Riwayat Undo Visual & IndexedDB Auto-Recovery (`#123`):** Perbaikan nol klipping pada topbar `Export PDF`, toolbar 3D satu baris, dan sub-toggle sidebar RAB (`Rincian RAB / Belanja / KPR`), plus modul `web/history_recovery.ts` (popover riwayat aksi klik-lompat & auto-save IndexedDB).
  - [x] **Smart Alignment Guides 2D Lanjutan (`#124`):** Penyelarasan magnetis ke as tengah ruangan (`AS RUANG`), titik tengah dinding (`TENGAH DINDING`), bukaan seberang, serta panduan tracking saat menggambar dinding/persegi.
  - [x] **Presisi RAB Eksterior/Interior, Potongan Skylight & Tag Blueprint (`#125`):** Pemisahan otomatis `paint_interior` (Matte) vs `paint_exterior` (Weatherproof), pengurangan luas `Skylight` dari volume plafon & atap, kode finishing `[FL-xx / CL-xx]` + legenda di `BP-01`, serta panah arah air hujan & `TALANG AIR` di `BP-04` (bilingual `ID`/`EN`).
  - [x] **Optimasi Blood `0.0.27`, Modularisasi Frontend & Audit 8 Preset (`#126`):** Pembersihan 39+ hot-path `needless_clone` & `unmarked_copy`, ekstraksi `web/history_recovery.ts` + `web/showcase_export.ts`, dan uji regresi 8 preset penuh (`77/77 blood test` PASS, live E2E `1280x800` & `1440x900` `0` error).

---

## Backlog Polish & Penyempurnaan Masa Depan

### #091 - Backlog Masa Depan: Penyempurnaan Lanjutan Blueprint 2D & 3D (ISO 128 / 5456 / DED)
- **Status:** Done (Tuntas 100% di Fase 29 `#097`/`#099` & Fase 30 `#104`)
- **Area:** `crates/ortho_export/blueprint.blood`, `web/viewer3d.ts`, `web/app.ts`
- **Target:**
  - [x] **Label Angka Dimensi & Elevasi Langsung di Viewport 3D Blueprint:** Tampilkan teks dimensi panjang/lebar (`6.00 m`, `12.00 m`), angka elevasi (`-0.82`, `±0.00`, `+3.00`), serta gelembung Grid As (`A-B-C` / `1-2-3`) terproyeksi tajam di atas kanvas 3D Blueprint (`#099`).
  - [x] **True Vector Hidden-Line Clipping di `BP-02` SVG/PDF:** Pisahkan garis depan (solid tegas) vs garis tersembunyi belakang (putus-putus halus) secara eksak per segmen pada proyeksi vektor 3D `BP-02` (`#104`).
  - [x] **Pemilih Lantai Multi-Story di `Blueprint Studio`:** Pilih cetak semua lantai otomatis (`BP-01A Lt.1`, `BP-01B Lt.2`) pada paket PDF Blueprint, lembar khusus `BP-07` detail penulangan kolom/sloof/footplat skala 1:20, dan kontrol margin kertas kustom (`#099`, `#104`).
  - [x] **Rantai Dimensi 3-Lapis Penuh & Simbol Tangga Lengkap:** Pisahkan rantai dimensi luar menjadi 3 tingkat sejajar (bukaan & pilar dinding -> jarak bay struktur -> total terluar) dengan anti-tumpuk (`#099`), panah `NAIK` + nomor anak tangga (`#097`), serta arsiran material potongan standar SNI pada `BP-03` (`#104`).

### #001 - Visual Polish: Swiss International UI Refinement
- **Status:** Done (Diselesaikan bersama Milestone 5)
- **Area:** `web/index.html`, `web/styles.css`, `web/app.ts`
- **Summary:**
  - [x] Improve typographic rhythm, micro-spacing, and responsive breakpoints on smaller laptop screens (`<= 1280px` & `<= 1040px`).
  - [x] Refine custom geometric tool icons and active/hover affordances in the left rail and top masthead.
  - [x] Add Light (Archival Paper `#F4F4F0`) / Dark (Drafting Slate `#141517`) Swiss theme toggle (`#btn-theme`, tersimpan di `localStorage`) dengan adaptasi kanvas 2D & ISO 2.5D penuh.
  - [x] Polish zoom-adaptive canvas typography hierarchy so room labels stay legible at every zoom level.
