-- =====================================================================
-- IS Lab Study Hub — Ruang Studi › Rumus (buku ketiga)
-- Spesifikasi: docs/SPEC_RUMUS.md
--
-- Rumus disimpan sebagai pohon balok (tree); LaTeX-nya diturunkan dari
-- pohon itu di server, jadi keduanya tidak pernah berbeda. Bidangnya
-- memakai domain Istilah Teknis dan dipilih sendiri (tanpa tebakan).
--
-- Sama seperti tabel lain:
--   • id uuid, user_id default auth.uid(), updated_at otomatis
--   • soft delete (deleted_at)
--   • Row Level Security: hanya pemilik; anon tidak punya akses
-- Arti rumus dan simbolnya ditulis sendiri.
-- =====================================================================


-- ---------------------------------------------------------------------
-- study_formulas: satu rumus
-- ---------------------------------------------------------------------
create table public.study_formulas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 120),
  -- Susunan baloknya (src/lib/study/formulas/tree.ts), tanpa id balok
  tree       jsonb not null
             check (case when jsonb_typeof(tree) = 'array'
                         then jsonb_array_length(tree) between 1 and 400 and char_length(tree::text) <= 60000
                         else false end),
  latex      text not null check (char_length(latex) between 1 and 8000),
  -- Penjelasan: apa gunanya, kapan dipakai
  meaning    text not null default '' check (char_length(meaning) <= 4000),
  -- Arti tiap simbol: [{"tex": "\\sigma", "meaning": "simpangan baku"}, …]
  symbols    jsonb not null default '[]'
             check (case when jsonb_typeof(symbols) = 'array'
                         then jsonb_array_length(symbols) <= 60 and char_length(symbols::text) <= 40000
                         else false end),
  -- Bidang Istilah Teknis; kosong = tanpa bidang
  domain_id  uuid references public.vocab_domains (id) on delete set null,
  learned_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index study_formulas_user_learned_idx on public.study_formulas (user_id, learned_on);
create index study_formulas_domain_idx on public.study_formulas (domain_id);


-- ---------------------------------------------------------------------
-- study_formula_plays: satu ronde "Susun ulang"
--   • id dibuat browser, jadi kirim ulang tidak menggandakan catatan
--   • catatan, bukan dokumen: tanpa update dan tanpa soft delete
-- ---------------------------------------------------------------------
create table public.study_formula_plays (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  formula_id uuid not null references public.study_formulas (id) on delete cascade,
  mode       text not null check (mode in ('mudah', 'sulit')),
  -- true: tersusun lengkap; false: menyerah
  solved     boolean not null,
  seconds    integer not null check (seconds between 0 and 7200),
  mistakes   smallint not null check (mistakes between 0 and 999),
  hints      smallint not null check (hints between 0 and 999),
  played_at  timestamptz not null default now()
);

create index study_formula_plays_formula_idx on public.study_formula_plays (formula_id, played_at desc);
create index study_formula_plays_user_idx on public.study_formula_plays (user_id, played_at desc);


-- ---------------------------------------------------------------------
-- Trigger
--   • rumus: bidangnya harus milik pengguna yang sama dan masih aktif
--   • ronde: rumusnya harus milik pengguna yang sama dan masih aktif
--   • bidang dihapus: rumusnya tetap ada, tanpa bidang
-- ---------------------------------------------------------------------
create or replace function public.study_formulas_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.domain_id is not null and (tg_op = 'INSERT' or new.domain_id is distinct from old.domain_id) then
    if not exists (
      select 1 from public.vocab_domains d
      where d.id = new.domain_id and d.user_id = new.user_id and d.deleted_at is null
    ) then
      raise exception 'Bidang tidak ditemukan.' using errcode = '23503';
    end if;
  end if;
  -- "Urungkan" setelah bidangnya ikut terhapus: kembali tanpa bidang.
  if tg_op = 'UPDATE' and new.deleted_at is null and old.deleted_at is not null and new.domain_id is not null
     and not exists (select 1 from public.vocab_domains d where d.id = new.domain_id and d.deleted_at is null) then
    new.domain_id = null;
  end if;
  return new;
end;
$$;

create trigger study_formulas_before_write
  before insert or update on public.study_formulas
  for each row execute function public.study_formulas_before_write();

create trigger study_formulas_set_updated_at
  before update on public.study_formulas
  for each row execute function public.set_updated_at();


create or replace function public.study_formula_plays_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.study_formulas f
    where f.id = new.formula_id and f.user_id = new.user_id and f.deleted_at is null
  ) then
    raise exception 'Rumus tidak ditemukan.' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger study_formula_plays_before_write
  before insert on public.study_formula_plays
  for each row execute function public.study_formula_plays_before_write();


create or replace function public.study_formulas_after_domain_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.study_formulas set domain_id = null where domain_id = new.id and deleted_at is null;
  return null;
end;
$$;

create trigger vocab_domains_release_formulas
  after update of deleted_at on public.vocab_domains
  for each row when (new.deleted_at is not null and old.deleted_at is null)
  execute function public.study_formulas_after_domain_delete();


-- ---------------------------------------------------------------------
-- Gabung domain: rumusnya ikut pindah (selain itu sama dengan versi di
-- 20261118120000_vocab_multi_domain.sql). Hak aksesnya tidak berubah.
-- ---------------------------------------------------------------------
create or replace function public.merge_vocab_domains(p_from uuid, p_into uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  into_parent uuid;
  moved integer;
begin
  if p_from = p_into then
    raise exception 'Domain asal dan tujuan tidak boleh sama.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.vocab_domains where id = p_from and deleted_at is null) then
    raise exception 'Domain asal tidak ditemukan.' using errcode = '23503';
  end if;
  select parent_id into into_parent from public.vocab_domains where id = p_into and deleted_at is null;
  if not found then
    raise exception 'Domain tujuan tidak ditemukan.' using errcode = '23503';
  end if;

  -- Domain utama dulu: istilah yang tadinya punya tujuan sebagai tambahan
  -- kehilangan baris itu lewat trigger, jadi tidak ada duplikat.
  update public.vocab_terms set domain_id = p_into where domain_id = p_from;
  get diagnostics moved = row_count;

  insert into public.vocab_term_domains (term_id, domain_id, user_id, created_at)
  select x.term_id, p_into, x.user_id, x.created_at
  from public.vocab_term_domains x
  join public.vocab_terms t on t.id = x.term_id
  where x.domain_id = p_from
    and t.deleted_at is null
    and t.domain_id is distinct from p_into
  on conflict do nothing;
  delete from public.vocab_term_domains where domain_id = p_from;

  -- Rumus bidang asal ikut ke bidang tujuan, sebelum bidang asal dihapus.
  update public.study_formulas set domain_id = p_into where domain_id = p_from;

  if into_parent = p_from then
    update public.vocab_domains set parent_id = null where id = p_into;
    into_parent := null;
  end if;

  update public.vocab_domains
  set parent_id = case when into_parent is null then p_into else null end
  where parent_id = p_from and id <> p_into;

  update public.vocab_domains set deleted_at = now() where id = p_from;
  return moved;
end;
$$;


-- ---------------------------------------------------------------------
-- Row Level Security: hanya pemilik; anon tidak punya akses sama sekali
-- ---------------------------------------------------------------------
alter table public.study_formulas      enable row level security;
alter table public.study_formula_plays enable row level security;

create policy "Owner full access" on public.study_formulas
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Owner full access" on public.study_formula_plays
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.study_formulas from anon;
grant select, insert, update, delete on public.study_formulas to authenticated;
-- Ronde tidak diubah: hak update bawaan Supabase dicabut.
revoke all on public.study_formula_plays from anon, authenticated;
grant select, insert, delete on public.study_formula_plays to authenticated;
