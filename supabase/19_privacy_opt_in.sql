-- 19_privacy_opt_in.sql
-- Add analytics opt-in toggle to profiles

alter table if exists public.profiles
  add column if not exists analytics_opt_in boolean not null default false;

create index if not exists idx_profiles_analytics_opt_in on public.profiles(analytics_opt_in);
