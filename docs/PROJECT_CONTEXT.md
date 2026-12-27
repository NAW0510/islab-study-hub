# IS Lab Study Hub — Konteks Proyek untuk Sesi Planning

> **Untuk Claude:** Dokumen ini adalah ringkasan lengkap proyek web yang sudah saya bangun (bersama Claude Code). Kamu tidak punya akses ke kodenya, jadi semua yang perlu kamu tahu ada di sini. Saya ingin **merencanakan pengembangan berikutnya** bersamamu: bantu saya menentukan prioritas fitur, memecahnya jadi tahapan yang realistis, dan menimbang trade-off-nya. Tanyakan dulu hal yang belum jelas sebelum memberi rencana final. Hasil akhirnya akan saya bawa kembali ke Claude Code untuk diimplementasikan, jadi buat rencana yang konkret (fitur → perubahan data/halaman → urutan pengerjaan).

---

## 1. Apa ini dan untuk siapa

**IS Lab Study Hub** adalah web app **pribadi** (satu pengguna: saya) untuk mencatat perjalanan belajar Machine Learning & Data Science selama program magang/mentee di **IS Lab**.

- Program berjalan per minggu. **Week 1 dimulai Senin, 28 September 2026**, dan tiap Week berjalan Senin–Minggu (sebelum itu dihitung "Onboarding"/Week 0).
- Setiap minggu saya wajib mengirim **Weekly Progress** ke mentor (Sabtu/Minggu) sesuai template *Guidebook Mentee IS Lab*, dan melaporkan progres proyek kelompok (reproduksi paper, dataset, training, evaluasi, dst.) di weekly meeting.
- Tujuan app: satu tempat untuk silabus, catatan, sumber belajar, dan laporan mingguan, supaya laporan bisa disusun cepat dari aktivitas yang sudah tercatat.
- Bahasa UI: **Bahasa Indonesia**. Pertanyaan di template laporan sengaja dipertahankan persis seperti guidebook (sebagian dalam bahasa Inggris).

## 2. Tech stack

| Bagian | Teknologi |
|---|---|
| Framework | **Next.js 16.4** (App Router, Server Components, Server Actions), React 19.2, TypeScript 5 |
| Styling | Tailwind CSS v4 dengan token desain sendiri (lihat `docs/DESIGN_SYSTEM.md`), gaya Bauhaus (bentuk + empat primer), font Hanken Grotesk + Geist, ikon `lucide-react`, mode terang/gelap mengikuti perangkat atau tombol tema, View Transitions React untuk transisi di titik penting |
| Backend | **Supabase**: Postgres + Auth (email/password) + Storage, semua dijaga **Row Level Security** |
| Markdown | `react-markdown` + `remark-gfm` + `remark-math` + `rehype-katex` (rumus LaTeX) |
| Export | `docx` (Word dibuat di server), PDF lewat print browser (`window.print()` + CSS print) |
| Hosting target | **Vercel**, region function `syd1` (Sydney), searah dengan Supabase `ap-southeast-2` |

Catatan Next.js 16: middleware sekarang bernama **`proxy.ts`**, dan ada beberapa breaking change dibanding Next 13–15.

## 3. Arsitektur singkat

- **Gerbang login (`src/proxy.ts`)**: me-refresh cookie sesi Supabase di setiap request dan mengarahkan ke `/login` kalau belum login. Path publik hanya `/login`, `/auth`, dan `/r/<token>` (laporan yang dibagikan).
- **Baca data**: Server Components memanggil Supabase dari server (`requireUser()` → client Supabase yang sudah terautentikasi). Beberapa query paralel per halaman (`Promise.all`).
- **Tulis data**: Server Actions di `src/lib/actions/*` (subjects, syllabus, notes, resources, reports, auth). Setiap action memanggil `requireUser()`, memvalidasi input, lalu `revalidatePath("/", "layout")`. Action mengembalikan `{ error }` kalau gagal.
- **Keamanan**: hanya memakai *publishable/anon key*. Tidak ada `service_role` di app. Setiap tabel punya kolom `user_id default auth.uid()` dan policy RLS "owner full access". Role `anon` tidak punya akses tabel sama sekali.
- **Upload file**: browser mengunggah langsung ke bucket privat `documents` (path `<user_id>/<file>`, maks 50 MB). Server Action hanya menyimpan `storage_path`. File dibuka lewat route `/api/files` yang membuat **signed URL** (berlaku 10 menit).
- **Performa**: menu di-prefetch, client router cache (`staleTimes` 180/300 detik), filter dan pencarian di halaman Catatan/Sumber berjalan di browser tanpa request ke server.
- **Link berbagi laporan**: token acak 24 karakter disimpan di `weekly_reports.share_token`. Halaman publik membaca data lewat fungsi Postgres `get_shared_report(token)` (SECURITY DEFINER), jadi tabel tetap tertutup untuk anon.

## 4. Fitur yang sudah ada

### Dashboard (`/`)
- Sapaan sesuai jam, tanggal hari ini.
- Pengingat laporan minggu ini (belum dibuat / masih draft), lengkap dengan nomor Week dan periode.
- Statistik: topik selesai (x/y dan %), topik sedang dipelajari, total catatan, hari belajar dalam 7 hari terakhir (dihitung dari tanggal catatan), istilah, dan sesi fokus Pomodoro hari ini.
- "Sesi fokus": grafik menit fokus per hari (Senin–Minggu) dari timer Pomodoro.
- "Fokus sekarang": topik yang sedang dipelajari dan topik yang targetnya terlambat atau jatuh dalam 14 hari.
- Progres per subjek (progress bar), 4 catatan terbaru, antrian belajar (sumber yang belum selesai).
- Halaman sambutan 4 langkah kalau belum ada subjek.

### Subjek & Silabus (`/subjects`, `/subjects/[id]`)
- Subjek punya judul, deskripsi, dan warna (7 pilihan).
- Silabus: tambah satu topik, atau **tempel banyak topik sekaligus** (satu per baris, penanda list seperti `1.`, `-`, `[ ]` dibersihkan otomatis, maks 200).
- Tiap topik: status (belum mulai / sedang dipelajari / selesai), target tanggal, deskripsi, urutan (naik/turun). `completed_at` terisi otomatis lewat trigger.
- Tab di halaman subjek (silabus/catatan/sumber) berjalan di browser.

### Catatan (`/notes`)
- Markdown + LaTeX (`$…$`, `$$…$$`), tabel, blok kode.
- Bisa dikaitkan ke subjek dan topik silabus, diberi tag, punya tanggal belajar (`learned_on`).
- Pencarian teks (judul, tag, isi) dan filter (subjek, topik, tag) di browser.

### Sumber Belajar (`/resources`)
- Tipe: YouTube, dokumen, artikel, kursus, lainnya. Tipe ditebak otomatis dari URL.
- YouTube: judul diambil otomatis lewat oEmbed, thumbnail dari `i.ytimg.com`.
- Bisa berupa link **atau** upload file (PDF, slide, notebook) ke Supabase Storage. File lama dihapus otomatis kalau diganti atau sumbernya dihapus.
- Status belajar per sumber, catatan singkat, dan kaitan ke subjek/topik.

### Laporan Mingguan (`/reports`)
- Satu laporan per minggu (unik per `week_number`). Nomor Week dan periode (Senin–Minggu) dihitung otomatis dari `program_start` di profil.
- **Learning Progress** (4 pertanyaan guidebook): *What did you work on this week? / What did you learn or discover? / What was your main challenge? / What is your target for next week?*
- **Project Progress** (4 poin weekly meeting): yang sudah dilakukan, keputusan kelompok, rencana berikutnya, kendala.
- Kolom tautan tambahan. Semua isian berformat Markdown.
- **Isi otomatis**: tombol untuk menyusun draf "worked on" dan "learned" dari aktivitas minggu itu (topik yang selesai/sedang dipelajari, sumber yang disentuh, kalimat pertama tiap catatan).
- Status draft/terkirim (dengan `sent_at`).
- Export: **PDF** (print browser), **Word (.docx)**, **salin teks format chat WhatsApp/Telegram**.
- **Link publik** tanpa login, bisa dibuat dan dimatikan kapan saja. Di halaman publik juga bisa unduh PDF/Word.
- Profil (nama, nomor & nama kelompok, nama mentor, tanggal mulai program) muncul di kepala laporan.

### Timer Pomodoro (tombol mengambang di semua halaman)
- Fokus · Istirahat · Istirahat panjang dengan lama yang bisa diatur, bunyi, notifikasi opsional, dan pojok yang bisa dipindah. Sesi fokus tersimpan ke `pomodoro_sessions` dan tampil di Dashboard. Spesifikasi: docs/SPEC_POMODORO.md.

### Auth
- Login email + password. **Pendaftaran publik dimatikan**, akun dibuat manual di dashboard Supabase.
- Logout lewat `/auth/signout`.

### Ruang Studi (`/studi`)
Menu 04 di navbar (menggantikan Kosakata sejak 27 Nov 2026; spesifikasi di docs/SPEC_RUANG_STUDI.md). Membuka langsung Perpustakaan, tanpa tab di navbar: Istilah Teknis, Bahasa, dan Rumus adalah buku, dan semua pilihannya (tambah, daftar, domain, peta penuh, kelola bahasa) adalah tombol di dalam buku yang terbuka. Halaman turunannya diawali tautan balik "← Istilah Teknis" / "← Bahasa" / "← Rumus". Rute lama `/vocab*` dialihkan ke rute baru, termasuk query-nya.

### Istilah Teknis (`/studi/istilah`, dulu Kosakata, sejak Fase 2)
- Glosarium pribadi: istilah + definisi (Markdown + LaTeX), alias, tanggal belajar (dengan nomor Week), kaitan ke subjek/topik.
- Klasifikasi domain otomatis: Edge Function `vocab-embed` meng-embed teks lewat Voyage AI (`voyage-4`, 512 dimensi, pgvector), membandingkannya dengan prototipe domain + centroid istilah yang sudah disetujui, lalu memutuskan `auto` atau `pending` (ambang di `supabase/functions/_shared/vocab-config.ts`; kalibrasi di docs/VOCAB_CALIBRATION.md). Status `confirmed`/`manual` tidak pernah ditimpa (dijamin di SQL).
- Tabel `vocab_domains` (maks dua tingkat, soft delete) dan `vocab_terms` (soft delete, kolom peta untuk Fase 3), RLS owner-only, RPC batch security invoker.
- UI: tambah cepat, tempel banyak (satu batch embedding), banner tinjau, saran domain sekali klik, drawer detail dengan istilah terdekat, kelola domain (gabung/hapus/klasifikasi ulang).
- Halamannya (`/studi/istilah`, `/studi/istilah/peta`, `/studi/istilah/domain`) dibuka dari tombol di dalam buku Istilah Teknis (Daftar, Layar penuh, Domain); baris kedua navbar-nya diawali "← Istilah Teknis".
- **Istilah terlalu luas**: istilah yang sebenarnya nama bidang ilmu ("Biologi") disarankan menjadi domain (alasan ditampilkan; "Jadikan domain" bisa diurungkan, "Tetap istilah" menyembunyikannya). Deteksi murni teks di app (`src/lib/vocab/broad-term.ts`), tanpa perubahan database.
- Tampilan **Daftar | Kartu** (`?view=kartu`): kartu bolak-balik, depan istilah + domain, belakang ringkasan definisi.
- Tautan langsung: `/studi/istilah?term=<id>` membuka detail istilah, `/studi/istilah?topic=<id>` menyaring istilah satu topik.
- **Satu istilah, banyak domain**: domain utama tetap di `vocab_terms.domain_id`, domain tambahan di tabel `vocab_term_domains` (RLS owner-only, trigger pemilik/domain aktif/bukan domain utama, RPC `make_primary_vocab_domain`; gabung/hapus domain dan centroid saran ikut menghitungnya). Klasifikasi tetap memilih satu domain; domain lain yang skornya hampir sama (`MULTI_SUGGEST_MARGIN`) hanya disarankan sebagai "Juga cocok di", dan kamu yang memasangnya.

### Perpustakaan (`/studi`, prototipe Tahap A)
- Rak buku: **Istilah Teknis** (`?buku=istilah`: bukunya menjadi tablet yang memproyeksikan Peta Otak 2D/3D; wilayah bidang membuka ruangnya, titik istilah membuka panelnya), **Bahasa** (`?buku=bahasa`: atlas hologram), dan **Rumus** (`?buku=rumus`: meja crafting dengan koleksi rumus di atasnya).
- Halaman DOM lengkap (kepala lengket dengan cari + Filter bidang, sungai kartu bersampul pola Bauhaus per istilah, balik ke definisi, ujung daftar) yang selalu jadi sumber kebenaran.
- Dunia WebGL di belakangnya bila perangkat mampu: lembar kartu yang bergelombang dan terlipat di bawah kepala, lensa (barel, pecahan warna di pojok, motion blur scroll, grain), kursor + kawanan kertas, perpustakaan prosedural siang/malam. Dimuat belakangan (import dinamis), dengan tata kelola kualitas dan cadangan ke DOM.
- Di bawah tablet: ruang bidang (`?bidang=`) → halaman istilah (`?istilah=`) dengan hero, sampul air, definisi, istilah terdekat, kaitan, dan tarikan "Istilah berikutnya". Transisi geser + sapuan warna bidang; tombol back mengikuti.
- Kode: `src/components/vocab/library/` dan `src/lib/vocab/library/` (angka di `config.ts`). Belum: gelombang ganti tema (Tahap C), buku/halaman melayang dan glif malam.

### Bahasa (`/studi/bahasa` dan buku Bahasa di Perpustakaan)
- Diksi per bahasa: kata, cara baca, arti (ditulis sendiri, tanpa terjemahan otomatis), contoh kalimat, catatan, negara khas (variasi regional), tanggal belajar (Week). Tambah, ubah lewat dialog, hapus dengan "Urungkan"; filter bahasa di baris kedua navbar.
- Bahasa: 22 bahasa bawaan dengan negaranya (`src/lib/study/languages.ts`) atau bahasa sendiri (mis. Bali → Indonesia); nama, kode ISO 639, warna (palet `--domain-*`), dan negara bisa diubah. Bahasa yang masih punya diksi tidak bisa dihapus.
- Buku Bahasa di Perpustakaan: lembarnya terangkat menjadi buku yang terbuka, lalu peta dunia hologram tersusun di atasnya; negara yang punya diksi menyala dalam warna bahasanya. Klik negara: kamera terbang ke sana dan panel menampilkan diksinya, dengan tambah cepat. Tanpa WebGL2 atau dengan reduced motion: peta SVG datar. Pola: docs/DESIGN_SYSTEM.md › Pola atlas Bahasa.
- Data peta: Natural Earth 1:50m (public domain), dibangun oleh `scripts/build-atlas.mjs` ke `src/lib/study/atlas/`.

### Rumus (buku Rumus di Perpustakaan dan `/studi/rumus`)
- Rumus dirakit seperti main game: 342 simbol dalam 11 tab (bisa dicari dalam bahasa Indonesia, Inggris, atau nama LaTeX) diseret, diklik, atau diketik ke meja crafting 3 × 3, dan **letaknya menentukan artinya** (kanan atas = pangkat, bawah ∑ = batas bawah). Ada mode Matriks sampai 5 × 5, buku resep, tempel LaTeX, urungkan, dan draf otomatis di browser.
- Tiap rumus: nama, penjelasan dan arti simbol (ditulis sendiri, tidak ada arti otomatis), bidang dari domain Istilah Teknis (dipilih sendiri), tanggal belajar (Week). Hapus dengan "Urungkan", salin LaTeX.
- **Susun ulang**: rumus yang tersimpan dibongkar menjadi balok ditambah pengecoh, lalu disusun lagi. Mudah (isi slot kerangkanya) atau Sulit (papan kosong). Waktu, salah, dan petunjuk dicatat; rumus yang belum pernah atau paling sering salah muncul lebih dulu, dan yang hasilnya buruk masuk saringan "Perlu diulang".
- Rumus disimpan sebagai pohon balok; LaTeX diturunkan darinya di server. Mesinnya fungsi murni dengan uji di `src/lib/study/formulas/`. Spesifikasi: docs/SPEC_RUMUS.md. Pola: docs/DESIGN_SYSTEM.md › Pola buku Rumus, Pola meja rakit.

### Integrasi Istilah Teknis (Fase 4, spec §9)
- **Dashboard**: kartu "Istilah" (total + baru minggu ini) dan strip marquee 20 istilah terbaru (CSS saja; berhenti saat hover/fokus/Jeda; diam dengan reduced motion).
- **Laporan Mingguan**: isi otomatis menambahkan "Istilah baru minggu ini (n): …" ke *What did you learn or discover?* dari istilah dengan `learned_on` di periode Week. Pertanyaan template dan ekspor tidak berubah.
- **Catatan**: chip "Istilah terkait" (istilah dengan `note_id` catatan itu).
- **Silabus**: "n istilah" di baris topik.

### Peta Otak (`/studi/istilah/peta`, sejak Fase 3)
- Tiap istilah satu titik berwarna bidangnya; wilayah per bidang atau cabang (padded hull, pencilan tidak ikut membentuk wilayah); label yang saling menghindar.
- Tata letak: PCA untuk 3–14 istilah, UMAP (`umap-js`, di Web Worker) mulai 15 istilah. Dimulai dari PCA atau dari peta sekarang, dengan gravitasi lemah ke tengah dan jangkar ke posisi lama saat susun ulang, lalu Procrustes menjaga orientasi. Semua angka di `src/lib/vocab/layout/config.ts`.
- Istilah baru ditempatkan oleh `vocab-embed` di rata-rata berbobot 5 tetangga terdekat yang sudah berposisi (`map_placed = 'knn'`); banner menyarankan susun ulang setelah cukup banyak.
- Interaksi: tooltip, panel detail/bottom sheet dengan 6 istilah terdekat dari embedding asli, cari, legenda, slider Week + "Putar", seret titik (d3-force), zoom.
- RPC: `vocab_map_points` (ringan, tanpa vektor), `vocab_embeddings`, `save_vocab_layout`, `vocab_knn_neighbors`, `save_vocab_placements`.

### Peta Otak 3D (`/studi/istilah/peta/3d`)
- Tiga tampilan di balik satu sakelar, terdaftar di `src/components/vocab/map/scenes/views.ts` (label, tema, kredit) dan `registry.ts` (kelas adegannya). Hologram 3D buku Istilah Teknis memakai adegan yang sama:
  - **Luar angkasa** (selalu gelap): galaksi per bidang dengan lubang hitam (event horizon, cincin foton, cakram akresi), matahari per cabang, dan istilah sebagai planet/bulan/batuan dengan orbit Kepler. Perannya dihitung dari embedding, per cabang.
  - **Otak** (selalu terang): neuron di permukaan luar model "Brain" karya dgallichan (CC BY 4.0), dipanggang dengan `scripts/bake-brain-points.mjs`. Lobus dibagi ke bidang menurut ukurannya. Kapasitas 1.500 neuron, bertambah 500 setiap kali terlewati.
  - **Kubus**: UMAP 3D dengan wilayah transparan per bidang/cabang dan pilihan Gelap/Terang.
- Semua dihitung di browser (Web Worker) dan disimpan di `localStorage`, dengan sidik jari istilah + domain + versi model. Tidak ada tabel atau RPC baru.
- Label: lima bidang terbesar tampil 60%; bidang dari istilah yang disorot tampil penuh; tanpa angka jumlah.
- Menambah visualisasi 3D baru: satu kelas `ViewScene` + satu entri di `views.ts` + konstruktornya di `registry.ts` (lihat `docs/DESIGN_SYSTEM.md`); ia langsung muncul juga di hologram tablet.
- Istilah multi-domain tampil sebagai **irisan** di keempat peta: wilayah 2D yang bertumpuk (cincin + sulur), planet yang mengorbit beberapa matahari/lubang hitam, neuron di perbatasan lobus, dan titik bercincin yang ikut di wilayah semua domainnya di Kubus.
- Semua tampilan Peta Otak **layar penuh** (seperti Perpustakaan) dengan **intro** per tampilan: penuh sekali per sesi, singkat sesudahnya, bisa dilewati dengan input apa pun.

## 5. Model data (Supabase / Postgres)

Semua tabel: `id uuid`, `user_id` (default `auth.uid()`), `created_at`, `updated_at` (trigger otomatis), RLS owner-only.

| Tabel | Kolom penting | Relasi |
|---|---|---|
| `subjects` | `title`, `description`, `color` | — |
| `syllabus_items` | `title`, `description`, `position`, `status`, `target_date`, `completed_at` | → `subjects` (cascade) |
| `notes` | `title`, `content` (Markdown), `tags text[]`, `learned_on` | → `subjects`, → `syllabus_items` (set null) |
| `resources` | `title`, `type`, `url` **atau** `storage_path`, `status`, `notes` | → `subjects`, → `syllabus_items` (set null) |
| `profiles` | `full_name`, `group_number`, `group_name`, `mentor_name`, `program_start` | PK = `user_id` |
| `weekly_reports` | `week_number` (0–52), `period_start/end`, 4 kolom `learning_*`, 4 kolom `project_*`, `links`, `status`, `sent_at`, `share_token` | unik (`user_id`, `week_number`) |
| `study_languages` | `name`, `code` (ISO 639), `countries text[]` (alpha-2), `color`, `deleted_at` | unik (`user_id`, nama) di antara yang aktif |
| `pomodoro_sessions` | `started_at`, `ended_at`, `planned_minutes`, `focus_seconds`, `completed` (tanpa `updated_at`: hanya select/insert/delete) | — |
| `study_words` | `word`, `reading`, `meaning`, `example`, `notes`, `region` (alpha-2), `learned_on`, `deleted_at` | → `study_languages` (milik pengguna yang sama, dijaga trigger); unik (bahasa, kata) di antara yang aktif |
| `study_formulas` | `name`, `tree jsonb` (pohon balok), `latex`, `meaning`, `symbols jsonb`, `learned_on`, `deleted_at` | → `vocab_domains` (set null; milik pengguna yang sama, dijaga trigger) |
| `study_formula_plays` | `mode` (mudah/sulit), `solved`, `seconds`, `mistakes`, `hints`, `played_at` (tanpa `updated_at`: hanya select/insert/delete) | → `study_formulas` (cascade) |

Storage: bucket privat `documents`, policy berdasarkan folder `<user_id>/`.

Skema ada di `supabase/migrations/` (Supabase CLI): `20261113000000_initial_schema.sql` (tabel inti) dan `20261113000100_weekly_reports.sql` (profil + laporan). Perubahan berikutnya dibuat sebagai file migrasi baru.

## 6. Struktur folder (ringkas)

```
supabase/migrations/                          migrasi database (Supabase CLI)
src/proxy.ts                                  gerbang login
src/lib/supabase/                             client Supabase (server, browser, proxy)
src/lib/actions/                              Server Actions per fitur
src/lib/report-template.ts                    pertanyaan guidebook, hitungan Week, format chat
src/lib/report-docx.ts                        generator Word
src/app/login/                                halaman login
src/app/(app)/                                halaman yang butuh login (dashboard, subjects, notes, resources, reports)
src/app/r/[token]/                            halaman publik laporan yang dibagikan
src/app/api/files/                            signed URL untuk file upload
src/components/                               komponen UI
```

Ukuran: sekitar 6.400 baris TypeScript/TSX/SQL/CSS.

## 7. Kondisi saat ini (per 28 November 2026, Week 9 program, Fase 0–4 dan Ruang Studi selesai)

- ✅ Jalan di lokal (`npm run dev`). Dependensi terpasang, env sudah diisi.
- ✅ Semua tabel (termasuk `profiles` dan `weekly_reports`) sudah ada di Supabase. Laporan Mingguan bisa dipakai.
- ✅ Kode ada di repo GitHub **privat**.
- ✅ Supabase CLI (devDependency) terhubung ke project. Skema dikelola sebagai migrasi di `supabase/migrations/` dan riwayatnya sinkron dengan remote.
- ✅ Tipe TypeScript hasil generate ada di `src/lib/supabase/database.types.ts` (`npm run db:types`). Kode lama masih memakai tipe manual di `src/lib/types.ts`.
- ✅ Unit test dengan Vitest (`npm test`), termasuk uji kontras warna.
- ✅ Design system baru (Fase 1): token warna/tipografi/radius/gerak, menu layar penuh di mobile, dashboard dengan penanda Week. Fase 4 menyelesaikan restyle halaman lain (login, `/r/[token]`, dialog, kontrol segmen); restyle Bauhaus dan navbar atas menggantikan gaya dan sidebar awalnya.
- ✅ Backup database (dump skema + data) disimpan di luar repo.
- ✅ Fase 2 (Kosakata MVP) selesai dan sudah di `main`; fungsi `vocab-embed` aktif di remote dengan Voyage asli (7/7 kasus klasifikasi benar).
- ✅ Fase 3 (Peta Otak 2D) selesai dan sudah di `main`; migrasi `vocab_map` dan `vocab-embed` v2 di remote.
- ✅ Peta Otak 3D (sekarang `/studi/istilah/peta/3d`: Luar angkasa · Otak · Kubus) sudah di `main`.
- ✅ Fase 4 (integrasi Kosakata, tampilan Kartu, sisa redesign) sudah di `main` (PR #8, #9).
- ✅ Perpustakaan (sekarang `/studi`) sudah di `main` (PR #10).
- ✅ Restyle Bauhaus (arah labmgm.org) untuk semua halaman dan transisinya sudah di `main` (PR #11).
- ✅ Istilah multi-domain + irisan di peta + Peta Otak layar penuh dengan intro sudah di `main` (PR #12). Migrasi `20261118120000_vocab_multi_domain.sql` sudah diterapkan di remote; riwayat migrasi lokal dan remote sinkron.
- ✅ Navbar atas menggantikan sidebar, sudah di `main` (PR #13): satu navbar kaca di semua halaman yang tidak pernah bergeser, baris kedua untuk sub-tab, sakelar tampilan dan alat Peta Otak, transisi antarhalaman Kosakata, dan masuk/keluar Perpustakaan tanpa sambungan.
- ✅ Tablet Istilah Teknis dan alur satu pintu sudah di `main` (PR #17): tab Ruang Studi dihapus dari navbar, tombol di dalam buku, buku Istilah Teknis menjadi tablet dengan hologram Peta Otak 2D/3D. Tanpa perubahan database.
- ✅ Hologram 3D tablet = Peta Otak 3D layar penuh sudah di `main` (PR #19): Luar angkasa · Otak · Kubus dengan detail yang sama, bisa diputar seperti layar penuh. Tanpa perubahan database.
- ✅ Kedekatan istilah di tablet sudah di `main` (PR #21): istilah yang ditekan memperlihatkan istilah terdekatnya (daftar dengan skor, garis, nama, dan bingkai kamera) di 2D dan 3D, seperti Peta Otak layar penuh. Tanpa perubahan database.
- ✅ Ruang Studi sudah di `main` (PR #15): Kosakata menjadi Istilah Teknis di dalam Ruang Studi, Perpustakaan dengan rak buku, halaman Bahasa, dan atlas hologram di buku Bahasa. Migrasi `20261127120000_study_languages.sql` sudah diterapkan di remote (28 Nov 2026); riwayat migrasi lokal dan remote sinkron.
- 🚧 Buku Rumus (27 Des 2026) selesai di cabang `feat/rumus`, belum di `main`: meja crafting, koleksi, Susun ulang, dan halaman Daftar. Migrasi `20261227120000_study_formulas.sql` sudah diterapkan di remote (27 Des 2026); riwayat migrasi lokal dan remote sinkron.
- 🔜 Fase 5 (eksplorasi, opsional): tampilan 3D sudah ada; butir lain di spec §10 dipilih nanti. Kalibrasi ambang klasifikasi menunggu ±30 istilah nyata.
- ⚠️ Belum terlihat tanda deploy ke Vercel.
- ⚠️ Tidak ada fitur lupa/ganti password di app. Reset hanya lewat SQL di Supabase.
- ⚠️ Belum ada CI.
- ✅ `npm audit --omit=dev` bersih: `next` dan `eslint-config-next` 16.4.5 (menambal GHSA-mfr8-8qww-v76h dan advisory lain di rilis itu). Dependensi dev masih punya temuan audit.
- ⚠️ Belum ada soft delete (`deleted_at`). Ini dibutuhkan kalau nanti ada sinkronisasi offline ke mobile.

## 8. Rencana/ide yang sudah pernah terpikir

- **Mobile app** (Expo/React Native atau Flutter) memakai project Supabase yang sama. Desain DB sudah disiapkan untuk ini: UUID, `user_id default auth.uid()`, `updated_at` untuk sync inkremental, opsi Supabase Realtime. Perlu ditambah `deleted_at` untuk offline sync penuh.
- **Deploy ke Vercel** dengan region yang cocok dengan Supabase.

### Kandidat ide lain (belum diputuskan, silakan dikritik)
- Halaman ganti password dan alur lupa password.
- Pencarian global (catatan + sumber + topik) dan full-text search di Postgres.
- Flashcard / spaced repetition dari catatan.
- Timer belajar / log durasi belajar per hari, heatmap aktivitas.
- Ringkasan otomatis dengan LLM (merangkum catatan seminggu jadi draf laporan yang lebih natural, atau tanya-jawab atas catatan sendiri).
- Fitur kelompok: berbagi progres proyek dengan anggota kelompok atau mentor (akan mengubah model "satu pengguna").
- Log eksperimen ML (dataset, hyperparameter, metrik) yang terhubung ke Project Progress.
- Import/export data (backup JSON/Markdown).
- PWA (bisa di-install di HP) sebagai langkah sebelum mobile app native.

## 9. Batasan dan prinsip yang ingin dipertahankan

- Tetap sederhana dan cepat untuk dipakai harian. Ini alat pribadi, bukan produk untuk banyak orang (kecuali kita putuskan sebaliknya).
- Keamanan lewat RLS. Jangan pernah memakai `service_role` key di app.
- Biaya rendah: idealnya tetap di free tier Supabase + Vercel.
- Template laporan harus tetap sesuai guidebook IS Lab.
- Logika data sebisa mungkin tetap di Supabase supaya mobile app nanti bisa memakai backend yang sama.

## 10. Yang saya butuhkan dari sesi planning ini

1. Bantu saya memutuskan **apa yang paling bernilai** untuk dikerjakan berikutnya, mengingat program sedang berjalan (sekitar Week 7) dan saya memakainya setiap minggu.
2. Susun **roadmap bertahap** (misalnya: beres-beres dulu → fitur prioritas → eksplorasi), dengan perkiraan usaha kasar per item.
3. Untuk setiap fitur yang dipilih, jelaskan: perubahan tabel/kolom, halaman/komponen yang terdampak, dan risikonya.
4. Tanyakan ke saya hal-hal yang perlu diputuskan (misalnya: tetap single-user atau mulai multi-user? mobile app sekarang atau nanti?).
