-- 13_audit_logs.sql
-- Basic audit logs (per-user, admin can see all via app-level allowlist)

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  entity_type text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table if exists public.audit_logs enable row level security;
alter table if exists public.audit_logs force row level security;

drop policy if exists audit_logs_select_own on public.audit_logs;
create policy audit_logs_select_own
  on public.audit_logs for select
  using (user_id = auth.uid());

create index if not exists idx_audit_logs_user_created on public.audit_logs(user_id, created_at desc);
