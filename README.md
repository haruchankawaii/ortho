# Ortho (v2.0)

Software drafting arsitektur 2D, 2.5D & **3D ArchViz WebGL2 PBR Watertight** bergaya AutoCAD dengan **Semantic Wall-Graph**, **Simulasi Pencahayaan Alami (WFR) & Ventilasi Silang Tropis (`IKLIM`)**, **Smart Copilot Command Drawer (Bahasa Alami → Diff & Delta RAB)**, **Client Review Pins di Share Link Tanpa Server**, **8 Preset Arsitektur Indonesia**, **Daftar Belanja Toko Bangunan AHSP SNI + Material vs Upah**, **Audit PBG (`KDB`/`KLB`/`KDH`/`GSB`)**, **Paket Gambar Kerja PBG/IMB 8 Lembar PDF 1.7**, **Native Disk Save (`Ctrl+S`) & Windows Desktop Launcher (`Ortho.bat`)**, **Offline-First PWA**, dan **AI-Native MCP v2.0** — dibangun 100% di atas bahasa pemrograman **Blood (`v0.0.25`)**.

## Fitur Utama (v2.0.0)

- **3D ArchViz Watertight Ultra-Ringan (`3D`, shortcut `5`):**
  - Geometri eksterior **100% kedap (anti-bolong)** di semua sudut, lantai bertingkat, & atap: plat dak penuh per lantai, **balkon *setback* otomatis ber-railing kaca tempered + handrail jati**, kusen recessed + *topi-topi* eksterior + kanopi pintu, plafon tritisan kayu miring (*sloped soffit*), nok 3D solid, pagar + pilar gerbang modern, pohon tropis organik *smooth-shaded* (non-blok), mobil kontur beroda bulat, serta jalan aspal bermarka prosedural menyatu ke cakrawala.
  - Kamera **Architectural Eye-Level (`FOV 34°`)** (`Fasad Hero`, `Sudut 3/4`, `Bird-Eye`, `Belakang`, `Interior Walk WASD`), **Normal/Bump Mapping PBR multi-oktaf**, **2048×2048 PCF Soft Shadows**, **SSAO + Warm Night Bloom** dari titik lampu MEP (`06:00`–`22:00`), **Click-to-Select Material langsung di 3D**, **`Foto HD` (`1920×1080` PNG)**, dan **1-Klik Rekam Video Tur `360°` (`.webm`)** — `.GLB` 2 lantai hanya **~455 KB**!
- **Simulasi Iklim Tropis (`IKLIM` — Pencahayaan Alami WFR & Ventilasi Silang):**
  - Engine pure-Blood (`crates/ortho_lint/climate.blood`) mengevaluasi **WFR ≥ 10% SNI**, jalur **ventilasi silang alami**, paparan panas sisi **Barat**, dan **Skor Kenyamanan Tropis (0–100)** — divisualisasikan sebagai heatmap ruangan + panah aliran angin 2D, kartu `Audit`, Proposal PDF Lembar 8/8, & MCP `plan_climate`.
- **Smart Copilot Command Drawer (`AI COPILOT` / `Ctrl+K`):**
  - Ketik instruksi bahasa alami (mis. *"Ganti atap miring charcoal + pasang kanopi carport"* atau *"Buat rumah 7x13 3 kamar 2 lantai"*) → simulasi deterministik pada sandbox `PlanDoc` menampilkan **rencana aksi, selisih RAB (`+Rp`/`-Rp`), status PBG, & skor Iklim** sebelum diterapkan dalam **1 langkah Undo**.
- **Kolaborasi Klien Tanpa Server (`Share` + Pin Review):**
  - Bagikan URL `#share=gz:...` terkompresi; klien dapat menempel **pin catatan bernomor** langsung di denah 2D, menandai selesai/terbuka, & mengirim balik **Link Balasan** via WhatsApp tanpa akun/backend.
- **8 Preset Arsitektur Indonesia Siap Pakai:**
  - `Tipe 45`, `Tipe 70 / 2 Lt`, **`Ruko Usaha 2 Lt (4.5×15m)`**, **`Rumah Lahan Hook 3 KT (8×14m)`**, **`Villa Tropis Bali (10×14m)`**, `Tipe 36`, `Studio`, & `Kosong`.
- **RAB Pro Exact Decimal + Daftar Belanja Toko Bangunan (AHSP SNI) + Kurva-S:**
  - Pemecahan otomatis ke satuan belanja nyata (**sak semen 50kg, m³ pasir/split/batu kali/hebel, batang besi & total kg, kawat bendrat, multipleks, pail cat, dus granit/keramik, gypsum, baja ringan C75/reng, kabel NYM, pipa PVC**) + rasio **Material vs Upah Tukang**, Impor/Ekspor Harga AHSP CSV, Baseline A vs B, & Kurva-S + Termin 4 Tahap.
- **Paket Gambar Kerja PBG/IMB 8 Lembar PDF 1.7 (`Export PDF` / `Proposal PDF`):**
  - *1. Denah Kerja Berskala · 2. Jadwal Bukaan & RAB · 3. MEP Listrik & Plumbing · 4. Tampak Depan & Potongan A–A · 5. Tampak Belakang/Samping Kiri/Samping Kanan & Potongan B–B · 6. Denah Fondasi & Grid As · 7. Rencana Atap & 4 Detail Penulangan Beton Bertulang SNI · 8. Proposal Klien, PBG, Skor Iklim Tropis, Kurva-S Vektor, Termin & Ringkasan Belanja SNI.*
- **Native Disk Save (`Ctrl+S`) & Windows Desktop App (`Ortho.bat`):**
  - Buka & simpan menimpa langsung file `.ortho.json` di disk via File System Access API (`Ctrl+S` / `Ctrl+Shift+S`), plus klik ganda **`Ortho.bat`** untuk menjalankan Ortho sebagai jendela aplikasi desktop Windows mandiri (`--app` mode, 100% offline).
- **AI-Native MCP v2.0 Server:** 12 tool MCP siap pakai termasuk `plan_climate`, `plan_pbg`, `plan_shopping`, `plan_schedule`, `plan_set_material` — lihat [MCP.md](MCP.md).

## Cara Menjalankan & Build Rilis

```powershell
# 1. Jalankan Ortho sebagai Aplikasi Desktop Windows mandiri (klik ganda Ortho.bat)
.\Ortho.bat

# 2. Build, uji 42 blood test, & paketkan rilis portable v2.0.0 dalam 1 perintah
powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1

# 3. Atau jalankan server lokal pengembangan
bun web\server.ts
# Buka http://localhost:4173
```
