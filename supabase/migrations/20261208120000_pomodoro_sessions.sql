-- =====================================================================
-- IS Lab Study Hub — Sesi Pomodoro (sesi fokus yang dijalani)
-- Spesifikasi: docs/SPEC_POMODORO.md
--
-- Timer-nya berjalan di browser (tombol mengambang di setiap halaman);
-- yang disimpan di sini hanya sesi FOKUS yang sudah berakhir, untuk
-- ringkasan di Dashboard. Istirahat tidak dicatat.
--
--   • id dibuat browser saat sesi dimulai: sesi yang sama tidak pernah
--     tercatat dua kali (dua tab, kirim ulang setelah offline)
--   • tanpa soft delete dan tanpa update: catatan, bukan dokumen
--   • Row Level Security: hanya pemilik; anon tidak punya akses
-- =====================================================================

create table public.pomodoro_sessions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  started_at      timestamptz not null,
  ended_at        timestamptz not null,
  -- Panjang sesi yang direncanakan (menit)
  planned_minutes smallint not null check (planned_minutes between 1 and 180),
  -- Waktu fokus sebenarnya (detik, tanpa jeda)
  focus_seconds   integer not null check (focus_seconds between 1 and 10800),
  -- true: berjalan sampai habis; false: diulang atau dilewati sebelum habis
  completed       boolean not null,
  created_at      timestamptz not null default now(),
  constraint pomodoro_sessions_order check (ended_at >= started_at),
  constraint pomodoro_sessions_span check (ended_at - started_at <= interval '1 day'),
  -- Fokus tidak bisa lebih lama dari rentang mulai–selesai (toleransi jam browser 5 detik)
  constraint pomodoro_sessions_focus check (focus_seconds <= extract(epoch from (ended_at - started_at)) + 5)
);

create index pomodoro_sessions_user_started_idx on public.pomodoro_sessions (user_id, started_at desc);


-- ---------------------------------------------------------------------
-- Row Level Security: hanya pemilik; anon tidak punya akses sama sekali
-- ---------------------------------------------------------------------
alter table public.pomodoro_sessions enable row level security;

create policy "Owner full access" on public.pomodoro_sessions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Supabase memberi semua hak ke authenticated secara bawaan; catatan sesi tidak diubah, jadi update dicabut.
revoke all on public.pomodoro_sessions from anon, authenticated;
grant select, insert, delete on public.pomodoro_sessions to authenticated;
