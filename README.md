# Ortho (v1.2)

Software drafting arsitektur 2D, 2.5D & **3D Enscape-Lite WebGL2 PBR** bergaya AutoCAD dengan **Semantic Wall-Graph**, **Elemen Fasad Tropis & Atap Mono-Pitch**, **3D SSAO + Night Bloom + Lansekap Tropis Prosedural**, **Click-to-Select Material Langsung di 3D + Rekam Video Tur 360° (`.webm`)**, **Garis Potongan `A–A` & `B–B` Interaktif**, **Konverter RAB → Daftar Belanja Toko Bangunan (AHSP SNI) + Pemisahan Material vs Upah**, **Audit PBG (`KDB`/`KLB`/`KDH`/`GSB`)**, **Paket Gambar Kerja PBG/IMB 8 Lembar PDF 1.7**, **Manajer Multi-Proyek + Revisi + Blok Kustom**, **Offline-First PWA**, dan **AI-Native MCP v1.2** — dibangun 100% di atas bahasa pemrograman **Blood (`v0.0.25`)**.

## Fitur Utama (v1.2.0)

- **Arsitektur Tropis & Kebebasan Drafting Pro:** Dinding berantai + lengkung, lahan poligon bebas, `REC`, Dynamic Input, Marquee Multi-Select, direct wall/opening drag, **Kanopi Carport (Hollow + Alderon)**, **Tangga L & U + Auto-Void Lantai Atas (SNI)**, **Railing Balkon Kaca**, **Dinding Roster Beton Tropis**, **Topi-Topi Jendela otomatis**, profil **Atap Miring Satu Arah (*Mono-Pitch*)**, **garis potongan `A–A` & `B–B` yang bisa digeser langsung di Denah 2D**, serta **Modul Ruang Instan & Blok Kustom**.
- **Viewport 3D Enscape-Lite Ultra-Ringan (`3D`, shortcut `5`):** WebGL2 Cook-Torrance GGX PBR tanpa CDN — **2048×2048 PCF Soft Shadows**, **Screen-Space Ambient Occlusion (SSAO)**, **Warm Night Bloom** untuk lampu MEP malam hari (`06:00`–`22:00`), **Physical Sky Dome**, **14 Material PBR prosedural** termasuk **Lansekap Tropis Prosedural** (pohon Ketapang Kencana, semak pagar, stepping stone, trotoar & jalan aspal — file `.GLB` 2 lantai hanya **~349 KB**!), **Click-to-Select Material langsung di 3D**, 4 preset kamera + Walkthrough `WASD`, **`Foto HD` (`1920×1080` PNG)**, dan **1-Klik Rekam Video Tur `360°` (`.webm`)**.
- **RAB Pro Exact Decimal + Daftar Belanja Toko Bangunan (AHSP SNI) + Kurva-S:**
  - Sub-tampilan **`Belanja Material`** memecah RAB menjadi daftar belanja nyata: **Semen 50kg (sak), Pasir/Split/Batu Kali/Hebel (m³), Besi Beton Ø10-Ø12 & Ø8 (batang 12m + total kg), Kawat Bendrat (kg), Multipleks Bekisting (lembar), Granit/Keramik (dus), Gypsum, Baja Ringan C75/Reng, Cat Pail 20kg, Kabel NYM & Pipa PVC** — lengkap dengan **rasio Material vs Upah Tukang**, **Impor/Ekspor Katalog Harga AHSP CSV**, **Komparasi Baseline A vs B**, dan **Kurva-S + Termin 4 Tahap**.
- **Export Paket Gambar Kerja PBG/IMB 8 Lembar PDF 1.7 (`Export PDF` / `Proposal PDF`):**
  - *Lembar 1/8*: Denah Kerja Berskala 1:100/1:50 + Grid As + Arsir 45° + Kop Gambar.
  - *Lembar 2/8*: Jadwal Bukaan (Pintu, Jendela, Ventilasi) & Rincian RAB Exact Decimal.
  - *Lembar 3/8*: Denah Kelistrikan & Plumbing (MEP) + Rekap Titik & Panjang Pipa/Kabel.
  - *Lembar 4/8*: Tampak Depan & Potongan A–A (mengikuti garis potongan kustom).
  - *Lembar 5/8*: **Tampak Belakang, Tampak Samping Kiri, Tampak Samping Kanan & Potongan B–B** (grid 2×2).
  - *Lembar 6/8*: Denah Fondasi (Batu Kali, Sloof 15×20, Footplat Cakar Ayam) & Grid As Bangunan.
  - *Lembar 7/8*: **Rencana Atap (Overstek & Kuda-Kuda Baja Ringan) + 4 Detail Penulangan Beton Bertulang SNI (KP 15×15, K1 20×20, Sloof 15×20, Footplat FP1 80×80)**.
  - *Lembar 8/8*: **Proposal Proyek Klien**, Kepatuhan PBG (`KDB`/`KLB`/`KDH`/`GSB`), **Grafik Kurva-S Vektor**, Rekomendasi Termin, Ringkasan Belanja SNI & Kolom Tanda Tangan.
- **Multi-Proyek Workspace Manager, Snapshot Revisi & Share Link Klien:** Simpan/buka/duplikat banyak proyek lokal, snapshot `Rev 1 / Rev 2 / Final`, link pratinjau Read-Only tanpa backend (`#share=gz:...`), serta Offline-First PWA (`ortho-v1.2.0`).
- **AI-Native MCP v1.2 Server:** 11 tool MCP siap pakai termasuk `plan_pbg`, `plan_shopping`, `plan_schedule`, `plan_set_material` — lihat [MCP.md](MCP.md).

## Cara Menjalankan & Build Rilis

```powershell
# 1. Build, uji 40 blood test, & paketkan rilis portable v1.2.0 dalam 1 perintah
powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1

# 2. Atau jalankan server lokal pengembangan
bun web\server.ts
# Buka http://localhost:4173
```
