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
- **Status:** In Progress
- **Target:**
  - [ ] Panduan siap pakai & konfigurasi `ortho mcp` untuk klien MCP (Claude Desktop / Cursor / Antigravity) + uji skenario end-to-end.
  - [ ] Pembaruan tool MCP agar mencakup kolom, catatan, override RAB, MEP, dan multi-lantai.

---

## Backlog Polish Visual

### #001 — Visual Polish: Swiss International UI Refinement
- **Status:** Open (Dijadwalkan selesai bersama Milestone 5)
- **Area:** `web/index.html`, `web/styles.css`, `web/app.ts`
- **Summary:**
  Refine the Swiss International minimalist aesthetic after core drafting features stabilize:
  - Improve typographic rhythm, micro-spacing, and responsive breakpoints on smaller laptop screens (`<= 1280px`).
  - Refine custom geometric tool icons and active/hover affordances in the left rail and top masthead.
  - Add optional Light (Archival Paper) / Dark (Drafting Slate) theme toggle while keeping strict Swiss grid discipline in both modes.
  - Polish canvas typography hierarchy so dimensions, room labels, and furniture symbols stay uncluttered at every zoom level.
