-- 14_jobs.sql
-- Background jobs table for account export+erase and other tasks

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  type text not null,
  status text not null check (status in ('pending','processing','completed','failed')) default 'pending',
  payload jsonb not null default '{}'::jsonb,
  error text,
  run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.jobs enable row level security;
alter table if exists public.jobs force row level security;

drop policy if exists jobs_select_own on public.jobs;
create policy jobs_select_own
  on public.jobs for select
  using (user_id = auth.uid());

drop policy if exists jobs_insert_own on public.jobs;
create policy jobs_insert_own
  on public.jobs for insert
  with check (user_id = auth.uid());

create trigger jobs_set_updated
  before update on public.jobs
  for each row execute function public.tg_set_updated_at();

create index if not exists idx_jobs_status on public.jobs(status);
create index if not exists idx_jobs_user_created on public.jobs(user_id, created_at desc);
