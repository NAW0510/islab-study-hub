# Spesifikasi: buku Rumus

Status: sedang dikerjakan di cabang `feat/rumus` (mulai 27 Des 2026): data, mesin rumus, meja rakit, dan halaman Daftar (`/studi/rumus`) sudah jadi; buku di Perpustakaan dan Susun ulang belum. Migrasi `20261227120000_study_formulas.sql` baru ada di stack lokal; penerapan ke remote menunggu konfirmasi Ngurah.

## 0. Ringkasan

Buku ketiga Ruang Studi. Rumus ditambahkan seperti main game: balok simbol diambil dari inventaris, disusun di meja rakit, lalu disimpan ke buku.

Keputusan Ngurah (27 Des 2026):

| Hal | Keputusan |
|---|---|
| Isi buku | Koleksi rumus melayang di atas buku yang terbuka; tombol "Rakit rumus" membuka meja rakit selebar layar |
| Gaya meja | Seperti crafting table Minecraft: papan kayu piksel, petak 3×3 cekung, panah, slot hasil, inventaris berpetak, baris 9 slot |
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
