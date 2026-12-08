# Spesifikasi: timer Pomodoro

Status: dibangun di cabang `feat/pomodoro` (8 Des 2026). Migrasi `20261208120000_pomodoro_sessions.sql` baru diterapkan di stack lokal; **belum di remote** (menunggu konfirmasi Ngurah, aturan §0 di docs/SPEC_KOSAKATA_PETA_OTAK.md). Pola desain: docs/DESIGN_SYSTEM.md › Pola Pomodoro.

## 0. Ringkasan

- Tombol bulat mengambang di pojok setiap halaman aplikasi: timer Pomodoro (Fokus 25 · Istirahat 5 · Istirahat panjang 15, panjang setiap 4 sesi fokus).
- Timer tetap jalan saat pindah halaman dan tersinkron antartab.
- Sesi fokus tersimpan di Supabase (`pomodoro_sessions`). Dashboard menampilkan sesi hari ini dan grafik menit fokus per hari minggu ini.

Keputusan Ngurah (8 Des): riwayat sesi disimpan ke database dan tampil di Dashboard.

## 1. Tombol dan panel (`src/components/shell/pomodoro.tsx`)

| Unsur | Aturan |
|---|---|
| Tombol | Lingkaran 3,5 rem dengan cincin progres berwarna fase (merah fokus, hijau istirahat, biru istirahat panjang). Diam: ikon stopwatch. Berjalan: sisa waktu `mm:ss`; dijeda: angka meredup. Bisa digeser; dilepas, ia melompat ke pojok terdekat (pojok diingat) |
| Panel | Fase (Fokus · Istirahat · Panjang), jam besar, titik siklus "Sesi n dari N", Ulang · Mulai/Jeda/Lanjut · Lewati, dan "Hari ini: n sesi · m menit fokus" (sesi dari peramban ini). Esc atau klik di luar menutup |
| Pengaturan | Lama tiap fase (fokus 1–180, istirahat 1–60, panjang 1–90 menit), istirahat panjang setiap 2–8 sesi, mulai fase berikutnya otomatis (bawaan mati), bunyi (bawaan nyala), notifikasi saat tab lain terbuka (bawaan mati; meminta izin peramban), pojok |
| Fase selesai | Bunyi pendek (WebAudio, tanpa berkas), gelembung pesan 8 dtk di samping tombol, judul tab ikut menghitung (`24:57 Fokus · …`). Notifikasi peramban hanya saat tab tersembunyi dan izin diberikan |
| Lapisan | z-index 32: di atas navbar (30) dan atlas (25), di bawah kabut Perpustakaan (35, 40), toast (50), dan dialog. Tidak ikut dicetak |
| Ruang | Saat tombol di pojok bawah, kolom halaman mendapat ruang 6 rem di bawahnya supaya baris terakhir tidak tertutup selamanya (kecuali Peta Otak layar penuh) |

## 2. Model (`src/lib/pomodoro/`)

- `model.ts`: mesin keadaan murni. Waktu dihitung dari stempel akhir (`endsAt`), bukan hitungan detik, jadi tab yang tidur tidak membuat timer melambat. Dengan "mulai otomatis", fase yang habis saat tab tidur disusul sekaligus.
- Yang dicatat hanya **sesi fokus**: yang selesai, atau yang dihentikan (Lewati/Ulang/ganti fase) setelah berjalan ≥ 60 dtk (`MIN_LOGGED_MS`). Istirahat tidak dicatat.
- `store.ts`: keadaan di `localStorage` (`pomodoro:v1`), tersinkron antartab lewat event `storage`. Sesi yang belum terkirim antre di `pending`; id yang sudah terkirim diingat (`seen`) supaya tidak terhitung dua kali.
- `summary.ts`: ringkasan Dashboard (tanggal di zona waktu aplikasi, Senin–Minggu).

## 3. Penyimpanan

Tabel `pomodoro_sessions` (RLS owner-only, tanpa anon):

| Kolom | Isi |
|---|---|
| `id` | uuid dibuat peramban (`crypto.randomUUID`), jadi kirim ulang aman |
| `started_at`, `ended_at` | awal dan akhir sesi; selisih ≤ 1 hari |
| `planned_minutes` | lama fokus yang direncanakan (1–180) |
| `focus_seconds` | detik fokus sebenarnya (1–10800, ≤ rentang sesi + 5 dtk) |
| `completed` | `true` bila sampai habis |

- Hanya `select`, `insert`, `delete` untuk `authenticated` (tidak bisa diubah; tidak ada `updated_at`).
- `logPomodoroSessions` (`src/lib/actions/pomodoro.ts`) mengirim paling banyak 50 sesi dengan `upsert … ignoreDuplicates` (ON CONFLICT DO NOTHING). Galat kelas 23 (data ditolak) menandai `rejected`: sesi dicoba satu per satu dan yang ditolak dibuang; galat lain (jaringan, server) membuat antrean menunggu percobaan berikutnya.
- Uji: `supabase/tests/pomodoro.test.sql` (pgTAP).

## 4. Dashboard (`src/app/(app)/page.tsx`, `src/components/dashboard/focus-week.tsx`)

- Kartu ringkasan "Sesi fokus": jumlah sesi selesai hari ini, "hari ini · m" menit fokus. Kartu ringkasan kini enam (3 × 2 dari lebar `sm`).
- Bagian "Sesi fokus" di kolom samping: satu batang merah per hari Senin–Minggu (Week berjalan), menit fokus semua sesi (yang selesai maupun dihentikan). Angka di ujung batang hanya untuk hari ini dan hari tersibuk; skala paling kecil 25 menit. Hover/fokus batang: menit dan sesi selesai hari itu. Tabel tersembunyi untuk pembaca layar. Kosong: ajakan memulai dari tombol timer.
