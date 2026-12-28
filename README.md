# Ortho (v3.0)

Software drafting arsitektur 2D, 2.5D & **3D Studio Pro WebGL2 PBR Watertight** bergaya AutoCAD dengan **Antarmuka Swiss International Design**, **Semantic Wall-Graph**, **Linter Struktur SNI (`STR001` sampai `STR004`)**, **Split-Level Elevations**, **Polar Tracking (`F10 POLAR`)**, **Ekspor Excel `.XLSX` 4-Sheet Berumus Hidup**, **Open-BIM `.IFC` (IFC4 STEP)**, **Impor DXF `LINE`/`LWPOLYLINE`/`ARC`**, **Simulasi Iklim Tropis (`IKLIM`)**, **Smart Copilot (`Ctrl+K`)**, **Paket PBG/IMB 8 Lembar PDF 1.7**, **Native Disk Save (`Ctrl+S`) & Windows Desktop App (`Ortho.bat`)**, dan **AI-Native MCP v3.0 (13 Tools)**, dibangun 100% menggunakan bahasa pemrograman **Blood (`v0.0.25`)**.

## Fitur Utama (v3.0.0)

- **3D Studio Pro Watertight & Ultra-Ringan (`3D`, shortcut `5`):**
  - Geometri eksterior 100% kedap (anti-bolong) di semua sudut, lantai bertingkat, dan atap: lubang *void* tangga nyata antar-lantai (`push_slab_with_cutout`), balkon *setback* otomatis ber-railing kaca + jati, kolam renang dengan **shader air reflektif beriak animasi**, lampu downlight LED *emissive* 3000K dari titik MEP, kabinet dapur atas, furnitur interior lengkap (`Wardrobe`, `TvConsole`, `WorkDesk`, `SlidingGate`), pohon tropis organik, serta jalan lingkungan bermarka prosedural.
  - **Live 3D Section Box** (slider potong X & Tinggi Z real-time pada shadow & PBR shader), pilihan **Warna Kusen** (`Charcoal`, `Putih`, `Kayu Jati`, `Bronze`), preset **Latar 3D** (`Taman Tropis` / `Studio Putih`), **Click-to-Select Material langsung di 3D**, **`Foto HD` (`1920x1080` PNG)**, dan **1-Klik Rekam Video Tur `360°` (`.webm`)**.
- **Antarmuka Swiss International Design & Terverifikasi WCAG AA:**
  - Grid modular ketat, skala tipografi `1.25`, spasi konsisten `4/8/16/24/32/48/64px`, kontras Terang & Gelap terverifikasi WCAG AA/AAA, serta topbar reduktif dengan popover **`File ▾`**, **`Ekspor ▾`**, dan **`Layer ▾`**.
- **Linter Struktur SNI (`STR001` sampai `STR004`) & Elevasi Split-Level Nyata:**
  - Engine pure-Blood (`crates/ortho_lint/structure_lint.blood`) mendeteksi *floating column* lintas lantai, bentang dinding > 4.5 m tanpa kolom tengah, sudut struktur tanpa kolom, serta rekomendasi dimensi balok SNI 2847 (`L/12`).
  - Elevasi per ruang (`elevation_mm`) terproyeksi nyata pada label 2D, Potongan A-A/B-B, 3D PBR, dan Open-BIM IFC4.
- **Drafting Presisi: `F10 POLAR` & Paket Spesifikasi Kualitas 1-Klik:**
  - Polar Tracking (`15°/30°/45°/60°/90°`) dengan garis pandu langsung di kanvas 2D, plus paket spesifikasi 1-klik (**Ekonomis / Standar / Premium**) di tab `RAB` & Smart Copilot yang memperbarui 2D, 3D, dan RAB dalam 1 langkah Undo.
- **Ekspor Excel `.XLSX` 4-Sheet Berumus Hidup & Open-BIM `.IFC` (IFC4 STEP):**
  - Generator `.xlsx` murni Blood (`crates/ortho_export/xlsx_writer.blood`, ZIP IEEE CRC-32 + OpenXML tanpa dependensi eksternal) menghasilkan 4 sheet (`RAB Rekap`, `Belanja SNI`, `Kurva-S`, `Jadwal Bukaan`) dengan rumus `=ROUND(D*F,0)` dan `=SUM(...)`.
  - Generator Open-BIM `.ifc` (`crates/ortho_export/ifc_writer.blood`) mengekspor hierarki penuh `IFCPROJECT -> IFCSITE -> IFCBUILDING -> IFCBUILDINGSTOREY` lengkap dengan `IFCWALLSTANDARDCASE`, `IFCDOOR`, `IFCWINDOW`, `IFCCOLUMN`, `IFCSLAB`, `IFCSPACE`, dan `Pset_OrthoRoom` untuk Revit, ArchiCAD, FreeCAD BIM, dan BlenderBIM.
  - Upgrade impor DXF (`crates/ortho_geom/dxf_import.blood`) mendukung `LINE`, `LWPOLYLINE` (terbuka/tertutup), `ARC` (dinding lengkung), dan `TEXT`/`MTEXT`.
- **Paket Gambar Kerja PBG/IMB 8 Lembar PDF 1.7 + Stempel Logo Studio Kustom:**
  - Kop PDF Lembar 1 & Proposal Lembar 8 menampilkan monogram & nama studio kustom (`studio_badge`) bersama 8 lembar gambar kerja lengkap, PBG (`KDB`/`KLB`/`KDH`/`GSB`), Iklim Tropis (WFR & Ventilasi Silang), Kurva-S, Termin 4 tahap, dan Ringkasan Belanja SNI.
- **AI-Native MCP v3.0 Server:** 13 tool MCP siap pakai termasuk `plan_structure`, `plan_climate`, `plan_pbg`, `plan_shopping`, `plan_schedule`, serta ekspor `xlsx` dan `ifc` (lihat [MCP.md](MCP.md)).

## Cara Menjalankan & Build Rilis

```powershell
# 1. Jalankan Ortho sebagai Aplikasi Desktop Windows mandiri (klik ganda Ortho.bat)
.\Ortho.bat

# 2. Build, uji 47 blood test, & paketkan rilis portable v3.0.0 dalam 1 perintah
powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1

# 3. Atau jalankan server lokal pengembangan
bun web\server.ts
# Buka http://localhost:4173
```
