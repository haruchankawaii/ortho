# Ortho AI Copilot — Panduan Integrasi MCP (`ortho mcp`)

**Ortho** menyertakan server **Model Context Protocol (MCP)** bawaan berbasis stdio (`pkg/mcp` + `pkg/mcp/stdio` di Blood).
Dengan `ortho mcp`, agen AI (Claude Desktop, Cursor, Antigravity, dll.) dapat membuat denah rumah dari nol atau menghasilkan 3 variasi parametrik otomatis, mengedit dinding/kolom/bukaan/MEP/lantai/atap, memverifikasi kelayakan arsitektur hingga `0 error`, menghitung RAB presisi Rupiah, dan mengekspor **Paket Tukang 4 Lembar PDF + CSV Excel + 3D `.GLB`/`.OBJ`** secara langsung.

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

## 3. Daftar Tool MCP Tersedia

| Tool | Fungsi | Argumen Utama |
|---|---|---|
| `plan_preset` | Buat dokumen `.ortho.json` dari preset (`tipe45`, `tipe70`, `tipe36`, `studio`, `empty`) | `preset`, `out_path` |
| `plan_generate` | Hasilkan 3 variasi denah parametrik valid (`0 ERR`) dari ukuran lahan, kamar, lantai, & carport, lalu simpan variasi terpilih | `lot_width_mm`, `lot_depth_mm`, `bedrooms`, `floors`, `has_carport?`, `zone?`, `variant_index?`, `out_path` |
| `plan_inspect` | Inspeksi lengkap: info lantai, daftar ruang (`m2`), hasil linter `ARCH001`–`ARCH008`, & rincian RAB | `path` |
| `plan_apply` | Terapkan satu perintah `EditCmd` secara deterministik (dinding, persegi, modul ruang instan `PlaceRoomModule`, fillet, mirror, kolom, bukaan, furnitur, MEP, atap, harga kustom, multi-lantai) | `path`, `cmd` |
| `plan_lint` | Jalankan audit arsitektur & MEP (`ARCH001`–`ARCH008`) | `path` |
| `plan_rab` | Hitung estimasi RAB lintas lantai (termasuk fondasi & rangka baja ringan C75/reng; opsional override `zone`) | `path`, `zone?` |
| `plan_export` | Ekspor **Paket Tukang & 3D**: `pdf` (5 lembar A4/A3: Denah, RAB, MEP, Tampak/Potongan, & Fondasi/Grid As), `png` (HD 2400px), `svg`, `dxf` (R12 + `S-GRID`/`S-FNDN`/`S-ROOF`), `csv` (Excel/Sheets), `obj` (3D Wavefront), `glb` (3D glTF 2.0 PBR) | `path`, `format`, `out_path`, `paper?` |

---

## 4. Contoh Resep Workflow AI Copilot

### Resep A — Prompt ke Paket Tukang 2 Lantai + RAB Excel
1. `plan_preset`: `{"preset": "tipe70", "out_path": "proyek-villa.ortho.json"}`
2. `plan_apply` (ubah harga bata ringan sesuai toko lokal):
   ```json
   {
     "path": "proyek-villa.ortho.json",
     "cmd": { "SetPriceOverride": { "sku": "wall_hebel_100", "unit_price_idr": 230000 } }
   }
   ```
3. `plan_apply` (pindah ke Lantai 2 & audit):
   ```json
   { "path": "proyek-villa.ortho.json", "cmd": { "SwitchFloor": { "floor_index": 1 } } }
   ```
4. `plan_lint`: `{"path": "proyek-villa.ortho.json"}` -> pastikan `error_count == 0`.
5. `plan_export`:
   - `{"path": "proyek-villa.ortho.json", "format": "pdf", "out_path": "paket-tukang-A3.pdf", "paper": "A3"}`
   - `{"path": "proyek-villa.ortho.json", "format": "csv", "out_path": "rab-proyek.csv"}`
   - `{"path": "proyek-villa.ortho.json", "format": "dxf", "out_path": "denah-autocad.dxf"}`

### Resep B — Menambah Ruang Persegi + Auto-Kolom + Titik Lampu
```json
{ "AddWallRect": { "a": {"x":0,"y":0}, "b": {"x":3000,"y":3000}, "thickness_mm": 150, "height_mm": 3200, "kind": "Hebel100" } }
{ "AutoPlaceColumns": { "kind": "Praktis150", "max_span_mm": 3500 } }
{ "PlaceMepNode": { "pos": {"x":1500,"y":1500}, "kind": "LightPoint", "circuit": "G1" } }
```
