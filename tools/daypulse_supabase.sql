-- DayPulse: run once in the SAME Supabase project as PG 2027 (SQL Editor → New query → Run).
-- Safe to run again. It never alters, drops or writes PG27's tables (pg27_state, pg27_health),
-- with one deliberate exception: daypulse_health_push can forward sleep/HRV/RHR into your own
-- pg27_health row (exactly what pg27_health_push does), so ONE Shortcut can feed both apps.
--
-- Prerequisite: tools/supabase.sql from neetpg-2027 has been run (pg27_health holds your private
-- Shortcut key; DayPulse reuses that same key, so there is only one secret to manage).

-- ───────────────────────────── 1. DayPulse state: one JSON row per account ─────────────────────
create table if not exists public.daypulse_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.daypulse_state enable row level security;

-- (older DayPulse builds used different policy names: drop both sets, then recreate)
drop policy if exists "daypulse own read"   on public.daypulse_state;
drop policy if exists "daypulse own insert" on public.daypulse_state;
drop policy if exists "daypulse own update" on public.daypulse_state;
drop policy if exists "own row: read"   on public.daypulse_state;
drop policy if exists "own row: insert" on public.daypulse_state;
drop policy if exists "own row: update" on public.daypulse_state;
create policy "own row: read"   on public.daypulse_state for select using (auth.uid() = user_id);
create policy "own row: insert" on public.daypulse_state for insert with check (auth.uid() = user_id);
create policy "own row: update" on public.daypulse_state for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.daypulse_state to authenticated;
revoke all on table public.daypulse_state from anon;

-- ───────────────────────────── 2. Shortcut inbox ─────────────────────────────────────────────
-- Back Tap / Action Button / Health automations drop events here in the background (no Safari).
-- DayPulse drains it on open, focus and refresh, merges every event at its exact time, and marks
-- the rows consumed.
create table if not exists public.daypulse_inbox (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null,
  payload    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  consumed   boolean not null default false
);
create index if not exists daypulse_inbox_user_open on public.daypulse_inbox (user_id, consumed, created_at);
alter table public.daypulse_inbox enable row level security;
drop policy if exists "own inbox: read"   on public.daypulse_inbox;
drop policy if exists "own inbox: update" on public.daypulse_inbox;
drop policy if exists "own inbox: delete" on public.daypulse_inbox;
create policy "own inbox: read"   on public.daypulse_inbox for select using (auth.uid() = user_id);
create policy "own inbox: update" on public.daypulse_inbox for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own inbox: delete" on public.daypulse_inbox for delete using (auth.uid() = user_id);
-- No insert policy: rows only arrive through the key-checked functions below.
grant select, update, delete on table public.daypulse_inbox to authenticated;
revoke all on table public.daypulse_inbox from anon;

-- ───────────────────────────── 3. daypulse_quick_log ─────────────────────────────────────────
-- POST /rest/v1/rpc/daypulse_quick_log?apikey=<publishable key>
--   {"k":"<your Shortcut key>","kind":"cigs","val":1}
-- kind "menu" + note "<label>": the Action Button menu. The label is mapped to an action inside
-- DayPulse (editable in the app). If that action is set to open the app, the reply is its URL,
-- so the Shortcut can "Open URLs" with it; otherwise the reply is "ok".
create or replace function public.daypulse_quick_log(k text, kind text, val numeric default 1, note text default '')
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid; n int; item jsonb;
begin
  if k is null or length(k) < 20 then return 'missing key'; end if;
  select user_id into uid from public.pg27_health where key = k;
  if uid is null then return 'unknown key: copy it again from DayPulse → Shortcuts Studio'; end if;
  if kind is null or kind !~ '^[a-z0-9_:\-]{1,40}$' then return 'bad kind'; end if;
  if val is null then val := 1; end if;
  if val < -100000 or val > 100000 then return 'bad val'; end if;
  if length(coalesce(note, '')) > 280 then note := left(note, 280); end if;
  -- A runaway automation can't flood the inbox: at most 400 events a day.
  select count(*) into n from public.daypulse_inbox i where i.user_id = uid and i.created_at > now() - interval '1 day';
  if n >= 400 then return 'daily limit reached'; end if;
  insert into public.daypulse_inbox (user_id, kind, payload)
       values (uid, kind, jsonb_build_object('val', val, 'note', coalesce(note, '')));
  if kind = 'menu' then
    select a into item
      from public.daypulse_state s, jsonb_array_elements(coalesce(s.data->'actionMap', '[]'::jsonb)) a
     where s.user_id = uid and lower(a->>'label') = lower(coalesce(note, ''))
     limit 1;
    if item is not null and coalesce(item->>'open', '') = 'true' and coalesce(item->>'url', '') like 'https://%' then
      return item->>'url';
    end if;
  end if;
  return 'ok';
end $$;
revoke all on function public.daypulse_quick_log(text, text, numeric, text) from public;
grant execute on function public.daypulse_quick_log(text, text, numeric, text) to anon, authenticated;

-- The Action Button Shortcut asks this for the current menu (labels you edit in DayPulse), so the
-- menu on your phone always matches the app without rebuilding the Shortcut.
create or replace function public.daypulse_menu(k text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid; out jsonb;
begin
  if k is null or length(k) < 20 then return '[]'::jsonb; end if;
  select user_id into uid from public.pg27_health where key = k;
  if uid is null then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(a->>'label' order by ord), '[]'::jsonb) into out
    from public.daypulse_state s, jsonb_array_elements(coalesce(s.data->'actionMap', '[]'::jsonb)) with ordinality as t(a, ord)
   where s.user_id = uid and coalesce(a->>'label', '') <> '';
  return out;
end $$;
revoke all on function public.daypulse_menu(text) from public;
grant execute on function public.daypulse_menu(text) to anon, authenticated;

-- ───────────────────────────── 4. daypulse_health_push ───────────────────────────────────────
-- POST /rest/v1/rpc/daypulse_health_push?apikey=<publishable key>
--   {"k":"<key>","payload":{"date":"2026-12-12","move":620,"exercise":42,"stand":11,"steps":9800,
--     "sleep":7.2,"hrv":61,"rhr":56,"vo2":44.1,"spo2":98,"weight":78.4,"workouts":"…",
--     "ss":"<sleep starts>","se":"<sleep ends>"}}
-- Every field is optional. If ss/se (sleep segments) or hrv/rhr are present they are ALSO written
-- to your pg27_health row in PG27's own format, replacing PG27's separate Health Shortcut.
-- (Replaces the older daypulse_health_push(text, jsonb) from previous DayPulse builds.)
create or replace function public.daypulse_health_push(k text, payload jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid; n int;
begin
  if k is null or length(k) < 20 then return 'missing key'; end if;
  select user_id into uid from public.pg27_health where key = k;
  if uid is null then return 'unknown key: copy it again from DayPulse → Shortcuts Studio'; end if;
  if payload is null or jsonb_typeof(payload) <> 'object' then return 'payload must be a JSON object'; end if;
  if pg_column_size(payload) > 200000 then return 'too much data'; end if;
  select count(*) into n from public.daypulse_inbox i where i.user_id = uid and i.kind = 'health' and i.created_at > now() - interval '1 day';
  if n >= 48 then return 'daily limit reached'; end if;
  insert into public.daypulse_inbox (user_id, kind, payload) values (uid, 'health', payload);
  if payload ? 'ss' or payload ? 'se' or payload ? 'hrv' or payload ? 'rhr' then
    update public.pg27_health
       set data = jsonb_build_object('ss', payload->>'ss', 'se', payload->>'se', 'hrv', payload->>'hrv', 'rhr', payload->>'rhr', 'at', now()),
           updated_at = now()
     where user_id = uid and (payload ? 'ss' or payload ? 'se' or data is null or not (data ? 'ss'));
  end if;
  return 'ok';
end $$;
revoke all on function public.daypulse_health_push(text, jsonb) from public;
grant execute on function public.daypulse_health_push(text, jsonb) to anon, authenticated;

notify pgrst, 'reload schema';

-- Check: three rows, all true.
select 'daypulse_state' as what, exists (select 1 from information_schema.tables where table_name = 'daypulse_state') as ok
union all select 'daypulse_inbox', exists (select 1 from information_schema.tables where table_name = 'daypulse_inbox')
union all select 'functions', (select count(*) = 3 from pg_proc where proname in ('daypulse_quick_log', 'daypulse_menu', 'daypulse_health_push'));
