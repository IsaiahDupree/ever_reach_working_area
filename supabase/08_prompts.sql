-- 08_prompts.sql
-- Telemetry: first-prompt logging, daily aggregates, trending cache

create table if not exists public.prompt_first_raw (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete set null,
  org_id uuid,
  plan text,
  prompt_raw text not null,
  prompt_norm text not null,
  lang text,
  intent text,
  entities jsonb not null default '{}'::jsonb,
  source text,
  session_id text,
  latency_ms int,
  result_kind text,
  error_code text,
  used boolean not null default true
);

create index if not exists idx_prompt_first_raw_created on public.prompt_first_raw(created_at desc);
create index if not exists idx_prompt_first_raw_norm on public.prompt_first_raw(prompt_norm);
create index if not exists idx_prompt_first_raw_user on public.prompt_first_raw(user_id);

alter table if exists public.prompt_first_raw enable row level security;
alter table if exists public.prompt_first_raw force row level security;

drop policy if exists prompt_first_raw_insert_own on public.prompt_first_raw;
create policy prompt_first_raw_insert_own
  on public.prompt_first_raw for insert
  with check (auth.uid() = user_id or user_id is null);

-- Aggregates per day/intent/prompt_key[/org_id]
create table if not exists public.prompt_first_daily (
  bucket_date date not null,
  prompt_key text not null,
  intent text,
  org_id uuid,
  uses int not null default 0,
  impressions int not null default 0,
  primary key (bucket_date, prompt_key, coalesce(intent,''), org_id)
);

create index if not exists idx_prompt_first_daily_window on public.prompt_first_daily(bucket_date desc);

-- Trending cache (today/week/month)
create table if not exists public.prompt_first_trending_cache (
  window text not null check (window in ('today','week','month')),
  prompt_key text not null,
  representative_text text,
  intent text,
  uses int not null default 0,
  impressions int not null default 0,
  ctr numeric,
  score numeric,
  updated_at timestamptz not null default now(),
  org_id uuid,
  primary key (window, prompt_key, coalesce(intent,''), org_id)
);

create index if not exists idx_prompt_trending_updated on public.prompt_first_trending_cache(updated_at desc);
