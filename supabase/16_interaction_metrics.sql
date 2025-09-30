-- 16_interaction_metrics.sql
-- Lightweight 90-day interaction aggregates for warmth & paywall rollups

create table if not exists public.interaction_metrics (
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  interactions_90d int not null default 0,
  messages_sent_90d int not null default 0,
  replies_90d int not null default 0,
  active_channels_30d int not null default 0,
  last_computed_at timestamptz not null default now(),
  primary key (user_id, contact_id)
);

alter table if exists public.interaction_metrics enable row level security;
alter table if exists public.interaction_metrics force row level security;

drop policy if exists interaction_metrics_rw on public.interaction_metrics;
create policy interaction_metrics_rw
  on public.interaction_metrics for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create index if not exists idx_interaction_metrics_user on public.interaction_metrics(user_id);
