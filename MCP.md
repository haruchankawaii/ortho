# Ortho AI Copilot - Panduan Integrasi MCP v5.3 (`ortho mcp`)

**Ortho v5.3** menyertakan server **Model Context Protocol (MCP)** bawaan berbasis stdio (`pkg/mcp` + `pkg/mcp/stdio` di Blood `0.0.30`).
Dengan `ortho mcp`, agen AI (Claude Desktop, Cursor, Antigravity, dll.) dapat merancang denah (8 preset termasuk Ruko 2 Lt, Rumah Hook 3 KT & Villa Tropis Bali), memasang 10 jenis bukaan termasuk 4 bukaan modern pro (`DoorBifold`, `DoorPivot`, `WindowCorner`, `LouverVent`), membuat objek arsitektur 3D bebas (`CustomSolid`) & bukaan melengkung (`Arch Top`), mengatur fase renovasi (`New` / `Existing` / `Demolish`) dan merangkum biaya bongkaran lewat **`plan_renovation`**, menjalankan audit **PBG (`KDB`/`KLB`/`KDH`/`GSB`)**, **Iklim Tropis (`WFR` & Ventilasi Silang)**, **Struktur SNI (`STR001` sampai `STR004`)**, **Kolisi Interior (`INT001`)**, dan **Daya PLN / Grup MCB**, menghitung RAB, **Daftar Belanja Toko Bangunan AHSP SNI**, **Bar Bending Schedule (BBS 12m)**, & **Kurva-S**, serta mengekspor **Paket PBG/IMB 12 Lembar PDF**, **Blueprint DED 6 Lembar PDF/SVG (Cyanotype / Mono)**, **Excel `.XLSX` 6-Sheet Berumus Hidup (+ BOQ Interior 1:1)**, **Open-BIM `.IFC`**, **3D Studio Pro `.GLB`**, dan **3D X-Ray Struktur & MEP `.GLB` (`glb_xray`)** secara langsung.

---

## 1. Konfigurasi Klien MCP

```json
{
  "mcpServers": {
    "ortho": {
      "command": "C:\\Users\\<USER>\\Desktop\\ortho\\dist\\ortho.exe",
      "args": ["mcp"]
    }
  }
}
```

---

## 2. Daftar Tool MCP v5.3 Tersedia (20 Tools)

| Tool | Fungsi | Argumen Utama |
|---|---|---|
| `plan_preset` | Buat `.ortho.json` dari 8 preset (`tipe45`, `tipe70`, `ruko2lt`, `hook8x14`, `villa`, `tipe36`, `studio`, `empty`) | `preset`, `out_path` |
| `plan_generate` | Simpan opsi pertama yang lolos pemeriksaan semua lantai. Bila tidak ada opsi, kembalikan galat dan pertahankan file tujuan | `lot_width_mm`, `lot_depth_mm`, `bedrooms`, `floors`, `has_carport?`, `zone?`, `roof_style?`, `out_path` |
| `plan_inspect` | Inspeksi lengkap: lantai, jumlah `custom_solids`, daftar ruang (`m2`), linter `ARCH001`..`ARCH009`, & RAB | `path` |
| `plan_apply` | Terapkan `EditCmd` (`AddWall`, `AddWallRect`, `AddArcWall`, `SetWallArc`, `FilletWallsRadius`, `MoveWall`, `TransformSelection`, `SetEntityPhase`, `SetRenoView`, `SetRoofConfig`, `SetExteriorStyle`, `SetCanopyStyle`, `SetStairStyle`, `SaveCameraBookmark`, `DeleteCameraBookmark`, `PlaceMillwork`, `DeleteMillwork`, `PlaceCustomSolid`, `UpdateCustomSolid`, `DeleteCustomSolid`, `SetOpeningArchTop`, `ApplyArchTheme`, `SetArchStyle`, `SetWallPaint`, `SetWallFinish`, `SetRoofFinish`, `SetRoofStyle`, `PlaceFixture` termasuk `SteppingPath`, `SetFixtureAsset`, `PlaceRoomModule`, `AutoPlaceColumns`, `PlaceOpening` termasuk `DoorBifold`/`DoorPivot`/`WindowCorner`/`LouverVent`, `UpdateOpening`, `PlaceMepNode`, `AutoRouteMep`, `SetSiteContour`, `SetRoomElevation`, `SetRoomCeiling`, `SetSectionCuts`, `SetStudioBadge`, `SetLotPolygon`, `SetPriceOverride`, `SetInteriorPrice`, `AddFloor`, `SwitchFloor`) | `path`, `cmd` |
| `plan_lint` | Audit arsitektur, ergonomi tangga, kolisi furnitur & MEP (`ARCH001`..`ARCH009`, `INT001`) | `path` |
| `plan_pbg` | Audit tata ruang **PBG Indonesia** (`KDB <= 60%`, `KLB <= 1.20`, `KDH >= 15%`, `GSB >= 3.0m`) | `path` |
| `plan_climate` | Analisis **Iklim Tropis**: rasio cahaya alami **WFR SNI (>= 10%)**, jalur **ventilasi silang**, paparan panas **Barat**, & skor kenyamanan 0..100 | `path` |
| `plan_structure` | Audit **Struktur SNI 2847**: deteksi *floating column* lintas lantai (`STR001`), bentang dinding > 4.5m (`STR002`), sudut tanpa kolom (`STR003`), serta sizing awal Balok Induk (`L/12`), Balok Anak (`L/15`), Kolom, Pelat Lantai (`L/30`), & Footplat (`STR004`) | `path` |
| `plan_mep_summary` | Kalkulator beban listrik `VA`, rekomendasi paket **PLN (`900` sampai `7700 VA`)**, grup **MCB PUIL**, serta total panjang kabel & pipa air lintas lantai | `path` |
| `plan_lighting` | Audit pencahayaan **SNI 03-6575 (Lux)** per ruang, gaya plafon (`drop_cove`, `coffered`, `wood`, `flat`), jumlah titik lampu, & rekomendasi LED | `path` |
| `plan_hvac_water` | Estimasi beban pendinginan **AC Tropis (`BTU/h` & `0.5..2.5 PK` per ruang)**, kapasitas **Toren Air Bersih (`L`)**, **Water Heater (`L`)**, & audit jarak **Septic Tank SNI 2398 (`SEP001`)** | `path` |
| `plan_rab` | RAB seluruh lantai. `total_idr` untuk bangunan, `interior.items` untuk perincian aset, `interior.total_idr` untuk interior, dan `combined_total_idr` untuk keduanya | `path`, `zone?` |
| `plan_proposal_terms` | Hitung **Proposal Penawaran Komersial** (Subtotal RAB + Fee Kontraktor `%` + Contingency `%` + PPN `%`) & **Jadwal Pembayaran 5 Termin** (30% / 30% / 25% / 10% / 5%) dalam Rupiah eksak | `path`, `zone?`, `fee_pct?`, `contingency_pct?`, `ppn_pct?` |
| `plan_renovation` | Ringkasan fase renovasi (`New` / `Existing` / `Demolish`) lintas lantai + total biaya bongkaran, angkutan puing, pekerjaan baru, & grand total RAB | `path` |
| `plan_shopping` | Konversi RAB ke **Daftar Belanja Toko Bangunan (AHSP SNI)** (sak semen, m3 pasir/split/hebel, batang besi & kg, pail cat, dll.) + pemisahan **Material vs Upah Tukang** | `path` |
| `plan_schedule` | Jadwal pelaksanaan 7 tahap, durasi minggu, tim tukang & data kumulatif **Kurva-S** | `path` |
| `plan_set_material` | Ubah finishing dinding (`PlasterWhite`, `WarmCream`, `ExposedConcrete`, `TerracottaBrick`, `WoodSlats`, `FlutedPanel`, `AndesiteStone`) dan/atau atap (`terracotta`, `charcoal`, `slate`) | `path`, `wall_id?`, `finish?`, `roof_finish?` |
| `plan_room_void_skylight` | Wizard 1-klik untuk mengubah ruangan menjadi **Void Mezzanine 3D** (`floor_void` dengan railing kaca otomatis) atau memasang **Lubang Skylight Atap Nyata** | `path`, `room_name`, `action?` (`toggle_void` / `add_skylight`) |
| `plan_mep_3d_summary` | Ringkasan utilitas **MEP 3D lintas lantai**: kapasitas **Toren Air SNI 8153**, jumlah pasangan **Unit AC Outdoor**, total BTU/PK, jumlah **shaft pipa vertikal**, & skylight | `path` |
| `plan_export` | Ekspor multi-format (`lang: "id"` atau `"en"`): `pdf` (**12 lembar** A4/A3), `blueprint_pdf` (**7 lembar Blueprint DED** `cyanotype`/`mono`), `blueprint_svg` (lembar spesifik `plan`/`iso3d`/`elevations`/`structure`/`mep`/`renovation`/`details`), `xlsx` (**Excel 6-sheet berumus + BOQ Interior 1:1 + BBS**), `ifc` (**Open-BIM IFC4**), `png`, `svg`, `dxf`, `csv`, `shopping_csv`, `schedule_csv`, `obj`, `glb`, `glb_xray` (**3D X-Ray Struktur & MEP**) | `path`, `format`, `out_path`, `paper?`, `style?`, `sheets?`, `lang?` |

## 3. Validasi penempatan

Gunakan `PlaceAsset` untuk memasang model katalog dan ukurannya dalam satu `plan_apply`. Contoh berikut memakai satuan milimeter dan derajat.

```json
{
  "path": "rumah.ortho.json",
  "cmd": {
    "PlaceAsset": {
      "pos": { "x": 2500, "y": 3200 },
      "width_mm": 2480, "depth_mm": 1640, "rot_deg": 15,
      "kind": "Sofa3Seat", "asset_id": "sofa_l_shape", "label": "Sofa L"
    }
  }
}
```

Jika perintah ditolak, file tetap utuh. Untuk mengaudit dokumen yang ada, panggil `plan_lint` atau jalankan `ortho lint rumah.ortho.json --json`. Keduanya menyediakan `placement_conflicts` untuk lantai aktif. Setiap entri menjelaskan konflik pertama pada satu objek, termasuk `floor_index` mulai dari nol, `object_id`, `obstacle_id`, area, profil, jarak aktual dan jarak yang diperlukan. Nilai negatif menunjukkan penetrasi. Gunakan `shift.x` dan `shift.y` sebagai perpindahan relatif dalam mm hanya bila `shift_valid` bernilai `true`. Periksa ulang setelah perubahan dokumen.
