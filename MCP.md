# Ortho AI Copilot — Panduan Integrasi MCP v1.0 (`ortho mcp`)

**Ortho v1.0** menyertakan server **Model Context Protocol (MCP)** bawaan berbasis stdio (`pkg/mcp` + `pkg/mcp/stdio` di Blood).
Dengan `ortho mcp`, agen AI (Claude Desktop, Cursor, Antigravity, dll.) dapat membuat denah rumah dari nol atau menghasilkan 3 variasi parametrik otomatis, mengedit dinding/lengkung/kolom/bukaan/material/MEP/lantai/atap, memverifikasi kelayakan arsitektur (`ARCH001`–`ARCH008`) & **PBG Indonesia (`KDB`/`KLB`/`KDH`/`GSB`)**, menghitung RAB presisi Rupiah & **Jadwal Kurva-S**, serta mengekspor **Paket Tukang & Proposal 6 Lembar PDF + CSV Excel + Kurva-S CSV + 3D PBR `.GLB`/`.OBJ`** secara langsung.

---

## 1. Build Binary Native

```powershell
blood build ortho_cli.main -o dist\ortho.exe
```

Verifikasi binary berjalan normal:

```powershell
.\dist\ortho.exe --help
```

---

## 2. Konfigurasi Klien MCP

Ganti `C:\\Path\\To\\ortho\\dist\\ortho.exe` dengan path absolut binary `ortho.exe` di mesin Anda.

### Claude Desktop (`claude_desktop_config.json`) / Cursor (`.cursor/mcp.json`) / Antigravity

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

## 3. Daftar Tool MCP v1.0 Tersedia (10 Tools)

| Tool | Fungsi | Argumen Utama |
|---|---|---|
| `plan_preset` | Buat dokumen `.ortho.json` dari preset (`tipe45`, `tipe70`, `tipe36`, `studio`, `empty`) | `preset`, `out_path` |
| `plan_generate` | Hasilkan variasi denah parametrik valid (`0 ERR`) dari ukuran lahan, kamar, lantai, & carport | `lot_width_mm`, `lot_depth_mm`, `bedrooms`, `floors`, `has_carport?`, `zone?`, `out_path` |
| `plan_inspect` | Inspeksi lengkap: info lantai, daftar ruang (`m2`), hasil linter `ARCH001`–`ARCH008`, & rincian RAB | `path` |
| `plan_apply` | Terapkan satu perintah `EditCmd` secara deterministik (`AddWall`, `AddWallRect`, `AddArcWall`, `MoveWall`, `TransformSelection`, `PlaceRoomModule`, `FilletWalls`, `MirrorPlan`, `AutoPlaceColumns`, `PlaceOpening`, `PlaceFixture`, `PlaceMepNode`, `SetWallFinish`, `SetRoofFinish`, `SetLotPolygon`, `SetPriceOverride`, `AddFloor`, `SwitchFloor`, `SetRoomMeta`) | `path`, `cmd` |
| `plan_lint` | Jalankan audit arsitektur & MEP (`ARCH001`–`ARCH008`) | `path` |
| `plan_pbg` | Jalankan audit kepatuhan tata ruang **PBG Indonesia** (`KDB <= 60%`, `KLB <= 1.20`, `KDH >= 15%`, `GSB >= 3.0m`) lintas lantai | `path` |
| `plan_rab` | Hitung estimasi RAB lintas lantai (fondasi, struktur, dinding, cladding, lantai, baja ringan C75/reng, bukaan, MEP; opsional `zone`) | `path`, `zone?` |
| `plan_schedule` | Bangun jadwal pelaksanaan 7 tahap, estimasi durasi minggu/bulan, rekomendasi tim tukang, & data kumulatif **Kurva-S** | `path` |
| `plan_set_material` | Ubah finishing dinding (`PlasterWhite`, `WarmCream`, `ExposedConcrete`, `TerracottaBrick`, `WoodSlats`, `AndesiteStone`) dan/atau warna atap (`terracotta`, `charcoal`, `slate`) — langsung tersinkron ke 2D, 3D PBR & RAB | `path`, `wall_id?`, `finish?`, `roof_finish?` |
| `plan_export` | Ekspor **Paket Tukang & Proposal**: `pdf` (**6 lembar** A4/A3: Denah, RAB, MEP, Tampak/Potongan, Fondasi & Proposal/Kurva-S), `png` (HD 2400px), `svg`, `dxf` (R12 + `S-GRID`/`S-FNDN`/`S-ROOF`), `csv` (RAB Excel), `schedule_csv` (Kurva-S Excel), `obj` (3D Wavefront), `glb` (3D PBR glTF 2.0) | `path`, `format`, `out_path`, `paper?` |

---

## 4. Contoh Resep Workflow AI Copilot

### Resep A — Prompt ke Paket Proposal 6 Lembar + 3D PBR + Audit PBG
1. `plan_preset`: `{"preset": "tipe70", "out_path": "proyek-villa.ortho.json"}`
2. `plan_set_material`: `{"path": "proyek-villa.ortho.json", "wall_id": 1, "finish": "AndesiteStone", "roof_finish": "charcoal"}`
3. `plan_pbg`: `{"path": "proyek-villa.ortho.json"}` -> cek `kdb_pct_x10`, `klb_x100`, `kdh_pct_x10`, `front_setback_mm`.
4. `plan_schedule`: `{"path": "proyek-villa.ortho.json"}` -> baca total minggu, tim tukang, & bobot Kurva-S.
5. `plan_export`:
   - `{"path": "proyek-villa.ortho.json", "format": "pdf", "out_path": "paket-tukang-6lembar.pdf", "paper": "A4"}`
   - `{"path": "proyek-villa.ortho.json", "format": "schedule_csv", "out_path": "kurva-s.csv"}`
   - `{"path": "proyek-villa.ortho.json", "format": "glb", "out_path": "villa-3d-pbr.glb"}`
