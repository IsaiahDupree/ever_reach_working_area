-- 11_template_analytics.sql
-- Starter-lite template analytics

create table if not exists public.templates_stats (
  template_id uuid primary key references public.templates(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  uses_count int not null default 0,
  accepts_count int not null default 0,
  updated_at timestamptz not null default now()
);

alter table if exists public.templates_stats enable row level security;
alter table if exists public.templates_stats force row level security;

drop policy if exists templates_stats_rw on public.templates_stats;
create policy templates_stats_rw
  on public.templates_stats for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create trigger templates_stats_set_updated
  before update on public.templates_stats
  for each row execute function public.tg_set_updated_at();

create index if not exists idx_templates_stats_user on public.templates_stats(user_id);
