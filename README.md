# Ortho (v4.2)

Software drafting arsitektur 2D, 2.5D & **3D Studio Pro WebGL2 PBR Watertight Zero-Lag** dengan **30 Aset 3D Skala 1:1 (Blender GLB)**, **Area Box Kolisi Interior Merah/Hijau Anti-Menyatu**, **Klik Lantai Langsung di 3D**, **Direct 3D Mouse Drag + Putar Sambil Drag (`R`/`Shift+R`)**, **Reflected Ceiling Plan (RCP / Drop Ceiling + LED Cove 3000K)**, **BOQ Paket Interior di RAB**, **Linter Kernel `INT001`**, **Paket PBG/IMB & Interior 12 Lembar PDF 1.7**, **Excel `.XLSX` 5-Sheet Berumus Hidup**, **Open-BIM `.IFC` Round-Trip (Ekspor & Impor)**, **Smart Copilot v2 Auto-Fix 1-Klik**, **Pelacak Realisasi Lapangan**, dan **AI-Native MCP v4.2 (14 Tools)**, dibangun 100% menggunakan bahasa pemrograman **Blood (`v0.0.25`)**.

## Fitur Utama (v4.2.0)

- **30 Aset 3D Skala 1:1, Area Box Kolisi Merah/Hijau, Klik Lantai 3D & 3D Zero-Lag (`Aset` + `3D`, shortcut `5`):**
  - 30 aset 3D skala `1:1` dunia nyata hasil produksi Blender 4.5.17 LTS (`web/assets/models/*.glb`, total `1.12 MB`, glTF 2.0 murni tanpa Draco) dengan **3D Shell Cache Zero-Lag**: menggeser, memutar, atau menaruh furnitur 1:1 di 3D langsung memperbarui transform GPU tanpa membangun ulang mesh rumah dan tanpa memindahkan kamera.
  - **Area Box Kolisi Interior Merah/Hijau (SAT OBB 2D, 3D & Kernel `INT001`):** Setiap perabotan memiliki area box 1:1 dengan jarak aman `2 cm` agar mesh tidak saling menyatu (plus pratinjau **Zona Ayun Pintu** & **Garis Pandu Sejajar**). Putar furnitur sambil menyeret dengan tombol `R` (`90°`) atau `Shift+R` (`15°`).
  - **Klik Lantai Langsung di 3D (Bebas Area Merah/Hijau):** Klik lantai ruang mana pun langsung di Viewport 3D untuk mengganti material (*Granit 60x60*, *Parket Oak*, *Vinyl SPC*, *Terrazzo*, *Marmer Travertine*, *Keramik 30*, *Batu Teras*, *Paving*, *Rumput*) secara bebas 100%, sinkron 2D, 3D PBR, dan RAB.
- **RAB Paket Interior 1:1, Material Finishing Baru & RCP Drop Ceiling:**
  - Toggle **"Bangunan Saja" vs "+ Paket Interior 1:1"** di tab `RAB` lengkap dengan tabel BOQ furnitur lintas lantai dan harga satuan editable inline.
  - Finishing dinding & lantai tambahan (*Vinyl SPC 5mm*, *Terrazzo Cor*, *Marmer Travertine*, dan *Wall Panel Fluted*) sinkron 2D, 3D PBR, RAB, dan MCP.
  - Layer 2D **`Plafon (RCP)`** & geometri 3D *Drop Ceiling* Gypsum 38cm + *LED Cove Strip* 3000K dengan pilihan gaya plafon live (`Drop + LED`, `Kayu Jati`, `Minimalis`), *floor contact AO*, **Kamera Interior per Ruang**, **Mode Architectural Clay**, **Komparasi 3D Split-Screen A/B**, **Live Section Box**, **`Foto HD` (`1920x1080`)**, **Panorama `360°` VR**, dan **Video Tur `360°` (`.webm`)**.
- **Paket Gambar Kerja PBG/IMB & Interior 12 Lembar PDF 1.7 + Excel 5-Sheet Berumus:**
  - **12 Lembar PDF 1.7**: Denah Kerja, Jadwal Bukaan & RAB, MEP, Tampak Depan & Potongan A-A, Tampak 4 Sisi & Potongan B-B, Denah Fondasi & Grid As, Rencana Atap & Detail Penulangan, Proposal Klien & Kurva-S, Site Plan & Drainase, Detail Kusen 1:20 & Bar Bending Schedule, **Lembar 11: Denah Plafon (RCP) & LED Cove**, dan **Lembar 12: Pola Finishing Lantai & Inventaris Aset Interior 1:1**.
  - **Excel `.XLSX` 5-Sheet Berumus Hidup** (`RAB Rekap`, `Belanja SNI`, `Kurva-S`, `Jadwal Bukaan`, `BBS Besi SNI`) dengan rumus `=ROUND(...)`, `=ROUNDUP(...)`, dan `=SUM(...)`.
- **Linter Kernel Lengkap (`ARCH001..009`, `STR001..004`, `PBG`, `Iklim`, `INT001`), Copilot Auto-Fix & Open-BIM `.IFC`:**
  - Smart Copilot v2 **Auto-Fix 1-Klik** memperbaiki struktur, pintu, tangga SNI, ruang gelap, MEP, hingga pemisahan tabrakan furnitur `INT001` dalam 1 Undo.
  - **Open-BIM `.IFC` (IFC4 STEP) Round-Trip** (ekspor & impor), **Pelacak Realisasi Lapangan**, **Pop-up Konfirmasi Unduhan Swiss**, dan **AI-Native MCP v4.2 Server (14 Tools)** (lihat [MCP.md](MCP.md)).

## Cara Menjalankan & Build Rilis

```powershell
# 1. Jalankan Ortho sebagai Aplikasi Desktop Windows mandiri (klik ganda Ortho.bat)
.\Ortho.bat

# 2. Build, uji 52 blood test, & paketkan rilis portable v4.2.0 dalam 1 perintah
powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1

# 3. Atau jalankan server lokal pengembangan
bun web\server.ts
# Buka http://localhost:4173
```
