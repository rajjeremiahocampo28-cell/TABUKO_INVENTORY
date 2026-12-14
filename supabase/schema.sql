-- Tabuko Inventory — Supabase setup
-- Run this once in your Supabase dashboard -> SQL Editor -> New query -> Run.
-- Safe to run again: it only creates/updates what is missing.

create table if not exists public.tabuko_app_state (
  id text primary key,
  inventory jsonb not null default '[]'::jsonb,
  by_date_records jsonb not null default '{}'::jsonb,
  info_rows jsonb not null default '[]'::jsonb,
  history_undo jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Server-side timestamp so every device uses the same clock and "newest wins" works.
create or replace function public.tabuko_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tabuko_touch_updated_at on public.tabuko_app_state;
create trigger tabuko_touch_updated_at
  before insert or update on public.tabuko_app_state
  for each row
  execute function public.tabuko_touch_updated_at();

alter table public.tabuko_app_state enable row level security;

drop policy if exists "Allow anon read write tabuko_app_state" on public.tabuko_app_state;
create policy "Allow anon read write tabuko_app_state"
  on public.tabuko_app_state
  for all
  to anon, authenticated
  using (true)
  with check (true);

-- Optional: keep the table tidy by allowing the API to read it.
grant select, insert, update on public.tabuko_app_state to anon, authenticated;
