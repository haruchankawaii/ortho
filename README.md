# Ortho (v4.0)

Software drafting arsitektur 2D, 2.5D & **3D Studio Pro WebGL2 PBR Watertight** dengan **18 Aset 3D Skala 1:1 (Blender GLB)**, **Antarmuka Swiss International Design**, **Semantic Wall-Graph**, **Auto-Trim T/X**, **Kalkulator Tangga SNI (`ARCH009`)**, **Site Plan Kontur Cut & Fill**, **Auto-Routing MEP & Kalkulator Daya PLN/MCB**, **Bar Bending Schedule (BBS SNI 2847)**, **Paket PBG/IMB 10 Lembar PDF 1.7**, **Excel `.XLSX` 5-Sheet Berumus Hidup**, **Open-BIM `.IFC` Round-Trip (Ekspor & Impor)**, **Smart Copilot v2 Auto-Fix 1-Klik**, **Pelacak Realisasi Lapangan**, dan **AI-Native MCP v4.0 (14 Tools)**, dibangun 100% menggunakan bahasa pemrograman **Blood (`v0.0.25`)**.

## Fitur Utama (v4.0.0)

- **Perpustakaan 18 Aset 3D Skala 1:1 & Multi-GLB Instancing (`Aset` + `3D`, shortcut `5`):**
  - 18 aset 3D skala `1:1` dunia nyata hasil produksi Blender 4.5.17 LTS (`web/assets/models/*.glb`, total `797 KB`, glTF 2.0 murni tanpa Draco) dengan **Drag & Drop langsung ke kanvas 2D & viewport 3D**, **Auto-Align ke dinding/lantai/plafon**, **Impor Aset `.GLB` Kustom (1:1)**, serta **Klik-Edit Aset 3D langsung** (Putar 90°, Geser 25cm, Duplikat, Hapus).
  - Bangunan parametrik tetap dinamis mengikuti ukuran real-time (dinding, plat, void tangga nyata, atap, tangga, kolam renang beriak, bukaan 9-slice), dilengkapi **Kamera Interior Otomatis per Ruang**, **Mode Architectural Clay / Maket Putih**, **Komparasi 3D Split-Screen (Opsi A vs B)**, **Live 3D Section Box**, **`Foto HD` (`1920x1080` PNG)**, **Ekspor Panorama `360°` VR (`1600x800` PNG)**, dan **Rekam Video Tur `360°` (`.webm`)**.
- **Drafting Presisi, Tangga SNI & Site Plan Kontur:**
  - `EditCmd.TrimWallAt` (Auto-Trim segmen T/X), **Penggaris Tepi Kanvas 2D (`m`)**, pengubah jenis bukaan di tempat, **Polar Tracking (`F10 POLAR`)**, **Kalkulator Tangga SNI (`ARCH009`)**, serta **Site Plan & Kontur Lahan** (Depan / Hook 2 Jalan / Tusuk Sate + Cut & Fill otomatis ke RAB).
- **Auto-Routing MEP, Daya PLN/MCB & Linter Struktur SNI:**
  - `EditCmd.AutoRouteMep` menghubungkan jalur kabel listrik, pipa air bersih, dan air buangan ortogonal secara otomatis.
  - Kalkulator daya listrik `VA` & rekomendasi paket **PLN (`900` hingga `7700 VA`) + Grup MCB PUIL** di tab `Audit` & MCP `plan_mep_summary`.
  - Linter Struktur SNI 2847 (`STR001` sampai `STR004`), Elevasi Split-Level nyata, PBG (`KDB`/`KLB`/`KDH`/`GSB`), dan Iklim Tropis (`WFR` & Ventilasi Silang).
- **Bar Bending Schedule (BBS SNI 2847), Excel 5-Sheet & PDF 10 Lembar PBG/IMB:**
  - Engine pure-Blood (`crates/ortho_rab/bbs.blood`) menghitung **Daftar Potong Besi 12m (BBS)** per elemen struktur (Footplat, Sloof, Kolom, Balok, Dak) lengkap dengan berat `kg` SNI 2052.
  - Ekspor **Excel `.XLSX` 5-Sheet Berumus Hidup** (`RAB Rekap`, `Belanja SNI`, `Kurva-S`, `Jadwal Bukaan`, `BBS Besi SNI`) dengan rumus `=ROUND(...)`, `=ROUNDUP(...)`, dan `=SUM(...)`.
  - Ekspor **Paket Gambar Kerja PBG/IMB 10 Lembar PDF 1.7** (Lembar 9: Site Plan, Jalan, GSB & Drainase; Lembar 10: Detail Kusen Pintu/Jendela Skala 1:20 & Bar Bending Schedule) dengan stempel studio kustom.
- **Smart Copilot v2 Auto-Fix 1-Klik, Open-BIM `.IFC` Round-Trip & Pelacak Realisasi:**
  - Tombol **Auto-Fix Semua Temuan (1-Klik)** di Smart Copilot & tab `Audit` memperbaiki *floating column*, kolom bentang > 4.5m, tabrakan pintu, MEP hilang, tangga curam, dan ruang gelap WFR < 10% dengan preview Diff & Delta RAB dalam 1 Undo.
  - **Open-BIM `.IFC` (IFC4 STEP) Round-Trip**: ekspor (`ifc_writer.blood`) dan impor (`ifc_import.blood`, CLI `ortho import-ifc`, Web `Buka .ifc`) kompatibel dengan Revit, ArchiCAD, FreeCAD BIM, dan BlenderBIM.
  - **Pelacak Realisasi Lapangan (Rencana vs Aktual)** di tab `Jadwal` untuk mencatat progres `%` dan pengeluaran aktual per tahap dengan deteksi *overbudget* lokal.
  - **Pop-up Konfirmasi Unduhan Swiss** pada seluruh aksi ekspor agar mencegah unduhan tidak sengaja.
- **AI-Native MCP v4.0 Server:** 14 tool MCP siap pakai termasuk `plan_mep_summary`, `plan_structure`, `plan_climate`, `plan_pbg`, `plan_shopping`, `plan_schedule`, serta ekspor `pdf` 10-lembar, `xlsx` 5-sheet, dan `ifc` (lihat [MCP.md](MCP.md)).

## Cara Menjalankan & Build Rilis

```powershell
# 1. Jalankan Ortho sebagai Aplikasi Desktop Windows mandiri (klik ganda Ortho.bat)
.\Ortho.bat

# 2. Build, uji 51 blood test, & paketkan rilis portable v4.0.0 dalam 1 perintah
powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1

# 3. Atau jalankan server lokal pengembangan
bun web\server.ts
# Buka http://localhost:4173
```
