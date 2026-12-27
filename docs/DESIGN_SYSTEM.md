# Design system — IS Lab Study Hub

Bahasa visual aplikasi sejak restyle Bauhaus (setelah Fase 4). Terinspirasi labmgm.org: kertas tenang dan tinta, bentuk geometris dalam empat warna primer, tipografi dua peran, navigasi dan bab bernomor. Diadaptasi untuk aplikasi yang dipakai setiap hari: cepat, tenang, dan dengan transisi yang tidak terasa.

- **Sumber kebenaran**: blok token di bagian atas [`src/app/globals.css`](../src/app/globals.css).
- **Lihat langsung**: jalankan `npm run dev`, lalu buka `/dev/design`. Halaman itu hanya ada di mode dev (404 di production).
- **Dijaga test**: [`src/lib/design/contrast.test.ts`](../src/lib/design/contrast.test.ts) membaca token dari CSS dan memeriksa kontras WCAG AA di mode terang dan gelap.

## Prinsip

1. **Kertas tenang, bentuk berani.** Permukaan nyaris monokrom. Warna cerah tampil sebagai **bentuk**: empat primer Bauhaus di logo, navigasi, penanda bab, ubin statistik, dan kosong-state; plus aksen (interaksi), sinyal (status), dan palet kategorikal (subjek/domain).
2. **Satu makna per warna.** Biru tautan = bisa diklik atau sedang aktif. Hijau/kuning/merah = status. Palet kategorikal = "subjek atau domain yang mana".
3. **Teks selalu tinta.** Warna tampil sebagai bentuk, bar, atau latar lembut; teks di atasnya tetap `--text` atau `--text-2`. Kontras teks jadi selalu aman.
4. **Warna tidak pernah sendirian.** Tiap bagian aplikasi, domain, dan status punya bentuknya sendiri, jadi tetap terbedakan bagi penyandang buta warna.
5. **Nomor di navigasi, penanda Week, dan penanda bab.** Bab di dashboard bernomor sesuai urutan tampilnya.
6. **Gerak yang tidak terasa.** Hanya `transform` dan `opacity` (dua pengecualian di bagian transisi), durasi pendek, satu kurva. Transisi tidak pernah menahan input atau menunda isi. Semua gerak mati bila perangkat meminta gerak dikurangi.

## Warna

Semua warna ditulis dengan `light-dark(terang, gelap)` dan mengikuti `color-scheme`: pengaturan perangkat, atau pilihan tombol tema (lihat **Tema**). Untuk memaksa satu mode pada sebagian halaman, beri pembungkusnya kelas `theme-scope scheme-light` atau `theme-scope scheme-dark`.

### Inti

| Token | Kelas Tailwind | Peran | Terang | Gelap |
|---|---|---|---|---|
| `--bg` | `bg-bg` | Kertas: latar halaman | `#f6f6f3` | `#14171c` |
| `--surface` | `bg-surface` | Kartu, panel | `#ffffff` | `#1b1f26` |
| `--surface-2` | `bg-surface-2` | Hover, isian halus | `#efefeb` | `#242932` |
| `--border` | `border-border` | Garis rambut | `#e6e6e1` | `#2a2f38` |
| `--border-strong` | `border-border-strong` | Tepi input dan tombol sekunder | `#d4d4cd` | `#3a404b` |
| `--text` | `text-text` | Tinta: teks utama | `#0e1116` | `#ededea` |
| `--text-2` | `text-text-2` | Paragraf isi, ringkasan | `#3b4150` | `#c3c8d1` |
| `--muted` | `text-muted` | Teks sekunder | `#626a78` | `#9aa1ad` |
| `--primary` | `bg-primary` | Tombol utama (pil tinta) | `#0e1116` | `#ededea` |
| `--accent` | `text-accent`, `bg-accent` | Tautan, fokus, progres | `#2f66d0` | `#8fb0ff` |
| `--accent-soft` | `bg-accent-soft` | Sorotan lembut (= `--mark-blue-soft`) | `#eaf0fb` | `#1c2740` |
| `--scrim` | `bg-scrim` | Peredup halaman di belakang dialog dan drawer | tinta 40% | hitam 60% |

### Primer Bauhaus

Untuk bentuk, ubin, bar, dan isian lembut. **Tidak pernah untuk teks.** Warna pekatnya sama di kedua mode, seperti cat; versi lembutnya mengikuti mode.

| Token | Kelas | Nilai | Lembut (`-soft`) terang / gelap |
|---|---|---|---|
| `--mark-blue` | `bg-mark-blue` | `#2f66d0` | `#eaf0fb` / `#1c2740` |
| `--mark-yellow` | `bg-mark-yellow` | `#f5b820` | `#fdf4dc` / `#33290f` |
| `--mark-red` | `bg-mark-red` | `#ef4339` | `#fde7e5` / `#3a1c1a` |
| `--mark-green` | `bg-mark-green` | `#148a5b` | `#e3f2ea` / `#14301f` |

Bentuk di atas ubin berwarna memakai `--paper` (tetap terang di malam hari); di atas kuning memakai `--paper-ink`. Kuning di atas kertas terang hanya hiasan dan selalu membawa bentuk tinta.

### Sinyal (status)

Hanya untuk status, dan selalu bersama label teks dan bentuknya.

| Token | Arti | Nilai | Bentuk di chip |
|---|---|---|---|
| `--signal-good` | Selesai, terkirim | `--mark-green` | lingkaran |
| `--signal-warn` | Sedang dipelajari, draft | `--mark-yellow` | persegi |
| `--signal-bad` | Terlambat | `--mark-red` | segitiga |
| `--success` | Teks keberhasilan | `#0f7a4f` / `#5ccf95` | |
| `--danger`, `--danger-soft`, `--danger-fg` | Teks, latar, dan teks tombol untuk aksi berbahaya | lihat CSS |
| `--on-signal` (`text-on-signal`) | Tanda di atas warna sinyal pekat, mis. centang topik selesai | `#ffffff` / `#14171c` |

### Palet kategorikal

Untuk warna subjek, bidang Istilah Teknis, dan bahasa di Ruang Studi.

| Token | Nama | Terang | Gelap | Bentuk di chip | Kunci subjek di database |
|---|---|---|---|---|---|
| `--domain-1` | Biru | `#2a78d6` | `#3987e5` | lingkaran | `blue` |
| `--domain-2` | Jingga | `#eb6834` | `#d95926` | persegi | |
| `--domain-3` | Toska | `#1baf7a` | `#199e70` | segitiga | `teal` |
| `--domain-4` | Kuning | `#eda100` | `#c98500` | plus | `amber` |
| `--domain-5` | Merah muda | `#e87ba4` | `#d55181` | × | `rose` |
| `--domain-6` | Hijau | `#008300` | `#008300` | bintang | `green` |
| `--domain-7` | Ungu | `#6250d6` | `#9085e9` | setengah cakram | `violet` |
| `--domain-8` | Merah | `#e34948` | `#e66767` | seperempat | |
| `--domain-9` | Sian | `#0e93b5` | `#1f9fc2` | belah ketupat | |
| `--domain-10` | Cokelat | `#a5622a` | `#b97a3a` | daun | |
| `--domain-none` | Netral (tanpa domain) | `#667085` | `#8590a6` | lingkaran | `slate` |

Aturan pakai:
- **Urutannya bagian dari palet.** Warna yang bersebelahan dipilih supaya tetap terbedakan bagi penyandang buta warna (jarak warna diuji untuk protanopia dan deuteranopia, di kedua mode). Kalau butuh warna baru, tambahkan di ujung dan validasi ulang; jangan menukar urutan.
- Tiga warna di mode terang (toska, kuning, merah muda) kontrasnya di bawah 3 : 1 terhadap putih. Karena itu warna kategorikal **selalu didampingi label teks**, tidak pernah berdiri sendiri.
- Di Peta Otak, semua titik bisa saling bersebelahan, jadi warna saja tidak cukup untuk lebih dari tiga bidang. Batas wilayah, label, dan legenda selalu ada (lihat pola Peta Otak di bawah).

**Hologram**: `--holo` (`#0a7ca6` terang, `#62d5f4` gelap) adalah cahaya atlas Bahasa: garis peta, isi negara yang belum menyala, berkas cahaya, debu. Hanya untuk gambar, bukan teks.

## Tipografi

| Peran | Font | Kelas |
|---|---|---|
| Judul, angka besar, navigasi, nomor | Hanken Grotesk (variabel) | `display` (judul) atau `font-display` |
| Isi dan UI | Geist | `font-sans` (default) |
| Kode | Geist Mono | `font-mono` |

- Hanken Grotesk dan Geist di-preload di semua halaman. Geist Mono tidak di-preload: baru diunduh di halaman yang menampilkan kode. Nomor nav, Week, dan jam memakai angka tabular Hanken, jadi tetap dua keluarga font.
- Sapaan dashboard memakai `display` besar `clamp(2.25rem, …, 4.75rem)`; judul halaman lain tetap ringkas.
- Judul halaman memakai `clamp()` supaya ringkas di HP, contoh: `display text-[clamp(1.75rem,1.3rem+2vw,2.5rem)]`.
- Label kecil huruf besar: kelas `eyebrow`. Garis pendek di dalamnya: `eyebrow-rule`.
- Angka yang berubah atau perlu sejajar (jam, statistik, nomor): `tabular-nums`.

## Bentuk dan gerak

| Token | Kelas | Nilai | Dipakai untuk |
|---|---|---|---|
| `--r-control` | `rounded-control` | 10 px | Input, tombol ikon, item nav |
| `--r-card` | `rounded-card` | 16 px | Kartu |
| `--r-panel` | `rounded-panel` | 24 px | Panel besar |
| `--r-btn` | `rounded-btn` | pil | Tombol; chip memakai `rounded-full` |

| Token | Nilai | Dipakai untuk |
|---|---|---|
| `--dur-fast` | 120 ms | Hover, perubahan warna |
| `--dur-base` | 220 ms | Teks bergulir |
| `--dur-slow` | 420 ms | Menu layar penuh |
| `--ease-std` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Semuanya |
| `--animate-dot-in` | 320 ms, sedikit memantul | Titik baru di Peta Otak (kelas `animate-dot-in`) |
| `--vt-exit` / `--vt-enter` / `--vt-move` | 120 / 200 / 280 ms | Transisi: yang pergi, yang datang, yang berpindah |
| `--vt-wave` | 450 ms | Gelombang tema |
| `--lift-shadow` | bayangan lembut | Kartu terangkat, pil nav aktif, panel login |

## Bentuk Bauhaus

`Shape` (`src/components/shape.tsx`): kotak yang dipotong menjadi bentuk (`.shape-*` di `globals.css`) dan diisi warna (`color`: `blue`, `yellow`, `red`, `green`, `paper`, `paper-ink`, `text`, `muted`). Ukurannya lewat `size-*`. Selalu dekorasi (`aria-hidden`).

Bentuk: `circle`, `square`, `triangle`, `plus`, `x`, `spark`, `half`, `quarter`, `diamond`, `leaf`. Potongan `clip-path`-nya ada di token `--clip-*` dan dipakai bersama oleh `Shape` dan penanda chip.

| Bagian (`NAV_ITEMS`) | Bentuk | Warna |
|---|---|---|
| Dashboard | lingkaran | biru |
| Subjek & Silabus | persegi | hijau |
| Catatan | segitiga | merah |
| Ruang Studi | plus | kuning |
| Sumber Belajar | setengah cakram | biru |
| Laporan Mingguan | × | merah |

`BrandMark` = empat bentuk dua kali dua (seperempat biru, lingkaran kuning, segitiga merah, persegi hijau). Dashboard ditutup dengan sebaris bentuk yang tenang.

## Tema

`src/lib/theme.ts`. Tanpa pilihan, aplikasi mengikuti perangkat (`color-scheme: light dark`). Tombol tema (`ThemeToggle`, di navbar atas dan di menu HP) menyematkan `data-theme="light"`/`"dark"` di `<html>` dan mengingatnya di `localStorage` (`islab-theme`). Memilih mode yang sama dengan perangkat menghapus pilihan, jadi aplikasi kembali mengikuti perangkat.

- Script kecil `THEME_SCRIPT` di `<head>` memasang pilihan sebelum halaman tergambar: tidak ada kedipan mode lain.
- Ikon tombol dipilih CSS (`.theme-icon-*`) sebelum React hidup; `aria-pressed` menyusul.
- Dunia Perpustakaan dan Peta Otak 3D membaca `currentScheme()` dan `onSchemeChange()`, bukan `prefers-color-scheme` langsung.
- Print selalu terang.

## Gerak dan transisi

Transisi hanya di titik penting, dan dibuat supaya **tidak terasa sebagai transisi**:

1. **Tidak pernah menghalangi.** `::view-transition` memakai `pointer-events: none`, jadi klik dan ketik tetap sampai ke halaman. Navigasi baru memotong transisi yang berjalan.
2. **Tidak pernah menunda isi.** Halaman berganti seketika (snapshot `root` tidak dianimasikan); hanya bagian yang diberi nama yang bergerak di atasnya, sebentar.
3. **Selalu ada yang tetap.** Navbar atas tidak pernah ikut bergerak: ia lapisan View Transition sendiri (`navbar`) di atas halaman dan dunia yang berganti di bawahnya, dan langsung menampilkan keadaan barunya. Bila bisa, benda yang sama berpindah tempat.
4. **Durasi pendek** (`--vt-*`); satu-satunya gestur panjang adalah gelombang tema.
5. **Reduced motion atau browser tanpa View Transitions**: semuanya langsung berganti dan tetap berfungsi.

| Momen | Yang terjadi | Di mana |
|---|---|---|
| Pindah bagian | Halaman lama memudar 120 ms, halaman baru naik 8 px dalam 200 ms | `src/app/(app)/template.tsx` (`vt-page-out`/`vt-page-in`) |
| Halaman aktif di nav | Pil kertas meluncur mendatar ke link baru (`SlideGroup`, transform), bentuk bagiannya ikut berpindah dan berubah bentuk di jalan | `navbar.tsx`, nama `nav-active`, kelas `vt-morph` |
| Antarbagian Ruang Studi | Perpustakaan ↔ Istilah Teknis ↔ Bahasa, dan Daftar ↔ Peta Otak ↔ Domain: crossfade cepat di tempat, pil tab meluncur di baris kedua navbar | `src/app/(app)/studi/template.tsx`, `studi/istilah/template.tsx` (`vt-swap`) |
| Masuk Perpustakaan | Sungai ditahan di atas kertas sejak paint pertama sementara dunia menggambar tanpa terlihat; lalu kanvas memudar masuk dan lembar naik. Paling lama 1,2 detik; lewat dari itu kartu DOM tampil dan dunia yang terlambat ber-crossfade masuk. Engine mulai dimuat saat link Perpustakaan disorot/difokus/ditekan, atau saat idle di halaman Ruang Studi lain | `world-host.tsx`, `world-preload.ts`, `entrance` di `library/config.ts` |
| Buka buku Bahasa | Lembar Bahasa terangkat dari rak dan menjadi buku (sampulnya adalah muka lembar itu), merebah sementara kabut perpustakaan menutup, terbuka di punggungnya dengan halaman yang berbalik, lalu peta hologram tersusun dari bawah ke atas di berkas cahaya. Rak tetap tampil sampai kabut menutup; klik/gulir/tombol apa pun langsung ke ujung. Rinciannya di "Pola atlas Bahasa" | `study/atlas/hologram.ts`, `language-atlas.tsx`, `library-page.tsx` |
| Tutup buku Bahasa | Peta turun ke halaman, sampul menutup, buku terbang kembali ke lembarnya di rak sementara kabut terbuka; lembar baru tampil lagi saat buku mendarat | `hologram.ts` (`close`) |
| Keluar dari dunia | Kanvas Perpustakaan (`library-world`) atau Peta Otak (`map-world`) surut ke kertas (memudar + mengecil 1,5%, 320 ms) di bawah halaman baru yang naik di depannya. Antara dua tampilan dunia yang sama (2D ↔ 3D, halaman di dalam Perpustakaan) yang hidup langsung tetap | `globals.css` › view transitions |
| Memuat | Skeleton tak terlihat bila < 250 ms; bila sempat tampil, ia larut di atas halaman yang datang | `(app)/loading.tsx` (`vt-skeleton-out`) |
| Dialog | Muncul sedikit dari bawah dan lebih kecil (160 ms), menutup lebih cepat (120 ms), backdrop ikut | `.dialog` (`@starting-style`) |
| Bar progres | Isian meluncur ke nilai baru | `ProgressBar` (`.progress-fill`, translate) |
| Ganti tema | Mode baru membuka sebagai lingkaran dari tombol, di atas mode lama | `theme-toggle.tsx`, `data-vt="theme"` |
| Daftar → detail | Judul kartu berpindah menjadi judul halaman (dan kembali saat back): subjek (`subject-<id>`) dan catatan (`note-<id>`) | `SharedTitle`, `PageHeader titleName` |
| Tab di halaman | Garis bawah meluncur ke tab baru, panel crossfade di tempat | `UrlTabs` (`url-tabs-marker`, `SwapMotion`) |
| Buka buku Istilah Teknis | Seperti buku Bahasa sampai merebah; lalu bukunya menjadi tablet: halaman memadat jadi badan tipis, sapuan cahaya mengubah sampul tercetak menjadi kaca gelap, bingkai menyala, layar bangun, dan hologram Peta Otak (2D dulu) naik di berkas cahaya. Rinciannya di "Pola tablet Istilah Teknis" | `study/tablet/tablet.ts`, `terms-tablet.tsx` |
| Buka buku Rumus | Lembarnya lepas dan mendarat seperti dua buku lain; sampulnya pecah menjadi piksel dan tumbuh bertingkat menjadi meja crafting, lalu lembar-lembar rumus naik di berkas cahaya. Rinciannya di "Pola buku Rumus" | `study/formulas/table-scene.ts`, `formulas-book.tsx` |
| Koleksi → meja (Rakit, Susun ulang) | Kamera menunduk ke permukaan meja (0,95 dtk) sementara lembarnya memudar dan papan serta simbol masuk; kembali memutarnya terbalik. Rumus yang baru disimpan terbang dari papan ke tempatnya di koleksi (0,9 dtk) | `table-scene.ts` (`setCrafting`, `arrive`) |
| Ganti tampilan hologram | 2D ↔ 3D: yang satu turun ke layar, yang lain naik (0,9 dtk), kamera meluncur ke posisinya. Antartampilan 3D: tampilan baru tumbuh dari layar dengan intro singkatnya, kabut memudar ke skema tampilan itu (0,6 dtk) | `study/tablet/hologram.ts` |
| Tablet → ruang bidang / halaman istilah | Hologram meluncur melewati kamera sementara kabut terbuka ke ruang atau halaman itu (0,65 dtk); kembali dari sana, tablet datang lagi sudah jadi tablet (tanpa animasi angkat) | `close(…, "dive")`, `RESUME_AT` |
| Daftar ↔ Kartu | Tampilan lama memudar, yang baru muncul di tempat yang sama | `ViewSwap` dengan `key` per tampilan |
| Tambah / hapus / urutkan | Item baru naik ke tempatnya, yang dihapus memudar ("Urungkan" mengembalikannya dengan cara yang sama), yang lain meluncur. Daftar panjang (Istilah Teknis, Bahasa) tidak meluncur, supaya satu istilah baru tidak menggerakkan ratusan | `ListItemMotion` (`glide` untuk daftar pendek): silabus, sumber, istilah |
| Masuk Peta Otak | Intro per tampilan: penuh sekali per sesi, singkat sesudahnya dan saat ganti tampilan, langsung selesai oleh klik/gulir/tombol apa pun. Rinciannya di "Intro Peta Otak" | `src/lib/vocab/map/intro.ts`, `brain-map.tsx`, `brain-map-3d.tsx`, `scenes/*.ts` |

Pengecualian dari aturan "hanya transform/opacity": animasi ukuran grup bawaan View Transitions (snapshot, bukan layout) dan `clip-path` gelombang tema.

## Komponen dasar

| Kelas / komponen | Keterangan |
|---|---|
| `btn` + `btn-primary` / `btn-secondary` / `btn-ghost` / `btn-danger`, `btn-sm` | Tombol pil, tinggi 40 px (32 px untuk `btn-sm`), minimal 44 px di layar sentuh |
| `btn btn-ring` | Tombol berbingkai cincin empat primer, **hanya untuk satu aksi terpenting** di halaman (mis. "Buat laporan") |
| `lift` | Kartu yang bisa diklik: terangkat 3 px dan condong 0,3° saat disorot atau difokus; bayangannya pseudo-elemen yang memudar masuk |
| `ChapterTitle` (`components/ui.tsx`) | Penanda bab: bentuk + nomor + garis + judul huruf besar. Nomornya `aria-hidden` |
| `PageHeader` (`components/ui.tsx`) | Kepala halaman: `SectionMark` (bentuk + nomor + nama bagian, atau `eyebrow` seperti tautan kembali), judul display besar, deskripsi `text-2`, aksi. `titleName` membuat judul berpindah dari kartu |
| `SectionMark` (`components/section-mark.tsx`) | Penanda bab bagian saat ini, dibaca dari URL; dipakai juga di atas halaman catatan dan laporan |
| `EmptyState` (`components/ui.tsx`) | Lembar putus-putus dengan tiga bentuk kecil yang bergoyang pelan (`shapes` memilih bentuk bagiannya), judul, satu baris bantuan, aksi |
| `components/motion.tsx` | `SharedTitle`, `ListItemMotion`, `ViewSwap`, `SwapMotion`, `SlidingMarker`: pembungkus `<ViewTransition>` dengan kelas `vt-*` di atas |
| `navbar`, `nav-link`, `nav-number`, `nav-shape` | Navbar atas (`components/shell/navbar.tsx`), di semua halaman, `sticky`. Baris 1: tanda, enam bagian bernomor (mulai 1024 px; di bawahnya tombol "Menu" ke menu layar penuh), Week, jam (mulai 1280 px), tema, akun. Baris 2 hanya bila ada isinya (lihat Sub-tab). Kaca buram di halaman biasa, hampir bening di Perpustakaan dan Peta Otak; solid bila "reduce transparency". Link aktif (`aria-current="page"`) duduk di atas pil kertas terangkat dengan bentuk bagiannya; setiap link menyimpan ruang untuk bentuknya, dan `html` memakai `scrollbar-gutter: stable`, jadi navbar tidak pernah bergeser antara halaman panjang dan halaman layar penuh |
| `SlideGroup` (`components/slide-group.tsx`) | Baris pilihan dengan satu pil kertas terangkat (`slide-thumb`) yang meluncur ke pilihan aktif lewat transform, di bawah labelnya. Sebelum terukur, item aktif menggambar pilnya sendiri. Dipakai di link navbar, bagian Ruang Studi, halaman Istilah Teknis, 2D/3D, tampilan 3D, Daftar/Kartu, filter bahasa, tab Subjek |
| `NavSlot` (`components/shell/nav-slot.tsx`) | Portal ke baris kedua navbar: `place="start"` (bawaan) untuk sakelar yang memegang state halaman di samping tab (Daftar/Kartu, tampilan 3D, tab Subjek); `place="end"` untuk alat halaman di ujung kanan (cari, Batas, Gelap/Terang, Putar otomatis, info Peta Otak) |
| `AccountMenu` (`components/shell/parts.tsx`) | Inisial akun dalam lingkaran di navbar, membuka popover native berisi email + "Keluar" |
| `ThemeToggle` (`components/shell/theme-toggle.tsx`) | Tombol terang/gelap dengan gelombang |
| `bob`, `bob-1…3` | Goyangan pelan bentuk di sapaan dashboard dan login; diam bila gerak dikurangi |
| `icon-btn` | Tombol ikon 36 px, minimal 44 px di layar sentuh |
| `input`, `label`, `hint` | Formulir |
| `card` | Kartu |
| `dialog` | `<dialog>` modal: panel `rounded-panel` di atas `--scrim`. Lebarnya diatur di tempat pakai, mis. `dialog w-[min(32rem,calc(100vw-2rem))]` |
| `segmented` + `segmented-item` (`segmented-sm` untuk versi kecil) | Pilihan 2–4 opsi berbentuk pil. Item aktif ditandai `aria-current="page"` (tautan), `aria-pressed="true"` (tombol), atau `aria-selected="true"` (tab). Dipakai di sakelar Peta 2D/3D, Daftar/Kartu, Tulis/Pratinjau, dan jenis sumber |
| `BrandMark` (`src/components/shell/brand-mark.tsx`) | Tanda aplikasi (empat bentuk Bauhaus). Ukuran `sm`/`md`/`lg`; dipakai di navbar, login, dan `/r/[token]` |
| `chip` | Chip netral |
| `chip chip-tone tone-*` | Chip berwarna: latar lembut + penanda berbentuk + teks tinta. Pilihan tone: `tone-domain-1` … `tone-domain-10`, `tone-none`, `tone-good`, `tone-warn`, `tone-bad`, `tone-info`. Bentuk penandanya di tabel palet dan sinyal |
| `RollText` (`src/components/roll-text.tsx`) | Teks bergulir saat hover/fokus untuk item nav dan tombol utama. Salinan teksnya `aria-hidden` |
| `src/components/shell/` | Navbar atas (`navbar.tsx`), menu layar penuh di bawah 1024 px (`nav-menu.tsx`), isi baris kedua per rute (`subNavFor` di `nav-items.ts`), jam, chip Week |

Warna subjek dan status dipetakan ke kelas-kelas ini di [`src/lib/constants.ts`](../src/lib/constants.ts) (`SUBJECT_COLORS`, `STATUS_META`).

### Kartu bolak-balik (`flip-card`)

`VocabCard` (`src/components/vocab/vocab-card.tsx`), tampilan Kartu di Istilah Teknis:

| Unsur | Aturan |
|---|---|
| Struktur | `li.flip-card` > `button.flip-card-inner` berisi dua `flip-face` (`flip-back` untuk sisi belakang). `data-flipped` di `li` memutar 180° pada sumbu Y |
| Interaksi | Tombolnya `aria-pressed`, jadi klik, tap, Enter, dan Spasi membalik. Sisi yang tersembunyi `aria-hidden` |
| Isi | Depan: Week, istilah, alias, domain atau status. Belakang: ringkasan definisi (`excerpt`); Markdown + rumus lengkap tetap di drawer |
| Aksi lain | Tombol "Buka detail" di luar bagian yang berputar, supaya tidak ikut terbalik |
| Gerak | `transform` selama `--dur-slow`; dengan reduced motion sisi langsung berganti |

### Marquee (`marquee`)

`TermMarquee` (`src/components/vocab/term-marquee.tsx`), strip "Istilah terbaru" di dashboard. Komponen server, tanpa JavaScript.

| Unsur | Aturan |
|---|---|
| Struktur | `.marquee` berisi dua `.marquee-group` yang sama, masing-masing selebar strip atau lebih, bergeser `translateX(-100%)`, jadi putarannya tanpa sambungan walau isinya sedikit. Grup kedua `aria-hidden` + `inert` |
| Berhenti | Saat hover, saat ada fokus di dalamnya, dan saat checkbox "Jeda" (`TermMarqueePause`) dicentang. Checkbox dan strip harus berada di dalam pembungkus `.marquee-host` |
| Kecepatan | 3 detik per istilah, minimal 24 detik per putaran |
| Reduced motion | Diam, salinan dan tombol Jeda disembunyikan, strip bisa digeser ke samping |

### Sub-tab

Sub-tab dan sakelar tampilan tinggal di **baris kedua navbar**, bukan di halaman:
- Ruang Studi tidak punya tab: Istilah Teknis dan Bahasa adalah buku di Perpustakaan, dan halaman-halamannya (Daftar, Domain, Peta Otak penuh, daftar diksi) dibuka dari tombol di dalam buku. Di halaman itu, baris kedua diawali `BookCrumb` ("← Istilah Teknis" / "← Bahasa", membuka bukunya lagi), lalu `MapViewSwitch` (2D/3D) di Peta Otak. Di Perpustakaan sendiri baris kedua kosong.
- Lewat `NavSlot`: Daftar/Kartu (`vocab-browser.tsx`), Luar angkasa/Otak/Kubus (`brain-map-3d.tsx`), filter bahasa di halaman Bahasa (`language-browser.tsx`), dan tab Subjek beserta jumlahnya (`UrlTabs`, `?tab=`). Rute subjek membuka baris itu sejak render server (`slotOnly`), jadi navbar tidak membesar terlambat.
- Di ujung kanan (`NavSlot place="end"`): alat Peta Otak dari `map-chrome.tsx`, yaitu cari ringkas (melebar saat dipakai), Batas, Gelap/Terang (Kubus), Putar otomatis (pil kertas terangkat saat aktif), dan info. Label kata baru tampil di layar lebar (`ResponsiveLabel`: tampilan 3D mulai 1280 px, Gelap/Terang dan Putar otomatis mulai 1536 px); di bawahnya ikon dengan tooltip dan label untuk pembaca layar. Baris kedua `position: relative`, jadi label tersembunyi pun ikut tergulir di dalamnya.
- Baris kedua muncul halus saat dibuka dan hilang seketika saat ditutup. Di layar sempit bisa digeser ke samping.

### Istilah multi-domain

Satu istilah bisa milik beberapa domain (mis. "Allah" di Islam, Katolik, Kristen). Satu domain **utama** (`vocab_terms.domain_id`: warna, posisi dasar, sampul) ditambah domain **tambahan** (`vocab_term_domains`).

| Tempat | Aturan |
|---|---|
| Istilah tertunda | Saran domain berupa chip yang bisa dicentang lebih dari satu; yang pertama dicentang menjadi utama (ditandai "utama"). Tombolnya "Pasang n domain" |
| "Juga cocok di" | Domain yang skornya hampir sama dengan yang teratas (`MULTI_SUGGEST_MARGIN` di `vocab-config.ts`) dan belum dipasang, sebagai chip "+ Nama" yang menambahkannya dengan satu klik. Hanya saran: domain tidak pernah dipasang otomatis |
| Drawer (`term-domains.tsx`) | Chip utama, lalu chip tambahan dengan "Jadikan utama" dan ×, saran "Juga cocok di", dan "Tambah domain lain…" |
| Daftar, Kartu, Perpustakaan | Chip domain utama + `+n`. Filter, hitungan di halaman Domain, dan ruang Perpustakaan memperhitungkan semua domain istilah (`inDomain`, `termDomainIds` di `src/lib/vocab/format.ts`) |
| Tambah cepat | Nama yang sudah ada tidak membuat duplikat: ajakan membuka istilah itu untuk menambah domain |

### Saran domain (istilah terlalu luas, `src/components/vocab/broad-term.tsx`)

Istilah yang sebenarnya nama bidang ilmu ("Biologi") disarankan menjadi domain. Aturannya di docs/SPEC_KOSAKATA_PETA_OTAK.md §3.5.

| Tempat | Aturan |
|---|---|
| Kartu saran (`BroadNotice`) | Judul kecil "Lebih cocok jadi domain?" berikon lapisan, kalimat "“X” tampak seperti bidang ilmu, bukan istilah. Sarannya: domain utama / cabang P.", alasan sebagai daftar bertitik kecil, lalu "Jadikan domain" (primer kecil) dan "Tetap istilah" (ghost) |
| Simpan istilah | Toast "Istilah disimpan. “X” tampak seperti bidang ilmu, lebih cocok jadi domain." dengan aksi "Lihat saran" (Daftar) atau "Jadikan domain" (tablet) |
| Daftar | Banner tinjau menambah "n lebih cocok jadi domain" dan tautan "Lihat saran domain"; drawer menampilkan kartu saran di bawah baris chip |
| Kelola domain | Bagian `#saran-domain` "Saran domain · n" di atas daftar domain, kartu saran dalam grid |
| Tablet | Kartu saran di panel istilah yang dipilih, sebelum "Istilah terdekat" |
| Dialog "Jadikan domain" | Isian domain yang sama dengan "Domain baru" (`DomainFields`: nama, deskripsi, warna, induk), terisi dari istilahnya: deskripsi = definisi tanpa Markdown dan tanpa awalan "X adalah", warna = warna palet pertama yang belum dipakai. Sesudahnya toast "“X” sekarang domain utama. n istilah kini masuk ke sana." dengan "Urungkan" |

### Pola Peta Otak (`src/components/vocab/map/`)

| Unsur | Aturan |
|---|---|
| Titik | Garis nol-panjang (`M x,y h0`) dengan `stroke-linecap: round` dan `vector-effect: non-scaling-stroke`, jadi ukurannya tetap saat zoom. Warna = `var(--domain-N)` bidang tingkat atas; tanpa domain `var(--domain-none)`; istilah `pending` sedikit pudar. Muncul dengan `animate-dot-in` |
| Wilayah | Isi warna bidang dengan opasitas 0,09 (0,22 saat disorot dari legenda), garis tipis 0,55 |
| Label | `var(--text)` dengan halo `var(--surface)` (`paint-order: stroke`), supaya terbaca di atas wilayah mana pun di kedua mode. Label wilayah huruf kapital tebal. Label tidak pernah keluar kanvas |
| Pilihan | Cincin `var(--text)` di titik terpilih; garis ke 6 tetangga dengan tebal dan opasitas sesuai skor kemiripan |
| Panel detail | Panel kanan `md:w-80` di desktop, bottom sheet `rounded-t-panel` setinggi maksimal 62% peta di HP. Titik terpilih digeser keluar dari area yang tertutup panel |
| Kontrol zoom | `icon-btn` di tepi kanan, tengah vertikal (`.map-zoom`). Di layar sentuh hanya "Tampilkan seluruh peta" (cubit untuk zoom) |
| Gerak | Pindah ke titik 450 ms, perpindahan setelah susun ulang 600 ms. Tanpa animasi saat `prefers-reduced-motion` |
| Irisan (multi-domain) | Titik istilah multi-domain ikut membentuk wilayah tiap domainnya dan tidak pernah dibuang sebagai pencilan, jadi wilayah-wilayahnya bertumpuk di titik itu seperti diagram Venn. Titik yang terlalu jauh untuk diraih wilayah lain (`OVERLAP_REACH`) dihubungkan dengan sulur putus-putus `4 3`. Titiknya bercincin warna domain lain (satu cincin per domain). Tooltip dan panel: "Juga di: …" |

### Peta Otak layar penuh (`map-stage.tsx`, `map-chrome.tsx`, `safe-area.ts`)

Keempat tampilan (2D, Luar angkasa, Otak, Kubus) mengisi kolom utama seperti Perpustakaan.

| Unsur | Aturan |
|---|---|
| Panggung | `MapStage` (`.map-immersive theme-scope`, `data-map-stage`). Kanvas `.map-canvas` menjadi lapisan `fixed` selayar penuh di bawah kaca navbar; halaman meneruskan pointer ke peta kecuali di panel dan kontrol. Kolomnya selebar isi navbar (`90rem`), jadi kepala sejajar dengan navbar |
| Navbar | Hampir bening di atas peta (`isImmersive`), dengan halo di belakang teks |
| Kanvas bersih | Tanpa kepala yang terlihat: tab "Peta Otak" yang aktif di navbar sudah jadi judulnya (`MapHead` hanya `h1` untuk pembaca layar), dan semua kontrol ada di baris kedua navbar. Legenda (`MapLegend`) daftar ringan tanpa kartu di kiri atas kanvas, dengan halo di belakang teks; kolom di layar lebar, baris yang bisa digeser di HP. Statistik (`MapStatsLine`) satu baris di bar Week `.map-week` di kiri bawah, disembunyikan di bawah 48rem. "Cara membaca" (`MapInfoPanel`) panel kaca di bawah navbar sebelah kanan (`--nav-h`), berisi deskripsi tampilan, cara membaca, dan kredit model otak; Esc atau × menutupnya |
| Pusat gambar | `measureSafeArea` mengukur bagian kanvas yang tertutup navbar dan, di HP, baris legenda (atas, maks 45%), kolom legenda di layar lebar (kiri), dan bar Week (bawah, maks 30%). 2D: skala dan pusat dihitung untuk area bebas itu. 3D: kanvas virtual `setViewOffset` berpusat di area bebas, dan `camera.zoom` membingkai gambar untuk tinggi area bebas, atau lebarnya di layar potret; panel detail atau sheet yang terbuka hanya menggeser gambar, tidak mengubah ukurannya |
| Tema | Tampilan 3D menulis `data-map-scheme` di `<html>` selama tampil, jadi seluruh halaman, navbar dan panel kaca ikut, memakai tema scene (Luar angkasa selalu gelap), bukan tema aplikasi; pilihan aplikasi kembali saat scene ditinggalkan |

### Intro Peta Otak (`src/lib/vocab/map/intro.ts`)

Mengikuti protokol kedatangan MGM: kunjungan baru mendapat intro penuh, kunjungan berikutnya singkat, reduced motion tanpa gerak.

| Unsur | Aturan |
|---|---|
| Jenis | `introKind`: `instant` saat reduced motion; `short` (800 ms) bila tampilan itu sudah diputar penuh di sesi ini (`sessionStorage` `islab-peta-intro`) atau saat ganti tampilan 3D; selain itu `full` |
| Tidak menghalangi | Pointer, gulir, atau tombol apa pun langsung melompat ke akhir. Kontrol tetap bisa dipakai selama intro |
| Shell 3D | Zoom panjang sambil berputar. Kamera datang dari lebih jauh (`dolly` × jarak), lebih tinggi (`rise`), dan memutar dari samping (`orbit`) menurut `introCamera`: mendekat pelan–tetap–pelan, putarannya paling cepat di awal lalu mengendur searah "Putar otomatis", dan mendarat tanpa sisa kecepatan supaya putaran otomatis menyambung mulus. Tirai (`veil`, `bg-paper-ink`) memudar keluar di 3–30% waktu, label muncul di 82–100%, lalu `data-intro="done"` di kanvas. Intro singkat memakai jalur yang sama, lebih dekat (`shortPath`). Durasi, tirai, dan jalur per tampilan di `scenes/registry.ts` (`intro`) |
| Luar angkasa (6 s; dolly 2,6, orbit 1,2, rise 0,5) | Tirai hitam memudar, bintang menyala, gugus galaksi tumbuh dari titik (skala 0,03 → 1) sambil berputar spiral yang mengendur sepanjang intro, benda langit menyala, lalu label. Dolly dibatasi supaya kamera tetap di dalam cangkang bintang |
| Otak (5,2 s; dolly 2,4, orbit 0,9, rise 0,3) | Tumbuh dari titik (0,06 → 1) sambil berputar satu setengah putaran yang terus mengendur sampai mendarat; neuron, halo, sinaps, dan jembatan memudar masuk bergiliran |
| Kubus (4,6 s; dolly 2,6, orbit 1, rise 0,4) | Seluruh kubus berputar masuk dan mengendur, rusuk dan grid tumbuh, titik dan cincin mekar dari pusat ke posisinya, lalu wilayah muncul |
| 2D (2,7 s) | Peta mendekat pelan dari jauh sambil sedikit berputar (skala 0,78 → 1, −4° → 0°, 2,2 s; `g.map2d-zoom` di luar grup milik d3-zoom), garis wilayah tergambar (`pathLength=1` + `stroke-dasharray`), isinya memudar masuk, titik muncul berurutan per Week, label terakhir |
| Panel | Legenda dan bar Week meluncur masuk (`map-rise`); diam saat reduced motion |
| Menambah intro scene | `ViewScene.intro?(t, kind)` menerima kemajuan 0–1; `fadeTree(object, share)` memudarkan satu cabang scene dan mengingat opasitas aslinya |

### Pola Peta Otak 3D (`src/components/vocab/map/brain-map-3d.tsx` + `scenes/`)

| Unsur | Aturan |
|---|---|
| Kanvas | Pembungkus `theme-scope scheme-dark`/`scheme-light` + `text-text`, jadi semua token, termasuk panel detail, mengikuti tema kanvas, bukan tema aplikasi. Latar gradien radial dari token |
| Warna 3D | Warna token dibaca lewat elemen probe (`getComputedStyle`), supaya `light-dark()` terselesaikan. Warna benda fisik (lubang hitam, gas panas, cahaya bintang, jaringan) boleh berupa konstanta di scene karena bagian dari gambar, bukan antarmuka |
| Label | Overlay HTML yang diproyeksikan dari 3D tiap frame, tabrakan diselesaikan dengan `placeLabels`. Nama bidang: lima terbesar 60%, yang disorot 100% (`FIELD_LABELS`). Tanpa angka jumlah |
| Sorotan | `HighlightLayer`: titik terpilih/hover lebih besar dan garis ke tetangga, ikut bergerak bila istilahnya bergerak |
| Gerak | Kamera berputar dan orbit bergerak hanya saat "Putar otomatis" aktif; tidak bergerak saat `prefers-reduced-motion` |
| Irisan: Luar angkasa | Istilah multi-domain menjadi planet "jembatan" yang mengorbit semua pusat domainnya (matahari cabang, atau lubang hitam bidang): angka-8 untuk dua pusat, lintasan kelopak (spline Catmull-Rom tertutup) untuk tiga atau lebih. Lintasannya garis putus-putus tipis. Gerak mati: planet diam di lintasannya (`space-model.ts`: `Route`, `routePoint`) |
| Irisan: Otak | Neuronnya di perbatasan lobus: slot permukaan terdekat dengan titik tengah pusat lobus-lobusnya (`borderSlots` di `brain-model.ts`), bercincin halo warna domain lain, dengan sinaps melengkung ke neuron terdekat di tiap lobus |
| Irisan: Kubus | Titik di posisi UMAP-nya dengan cincin warna domain lain; ikut di batas wilayah semua domainnya (`Group3d.guests`), dengan garis tipis ke pusat tiap wilayah saat disorot |

**Menambah visualisasi 3D**: tulis kelas yang mengimplementasikan `ViewScene` (`scenes/common.ts`), lalu tambahkan satu entri di `scenes/views.ts` dan konstruktornya di `SCENES` di `scenes/registry.ts` (pemeriksa tipe memintanya). `views.ts` tidak memuat three.js, jadi UI yang hanya menamai tampilan (tombol tablet Istilah Teknis) tidak ikut memuatnya. Entri itu berisi label, ikon, tema (tetap atau `"choice"`), kontrol Batas, gerak sendiri, kecepatan putar, latar, teks info, kredit, baris tooltip, dan intro (`fullMs`, `veil`, `dolly`; scene boleh mengimplementasikan `intro?`). Kedua cangkang (layar penuh dan hologram tablet) tidak perlu diubah. Scene menerima tata letak dari worker (posisi kubus, peran, tetangga, slot otak), semua istilah dan yang tampil, domain, dan fungsi warna token.

### Pola Perpustakaan (`src/components/vocab/library/`)

Ruang Studi › Perpustakaan (`/studi`): buku-buku sebagai lembar kertas di sungai, dan perpustakaan WebGL di belakangnya. Di buku Istilah Teknis tiap istilah selembar kertas; buku Bahasa membuka atlas (pola berikutnya). Konsepnya terinspirasi halaman Articles [MGM Laboratory](https://labmgm.org/articles) (yang meniru unseen.co); kodenya ditulis sendiri.

| Unsur | Aturan |
|---|---|
| Tingkat | **Rak buku**: Istilah Teknis, Bahasa, dan Rumus, sampul warna buku; ketiganya terbuka di atas perpustakaan (tablet, atlas, dan meja crafting, pola berikutnya). **Ruang** (`?bidang=<id>`, dari wilayah atau legenda di tablet): istilah bidang itu, termasuk istilah yang bidang itu hanya domain tambahannya, dan Filter memilih cabang. Masuk/keluar: adegan bergeser, sapuan warna bidang yang dilembutkan ke kabut, daftar ditukar di bawah sapuan, lembar baru meluncur masuk; tombol back browser memutar arah sebaliknya dan posisi scroll rak dipulihkan |
| Halaman istilah | `?istilah=<id>` (klik lembar; balik kartu pindah ke ikon kecil di pojok). Hero: Week + tanggal, istilah besar yang hurufnya naik dari dalam katanya, alias, chip bidang. Sampul 5:2, definisi (Markdown + KaTeX, dimuat dinamis), istilah terdekat (`match_vocab_terms`), kaitan subjek/topik/catatan, "Edit di Daftar". Blok muncul saat masuk layar; dengan reduced motion semuanya diam. Di dunia: lensa mati, kamera tenang, kabut jauh lebih tebal (`uDetail`) agar teks terbaca, dan sampul digambar sebagai lembar air (gelombang memunculkan gambar dengan buih, riak dari pointer, cipratan saat klik; `world/cover.ts`). Tanpa dunia: tirai kertas yang bergeser |
| Istilah berikutnya | Di ujung halaman istilah (`next-threshold.tsx`): hanya input setelah sampai bawah yang dihitung (gulir 2 tinggi layar, seret 400 px, atau tombol Bawah/PageDown/Spasi/End), surut 1 detik setelah diam. Progres menaikkan kubah warna bidang istilah berikutnya dan membawa namanya ke atas; di 100 % (atau klik/Enter) kubah membanjiri layar dan halaman berganti di bawahnya. Urutannya mengikuti daftar asal (ruang, hasil cari, atau bidang istilah). Tombol back langsung kembali ke ruang |
| Navbar | Hampir bening di atas dunia (tint 14%, blur 3 px, halo teks), seperti header MGM di atas perpustakaannya. Dengan "reduce transparency" (Windows: Transparency effects mati) navbar solid yang memudar ke bawah tanpa garis tegas. Bagian Ruang Studi di baris kedua navbar |
| Masuk | Sungai ditahan di atas kertas sejak paint pertama (`data-library-world` belum `gl`/`dom`), dunia menggambar tanpa terlihat sampai kartu yang tampil bertekstur (`onReady`, paling lama `entrance.READY_MAX`), lalu `reveal`: kanvas memudar masuk 0,6 detik, lembar naik bergiliran, lensa kunjungan pertama "settle" dari saat itu. Batas tahan `entrance.HOLD_MS` waktu terlihat; lewat dari itu kartu DOM tampil (`data-library-shown`) dan dunia yang terlambat ber-crossfade (`data-library-late`: muka DOM memudar keluar, kanvas masuk). Failsafe CSS 3 detik bila tidak ada script. Engine dimuat saat ada niat (`preloadLibraryWorld`) |
| Keluar | Kanvas punya `view-transition-name: library-world`: saat meninggalkan Perpustakaan ia surut ke kertas di bawah halaman baru |
| Sumber kebenaran | Halaman DOM lengkap tanpa WebGL: kepala lengket (judul, cari, Filter), sungai kartu, ujung daftar. Tombol/tautan kartu tetap pemilik fokus, area klik, dan nama aksesibel. Tanpa dunia, transisi memakai sapuan DOM (`.library-wash`, transform + opacity) |
| Mode | `data-library-world` di halaman: `pending` → `gl` atau `dom`. `dom` untuk reduced motion, `?noworld`, tanpa WebGL2, renderer perangkat lunak, konteks hilang, atau di bawah 8 fps (`src/lib/vocab/library/world-mode.ts`, `quality.ts`) |
| Sampul | `coverPattern(id)`: grid ubin Bauhaus 10 × 4 dari id istilah (deterministik, Fisher–Yates), warna bidang + nada gelapnya di atas `--paper`. DOM menggambarnya sebagai SVG, dunia sebagai tekstur dari path yang sama |
| Kertas | `--paper` tetap terang di malam hari, seperti kertas di bawah lampu; `--paper-ink` untuk nada gelap sampul dan ikon di atas kertas |
| Lembar | Kamera 2000 px di depan bidang kartu (1 unit = 1 px CSS). Gelombang ±24 px, lipatan di bawah kepala sampai 2400 px ke belakang, kabut kedalaman, balik 180° ke definisi. Matematika lipatan punya kembaran JS di `fold.ts` |
| Hemat GPU | Hanya kartu dalam 1 layar di atas sampai 2,1 di bawah yang punya mesh dan tekstur (maks 28); tekstur digambar dua per frame, yang terdekat dulu |
| Lensa | Distorsi barel + dispersi 10 sampel berbobot panjang gelombang (merah diam, biru paling bergeser), tumbuh dengan r⁴ supaya tengah tajam. Goresan scroll pendek (maks 18 px, ikut arah), tiap sampel diacak per piksel dan membaca mip sekasar jaraknya: satu goresan lembut, bukan deretan salinan. Grain, vinyet, denyut saat klik, sapuan transisi |
| Kursor | Cincin DOM yang tertinggal dan meregang (hanya mouse; kursor asli tetap), jejak partikel, kawanan kertas setelah diam 400 ms |
| Perpustakaan | Prosedural, satuan U = 1/9 tinggi layar: rak tiga lantai di antara pilar ramping, galeri berbalustrade, tangga geser, lengkung melintang runcing, jendela besar bertracery (lancet + rose, siang putih-emas, malam biru dengan bulan) dengan halo dan sinar, lentera berayun, lantai berbatu dengan sungai cahaya, kabut dan debu. Satu shader bahan bersama: ambient tinggi di siang hari, cahaya kunci lembut, ceruk rak lebih gelap, rim bulan di malam hari, genangan cahaya lentera, kabut tinggi + jarak dengan selubung minimum dan cahaya jendela yang menyebar di kabut. Buku pucat di siang hari, gelap di malam hari (`world/palette.ts`). Di ruang bidang semuanya condong tipis ke warna bidang. Siang/malam mengikuti `prefers-color-scheme` dan meluncur halus |
| Warna | Warna UI dibaca dari token lewat elemen probe. Warna benda di dunia (kabut, batu, cahaya) konstanta di `world/palette.ts` |
| Penyetelan | Semua angka di `src/lib/vocab/library/config.ts`, dengan alasannya. `?worldtier=medium|low` mengunci tingkat kualitas, `?noworld` mematikan dunia |

### Pola atlas Bahasa (`src/components/study/atlas/`)

Ruang Studi › Perpustakaan › buku Bahasa (`?buku=bahasa`, `&negara=JP`): peta dunia tempat negara yang punya diksi menyala dalam warna bahasanya. Hologramnya terinspirasi suasana MGM; kodenya ditulis sendiri.

| Unsur | Aturan |
|---|---|
| Buka | Waktu dari klik (`open` di `src/lib/study/atlas/config.ts`): kabut menutup 0–0,5 dtk, buku terangkat dan merebah 0–0,8 dtk (mengecil ke ukuran istirahat agar bentangannya ±78 % lebar peta), sampul membuka 0,55–1,5 dtk, empat halaman lepas berbalik dan melengkung, berkas cahaya 1,35 dtk, peta tersusun dari bawah 1,55–2,8 dtk, kamera dari buku ke peta 1,15–3,15 dtk, negara menyala barat ke timur mulai 2,35 dtk (UI muncul bersamanya). Input apa pun langsung ke ujung |
| Kesinambungan | Buku mulai tepat di rect lembar Bahasa (`poseOnRect`: kedalaman dari tinggi rect, orientasi menghadap kamera), dengan muka lembar dari `drawFront` yang sama dengan dunia sebagai sampulnya. Lembar disembunyikan (`data-lifted`) setelah frame pertama buku tergambar, bukan saat klik. Rak tetap tampil sampai kabut menutup penuh; lalu dunia perpustakaan berhenti menggambar (`setPaused`) |
| Hologram | Peta ekuirektangular 84° U–57° S miring di atas buku. Isi negara tembus pandang (garis pindai naik, pita cahaya turun, kedip halus), garis batas `LineSegments2` 1,1 px, graticule 15°, bingkai bersudut, kerucut cahaya dan debu dari halaman. Gelap: campuran aditif; terang: campuran biasa dengan alpha ×1,25, seperti cetak biru di atas kertas |
| Negara | Hover: garis tebal + label kecil di pointer. Pilih (klik, daftar bawah, `?negara=`): kamera terbang 1,35 dtk ke kotak fokus daratan utamanya (dari skrip build: Prancis tanpa Guyana, AS tanpa Alaska; minimal 6°), yang lain meredup, cincin pin di titik label yang ukurannya tetap di layar. Esc: keluar dari negara, lalu dari buku |
| UI | DOM, sama di semua mode: kepala, tombol buku (Tambah diksi sebagai panel di tempat, Daftar diksi, Kelola bahasa) dan legenda bahasa di kiri (hover menyorot negaranya), negara yang menyala sebagai pil di bawah, panel negara di kanan (diksi per bahasa + "Tambah diksi di sini"). Gambar berpusat di ruang yang tersisa (`setInsets`, lewat `setViewOffset`), termasuk navbar saat ada negara terpilih |
| HP | Panel jadi lembar bawah (≤ 58 dvh), kepala dan pil disembunyikan saat negara terpilih, negara diangkat ke atas lembar. Peta penuh mundur sampai lebarnya muat di layar potret |
| Tanpa hologram | Reduced motion, `?noworld`, tanpa WebGL2, atau renderer perangkat lunak: peta SVG datar (`atlas-svg.tsx`) dengan kabut yang memudar, tanpa animasi buku |
| Tutup | Kebalikan dalam 1,3 dtk ke rect lembar yang sedang ditampilkan rak (kamera kembali ke pose buku dulu agar rect cocok); ke tingkat lain, buku memudar di tempat |
| Pemuatan | UI atlas, bentuk negara (212 KB, ±83 KB gzip), triangulasi (`atlas-mesh.ts`), dan three.js dimuat saat lembar Bahasa disorot/difokus/ditekan atau saat idle di rak buku (`preloadAtlas`, `loadAtlasUi`). UI atlas dipasang langsung dari klik dan dimuat tanpa Suspense (batas Suspense menahan isi baru ±300 ms setelah fallback). Mode diambil dari keputusan dunia Perpustakaan, tanpa membuat konteks WebGL baru. Program shader dikompilasi sebelum frame pertama (`compileAsync`). Hasilnya: buku terangkat ±0,3 dtk setelah klik (build produksi, GPU), selama itu lembar memberi riak tekan. Penanda `atlas:*` (`performance.mark`) mengukur tiap tahap di panel Performance |
| Data peta | Natural Earth 1:50m Admin 0 (public domain), dibangun oleh `scripts/build-atlas.mjs`. Kredit "Peta: Natural Earth" tampil di atlas |
| Penyetelan | Semua angka di `src/lib/study/atlas/config.ts` |

### Pola tablet Istilah Teknis (`src/components/study/tablet/`)

Ruang Studi › Perpustakaan › buku Istilah Teknis (`?buku=istilah`): tablet yang memproyeksikan Peta Otak sebagai hologram. Memakai kesinambungan, kabut, jeda dunia, dan sisipan (`setInsets`) yang sama dengan atlas Bahasa.

| Unsur | Aturan |
|---|---|
| Buka | Waktu dari klik (`open` di `src/lib/study/tablet/config.ts`): angkat dan rebah 0–0,8 dtk; menjadi tablet 0,6–1,5 dtk (blok halaman tinggal 12 %, warna badan grafit, sapuan dari kiri ke kanan mengubah sampul menjadi kaca, bingkai dan titik kamera menyala); layar bangun 1,25 dtk (grid, cahaya tengah, garis pindai); berkas cahaya 1,4 dtk; hologram 1,6–2,8 dtk; nama bidang dan UI 2,3 dtk. Input apa pun langsung ke ujung |
| 2D (bawaan) | Posisi Peta Otak (`map_x`, `map_y`) pada bidang miring 3,5 unit: titik berwarna bidang, wilayah tiap bidang (`mapToPlane` di `src/lib/study/tablet/map2d.ts`: `paddedHull` + `placeGuests` yang sama dengan peta 2D, dihaluskan Catmull-Rom) sebagai garis `LineSegments2` dan kaca bergaris pindai, nama bidang sebagai sprite melayang |
| 3D | Adegan Peta Otak 3D yang sama dengan layar penuh (Luar angkasa · Otak · Kubus dari `scenes/registry.ts`, `study/tablet/hologram.ts`): model, label grup dan istilah (HTML di atas kanvas, `placeLabels`), sinapsis, cincin multi-domain, garis ke istilah termirip, dan orbit yang bergerak. Tampilan terakhir diingat bersama layar penuh (`view-memory.ts`), jadi "Layar penuh" membuka tampilan yang sama. `useLayout3d` dihitung saat 3D pertama kali dipilih; progres tampil di bawah pilihan tampilan |
| Memutar | `OrbitControls` yang sama dengan layar penuh pada kamera orbit milik hologram: seret untuk memutar, gulir/cubit untuk zoom (0,3–2,5 × jarak bingkai), seret kanan untuk menggeser, "Putar otomatis" dengan kecepatan tampilannya (diam saat istilah disorot/dipilih), "Kembali ke tampilan awal". Yang berputar hologramnya, bukan ruangan: hologram diputar supaya kamera tablet melihatnya seperti kamera orbit melihat adegan; zoom menggeser kamera tablet ke arah hologram dengan perbandingan yang sama, jadi tablet ikut mendekat |
| Ukuran | Tiap tampilan diskalakan supaya jarak bingkai layar penuhnya menjadi `FIT` (6,1; Kubus 4,9) unit dunia; ukuran titik dikoreksi (`FULL_FOV` 45° vs FOV tablet 34°) supaya titik terhadap gambar sama dengan layar penuh. Bintang latar Luar angkasa (ukuran piksel tetap) tidak ikut: di tablet ia akan memenuhi seluruh ruangan |
| Skema | Tampilan 3D membawa skemanya sendiri seperti di layar penuh: Luar angkasa gelap, Otak terang, Kubus mengikuti pilihan Gelap/Terang layar penuh (bawaan: skema aplikasi). Seluruh lapisan dan navbar mengikutinya lewat `data-holo-scheme` di `<html>`; kabut berganti warna dengan pudar 0,6 dtk. Kembali ke 2D atau menutup buku mengembalikan skema aplikasi |
| Gambar | Dua lintasan pada satu renderer: tablet dan peta 2D (keluaran linear, warna "seperti tertulis"), lalu hologram dengan keluaran sRGB seperti layar penuh, berbagi buffer kedalaman. Ganti tampilan: shader dikompilasi dulu (`compileAsync`), lalu tampilan baru tumbuh dari layar (0,7 dtk) dengan intro singkatnya |
| Pilih | Hover: nama istilah (di Luar angkasa ditambah perannya: planet, bulan, batuan), atau nama bidang + "buka ruangnya". Klik istilah di 2D: kamera mendekat (jarak 3,1, lebih jauh di layar potret), cincin di titiknya, yang lain meredup. Klik istilah di 3D: orbit hologram terbang ke istilah itu (jarak 1,8, 0,45 dtk) seperti layar penuh, menandainya, dan menarik garis ke istilah termirip (`termDetail`); menutup panel terbang kembali. Keduanya membuka panel istilah (jalur domain, alias, potongan definisi, domain lain, Week, "Buka halaman istilah", "Ubah di Daftar"). Klik wilayah atau nama bidang di legenda: ruang bidang itu; di 3D sorot legenda menebalkan bidangnya |
| Kedekatan | Istilah yang dipilih memperlihatkan kedekatannya dengan istilah lain, seperti layar penuh: panel memuat "Istilah terdekat" (`termDetail`, kemiripan kosinus embedding asli dengan dua desimal dan batang `--holo`; klik untuk memilihnya). Di 2D: garis `LineSegments2` dari istilah ke tiap tetangga (lebih terang untuk yang lebih mirip), titik tetangga tidak meredup dan sedikit membesar. Di 3D: garis milik adegan (`HighlightLayer`). Di keduanya nama tetangga tampil dengan skornya (`study/tablet/labels.ts`: kanan, kiri, atas, atau bawah titik, di dalam area bebas, tidak di balik panel atau navbar). Kamera menunggu tetangga paling lama 0,5 dtk, lalu membingkai istilah beserta tetangganya (`near` di `config.ts`); di 3D bingkai ikut saat ganti tampilan. SVG cadangan menggambar garis yang sama |
| Tombol | Tambah istilah (panel di tempat, `QuickAdd` yang sama dengan Daftar), 2D · 3D, Daftar, Domain, Layar penuh (Peta Otak penuh sesuai tampilan). Di 3D: Luar angkasa · Otak · Kubus, Putar otomatis, Kembali ke tampilan awal. Kredit model otak (dgallichan, CC BY 4.0) tampil di pojok saat Otak dipilih |
| Tanpa adegan | Reduced motion, `?noworld`, tanpa WebGL2, renderer perangkat lunak: peta 2D datar sebagai SVG dengan tombol dan panel yang sama |
| Tutup | Ke rak: hologram turun, layar padam, kaca kembali jadi sampul, tablet menebal jadi buku, terbang ke lembarnya (1,35 dtk). Ke ruang/halaman: `dive` |
| Pemuatan | UI dan adegan tablet dimuat saat lembar Istilah Teknis disorot/difokus/ditekan atau saat idle di rak buku (`preloadTablet`, `loadTabletUi`), tanpa Suspense; titik Peta Otak (`vocab_map_points`) ikut halaman `/studi`. Penanda `tablet:*` di panel Performance; probe `window.__tablet` untuk QA |
| Penyetelan | Semua angka di `src/lib/study/tablet/config.ts`; warna badan dan kaca tablet konstanta gambar di `tablet.ts` (`DEVICE`) |

Halaman Bahasa (`/studi/bahasa`, `src/components/study/`): daftar diksi sebagai kartu (kata besar, cara baca, arti, contoh, chip bahasa dan negara khas, Week), filter bahasa di baris kedua navbar, form tambah di atas, ubah lewat dialog, hapus dengan "Urungkan". "Kelola bahasa" berisi 22 bahasa bawaan (`src/lib/study/languages.ts`) atau bahasa sendiri, dengan pemilih negara yang bisa dicari.

### Pola buku Rumus (`src/components/study/formulas/`)

Ruang Studi › Perpustakaan › buku Rumus (`?buku=rumus`): bukunya berubah menjadi meja crafting, dan koleksi rumus melayang di atasnya. Memakai kepala, legenda, panel, kabut, jeda dunia, dan sisipan (`setInsets`) yang sama dengan atlas Bahasa. Spesifikasi: docs/SPEC_RUMUS.md.

**Aturan gaya**: hanya mejanya, dan balok yang tergeletak di atasnya, yang bergaya piksel. Papan rumus, simbol, panel, dan tombol tetap hologram atau komponen biasa. Rumus selalu matematika yang tajam (KaTeX), tidak pernah dipikselkan. Tekstur, ikon, dan bunyi digambar atau dibuat sendiri; jangan memasukkan berkas Minecraft.

| Unsur | Aturan |
|---|---|
| Buka | Waktu dari klik (`TABLE_CONFIG.open` di `src/lib/study/formulas/config.ts`): angkat dan mendarat 0–0,8 dtk; sampul pecah menjadi piksel dan tumbuh dalam 9 tingkat 0,65–1,8 dtk; berkas cahaya 1,7 dtk; lembar rumus 1,85–2,85 dtk; UI 2,3 dtk. Input apa pun langsung ke ujung. Dari tautan langsung: mulai sudah jadi meja (`RESUME_AT`) |
| Meja | Satu kotak yang ukurannya bertambah bertingkat; shader-nya menukar piksel sampul ke piksel kayu. Tekstur digambar piksel demi piksel di canvas (`table-textures.ts`) dan tidak dihaluskan. Warnanya konstanta gambar, bukan token |
| Koleksi | Lembar kaca berwarna bidang (`--sheet`, tanpa bidang = netral) dengan sudut siku seperti bingkai peta Bahasa, di dinding lengkung 4 × 2 (lebih sedikit di layar sempit). Terbaru dulu. Diputar dengan seret, roda, ← →, atau tombol ‹ ›; hanya halaman yang tampil yang dipasang |
| Saring | Legenda kiri: "Perlu diulang" (bila ada), lalu bidang. Di ponsel menjadi satu baris pil yang digeser |
| Panel | 400 px di kanan, lembar bawah di ponsel: rumus besar, penjelasan, arti simbol, baris Susun ulang, istilah sebidang, Ubah · Salin LaTeX · Hapus + "Urungkan" |
| Elemen di atas 3D | Lembar koleksi dan petak meja tetap elemen DOM. Adegan menempelkannya tiap frame dengan `matrix3d` dari empat sudutnya (`lib/study/formulas/quad.ts`), jadi tulisan tajam dan klik, seret, keyboard, serta pembaca layar bekerja seperti biasa |
| Layar lebar | Kolom kiri mengikuti lebar halaman (90 rem), jadi sisipan kiri dihitung dari letaknya, bukan angka tetap |
| Tanpa adegan | Reduced motion, `?noworld`, tanpa WebGL2, renderer perangkat lunak: koleksi menjadi grid biasa yang bisa digulir, meja digambar datar dari atas. Isi dan fungsi sama |
| Tutup | Meja mengecil kembali menjadi buku, lalu terbang ke lembarnya (1,45 dtk). Esc bertingkat: balok yang dibawa → meja → koleksi → rak |
| Pemuatan | `formulas-load.ts`: buku dan adegan saat lembarnya disorot/difokus/ditekan atau rak menganggur; meja rakit dan Susun ulang 1,2 dtk setelah buku terbuka atau saat tombolnya disorot. KaTeX tidak ikut halaman rak. Penanda `rumus:*` di panel Performance; probe `window.__rumus` untuk QA |

Pose di rak, terbang, bayangan, dan berkas cahaya ketiga buku ada di `src/components/study/book/stage.ts`. Buku keempat memakainya juga: tulis bentuk akhirnya saja, lalu daftarkan di `library-page.tsx`.

### Pola meja rakit (`workbench.tsx`, `rebuild.tsx`)

Dua hal terjadi di meja yang sama: **Rakit rumus** (`&rakit=`) dan **Susun ulang** (`&main=`). Tata letaknya sama: kepala di kiri, papan di atas meja di tengah, simbol atau skor di kanan (panel bawah di ponsel).

| Unsur | Aturan |
|---|---|
| Permukaan meja | Tata letak menyediakan dua kotak kosong, untuk permukaan meja dan untuk papan (`useTable`, `Tabletop` di `tabletop.tsx`); kamera menunduk sampai mejanya pas di sana. Jangan menaruh meja dengan angka piksel |
| Balok (`BlockFace`) | Satu komponen, dua rupa: kaca tipis di inventaris, balok piksel di dalam `.craft-cells`. Pinggir atasnya berwarna menurut jenisnya (`data-kind`: angka, huruf, yunani, operasi, relasi, struktur, besar, himpunan, panah, fungsi, susunan), dari token `--domain-*`, `--mark-*`, dan `--holo`. Tumpukan memakai lencana jumlah (`.craft-count`) |
| Papan (`FormulaBoard`) | Selalu menghadap kamera, karena letak pangkat, indeks, dan kursor diukur dari huruf di layar. Zona taruh tampil dengan namanya ("pangkat", "batas bawah") selama balok dibawa. Di dalam pecahan atau akar, titik di samping sebuah balok berarti balok itu (`aimAt` di `zones.ts`) |
| Tiga cara, satu hasil | Seret, klik (angkat lalu taruh), dan keyboard selalu tersedia untuk hal yang sama (`use-carry.ts`). Di layar sentuh balok yang diseret digambar di atas jari |
| Penolakan | Balok yang ditolak tidak hilang diam-diam: baris status menyebut alasannya dalam satu kalimat, dengan warna `--danger` dan bunyi rendah |
| Bunyi | Web Audio pendek (`sound.ts`): ambil, taruh, tolak, selesai. Satu sakelar untuk keduanya, diingat di browser |
| Selesai satu ronde | Papan menyala sebentar dan percikan berkas cahaya membesar (1,6 dtk, `cheer`). Reduced motion: hanya warna papannya |

### Pola Pomodoro (`src/components/shell/pomodoro.tsx`)

Timer Pomodoro mengambang di pojok setiap halaman aplikasi, di luar halaman seperti navbar (dirender di `(app)/layout.tsx`). Spesifikasi: docs/SPEC_POMODORO.md.

| Unsur | Aturan |
|---|---|
| Tombol (`.pomodoro-fab`) | Lingkaran 3,5 rem, kaca `--surface`, garis `--border-strong`; cincin progres SVG 2 px berwarna fase lewat `--pomodoro-color` (`data-phase`: merah fokus, hijau istirahat, biru istirahat panjang). Teks tetap tinta teks, tidak pernah warna fase |
| Pojok (`data-corner`) | kanan-bawah (bawaan), kiri-bawah, kanan-atas, kiri-atas. Di pojok atas ia duduk di bawah navbar (`--nav-h`) dan panelnya turun; di pojok bawah panelnya naik dan `.app-column` mendapat ruang 6 rem di bawah |
| Panel (`.pomodoro-panel`) | Kartu biasa (`card`), masuk dengan `pomodoro-in` (`--vt-enter`); kontrol segmen kecil untuk fase, jam besar `display`, titik siklus (`.pomodoro-dot`: terisi = selesai, bergaris = sekarang) |
| Pesan fase selesai (`.pomodoro-bubble`) | Gelembung di samping tombol, 8 dtk, `aria-live` sopan |
| Gerak | Reduced motion: tanpa animasi masuk dan transisi cincin. Cetak: disembunyikan |

### Grafik Sesi fokus (`src/components/dashboard/focus-week.tsx`)

Grafik pertama di app; aturannya dari panduan dataviz dan berlaku untuk grafik berikutnya:

- Satu seri → tanpa legenda; judul bab yang menamainya ("Sesi fokus"), total di kanan atas.
- Batang ≤ 24 px, ujung data membulat 4 px, rata di garis dasar (`--border-strong`), warna `--mark-red` (lolos uji terang/gelap). Angka di ujung batang hanya untuk hari ini dan hari tersibuk.
- Teks tetap tinta teks (`--text-2`, `--muted`), tidak pernah warna seri. Hari ini ditebalkan di sumbu; hari yang belum tiba meredup.
- Hover/fokus pada seluruh kolom hari (area sentuh lebih besar dari batang) menyorot kolom dengan `--surface-2` dan membuka tooltip: nilai dulu (tebal), keterangan sesudahnya.
- Tabel `sr-only` dengan angka yang sama untuk pembaca layar.

## Yang sengaja tidak ikut berubah

`.report-paper` (dokumen laporan mingguan dan halaman berbagi `/r/[token]`) dikunci ke warna, radius, dan font sebelum redesign, supaya tampilan layar, PDF, dan Word tetap sama. Jangan mengarahkan token di blok itu ke token global.

## Anggaran performa (spec §8.4)

Ukuran first-load per halaman dihitung dari hasil build:

```bash
npm run build
```

```bash
node scripts/route-js-size.mjs
```

| Halaman | Sebelum Fase 1 | Sesudah Fase 1 |
|---|---|---|
| Dashboard `/`, JS | 150,9 kB | 151,0 kB |
| `/login`, JS | 139,4 kB | 139,4 kB |
| CSS bersama | 14,2 kB | 14,8 kB |

Semua angka gzip. Batasnya: tambahan JS per halaman (selain Peta Otak) paling banyak sekitar 30 kB dibanding sebelum redesign.

Belum diukur di Fase 1: skor Lighthouse, LCP, INP, dan CLS di dashboard, karena halaman itu butuh login. Ukur lewat Chrome DevTools → Lighthouse (Mobile) pada build produksi.
