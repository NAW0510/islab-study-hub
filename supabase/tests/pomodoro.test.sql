-- pgTAP tests for the Pomodoro log (supabase/migrations/*_pomodoro_sessions.sql).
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
-- User A logs focus sessions
-- ---------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000000a');

select lives_ok($$
  insert into public.pomodoro_sessions (id, started_at, ended_at, planned_minutes, focus_seconds, completed) values
    ('3a000000-0000-0000-0000-000000000001', '2026-12-08 09:00+09', '2026-12-08 09:25+09', 25, 1500, true),
    ('3a000000-0000-0000-0000-000000000002', '2026-12-08 10:00+09', '2026-12-08 10:40+09', 25, 900, false)
$$, 'a user logs a full session and one stopped early (with a pause)');

select is((select user_id from public.pomodoro_sessions where id = '3a000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-00000000000a'::uuid, 'user_id defaults to the signed-in user');

select throws_ok($$
  insert into public.pomodoro_sessions (id, started_at, ended_at, planned_minutes, focus_seconds, completed)
  values ('3a000000-0000-0000-0000-000000000001', '2026-12-08 09:00+09', '2026-12-08 09:25+09', 25, 1500, true)
$$, '23505', null, 'the same session (same id from the browser) is never logged twice');

select lives_ok($$
  insert into public.pomodoro_sessions (id, started_at, ended_at, planned_minutes, focus_seconds, completed)
  values ('3a000000-0000-0000-0000-000000000001', '2026-12-08 09:00+09', '2026-12-08 09:25+09', 25, 1500, true)
  on conflict (id) do nothing
$$, 'sending it again (another tab, a retry) is harmless');
select is((select count(*)::int from public.pomodoro_sessions), 2, 'still two sessions');

select throws_ok($$insert into public.pomodoro_sessions (started_at, ended_at, planned_minutes, focus_seconds, completed)
  values ('2026-12-08 11:25+09', '2026-12-08 11:00+09', 25, 60, true)$$,
  '23514', null, 'a session ends after it starts');
select throws_ok($$insert into public.pomodoro_sessions (started_at, ended_at, planned_minutes, focus_seconds, completed)
  values ('2026-12-08 11:00+09', '2026-12-08 11:10+09', 25, 1500, true)$$,
  '23514', null, 'focus time fits between start and end');
select throws_ok($$insert into public.pomodoro_sessions (started_at, ended_at, planned_minutes, focus_seconds, completed)
  values ('2026-12-08 11:00+09', '2026-12-08 11:25+09', 0, 60, true)$$,
  '23514', null, 'a planned length is at least a minute');
select throws_ok($$insert into public.pomodoro_sessions (started_at, ended_at, planned_minutes, focus_seconds, completed)
  values ('2026-12-08 11:00+09', '2026-12-08 11:25+09', 25, 0, true)$$,
  '23514', null, 'an empty session is not logged');
select throws_ok($$insert into public.pomodoro_sessions (user_id, started_at, ended_at, planned_minutes, focus_seconds, completed)
  values ('00000000-0000-0000-0000-00000000000b', '2026-12-08 11:00+09', '2026-12-08 11:25+09', 25, 60, true)$$,
  '42501', null, 'nobody logs a session for someone else');

-- ---------------------------------------------------------------------
-- User B sees nothing of A's
-- ---------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000000b');

select is((select count(*)::int from public.pomodoro_sessions), 0, 'another user sees none of A''s sessions');
delete from public.pomodoro_sessions where id = '3a000000-0000-0000-0000-000000000001';

select tests.login('00000000-0000-0000-0000-00000000000a');
select is((select count(*)::int from public.pomodoro_sessions), 2, '…and cannot delete them');

select lives_ok($$delete from public.pomodoro_sessions where id = '3a000000-0000-0000-0000-000000000002'$$,
  'the owner can delete a session');
select throws_ok($$update public.pomodoro_sessions set completed = false$$,
  '42501', null, 'a logged session is not edited');

-- ---------------------------------------------------------------------
-- Anon: no access at all
-- ---------------------------------------------------------------------
select tests.login(null);

select throws_ok($$select count(*) from public.pomodoro_sessions$$, '42501', null, 'anon cannot read sessions');
select throws_ok($$insert into public.pomodoro_sessions (started_at, ended_at, planned_minutes, focus_seconds, completed)
  values (now(), now(), 25, 1, true)$$, '42501', null, 'anon cannot log sessions');

select * from finish();
rollback;
