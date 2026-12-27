-- pgTAP tests for the Ruang Studi's Rumus (supabase/migrations/*_study_formulas.sql).
-- Run against the local stack:  npm run test:db

begin;

create extension if not exists pgtap with schema extensions;
select * from no_plan();

create schema tests;
grant usage on schema tests to authenticated, anon;

create function tests.login(uid uuid)
returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('role', 'anon', true);
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  else
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  end if;
end;
$$;
grant execute on all functions in schema tests to authenticated, anon;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@study-hub.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@study-hub.test');

-- ---------------------------------------------------------------------
-- User A: three fields, a few formulas
-- ---------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000000a');

insert into public.vocab_domains (id, name) values
  ('da000000-0000-0000-0000-000000000001', 'Uji Statistika'),
  ('da000000-0000-0000-0000-000000000002', 'Uji Peluang'),
  ('da000000-0000-0000-0000-000000000003', 'Uji Geometri');

select lives_ok($$
  insert into public.study_formulas (id, name, tree, latex, domain_id, symbols) values
    ('fa000000-0000-0000-0000-000000000001', 'Rata-rata', '[{"t":"sym","v":"x"}]', 'x', 'da000000-0000-0000-0000-000000000001', '[{"tex":"x","meaning":"data"}]'),
    ('fa000000-0000-0000-0000-000000000002', 'Luas', '[{"t":"sym","v":"L"}]', 'L', 'da000000-0000-0000-0000-000000000003', '[]'),
    ('fa000000-0000-0000-0000-000000000003', 'Tanpa bidang', '[{"t":"sym","v":"y"}]', 'y', null, '[]')
$$, 'a user adds formulas, with or without a field');

select is((select user_id from public.study_formulas where name = 'Luas'), '00000000-0000-0000-0000-00000000000a'::uuid,
  'user_id defaults to the signed-in user');
select is((select learned_on from public.study_formulas where name = 'Luas'), current_date, 'learned_on defaults to today');

select throws_ok($$insert into public.study_formulas (name, tree, latex) values (' ', '[{"t":"sym","v":"x"}]', 'x')$$,
  '23514', null, 'a formula needs a name');
select throws_ok($$insert into public.study_formulas (name, tree, latex) values ('Kosong', '[]', 'x')$$,
  '23514', null, 'an empty tree is refused');
select throws_ok($$insert into public.study_formulas (name, tree, latex) values ('Objek', '{"t":"sym"}', 'x')$$,
  '23514', null, 'a tree is a list');
select throws_ok($$insert into public.study_formulas (name, tree, latex) values ('Tanpa LaTeX', '[{"t":"sym","v":"x"}]', '')$$,
  '23514', null, 'a formula has its LaTeX');
select throws_ok($$insert into public.study_formulas (name, tree, latex, symbols) values ('Simbol', '[{"t":"sym","v":"x"}]', 'x', '"x"')$$,
  '23514', null, 'symbols are a list');
select throws_ok($$
  insert into public.study_formulas (name, tree, latex, domain_id)
  values ('Bidang asing', '[{"t":"sym","v":"x"}]', 'x', 'da000000-0000-0000-0000-0000000000ff')
$$, '23503', null, 'the field must exist');

update public.study_formulas set updated_at = now() - interval '1 day' where name = 'Luas';
update public.study_formulas set meaning = 'luas daerah' where name = 'Luas';
select ok((select updated_at > now() - interval '1 minute' from public.study_formulas where name = 'Luas'), 'updated_at is set on edit');

-- Merging fields takes the formulas along; deleting one leaves them without a field.
select lives_ok($$select public.merge_vocab_domains('da000000-0000-0000-0000-000000000001', 'da000000-0000-0000-0000-000000000002')$$,
  'fields still merge');
select is((select domain_id from public.study_formulas where name = 'Rata-rata'), 'da000000-0000-0000-0000-000000000002'::uuid,
  'formulas move with their field');
select lives_ok($$select public.delete_vocab_domain('da000000-0000-0000-0000-000000000003')$$, 'fields still delete');
select is((select domain_id from public.study_formulas where name = 'Luas'), null, 'a formula outlives its field');
select ok((select deleted_at is null from public.study_formulas where name = 'Luas'), 'and stays live');

-- A formula restored after its field went away comes back without it.
update public.study_formulas set deleted_at = now() where name = 'Rata-rata';
select public.delete_vocab_domain('da000000-0000-0000-0000-000000000002');
select lives_ok($$update public.study_formulas set deleted_at = null where name = 'Rata-rata'$$, 'a formula is restored');
select is((select domain_id from public.study_formulas where name = 'Rata-rata'), null, 'without the field that is gone');

-- ---------------------------------------------------------------------
-- Rounds of "Susun ulang"
-- ---------------------------------------------------------------------
select lives_ok($$
  insert into public.study_formula_plays (id, formula_id, mode, solved, seconds, mistakes, hints)
  values ('ca000000-0000-0000-0000-000000000001', 'fa000000-0000-0000-0000-000000000001', 'mudah', true, 42, 1, 0)
$$, 'a round is recorded');
select throws_ok($$
  insert into public.study_formula_plays (formula_id, mode, solved, seconds, mistakes, hints)
  values ('fa000000-0000-0000-0000-000000000001', 'gila', true, 42, 1, 0)
$$, '23514', null, 'a round has a known mode');
select throws_ok($$
  insert into public.study_formula_plays (formula_id, mode, solved, seconds, mistakes, hints)
  values ('fa000000-0000-0000-0000-000000000001', 'mudah', true, 42, -1, 0)
$$, '23514', null, 'mistakes cannot be negative');
select throws_ok($$update public.study_formula_plays set mistakes = 0$$, '42501', null, 'rounds cannot be changed');
update public.study_formulas set deleted_at = now() where name = 'Tanpa bidang';
select throws_ok($$
  insert into public.study_formula_plays (formula_id, mode, solved, seconds, mistakes, hints)
  values ('fa000000-0000-0000-0000-000000000003', 'mudah', true, 1, 0, 0)
$$, '23503', null, 'no rounds for a deleted formula');

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000000b');
select is((select count(*) from public.study_formulas), 0::bigint, 'another user sees no formulas');
select is((select count(*) from public.study_formula_plays), 0::bigint, 'another user sees no rounds');
select throws_ok($$
  insert into public.study_formula_plays (formula_id, mode, solved, seconds, mistakes, hints)
  values ('fa000000-0000-0000-0000-000000000001', 'mudah', true, 1, 0, 0)
$$, '23503', null, 'another user cannot add rounds to someone else''s formula');
select throws_ok($$
  insert into public.study_formulas (user_id, name, tree, latex)
  values ('00000000-0000-0000-0000-00000000000a', 'Hack', '[{"t":"sym","v":"x"}]', 'x')
$$, '42501', null, 'another user cannot write formulas as someone else');
update public.study_formulas set meaning = 'diubah' where id = 'fa000000-0000-0000-0000-000000000002';
select tests.login('00000000-0000-0000-0000-00000000000a');
select is((select meaning from public.study_formulas where id = 'fa000000-0000-0000-0000-000000000002'), 'luas daerah',
  'another user''s update touches nothing');

select tests.login(null);
select throws_ok($$select count(*) from public.study_formulas$$, '42501', null, 'anon has no access to formulas');
select throws_ok($$select count(*) from public.study_formula_plays$$, '42501', null, 'anon has no access to rounds');

select * from finish();
rollback;
