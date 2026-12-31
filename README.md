# Latihan CPNS Versi 2

Aplikasi tryout SKD CPNS berbasis web (HTML/CSS/JS murni, tanpa build). Latihan reguler mengambil **5 soal acak** dari bank soal CPNS dan menampilkan **skor akhir**, **benar/salah**, serta **pembahasan** tiap soal setelah quiz selesai. Ada juga **SKD 2**: ujian penuh **110 soal (30 TWK, 35 TIU, 45 TKP)** dengan **100 menit** dan tombol **Akhir Ujian** di bawah daftar soal (hanya muncul di soal terakhir).

## Cara membuka

1. **Paling mudah:** buka `index.html` dengan klik dua kali.
   - Aplikasi memakai snapshot cadangan di `js/soal.fallback.js` dan `js/quiz-configs.fallback.js`, jadi tetap bisa dijalankan tanpa server.
   - Data soal yang tampil adalah snapshot cadangan: 109 soal latihan (TWK 29, TIU 35, TKP 45), SKD 1 110 soal, dan SKD 2 110 soal (termasuk cadangan ID 8), sehingga aplikasi tetap berjalan tanpa server.

2. **Memakai data live dari `../../CPNS/contoh soal/`:** jalankan `Mulai.bat`.
   - Server lokal berjalan di `http://localhost:8000` dan membuka otomatis aplikasi.
   - Aplikasi mencoba path lokal `../../CPNS/contoh soal/SKD 2/TWK2.json`, `TIU2.json`, `TKP2.json` dan `SKD 1/...`. Jika path berubah, setelah semua path coba gagal aplikasi otomatis kembali ke snapshot cadangan.
   - Bila sumber dipindah, set `window.CPNS_SOURCE_BASE` di HTML atau buka dengan `?source=/CPNS/contoh%20soal/` (path absolut server) agar data live mengambil lokasi baru.
   - `Mulai.bat` memakai root `D:\` agar folder aplikasi dan `CPNS` sama-sama bisa diakses. Jendela konsol server tetap terbuka; tutup jendela itu untuk menghentikan server.

## Struktur file

```
latihan cpns versi 2/
├── index.html                  # halaman beranda + kerangka aplikasi
├── pembahasan.html             # halaman baca pembahasan bank soal
├── css/style.css               # tampilan responsive
├── css/pembahasan.css          # gaya halaman pembahasan
├── js/
│   ├── app.js                  # logika quiz, penilaian, timer, review
│   ├── pembahasan.js           # logika halaman pembahasan bank soal
│   ├── quiz-configs.fallback.js# konfigurasi cadangan (buka tanpa server)
│   └── soal.fallback.js        # snapshot 109 soal + cadangan ID 8 (buka tanpa server)
├── quizzes/
│   ├── twk-1.json              # TWK 1 — 5 poin/soal, maks 25
│   ├── tiu-1.json              # TIU 1 — 5 poin/soal, maks 25
│   ├── tkp-1.json              # TKP 1 — bobot 1–5/soal, maks 25
│   ├── tkp-2.json              # TKP 2 — bobot 1–5/soal, maks 25
│   └── skd-2.json              # SKD 2 — 110 soal/100 menit, maks 550
├── Mulai.bat                   # jalankan server lokal + buka browser
└── README.md
```

## Penilaian

| Matriks | Bobot/poin per soal | Maksimum (5 soal) |
|---|---:|---:|
| TWK | 5 poin | 25 |
| TIU | 5 poin | 25 |
| TKP | Bobot 1–5 | 25 |
| SKD 2 | 5 poin / bobot TKP | 550 (110 soal) |

TWK/TIU: jawaban benar 5 poin; salah atau kosong 0 poin. TKP: setiap opsi punya bobot 1–5 pada field `skor_opsi`; jawaban benar 5 poin, jawaban salah tetap mendapat bobot opsi itu (1–4), dan soal kosong 0 poin. Dengan begitu, jawaban salah pada TKP tidak otomatis nol, selama opsi tersebut punya bobot lebih dari 0. Latihan 5 soal mengambil soal acak tanpa pengulangan dan nomor soal dalam sesi diubah menjadi 1–5 (nomor asli tetap ditampilkan pada review). SKD 2 memakai 110 soal penuh dengan komposisi 30 TWK/35 TIU/45 TKP dan nomor soal 1–110.

## Fitur interaktif

- Pemilihan quiz berbasis kartu; skor terbaik (`Best`) per quiz disimpan di browser.
- Latihan 5 soal acak per sesi, navigasi daftar soal, tombol ← Sebelumnya dan Lanjut → (akhir quiz: Periksa Quiz →).
- SKD 2: 110 soal penuh (30 TWK/35 TIU/45 TKP), 100 menit, maksimum 550 poin, dan tombol **Akhir Ujian** di bawah daftar soal, hanya muncul di soal terakhir. Tombol ini meminta konfirmasi dan tetap mengumpulkan jawaban yang sudah terisi.
- Daftar soal untuk SKD 2 memakai 10 kolom dengan scroll; latihan 5 soal tetap 5 kolom.
- Timer 10 menit untuk latihan 5 soal; SKD 2 memakai 100 menit dan waktu habis otomatis mengumpulkan jawaban.
- Auto-save jawaban dan posisi soal ke `localStorage`; refresh atau keluar-balik bisa dilanjutkan.
- Keyboard: `1–5` / `A–E` memilih jawaban. Navigasi soal hanya lewat tombol; shortcut arrow sengaja dihapus. `Enter` tidak lagi berpindah soal atau memeriksa quiz.
- Konfirmasi keluar quiz, mulai ulang, soal terakhir belum dijawab, dan tombol **Akhir Ujian** memakai modal JS in-page (bukan `window.confirm` sistem). Modal mendukung Batal/Konfirmasi, Esc, Tab/Enter, fokus kembali, dan scroll lock.
- Review per soal: jawaban Anda, jawaban benar, status poin, pembahasan, dan gambar pembahasan bila ada.
- Soal TIU 57–65 (berbasis gambar opsi): gambar setiap pilihan A–E tampil di daftar jawaban; soal 61–62 tidak punya gambar soal, hanya gambar opsi. Gambar opsi dibatasi maksimal 400×400 px dan otomatis mengikuti lebar kotak jawaban. Gambar soal dibatasi maksimal 800×800 px.
- Konfetti sederhana untuk skor ≥ 80, notifikasi toast, dan tampilan responsif untuk HP.
- Soal TIU dengan gambar soal dan soal TKP/TIU dengan gambar pembahasan ditampilkan otomatis.
- Halaman `pembahasan.html` membaca seluruh bank soal tanpa mengerjakan quiz: pilih kategori/soal, lihat kunci, skor, dan pembahasan; tombol **Sembunyikan Pembahasan** menyamarkan kunci, skor, dan pembahasan. URL mendukung `?id=31`, `?jawaban=2`, dan `?tampil=0`.

## Statistik per paket

Halaman `statistik.html` dan tampilan **Statistik** di `index.html` memuat seluruh riwayat di `localStorage` dan membandingkannya dengan daftar konfigurasi quiz (9 paket). Setiap paket ditampilkan dalam baris terpisah: jumlah pengerjaan, skor terakhir, rata-rata per catatan, nilai tertinggi, gabungan total skor/total maksimum, dan jumlah soal. Baris **SEMUA PAKET** memuat seluruh catatan; kartu juga menampilkan nilai gabungan (`total skor / total maksimum`) dan jumlah paket yang sudah dikerjakan. Paket yang belum dikerjakan tetap muncul dengan status **Belum**.

## Sumber data

- Bank soal live: `../../CPNS/contoh soal/SKD 2/TWK2.json`, `TIU2.json`, `TKP2.json` dan `SKD 1/TWK.json`, `TIU.json`, `TKP.json` (format `{"data": [...]}`). TKP2 sudah memakai `skor_opsi` yang dibaca dari pembahasan.
- Bank latihan 5 soal: 29 TWK + 35 TIU + 45 TKP = 109 soal. SKD 2 memakai 110 soal: 30 TWK (29 soal baru TWK2 + 1 cadangan ID 8 dari `TWK.json`, disisipkan pada posisi 8), 35 TIU2, dan 45 TKP2. SKD 1 juga 110 soal (30/35/45).
- `js/soal.fallback.js` menyimpan 109 soal latihan, `skd1` 110 soal, `skd2` 110 soal, plus `extra.twk` berisi satu soal ID 8. Jika semua path sumber gagal, aplikasi memakai snapshot ini.
- Path sumber dapat dikonfigurasi dengan `window.CPNS_SOURCE_BASE` atau query `?source=...`; aplikasi tetap mencoba path default dan fallback snapshot bila semuanya gagal.
- Setiap soal memakai `id`, `pertanyaan`, `pilihan` (5 pilihan), `jawaban_benar` (indeks 1-based), `pembahasan`, dan field opsional gambar.
- TKP juga memakai `skor_opsi`: array 5 angka 1–5; opsi kunci harus bernilai 5. TWK/TIU tidak memerlukan field ini (diperlakukan 5 poin per jawaban benar).
- Jika menambah soal ke file JSON dan membuka via `Mulai.bat`, data live akan dipakai ulang. Jika membuka langsung dengan `index.html`, snapshot cadangan tidak otomatis berubah — jalankan ulang pembuatan fallback atau gunakan server.

## Menambah quiz baru

1. Buat `quizzes/nama-baru.json` dengan schema yang sama (`id`, `nama`, `kategori`, `jumlah_soal`, `waktu_menit`, `poin_per_jawaban`, `maks_poin`, `skor_min`/`skor_max` untuk TKP, `deskripsi`, `warna`, `warna_soft`, `icon`). Untuk ujian campuran, tambahkan `komposisi` seperti `skd-2.json` (`{"twk":30,"tiu":35,"tkp":45}`) dan `maks_poin` yang sesuai.
2. Tambahkan ID quiz tersebut ke daftar `QUIZ_IDS` di `js/app.js`.
3. Jika ingin tetap bisa dibuka double-click, perbarui `js/quiz-configs.fallback.js` dengan konfigurasi baru (bisa dibuat ulang dari JSON) dan, jika ada soal cadangan, perbarui `js/soal.fallback.js`.
4. Muat ulang halaman.

Untuk TKP, `skor_min` harus 1 dan `skor_max` 5; TWK/TIU tidak memakai field tersebut. `check_app.py` menolak konfigurasi TKP yang bukan 1–5 atau maks bukan 25.

Catatan: aplikasi memuat 5 file JSON secara eksplisit (`twk-1`, `tiu-1`, `tkp-1`, `tkp-2`, `skd-2`) dan daftar itu tetap di `js/app.js`. `skd-2` adalah satu konfigurasi campuran, bukan tambahan matriks.

## Pemeriksaan

Aplikasi telah diuji di browser:
- TWK 1: 5 jawaban benar → **25/25**, 5 benar/0 salah.
- TKP 1: 5 opsi terbaik → **25/25**.
- TKP 1: 4 opsi terbaik + 1 opsi bobot 4 → **24/25**; review menampilkan **Skor 4/5** untuk soal itu.
- TKP 1: 4 opsi terbaik + 1 soal kosong → **20/25**; review menampilkan **Skor 0/5** dan **Belum dijawab**.
- Tombol Lanjut → berpindah soal; ArrowLeft/ArrowRight/ArrowUp/ArrowDown tidak berpindah; tombol `1` dan `e` memilih opsi.
- SKD 2 multi-file: 110 soal, timer 100:00, komposisi 30 TWK/35 TIU/45 TKP, tombol Akhir Ujian; dengan 110 soal kosong hasil **0/550** dan 110 kartu review.
- SKD 2 single-page: tes sama pada `latihan-cpns-single.html`; 110 soal, 100 menit, 30/35/45, tombol Akhir Ujian, hasil 0/550, dan 110 review.
- Latihan 5 soal tetap 5 soal/10 menit/5 opsi; SKD 2 tetap 110 soal/100 menit/5 opsi per soal.
- Bank baru: TWK 29, TIU 35, TKP 45 (total 109); TKP2 memakai bobot opsi dari pembahasan; halaman pembahasan menampilkan soal/pembahasan baru.
- Modal konfirmasi: keluar quiz, mulai ulang, soal terakhir belum dijawab, dan Akhir Ujian; Batal/Konfirmasi, Esc/Tab/Enter, scroll kembali normal.
- Halaman pembahasan: TWK/TIU benar dan salah, TKP bobot 4/5 dengan opsi salah berbobot 4, TKP kosong 0/5, mode sembunyikan/tampilkan, daftar soal + filter kategori, dan tombol Sebelumnya/Selanjutnya.
- Path sumber: saat folder `contoh soal` diganti nama, aplikasi tetap membuka SKD 2 110 soal dan pembahasan SKD 2 TWK 30 dengan ID 8; bila path berubah, `?source=...` atau `window.CPNS_SOURCE_BASE` dapat dipakai.
- Link "Buka Pembahasan" dari beranda dan "Pembahasan Bank Soal" dari halaman hasil membuka `pembahasan.html`.
- Statistik: data uji 4 catatan/3 paket/125 soal menghasilkan 3/9 paket, rata-rata per catatan 69%, nilai gabungan 42% (260/625), baris SEMUA PAKET, dan paket tanpa riwayat berstatus Belum.
- Review TKP menampilkan daftar "Analisis tiap pilihan" (5 kartu) dengan teks pilihan, nilai x/5, dan alasan bila tersedia; pembahasan lengkap disarankan (membuka detail). Gambar soal pada ujian/quis maksimal 1000x1000 px, gambar pilihan maksimal 600x600 px, gambar pembahasan/review maksimal 800x800 px.

Data sumber: 29 TWK, 35 TIU, 45 TKP (109 soal latihan); SKD 2 memakai 30 TWK (termasuk cadangan ID 8), 35 TIU, 45 TKP (110 soal). Verifikasi browser: bank 109 soal, SKD 2 110 soal/100 menit/550 poin dengan komposisi 30/35/45, dan latihan 5 soal 5/10; TKP 110 kunci/bobot, kuis TKP 1 dengan 5 jawaban salah berbobot 4 → 20/25; JSON live TWK2/TIU2/TKP2 terambil.

## Build file tunggal Google Sites

File tunggal dibuat dari sumber multi-file plus snapshot fallback:

```bat
python3 D:\HERMES\cache\scratch\build_single.py
copy "D:\latihan hermes\google site\latihan-cpns-single.html" "D:\latihan hermes\google site\latihan-cpns-single-popup.html"
```

`build_single.py` menyisipkan CSS/JS, snapshot 109 soal latihan + SKD 1/SKD 2 110+110, konfigurasi 9 quiz, dan fetch override; hasil saat ini `latihan-cpns-single.html` berukuran ±720 KB. Kedua file normal dan popup identik; dokumen upload diperbarui di `google site/CARA-UPLOAD-*.txt`.

## Masalah umum: "This site can't be reached" di Google Sites

Jika muncul pesan `This site can't be reached` pada URL seperti
`https://...googleusercontent.com/embeds/.../inner-frame-minified.html`, itu
biasanya error halaman Chrome/Google Sites — bukan error kode aplikasi. Penyebab
umum: embed lama sudah berubah/tidak tersedia, file tidak bisa diakses publik,
atau jaringan/DNS sementara.

Perbaikan: republish Google Sites, hapus embed lama, sisipkan ulang file
(`Sisipkan → Kode tertanam` atau `Drive → Embed`), pastikan file publik/
"Siapa pun yang memiliki tautan", lalu uji ulang. Kalau file langsung dibuka di
browser jalan, masalahnya ada di embed Google Sites; gunakan hosting URL stabil
(GitHub Pages/Netlify/Cloudflare Pages) dan embed lewat URL. Rincian ada di
`google site/CARA-UPLOAD-Google-Sites.txt`.

## Backup & restore

Backup dan restore dikelola di `D:\latihan hermes\cpns-backup`:

```bat
python backup_app.py backup --label "sebelum perubahan" --zip
python backup_app.py verify --backup <ID>
python restore_app.py --backup <ID> --dest "D:/latihan hermes/restore-test" --static-check
```

Setiap backup memuat `manifest.json` berisi SHA-256, jumlah baris, ukuran file, dan diff terhadap backup sebelumnya (file/status/baris yang berubah). `restore_app.py` memverifikasi hash sebelum menyalin, lalu memverifikasi ulang hasil salinan. Folder snapshot adalah backup utama; `--zip` dibuat sebagai ekspor portabel dan diuji dengan `zipfile.testzip()`.