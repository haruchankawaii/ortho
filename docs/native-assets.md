# Katalog Ortho Desktop

Paket berisi 50 model GLB dengan total 89.362 segitiga. Sebanyak 44 model menyertakan peta albedo berulang. Pada tampilan detail, renderer native memakai koordinat UV model untuk membaca peta tersebut, lalu mengalikan hasilnya dengan warna dasar material. Sorotan mengikuti sudut kamera, normal permukaan, kekasaran dan faktor metalik. Enam model lainnya memakai parameter material tanpa gambar albedo.

Di bangunan dan tapak, pola ubin, lantai kayu, atap, rumput dan air dihitung dalam koordinat dunia. Tekstur furnitur tetap melekat pada objek saat dipindahkan, diputar atau dicerminkan. Saat menggeser kamera, aplikasi sementara memakai warna dasar dan pencahayaan yang lebih sederhana.

## Verifikasi

- Blender 4.5 membaca kembali setiap GLB. Pemeriksaan geometri dan profil render lulus pada 50 model. Tidak ada komponen yang terdeteksi melayang atau bidang yang bertumpuk searah pada toleransi 0,2 mm. Pemeriksaan kontak menggunakan toleransi 2 mm.
- Batas minimum dan maksimum setiap sumbu dipertahankan dari sumber hingga toleransi 0,001 mm. Pivot, orientasi dan kunci katalog lama tetap berlaku. Dimensi fisik katalog bisa berbeda dari batas mesh asli.
- Peringatan simpul ganda dan UV saling menimpa diterima karena ekspor memisahkan normal di tepi tajam dan memakai UV berulang berskala meter. UV tersebut tidak ditujukan untuk pemanggangan peta cahaya unik. Sebagian sisi tertutup bertemu saling membelakangi pada sambungan komponen. AC, lampu gantung dan wastafel memiliki ketinggian awal sesuai titik pasang lama.
- Untuk mengulangi pembuatan, gunakan berkas sumber sebelum perincian di commit 240a70c. Jalankan Blender di latar belakang dengan skrip `scripts/refine_assets.py`, parameter `--source` dan `--out` pada dua direktori terpisah. Jalankan `scripts/render_asset_thumbs.py` dengan variabel `ORTHO_MODEL_DIR` dan `ORTHO_THUMB_DIR` untuk membuat pratinjau.
- Setiap model mempunyai pratinjau WebP 280 × 196 hasil render Blender. Executable Windows menyimpan 50 GLB dan satu tabel pratinjau. Panel katalog memakai ulang paling banyak 12 slot gambar.
- Dari direktori paket, `OrthoStudio.exe --check-assets` mengembalikan kode 0 setelah membaca 50 model dan 50 pratinjau. Kode 10 ditambah indeks menunjukkan GLB pertama yang gagal. Kode 100 ditambah indeks menunjukkan pratinjau pertama yang gagal. Kode 160 menunjukkan jumlah model bertekstur yang terbaca berbeda dari 44.

## Inventaris

| ID | Segitiga | Tekstur | KiB |
|---|---:|---:|---:|
| `ac_split` | 372 | 0 | 27.2 |
| `bathtub_freestanding` | 618 | 1 | 42.0 |
| `bbq_grill_station` | 1124 | 2 | 81.8 |
| `bed_king` | 6092 | 2 | 226.8 |
| `bed_queen` | 5984 | 2 | 223.6 |
| `bed_single` | 2196 | 3 | 176.5 |
| `bookshelf_credenza` | 2224 | 2 | 192.4 |
| `bunk_bed` | 1668 | 2 | 119.7 |
| `car_suv_modern` | 5872 | 1 | 233.4 |
| `carport_car` | 5872 | 1 | 233.3 |
| `coffee_table_rug` | 540 | 3 | 65.2 |
| `dining_table_4` | 4774 | 3 | 196.0 |
| `dining_table_6` | 2012 | 3 | 140.2 |
| `fence_wood_slat_panel` | 1036 | 2 | 72.1 |
| `fish_pond_koi` | 1272 | 2 | 86.2 |
| `floor_lamp` | 768 | 2 | 53.9 |
| `foyer_shoe_bench` | 1248 | 2 | 90.5 |
| `fridge_double` | 608 | 0 | 40.5 |
| `garden_lamp_bollard` | 384 | 1 | 32.1 |
| `indoor_dry_garden` | 800 | 3 | 71.7 |
| `indoor_plant` | 2974 | 3 | 184.2 |
| `kitchen_island` | 1852 | 2 | 124.4 |
| `kitchen_l_set` | 1064 | 2 | 80.1 |
| `kitchen_sink` | 860 | 2 | 71.1 |
| `kitchen_stove` | 848 | 2 | 70.0 |
| `laundry_washer` | 1084 | 1 | 68.2 |
| `mini_gazebo` | 704 | 3 | 71.3 |
| `motorcycle_scooter` | 1804 | 1 | 94.8 |
| `outdoor_lounge` | 1926 | 2 | 164.8 |
| `outdoor_patio_set` | 2308 | 2 | 118.1 |
| `palm_pot` | 2452 | 2 | 122.8 |
| `pendant_lamp` | 532 | 0 | 27.9 |
| `pergola_louvre_alu` | 412 | 0 | 28.7 |
| `pergola_wood` | 1372 | 1 | 106.6 |
| `scooter_motorbike` | 3028 | 2 | 177.9 |
| `shower_tray` | 444 | 0 | 27.7 |
| `sofa_3seat` | 4232 | 3 | 162.5 |
| `sofa_l_shape` | 864 | 2 | 71.0 |
| `study_desk_shelf` | 1804 | 2 | 135.9 |
| `toilet_seated` | 1718 | 0 | 68.8 |
| `tree_frangipani` | 980 | 3 | 84.9 |
| `tree_palm_tropical` | 1236 | 3 | 101.2 |
| `tv_console` | 828 | 2 | 70.6 |
| `tv_wall_panel` | 716 | 2 | 63.2 |
| `vanity_mirror` | 1232 | 2 | 83.2 |
| `vertical_garden` | 2416 | 1 | 130.9 |
| `wardrobe` | 988 | 1 | 67.2 |
| `washbasin` | 728 | 2 | 61.2 |
| `water_heater` | 684 | 1 | 66.7 |
| `work_desk` | 1808 | 2 | 141.0 |
