-- 09_paywall.sql
-- Paywall insights cache for usage/impact summary

create table if not exists public.paywall_insights_cache (
  user_id uuid not null references auth.users(id) on delete cascade,
  org_id uuid,
  window text not null, -- e.g., '30d','90d','mtd'
  contacts_created int not null default 0,
  messages_drafted int not null default 0,
  drafts_accepted int not null default 0,
  messages_sent int not null default 0,
  reply_rate numeric,
  time_saved_minutes numeric,
  warmth_avg_delta numeric,
  reengaged_contacts int,
  voice_minutes_used numeric,
  storage_used_mb numeric,
  compose_runs_used int,
  integrations_count int,
  top_intents jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, window)
);

alter table if exists public.paywall_insights_cache enable row level security;
alter table if exists public.paywall_insights_cache force row level security;

drop policy if exists paywall_insights_select_own on public.paywall_insights_cache;
create policy paywall_insights_select_own
  on public.paywall_insights_cache for select
  using (user_id = auth.uid());

create index if not exists idx_paywall_window on public.paywall_insights_cache(window);
