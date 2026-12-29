# Ortho (v4.3)

Software drafting arsitektur 2D, 2.5D & **3D Studio Pro WebGL2 PBR Watertight Zero-Lag** dengan **30 Aset 3D Skala 1:1 (Blender GLB)**, **Auto-Furnish Ruang 1-Klik Anti-Tabrakan**, **Warna Cat Dinding Kustom & Sopie-Sopie Independen Tersimpan Permanen**, **Klik Dimensi 2D untuk Ubah Panjang Dinding**, **Mode Presentasi Klien Full-Screen + Tur Kamera Fly-Through**, **Area Box Kolisi Interior Merah/Hijau**, **Klik Lantai Langsung di 3D**, **Reflected Ceiling Plan (RCP / Drop Ceiling + LED Cove 3000K)**, **BOQ Paket Interior di RAB**, **Linter Kernel `INT001`**, **Paket PBG/IMB & Interior 12 Lembar PDF 1.7**, **Excel `.XLSX` 6-Sheet Berumus Hidup**, **Open-BIM `.IFC` Round-Trip (Ekspor & Impor)**, **Smart Copilot v2 Auto-Fix 1-Klik**, **Pelacak Realisasi Lapangan**, dan **AI-Native MCP v4.3 (14 Tools)**, dibangun 100% menggunakan bahasa pemrograman **Blood (`v0.0.25`)**.

## Fitur Utama (v4.3.0)

- **Cat Dinding Kustom, Sopie-Sopie & Kusen Persisten (`#067`) + Mode Presentasi Klien 3D (`#070`):**
  - Pilih warna cat bebas (`<input type="color">`) per dinding di 3D maupun tab `Info`, plus gaya sopie-sopie (segitiga atap), kusen, dan plafon yang tersimpan permanen di `.ortho.json`, Share Link, Undo/Redo, dan ekspor `.GLB`.
  - **Mode Presentasi Layar Penuh (`Presentasi`)**: viewport 3D bersih dengan kartu info Swiss minimal (judul, luas, RAB), lompat cepat antar ruangan, switch Pagi/Sore/Malam, dan **Tur Kamera Otomatis Smooth Fly-Through** (`prefers-reduced-motion` aware).
- **Auto-Furnish 1-Klik, Klik Dimensi 2D, 30 Aset 1:1 & Area Box Kolisi Merah/Hijau (`#068`):**
  - **Isi Ruang Otomatis (Auto-Furnish 1:1)** di editor ruang 2D & bar lantai 3D menempatkan paket furnitur sesuai fungsi ruangan menggunakan SAT OBB Area Merah/Hijau + Zona Ayun Pintu dalam 1 Undo tanpa tabrakan.
  - **Klik Langsung Dimensi 2D**: klik angka panjang dinding di kanvas 2D untuk mengetik panjang presisi baru (cm) via popover Swiss inline.
  - 30 aset 3D skala `1:1` dunia nyata hasil produksi Blender 4.5.17 LTS (`web/assets/models/*.glb`, total `1.12 MB`, glTF 2.0 murni tanpa Draco) dengan **3D Shell Cache Zero-Lag**, jarak aman `2 cm` anti-menyatu, dan **Klik Lantai Langsung di 3D (Bebas Area Merah/Hijau)**.
- **RAB Paket Interior 1:1, Paket 12 Lembar PDF 1.7 & Excel 6-Sheet Berumus (`#069`):**
  - Toggle **"Bangunan Saja" vs "+ Paket Interior 1:1"** di tab `RAB` lengkap dengan tabel BOQ furnitur lintas lantai dan harga satuan editable inline.
  - **12 Lembar PDF 1.7**: Denah Kerja, Jadwal Bukaan & RAB, MEP, Tampak Depan & Potongan A-A, Tampak 4 Sisi & Potongan B-B, Denah Fondasi & Grid As, Rencana Atap & Detail Penulangan, **Proposal Klien & Kurva-S (sinkron Opsi Paket Bangunan vs + Interior 1:1)**, Site Plan & Drainase, Detail Kusen 1:20 & BBS, Denah Plafon (RCP) & LED Cove, dan Pola Lantai & Inventaris Interior 1:1.
  - **Excel `.XLSX` 6-Sheet Berumus Hidup** (`RAB Rekap`, `Belanja SNI`, `Kurva-S`, `Jadwal Bukaan`, `BBS Besi SNI`, dan **`Interior 1:1`**) dengan rumus hidup `=ROUND(...)`, `=ROUNDUP(...)`, `=D5*E5`, dan `=SUM(...)`.
- **Linter Kernel Lengkap (`ARCH001..009`, `STR001..004`, `PBG`, `Iklim`, `INT001`), Copilot Auto-Fix & Open-BIM `.IFC`:**
  - Smart Copilot v2 **Auto-Fix 1-Klik** memperbaiki struktur, pintu, tangga SNI, ruang gelap, MEP, hingga pemisahan tabrakan furnitur `INT001` dalam 1 Undo.
  - **Open-BIM `.IFC` (IFC4 STEP) Round-Trip** (ekspor & impor), **Pelacak Realisasi Lapangan**, **Pop-up Konfirmasi Unduhan Swiss**, dan **AI-Native MCP v4.3 Server (14 Tools)** (lihat [MCP.md](MCP.md)).

## Cara Menjalankan & Build Rilis

```powershell
# 1. Jalankan Ortho sebagai Aplikasi Desktop Windows mandiri (klik ganda Ortho.bat)
.\Ortho.bat

# 2. Build, uji 53 blood test, & paketkan rilis portable v4.3.0 dalam 1 perintah
powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1

# 3. Atau jalankan server lokal pengembangan
bun web\server.ts
# Buka http://localhost:4173
```
