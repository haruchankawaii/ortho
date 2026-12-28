# Ortho AI Copilot — Panduan Integrasi MCP v2.0 (`ortho mcp`)

**Ortho v2.0** menyertakan server **Model Context Protocol (MCP)** bawaan berbasis stdio (`pkg/mcp` + `pkg/mcp/stdio` di Blood).
Dengan `ortho mcp`, agen AI (Claude Desktop, Cursor, Antigravity, dll.) dapat merancang denah (8 preset termasuk Ruko 2 Lt, Rumah Hook 3 KT & Villa Tropis Bali), memasang elemen tropis, mengganti material dinding/atap, mengaudit **PBG (`KDB`/`KLB`/`KDH`/`GSB`)** & **Iklim Tropis (`WFR` & Ventilasi Silang)**, menghitung RAB, **Daftar Belanja Toko Bangunan AHSP SNI**, & **Kurva-S**, serta mengekspor **Paket Gambar Kerja PBG/IMB 8 Lembar PDF + CSV + 3D ArchViz Watertight `.GLB`** secara langsung.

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

## 2. Daftar Tool MCP v2.0 Tersedia (12 Tools)

| Tool | Fungsi | Argumen Utama |
|---|---|---|
| `plan_preset` | Buat `.ortho.json` dari 8 preset (`tipe45`, `tipe70`, `ruko2lt`, `hook8x14`, `villa`, `tipe36`, `studio`, `empty`) | `preset`, `out_path` |
| `plan_generate` | Hasilkan denah parametrik valid (`0 ERR`) dari ukuran lahan, kamar, lantai, & carport | `lot_width_mm`, `lot_depth_mm`, `bedrooms`, `floors`, `has_carport?`, `zone?`, `out_path` |
| `plan_inspect` | Inspeksi lengkap: lantai, daftar ruang (`m2`), linter `ARCH001`–`ARCH008`, & RAB | `path` |
| `plan_apply` | Terapkan `EditCmd` (`AddWall`, `AddWallRect`, `AddArcWall`, `MoveWall`, `TransformSelection`, `SetSectionCuts`, `PlaceRoomModule`, `PlaceFixture`, `AutoPlaceColumns`, `PlaceOpening`, `PlaceMepNode`, `SetWallFinish`, `SetRoofFinish`, `SetRoofStyle`, `SetLotPolygon`, `SetPriceOverride`, `AddFloor`, `SwitchFloor`) | `path`, `cmd` |
| `plan_lint` | Audit arsitektur & MEP (`ARCH001`–`ARCH008`) | `path` |
| `plan_pbg` | Audit tata ruang **PBG Indonesia** (`KDB <= 60%`, `KLB <= 1.20`, `KDH >= 15%`, `GSB >= 3.0m`) | `path` |
| `plan_climate` | Analisis **Iklim Tropis**: rasio cahaya alami **WFR SNI (≥ 10%)**, jalur **ventilasi silang**, paparan panas **Barat**, & skor kenyamanan 0–100 | `path` |
| `plan_rab` | Hitung estimasi RAB eksak lintas lantai | `path`, `zone?` |
| `plan_shopping` | Konversi RAB → **Daftar Belanja Toko Bangunan (AHSP SNI)** (sak semen, m³ pasir/split/hebel, batang besi & kg, pail cat, dll.) + pemisahan **Material vs Upah Tukang** | `path` |
| `plan_schedule` | Jadwal pelaksanaan 7 tahap, durasi minggu, tim tukang & data kumulatif **Kurva-S** | `path` |
| `plan_set_material` | Ubah finishing dinding (`PlasterWhite`, `WarmCream`, `ExposedConcrete`, `TerracottaBrick`, `WoodSlats`, `AndesiteStone`) dan/atau atap (`terracotta`, `charcoal`, `slate`) | `path`, `wall_id?`, `finish?`, `roof_finish?` |
| `plan_export` | Ekspor **Paket PBG/IMB & Proposal**: `pdf` (**8 lembar** A4/A3), `png`, `svg`, `dxf`, `csv` (RAB), `shopping_csv` (Belanja SNI), `schedule_csv` (Kurva-S), `obj`, `glb` (3D ArchViz) | `path`, `format`, `out_path`, `paper?` |
