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

-- ───────────────────────────── 3. Live feedback for Shortcuts and widgets ───────────────────
-- Today's events for one account: what DayPulse last synced, plus Shortcut logs it hasn't merged
-- yet (same id either way, so nothing is counted twice). "Today" is your own time zone.
create or replace function public.daypulse_today_events(uid uuid)
returns table(id text, kind text, at timestamptz, val numeric, cost numeric, src text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare st jsonb; z text; t0 timestamptz;
begin
  select s.data into st from public.daypulse_state s where s.user_id = uid;
  z := coalesce(nullif(st->'settings'->>'tz', ''), 'Asia/Kolkata');
  begin
    t0 := date_trunc('day', now() at time zone z) at time zone z;
  exception when others then
    z := 'Asia/Kolkata'; t0 := date_trunc('day', now() at time zone z) at time zone z;
  end;
  return query
  with hb as (
    select h->>'id' as hid, coalesce(h->>'unit', '') as unit,
           case when h->>'step' ~ '^\d+(\.\d+)?$' then (h->>'step')::numeric end as step,
           case when h->>'cost' ~ '^\d+(\.\d+)?$' then (h->>'cost')::numeric end as hcost
      from jsonb_array_elements(coalesce(st->'lists'->'habits', '[]'::jsonb)) h
  ), se as (
    select e->>'id' as eid, e->>'k' as k, to_timestamp((e->>'at')::double precision / 1000) as t,
           case when e->>'v' ~ '^-?\d+(\.\d+)?$' then (e->>'v')::numeric else 1 end as v,
           case when e->>'cost' ~ '^\d+(\.\d+)?$' then (e->>'cost')::numeric end as c
      from jsonb_array_elements(coalesce(st->'events', '[]'::jsonb)) e
     where jsonb_typeof(e->'at') = 'number' and (e->>'at')::double precision >= extract(epoch from t0) * 1000
  ), ir as (
    select i.id::text as eid,
           case split_part(i.kind, ':', 1)
             when 'c' then 'cigs' when 'cig' then 'cigs' when 'j' then 'joints' when 'z' then 'restz'
             when 'urge' then 'urge_resisted' when 'beat' then 'urge_resisted' when 'resist' then 'urge_resisted'
             when 'idle' then 'drift' else split_part(i.kind, ':', 1) end as k,
           i.created_at as t,
           case when i.payload->>'val' ~ '^-?\d+(\.\d+)?$' then (i.payload->>'val')::numeric else 1 end as v,
           case when split_part(i.kind, ':', 2) ~ '^\d+(\.\d+)?$' then split_part(i.kind, ':', 2)::numeric end as sfx
      from public.daypulse_inbox i
     where i.user_id = uid and i.created_at >= t0 and i.kind <> 'health'
  )
  select se.eid, se.k, se.t, se.v, se.c, 's'::text from se
  union all
  select ir.eid, ir.k, ir.t,
         case when ir.k = 'water' then coalesce(ir.sfx, case when ir.v = 1 then coalesce(case when st->'settings'->>'glass' ~ '^\d+$' then (st->'settings'->>'glass')::numeric end, 250) else ir.v end)
              when ir.k in ('app_open', 'app_close') then coalesce(ir.sfx, ir.v)
              when hb.unit = 'min' then coalesce(ir.sfx, case when ir.v = 1 then coalesce(hb.step, 15) else ir.v end)
              else ir.v end,
         case when hb.hid is not null and hb.unit <> 'min' then coalesce(ir.sfx, hb.hcost) end,
         'i'::text
    from ir left join hb on hb.hid = ir.k
   where not exists (select 1 from se where se.eid = ir.eid);
end $$;
revoke all on function public.daypulse_today_events(uuid) from public, anon, authenticated;

-- 125 → "2h 05m", 40 → "40m"
create or replace function public.daypulse_dur(m numeric)
returns text language sql immutable as $$
  select case when coalesce(m, 0) < 60 then greatest(round(coalesce(m, 0)), 0)::int::text || 'm'
              else floor(m / 60)::int::text || 'h ' || lpad((round(m)::int % 60)::text, 2, '0') || 'm' end
$$;

-- Screen Time today (iPhone + iPad). A session ends at its close, the next open, or DayPulse coming
-- to the front on that device (app_seen). iOS sends no close when the phone is locked inside an app,
-- so a session counts at most L minutes if it closed and U if it never did. The app fits L and U to
-- your days (and to Apple's numbers you type) and syncs them with its widget snapshot; else 30 and 8.
create or replace function public.daypulse_screen_today(uid uuid)
returns numeric language sql stable security definer set search_path = public as $$
  with cfg as (
    select coalesce(max(case when s.data->'widget'->>'scrL' ~ '^\d+(\.\d+)?$' then (s.data->'widget'->>'scrL')::numeric end), 30) as l,
           coalesce(max(case when s.data->'widget'->>'scrU' ~ '^\d+(\.\d+)?$' then (s.data->'widget'->>'scrU')::numeric end), 8) as u
      from public.daypulse_state s where s.user_id = uid
  ), ev as (
    select e.at, e.kind, case when e.val = 2 then 2 else 1 end as dev
      from public.daypulse_today_events(uid) e where e.kind in ('app_open', 'app_close', 'app_seen')
  ), o as (
    select ev.at, ev.kind, lead(ev.at) over w as nxt, lead(ev.kind) over w as nk
      from ev window w as (partition by ev.dev order by ev.at)
  )
  select coalesce(round(sum(extract(epoch from (least(coalesce(o.nxt, now()), now(),
           o.at + interval '1 minute' * case when o.nk = 'app_close' then cfg.l else least(cfg.u, cfg.l) end) - o.at)) / 60)), 0)
    from o cross join cfg where o.kind = 'app_open'
$$;
revoke all on function public.daypulse_screen_today(uuid) from public, anon, authenticated;

-- The line a Shortcut shows after a log. Stealth names only: it can land on the Lock Screen.
create or replace function public.daypulse_feedback(uid uuid, kind text)
returns text language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_variable
declare
  st jsonb; hb jsonb; base text; n numeric; spent numeric; cap numeric; lastt timestamptz; prevt timestamptz;
  al text; scr numeric; scap numeric; g numeric; fl jsonb; fname text;
begin
  select s.data into st from public.daypulse_state s where s.user_id = uid;
  base := split_part(kind, ':', 1);
  base := case base when 'c' then 'cigs' when 'cig' then 'cigs' when 'j' then 'joints' when 'z' then 'restz'
            when 'urge' then 'urge_resisted' when 'beat' then 'urge_resisted' when 'resist' then 'urge_resisted'
            when 'idle' then 'drift' else base end;
  if base in ('app_open', 'app_close') then
    if base = 'app_close' then return ''; end if;
    scr := public.daypulse_screen_today(uid);
    scap := coalesce(case when st->'settings'->>'screenCap' ~ '^\d+$' then (st->'settings'->>'screenCap')::numeric end, 90);
    if scr < scap * 0.5 then return ''; end if;  -- quiet until half your limit
    if scr > scap then
      return format('Screens today: %s, %s over your %s limit. Close this and start one study block.',
                    public.daypulse_dur(scr), public.daypulse_dur(scr - scap), public.daypulse_dur(scap));
    end if;
    return format('Screens today: %s of your %s limit.', public.daypulse_dur(scr), public.daypulse_dur(scap));
  end if;
  select h into hb from jsonb_array_elements(coalesce(st->'lists'->'habits', '[]'::jsonb)) h where h->>'id' = base limit 1;
  if hb is not null then
    al := coalesce(nullif(hb->>'alias', ''), 'Logged');
    cap := coalesce(case when hb->>'cap' ~ '^\d+(\.\d+)?$' then (hb->>'cap')::numeric end, 0);
    select coalesce(sum(e.val), 0),
           coalesce(sum(coalesce(e.cost, case when hb->>'cost' ~ '^\d+(\.\d+)?$' then (hb->>'cost')::numeric end, 0) * e.val), 0),
           max(e.at)
      into n, spent, lastt
      from public.daypulse_today_events(uid) e where e.kind = base;
    if hb->>'unit' = 'min' then
      if coalesce(st->'settings'->>'screenAsDrift', 'true') <> 'false' then n := n + public.daypulse_screen_today(uid); end if;
      return format('%s · %s today (cap %s)%s', al, public.daypulse_dur(n), public.daypulse_dur(cap), case when n > cap then ' · over cap' else '' end);
    end if;
    select max(e.at) into prevt from public.daypulse_today_events(uid) e where e.kind = base and e.at < lastt;
    return format('%s · %s today (cap %s)', al, trim_scale(round(n, 2))::text, trim_scale(cap)::text)
      || case when spent > 0 then ' · ₹' || round(spent)::text else '' end
      || case when prevt is null then ''
              when lastt - prevt < interval '1 minute' then ' · right after the last'
              else ' · ' || public.daypulse_dur(extract(epoch from lastt - prevt) / 60) || ' after the last' end
      || case when n > cap then ' · over cap' else '' end;
  end if;
  if base = 'urge_resisted' then
    select count(*) into n from public.daypulse_today_events(uid) e where e.kind = 'urge_resisted';
    return format('Urge beaten · %s today. That one counts.', n);
  end if;
  if base = 'water' then
    select coalesce(sum(e.val), 0) into n from public.daypulse_today_events(uid) e where e.kind = 'water';
    g := coalesce(case when st->'settings'->>'waterGoal' ~ '^\d+$' then (st->'settings'->>'waterGoal')::numeric end, 3000);
    return format('Water · %s of %s L today', to_char(n / 1000.0, 'FM990.00'), to_char(g / 1000.0, 'FM990.0'));
  end if;
  if base = 'floor' then
    select f->>'name' into fname from jsonb_array_elements(coalesce(st->'lists'->'floor', '[]'::jsonb)) f where f->>'id' = split_part(kind, ':', 2) limit 1;
    return coalesce(fname, 'Floor item') || ' ✓';
  end if;
  if base = 'meal' then
    select f->>'name' into fname from jsonb_array_elements(coalesce(st->'lists'->'foods', '[]'::jsonb)) f where f->>'id' = split_part(kind, ':', 2) limit 1;
    return coalesce(fname, 'Meal') || ' logged ✓';
  end if;
  if base in ('toggle', 'start', 'stop') then return 'Logged ✓ · start/stop shows on your 24h map'; end if;
  return 'Logged ✓';
end $$;
revoke all on function public.daypulse_feedback(uuid, text) from public, anon, authenticated;

-- ───────────────────────────── 4. daypulse_quick_log ─────────────────────────────────────────
-- POST /rest/v1/rpc/daypulse_quick_log?apikey=<publishable key>
--   {"k":"<your Shortcut key>","kind":"cigs:25","val":1}
-- Replies with one line for the Shortcut to show (today's count, cap, ₹, time since the last),
-- or '' when there's nothing worth a notification. kind "menu" + note "<label>" maps an Action
-- Button label to its action; if that action opens the app, the reply is its URL.
create or replace function public.daypulse_quick_log(k text, kind text, val numeric default 1, note text default '')
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid; n int; item jsonb; ekind text := kind; eval numeric := val;
begin
  if k is null or length(k) < 20 then return 'missing key'; end if;
  select user_id into uid from public.pg27_health where key = k;
  if uid is null then return 'unknown key: copy it again from DayPulse → Settings → Widgets & Shortcuts'; end if;
  if kind is null or kind !~ '^[a-z0-9_:\-]{1,40}$' then return 'bad kind'; end if;
  if eval is null then eval := 1; end if;
  if eval < -100000 or eval > 100000 then return 'bad val'; end if;
  if length(coalesce(note, '')) > 280 then note := left(note, 280); end if;
  -- A runaway automation can't flood the inbox: at most 400 events a day.
  select count(*) into n from public.daypulse_inbox i where i.user_id = uid and i.created_at > now() - interval '1 day';
  if n >= 400 then return 'daily limit reached'; end if;
  if kind = 'menu' then
    select a into item
      from public.daypulse_state s, jsonb_array_elements(coalesce(s.data->'actionMap', '[]'::jsonb)) a
     where s.user_id = uid and lower(a->>'label') = lower(coalesce(note, ''))
     limit 1;
    if item is not null and coalesce(item->>'kind', '') ~ '^[a-z0-9_:\-]{1,40}$' then
      ekind := item->>'kind';
      eval := case when item->>'val' ~ '^-?\d+(\.\d+)?$' then (item->>'val')::numeric else 1 end;
    end if;
  end if;
  insert into public.daypulse_inbox (user_id, kind, payload)
       values (uid, ekind, jsonb_build_object('val', eval, 'note', coalesce(note, '')));
  if item is not null and coalesce(item->>'open', '') = 'true' and coalesce(item->>'url', '') like 'https://%' then
    return item->>'url';
  end if;
  if ekind in ('ping', 'menu') or note = 'test' then return 'ok'; end if;
  -- Feedback is a nicety: if it ever fails, the log above still stands.
  begin
    return public.daypulse_feedback(uid, ekind);
  exception when others then
    return 'ok';
  end;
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

-- ───────────────────────────── 5. daypulse_health_push ───────────────────────────────────────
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
  if uid is null then return 'unknown key: copy it again from DayPulse → Settings → Widgets & Shortcuts'; end if;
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

-- ───────────────────────────── 6. Widgets and timed nudges ──────────────────────────────────
-- The Scriptable Home Screen widget reads today's numbers with your key (read only).
create or replace function public.daypulse_widget(k text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid; st jsonb; upd timestamptz; z text; d text; hs jsonb := '[]'::jsonb; h jsonb; n numeric; lt timestamptz;
        scr numeric; fdone int := 0; ftotal int := 0; snap jsonb; fids jsonb;
begin
  if k is null or length(k) < 20 then return jsonb_build_object('error', 'missing key'); end if;
  select user_id into uid from public.pg27_health where key = k;
  if uid is null then return jsonb_build_object('error', 'unknown key'); end if;
  select s.data, s.updated_at into st, upd from public.daypulse_state s where s.user_id = uid;
  if st is null then return jsonb_build_object('error', 'open DayPulse once and sign in'); end if;
  z := coalesce(nullif(st->'settings'->>'tz', ''), 'Asia/Kolkata');
  begin d := to_char(now() at time zone z, 'YYYY-MM-DD'); exception when others then z := 'Asia/Kolkata'; d := to_char(now() at time zone z, 'YYYY-MM-DD'); end;
  scr := public.daypulse_screen_today(uid);
  for h in select x from jsonb_array_elements(coalesce(st->'lists'->'habits', '[]'::jsonb)) x where coalesce(x->>'archived', 'false') <> 'true' loop
    select coalesce(sum(e.val), 0), max(e.at) into n, lt from public.daypulse_today_events(uid) e where e.kind = h->>'id';
    if h->>'unit' = 'min' and coalesce(st->'settings'->>'screenAsDrift', 'true') <> 'false' then n := n + scr; end if;
    hs := hs || jsonb_build_object('id', h->>'id', 'name', coalesce(nullif(h->>'alias', ''), 'Habit'), 'icon', coalesce(h->>'icon', ''),
                                   'unit', coalesce(h->>'unit', ''), 'cap', h->'cap', 'n', n, 'color', coalesce(h->>'color', '#4cc9c0'),
                                   'vault', coalesce(h->>'vault', 'false') = 'true', 'share', coalesce(h->>'share', 'false') = 'true',
                                   'last', case when coalesce(h->>'vault', 'false') = 'true' or lt is null then null else (extract(epoch from lt) * 1000)::bigint end);
  end loop;
  -- The Floor: what DayPulse last synced for today, plus items ticked from a widget since.
  snap := st->'widget';
  -- Built habits (done 21 days straight, "grad" date set) have left the Floor and are not counted.
  select count(*) into ftotal from jsonb_array_elements(coalesce(st->'lists'->'floor', '[]'::jsonb)) f
   where coalesce(f->>'archived', 'false') <> 'true' and coalesce(f->>'grad', '9999') > d;
  select coalesce(jsonb_agg(f->>'id'), '[]'::jsonb) into fids from jsonb_array_elements(coalesce(st->'lists'->'floor', '[]'::jsonb)) f
   where coalesce(f->>'archived', 'false') <> 'true' and coalesce(f->>'grad', '9999') > d and (
         (snap->>'d' = d and coalesce(snap->'floorDone', '[]'::jsonb) ? (f->>'id'))
      or coalesce(st->'days'->d->'c', '{}'::jsonb) ? ('f:' || (f->>'id'))
      or exists (select 1 from public.daypulse_inbox i where i.user_id = uid and i.kind = 'floor:' || (f->>'id')
                   and i.created_at >= (date_trunc('day', now() at time zone z) at time zone z)));
  fdone := jsonb_array_length(fids);
  return jsonb_build_object(
    'day', d, 'habits', hs,
    'water', (select coalesce(sum(e.val), 0) from public.daypulse_today_events(uid) e where e.kind = 'water'),
    'waterGoal', coalesce(case when st->'settings'->>'waterGoal' ~ '^\d+$' then (st->'settings'->>'waterGoal')::numeric end, 3000),
    'screen', scr, 'screenCap', coalesce(case when st->'settings'->>'screenCap' ~ '^\d+$' then (st->'settings'->>'screenCap')::numeric end, 90),
    'urges', (select count(*) from public.daypulse_today_events(uid) e where e.kind = 'urge_resisted'),
    'floor', jsonb_build_object('done', fdone, 'total', ftotal),
    'next', case when snap->>'d' = d and coalesce(snap->>'at', '') ~ '^\d+$'
                  and (snap->>'at')::bigint > (extract(epoch from now()) - 3 * 3600) * 1000 then snap->>'next' end,
    'floorIds', fids,
    -- The full-page widget: today as DayPulse last synced it (the Floor list, next moves, the 24h
    -- bar, sleep, study, shutdown). Stealth names only; the private habit is never in it.
    'snap', case when snap->>'d' = d then snap end,
    'synced', upd, 'wv', 4);
end $$;
revoke all on function public.daypulse_widget(text) from public;
grant execute on function public.daypulse_widget(text) to anon, authenticated;

-- A Time-of-Day automation asks this for a nudge. DayPulse works out your own danger hours from
-- your logs and syncs the text; this adds today's live count. Empty reply = nothing to say now.
-- slot 'wake' (an "Alarm is stopped" automation): your pinned first move and the day ahead.
create or replace function public.daypulse_nudge(k text, slot text default '')
returns text language plpgsql security definer set search_path = public as $$
declare uid uuid; st jsonb; z text; hr int; nd jsonb; out text;
begin
  if k is null or length(k) < 20 then return ''; end if;
  select user_id into uid from public.pg27_health where key = k;
  if uid is null then return ''; end if;
  select s.data into st from public.daypulse_state s where s.user_id = uid;
  if st is null then return ''; end if;
  if coalesce(slot, '') = 'wake' then return coalesce(st->'nudges'->>'wake', ''); end if;
  z := coalesce(nullif(st->'settings'->>'tz', ''), 'Asia/Kolkata');
  begin hr := extract(hour from now() at time zone z)::int; exception when others then hr := extract(hour from now() at time zone 'Asia/Kolkata')::int; end;
  nd := st->'nudges'->'hours'->(hr::text);
  if nd is null or coalesce(nd->>'t', '') = '' then return ''; end if;
  out := nd->>'t';
  if coalesce(nd->>'k', '') <> '' then
    begin out := out || E'\n' || 'Today so far: ' || public.daypulse_feedback(uid, nd->>'k'); exception when others then null; end;
  end if;
  return out;
end $$;
revoke all on function public.daypulse_nudge(text, text) from public;
grant execute on function public.daypulse_nudge(text, text) to anon, authenticated;

notify pgrst, 'reload schema';

-- Check: three rows, all true.
select 'daypulse_state' as what, exists (select 1 from information_schema.tables where table_name = 'daypulse_state') as ok
union all select 'daypulse_inbox', exists (select 1 from information_schema.tables where table_name = 'daypulse_inbox')
union all select 'functions', (select count(*) = 8 from pg_proc where proname in ('daypulse_quick_log', 'daypulse_menu', 'daypulse_health_push', 'daypulse_today_events', 'daypulse_screen_today', 'daypulse_feedback', 'daypulse_widget', 'daypulse_nudge'));
