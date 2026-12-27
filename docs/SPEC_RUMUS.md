# Spesifikasi: buku Rumus

Status: semua tahap selesai di cabang `feat/rumus` (27 Des 2026), belum di `main`: data, mesin rumus, buku di Perpustakaan (koleksi, meja rakit, dan Susun ulang), dan halaman Daftar (`/studi/rumus`). Pola desain: docs/DESIGN_SYSTEM.md › Pola buku Rumus, Pola meja rakit. Migrasi `20261227120000_study_formulas.sql` baru ada di stack lokal; penerapan ke remote menunggu konfirmasi Ngurah.

## 0. Ringkasan

Buku ketiga Ruang Studi. Rumus ditambahkan seperti main game: balok simbol diambil dari inventaris, disusun di meja rakit, lalu disimpan ke buku.

Keputusan Ngurah (27 Des 2026):

| Hal | Keputusan |
|---|---|
| Isi buku | Bukunya sendiri berubah menjadi meja crafting 3D; koleksi rumus melayang di atasnya sebagai hologram, seperti buku Bahasa |
| Gaya | Hanya mejanya (dan balok yang sudah ditaruh di atasnya) yang bergaya Minecraft. Papan rumus, simbol, dan tombol bergaya hologram. Meja kayu selebar layar yang pertama tidak dipakai |
| Mode main | "Susun ulang" dari rumus yang sudah disimpan |
| Pengelompokan | Domain Istilah Teknis yang sama, dipilih sendiri |

Batas:
- Tekstur, ikon, dan bunyi dibuat sendiri (CSS, SVG, Web Audio). Berkas tekstur, font, dan suara asli Minecraft tidak dipakai.
- Nama, penjelasan, dan arti simbol ditulis sendiri. Tidak ada arti otomatis dan tidak ada tebakan bidang.
- Tanpa dependensi npm baru. Semua angka ada di `src/lib/study/formulas/config.ts`.
- Di luar lingkup: menghitung atau membuktikan rumus, rumus beberapa baris (`align`), rumus di laporan mingguan.

## 1. Model (`src/lib/study/formulas/`)

Rumus adalah **pohon balok** (`tree.ts`). LaTeX selalu diturunkan darinya; server memeriksa pohon (`checkTree`) dan menulis LaTeX-nya sendiri.

| Berkas | Isi |
|---|---|
| `tree.ts` | Bentuk balok, slot, kursor, dan semua suntingan (sisip, bungkus, pangkat/indeks, buang, ketik), murni |
| `latex.ts` | Pohon → LaTeX (dengan `tags`: setiap balok membawa id lewat `\htmlData`, hanya untuk KaTeX), LaTeX → pohon untuk "Tempel LaTeX", dan daftar simbol yang perlu arti |
| `catalog.ts` | Balok, 11 tab, kata kunci pencarian; sekaligus daftar simbol yang boleh ada di rumus |
| `recipes.ts` | Aturan petak rakit dan buku resep |
| `round.ts`, `plays.ts` | Susun ulang (§5): satu ronde, dan urutan soal dari ronde-ronde sebelumnya |

Balok: simbol, teks, pangkat/indeks, pecahan (dan kombinasi), akar, operator besar dengan batas, kurung, tanda di atas huruf, matriks. Slot kosong tampil sebagai kotak kecil; rumus dengan slot kosong bisa menjadi draf, tetapi tidak bisa disimpan.

Batas satu rumus: 400 balok, 14 tingkat, matriks 8×8.

## 2. Aturan petak: posisi = arti

Balok di tengah adalah dasarnya.

| Balok di tengah | Petak yang bermakna |
|---|---|
| Biasa (huruf, angka, hasil rakitan) | kiri, kanan, kanan atas = pangkat, kanan bawah = indeks, atas = topi/garis/panah vektor |
| Garis pecahan | atas = pembilang, bawah = penyebut, kiri, kanan |
| ∑ ∏ ∫ lim … | atas = batas atas, bawah = batas bawah, kanan = isi, kanan atas/bawah = pangkat/indeks isi, kiri |
| √ | kanan = isi, kiri atas = derajat, kanan atas/bawah = pangkat/indeks isi, kiri |
| Kurung | kanan = isi, kanan atas/bawah = pangkat/indeks seluruh kurung, kiri |
| Topi, garis atas, … | bawah = isi, kiri, kanan, pangkat, indeks |

- Dasar yang terdiri dari beberapa balok, pecahan, atau pangkat diberi kurung sendiri saat dipangkatkan. Bilangan tidak.
- Petak tanpa arti menolak balok dan menjelaskan alasannya. Balok yang petaknya kehilangan arti ditandai dan tidak ikut dirakit.
- Mode **Matriks**: petak menjadi sel matriks 1×1 sampai 5×5.

## 3. Penyimpanan

`study_formulas` (RLS owner-only, tanpa anon, soft delete):

| Kolom | Isi |
|---|---|
| `name` | 1–120 karakter |
| `tree`, `latex` | pohon balok tanpa id, dan LaTeX turunannya |
| `meaning` | penjelasan sendiri, ≤ 4000 karakter |
| `symbols` | `[{tex, meaning}]`, hanya simbol yang ada di rumus dan sudah diberi arti |
| `domain_id` | domain Istilah Teknis milik sendiri yang aktif, atau kosong |
| `learned_on` | tanggal belajar (Week) |

- Domain dihapus: rumusnya tetap ada tanpa bidang. Domain digabung (`merge_vocab_domains`): rumusnya ikut pindah.
- `study_formula_plays`: satu ronde "Susun ulang" (`mode`, `solved`, `seconds`, `mistakes`, `hints`); hanya `select`, `insert`, `delete`.
- Tabel belum ada di database: halaman membaca kosong (`missing`), Ruang Studi tetap jalan.
- Uji: `supabase/tests/formulas.test.sql`.

## 4. Tampilan (`src/components/study/formulas/`)

| Alamat | Isi |
|---|---|
| `/studi?buku=rumus` | Koleksi: lembar kaca berwarna bidangnya, terbaru di depan, paling banyak 8 terlihat; diputar dengan seret, roda, ← →, atau tombol |
| `…&rumus=<id>` | Panel satu rumus: penjelasan, arti simbol, istilah sebidang, Ubah, Salin LaTeX, Hapus |
| `…&rakit=baru`, `…&rakit=<id>` | Merakit rumus baru, atau mengubah yang ada |
| `…&main=<id>`, `…&main=mulai` | Susun ulang satu rumus, atau rumus yang gilirannya (§5) |
| `/studi/rumus` | Daftar dengan pencarian; "Rakit rumus", "Ubah", dan "Susun ulang" menuju meja di buku |

- **Membuka** (± 3 detik, dilewati dengan klik atau tombol apa pun): lembar lepas dari rak → sampulnya pecah menjadi piksel → tumbuh menjadi meja → berkas cahaya → rumus. Menutup memutarnya terbalik.
- **Merakit**: kamera menunduk sampai permukaan meja mengisi kotak yang disediakan tata letak; permukaan itu petak rakitnya. Simbol berupa kaca dan memadat menjadi balok piksel saat ditaruh. Hasil di kanan meja, papan di atasnya, simbol di panel kanan (di ponsel: panel bawah).
- **Setelah disimpan**, lembarnya terbang ke koleksi dan terpilih. Esc atau tombol Kembali: merakit → koleksi → rak. Isi meja tersimpan sebagai draf di browser.
- **Tanpa WebGL2 atau dengan reduced motion**: isi dan fungsi yang sama; koleksi menjadi petak biasa dan mejanya digambar datar dari atas.

| Berkas | Isi |
|---|---|
| `formulas-book.tsx` | Buku: alamat, koleksi, panel, meja rakit, dan Susun ulang |
| `table-scene.ts`, `table-textures.ts` | Adegan 3D dan tekstur piksel meja |
| `formula-sheets.tsx` | Lembar koleksi |
| `workbench.tsx`, `craft-grid.tsx`, `formula-board.tsx`, `inventory.tsx` | Merakit |
| `rebuild.tsx` | Susun ulang |
| `tabletop.tsx` | Kotak meja dan petaknya, dipakai Merakit dan Susun ulang |
| `../book/stage.ts` | Yang dipakai bersama ketiga buku: pose di rak, terbang, berkas cahaya, bayangan |

Lembar dan petak tetap elemen DOM, ditempelkan ke tempatnya di adegan dengan `matrix3d` (`lib/study/formulas/quad.ts`), jadi tulisan tetap tajam dan seret, keyboard, dan pembaca layar bekerja seperti biasa. Papan selalu menghadap kamera karena letak pangkat, indeks, dan kursornya diukur dari huruf di layar.

Data uji lokal: `node scripts/seed-local-formulas.mjs --reset` (`--banyak` untuk 60 rumus, `--ronde` untuk contoh ronde Susun ulang).

## 5. Susun ulang

Satu rumus dibongkar, lalu disusun lagi di meja yang sama. Balok-baloknya tergeletak di permukaan meja (3×3 sampai 5×5 petak); yang sama bertumpuk dengan angka jumlahnya. Papan di atasnya tempat menyusun. Nama dan penjelasan rumus menjadi petunjuk soal; arti simbol tampil setelah ronde selesai.

| | Mudah | Sulit |
|---|---|---|
| Papan | Kerangka dengan paling banyak 10 slot (=, koma, titik koma, titik dua, dan aksen tetap di tempat) | Kosong |
| Balok di meja | Isi slotnya + 3 pengecoh | Semua balok, juga pecahan, akar, dan kurung + 4 pengecoh |
| Salah | Balok yang keliru langsung ditolak dan dihitung satu | "Periksa" menandai balok yang tidak di tempatnya, dihitung satu tiap kali. Belum lengkap bukan salah |
| Petunjuk | Mengisi slot yang dipilih | Memperlihatkan seluruh rumus 3 detik |
| Selesai | Semua slot terisi | Sendiri, begitu rumusnya sama |

- **Sama** berarti tampak sama: `a+b` dan `b+a` berbeda, `{x_i}^2` dan `x_i^2` sama.
- **Pengecoh** dipilih dari simbol yang mirip (`ALIKE` di `round.ts`), tidak pernah simbol yang ada di rumusnya.
- **Sulit** butuh paling banyak 25 balok berbeda; rumus yang lebih besar hanya bisa Mudah.
- Seret, klik (angkat lalu taruh), dan ketik bekerja seperti di meja rakit. Di Mudah tombol panah berpindah slot. Di Sulit pangkat dan indeks ditentukan letaknya, dan balok yang diseret keluar papan kembali ke tumpukannya.
- **Waktu** berhenti saat tab disembunyikan. Tidak ada batas waktu.
- Ronde dicatat saat tersusun atau menyerah. Keluar di tengah jalan tidak dicatat. Gagal tersimpan: toast dengan "Coba lagi".
- **Urutan** (`queueOf`): belum pernah → paling banyak salah dan petunjuk di 5 ronde terakhir (menyerah = 5) → paling lama. Saringan koleksi yang aktif ikut berlaku, dan "Rumus berikutnya" mendahulukan yang belum dimainkan sejak bukunya dibuka.
- **Perlu diulang**: ronde terakhirnya menyerah, atau salah + petunjuk ≥ 3. Tampil sebagai saringan di koleksi dan di panel rumusnya; hilang setelah ronde yang lebih baik.
- Tingkat terakhir diingat di browser. Bunyi mengikuti tombol bunyi meja rakit.
