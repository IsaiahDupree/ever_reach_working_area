-- 07_warmth.sql
-- Warmth scoring columns and helpers for Starter tier

-- Add columns to contacts
alter table if exists public.contacts
  add column if not exists warmth int not null default 50,
  add column if not exists warmth_band text
    check (warmth_band in ('hot','warm','neutral','cool','cold'))
    default 'neutral',
  add column if not exists warmth_updated_at timestamptz default now(),
  add column if not exists warmth_override boolean default false,
  add column if not exists warmth_override_reason text,
  add column if not exists last_interaction_at timestamptz,
  add column if not exists deleted_at timestamptz;

-- Helper to snap band from warmth
create or replace function public.snap_warmth_band(w int)
returns text language sql immutable as $$
  select case
    when w >= 85 then 'hot'
    when w >= 65 then 'warm'
    when w >= 45 then 'neutral'
    when w >= 25 then 'cool'
    else 'cold'
  end
$$;

-- Trigger to keep warmth_band/current timestamp in sync on insert/update
create or replace function public.tg_contacts_warmth()
returns trigger language plpgsql as $$
begin
  if new.warmth is null then new.warmth := 50; end if;
  new.warmth_band := public.snap_warmth_band(new.warmth);
  new.warmth_updated_at := now();
  return new;
end;$$;

-- Attach triggers
create trigger contacts_set_warmth
  before insert or update on public.contacts
  for each row execute function public.tg_contacts_warmth();

-- Backfill existing rows
update public.contacts
set warmth_band = public.snap_warmth_band(warmth), warmth_updated_at = now()
where warmth_band is null;

-- Helpful indexes
create index if not exists idx_contacts_warmth on public.contacts (warmth desc);
create index if not exists idx_contacts_deleted_at on public.contacts (deleted_at);
create index if not exists idx_contacts_last_interaction on public.contacts (last_interaction_at desc);
