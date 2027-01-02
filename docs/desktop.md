# Ortho Studio untuk Windows x64

Ekstrak arsip lalu buka **OrthoStudio.exe**. Seluruh katalog model ikut di dalam executable. Aplikasi berjalan lokal tanpa browser, Bun, server, Blender maupun instalasi Blood. Versi ini diuji di Windows x64 dengan Direct3D 12 dan DirectWrite.

Aplikasi membuka contoh vila tropis. Tekan **2** untuk melihat bangunan, lalu pilih **Potongan 1,35 m** di panel Properti untuk melihat interior lantai aktif. Pilih **Struktur & MEP** untuk memeriksa struktur dan instalasi. Tekan **1** untuk kembali menggambar.

## Menggambar dan mengubah denah

- Pilih **Baru** untuk memulai dari denah kosong atau contoh. **Generator** mencari opsi sesuai lahan, jumlah kamar, lantai dan carport. Bila hasil kosong, ubah parameter dan jalankan lagi.
- Perintah **Dinding** memakai dua titik. **Ruang** memakai dua sudut yang berlawanan. Tempatkan pintu dan jendela di dinding. Ukuran properti memakai milimeter.
- Pilih **Furnitur** untuk melihat gambar model dan ukuran tapaknya dalam mm. Gunakan roda tetikus di atas katalog atau panah halaman. Klik model, tekan **R** untuk memutar lalu klik posisi pada denah. Perhatikan pesan benturan dan jarak bebas.
- **Pilih** memungkinkan pemindahan objek. Klik nilai di panel properti untuk mengedit lalu tekan **Enter**. Buka **Lapisan** untuk mengatur tampilan, kisi dan snap. Anggaran serta temuan pemeriksaan diperbarui saat denah berubah.
- Harga satuan item RAB dan harga interior dapat disimpan di proyek. Periksa harga setempat dan asumsi perhitungan sebelum menggunakan estimasi.

| Tindakan | Kontrol |
|---|---|
| Pilih, geser, gambar dinding, gambar ruang | V, H, W, B |
| Pintu, jendela, kolom, furnitur, instalasi | D, J, K, F, L |
| Dimensi, catatan, ukur, hapus | I, T, M, E |
| Geser tampilan, zoom, paskan | Tombol tengah dan seret, roda, Home |
| Geser objek yang dipilih | Tombol panah untuk satu langkah kisi, Shift dan panah untuk sepuluh langkah |
| Putar, duplikasi, hapus pilihan | R, Ctrl+D, Delete |
| Snap objek, mode ortogonal, batal | F3, F8, Esc |
| Urungkan, ulangi | Ctrl+Z, Ctrl+Y |
| Lompat ke tindakan terdahulu | Ctrl+H, lalu pilih baris |
| Perintah CAD | Ctrl+K atau Enter, ketik perintah, Enter |
| Baru, buka, simpan, simpan sebagai, ekspor | Ctrl+N, Ctrl+O, Ctrl+S, Ctrl+Shift+S, Ctrl+E |
| Denah, model, orbit | 1, 2, seret kiri dalam model |

Baris perintah menerima `W`, `REC`, `D 90` untuk pintu 90 cm, `OPEN` atau `SAVE` diikuti lokasi berkas, dan perintah `EditCmd` dalam JSON. Gunakan **Simpan sebagai** bila ingin menjaga berkas asal.

## Berkas dan keluaran

Buka proyek `.ortho.json` atau `.ortho.zip` melalui **Buka**, seret berkas ke ikon aplikasi di Explorer, atau berikan lokasi berkas sebagai argumen pertama. Impor DXF dan IFC menghasilkan proyek baru. Tanda bintang di judul menandai perubahan yang belum disimpan. Jika isi berkas asal telah berubah di luar Ortho, gunakan **Simpan sebagai** dengan nama lain.

### Pemulihan dan pustaka

Ortho menjadwalkan salinan otomatis sekitar setengah detik setelah perubahan pertama dan menyertakan perubahan berikutnya sampai waktu penulisan. Setelah aplikasi berhenti mendadak, buka kembali tanpa argumen berkas. Pilih judul di **Pemulihan**, pilih **Pulihkan salinan**, lalu simpan dengan nama baru. **Baru → Pemulihan** juga membuka daftar tersebut. Menutup panel tidak menghapus salinan. Simpan, atau pilih **Lanjut tanpa simpan** untuk meninggalkan perubahan.

**Baru → Proyek lokal → Simpan proyek baru** membuat berkas di `%LOCALAPPDATA%\Ortho\Studio` dan mengarahkan penyimpanan berikutnya ke sana. Klik judul untuk membuka rincian, menduplikasi, atau menghapus salinan yang tidak aktif. Tanggal pustaka menggunakan UTC. Simpan juga salinan di luar perangkat untuk cadangan.

### Revisi dan pertukaran proyek

- **Baru → Revisi proyek → Tandai revisi** menyimpan keadaan denah di riwayat proyek. Beri nama dan tekan Enter. Maksimum 20 revisi baru per bundel. **Bandingkan denah** menandai dinding baru dengan hijau, dinding yang hilang dengan merah, serta menampilkan perubahan RAB bangunan. Perbandingan mengikuti lantai aktif. **Pulihkan revisi** dapat diurungkan.
- Riwayat tindakan **Ctrl+H** berlaku selama sesi. Klik langkah untuk kembali ke sana. Mengedit setelah kembali akan menghapus cabang pengulangan.
- Simpan revisi sebagai proyek lokal atau ZIP. **Ekspor → Proyek portabel** membuat salinan tanpa mengganti tujuan simpan. Format yang didukung mengikuti ZIP STORE versi web, tanpa kompresi, hingga 128 MiB dan 512 entri. Lampiran seperti tekstur atau GLB pribadi ikut disimpan. Tampilan model belum memakai semua jenis lampiran.
- Di **Properti** pilih wilayah harga, atur skala cetak dan isi identitas studio untuk PDF. Gunakan panah halaman di bawah panel bila pilihan tidak terlihat.

Menu **Ekspor** mencakup PDF A4/A3, gambar kerja, SVG, PNG, DXF, IFC, XLSX, CSV, GLB, OBJ dan laporan JSON. GLB dan OBJ bangunan memakai geometri parametrik ekspor. Pencahayaan dan detail permukaan yang terlihat di viewport tidak ikut diekspor.

## Grafis dan cakupan

Renderer Blood menghitung kedalaman, bayangan matahari, tekstur bangunan dan pemetaan UV furnitur pada CPU. Saat mengorbit atau menggeser kamera, resolusi diturunkan sementara. Setelah gerakan selesai, detail kembali ditampilkan sesuai pengaturan **Cahaya & tekstur**. Nonaktifkan pengaturan ini untuk beban yang lebih ringan. [Inventaris aset](native-assets.md) menjelaskan material, dimensi dan pemeriksaan model.

Penyuntingan objek berlangsung di denah 2D. Desktop belum mencakup seluruh fitur Web Studio, termasuk tur perspektif, tampilan terbelah, dan seluruh opsi lembar DED. Web Studio tetap tersedia di repositori dan paket lengkap melalui `Ortho-Web.bat`. CLI dan MCP memakai `ortho.exe`. Paket portabel khusus desktop hanya memuat aplikasi native, ikon, contoh proyek dan panduan.

## Membangun dan memeriksa

Dari akar repositori dengan Blood 0.0.30 dan LLVM yang menyediakan `llvm-objcopy`, jalankan perintah PowerShell berikut.

```powershell
blood --frozen check
blood --frozen test
blood --frozen lint
.\scripts\build-desktop.ps1
.\Ortho.bat
```

Untuk membuat arsip portabel jalankan `.\scripts\package-desktop.ps1`. Skrip membandingkan hash setiap berkas hasil ekstraksi dan menguji katalog dalam folder baru. Gunakan `-Destination` dengan nama ZIP baru jika arsip sebelumnya masih ada.

Skrip build menanamkan ikon dan aset sesudah kompilasi. Untuk menguji katalog di luar repositori, salin executable ke direktori kosong lalu jalankan perintah berikut dari direktori itu.

```powershell
$p = Start-Process .\OrthoStudio.exe -ArgumentList '--check-assets' -WindowStyle Hidden -PassThru -Wait
$p.ExitCode
```

Kode keluar 0 berarti katalog terbaca. Opsi `--benchmark` mengukur waktu perakitan, peta bayangan dan tiga mode raster di CPU. Arahkan keluaran standar ke berkas saat menjalankan versi GUI. Pengukuran tidak mencakup unggahan gambar ke GPU atau penyajian jendela.
