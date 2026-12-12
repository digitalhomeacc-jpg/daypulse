-- DayPulse Cloud Sync + iPhone Apple Shortcuts Webhook
-- Run this once in your Supabase project (the same Supabase project as neetpg-2027 works seamlessly).
-- Safe to re-run (idempotent).

-- 1. Cross-device DayPulse state (RLS: each signed-in user reads/writes only their own row)
create table if not exists public.daypulse_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.daypulse_state enable row level security;

drop policy if exists "daypulse own read"   on public.daypulse_state;
drop policy if exists "daypulse own insert" on public.daypulse_state;
drop policy if exists "daypulse own update" on public.daypulse_state;

create policy "daypulse own read"   on public.daypulse_state for select using (auth.uid() = user_id);
create policy "daypulse own insert" on public.daypulse_state for insert with check (auth.uid() = user_id);
create policy "daypulse own update" on public.daypulse_state for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.daypulse_state to authenticated;

-- 2. Background Apple Health / Watch Shortcut inbox (key-authenticated RPC for iPhone Shortcuts)
create table if not exists public.daypulse_health (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  key        text unique not null,
  data       jsonb,
  updated_at timestamptz not null default now()
);

alter table public.daypulse_health enable row level security;

drop policy if exists "daypulse health read"   on public.daypulse_health;
drop policy if exists "daypulse health insert" on public.daypulse_health;
drop policy if exists "daypulse health update" on public.daypulse_health;

create policy "daypulse health read"   on public.daypulse_health for select using (auth.uid() = user_id);
create policy "daypulse health insert" on public.daypulse_health for insert with check (auth.uid() = user_id);
create policy "daypulse health update" on public.daypulse_health for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update on table public.daypulse_health to authenticated;

create or replace function public.daypulse_health_push(k text, payload jsonb)
returns text language plpgsql security definer set search_path = public as $$
begin
  if k is null or length(k) < 20 then
    return 'missing or invalid key';
  end if;
  if pg_column_size(payload) > 65536 then
    return 'payload too large';
  end if;
  update public.daypulse_health
     set data = coalesce(payload, '{}'::jsonb) || jsonb_build_object('pushed_at', now()),
         updated_at = now()
   where key = k;
  if not found then
    return 'unknown key: copy it again from DayPulse';
  end if;
  return 'ok';
end $$;

revoke all on function public.daypulse_health_push(text, jsonb) from public;
grant execute on function public.daypulse_health_push(text, jsonb) to anon, authenticated;

notify pgrst, 'reload schema';
