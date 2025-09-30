-- 10_voice_compose.sql
-- Persona notes, templates, compose settings, and composer_context

-- Tables
create table if not exists public.persona_notes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid,
  user_id uuid not null,
  type text check (type in ('text','voice')) not null,
  title text,
  body_text text,
  file_url text,
  duration_sec int,
  transcript text,
  tags text[] default '{}'::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint persona_notes_user_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid,
  user_id uuid not null,
  channel text check (channel in ('email','sms','dm')) not null,
  name text not null,
  description text,
  subject_tmpl text,
  body_tmpl text not null,
  closing_tmpl text,
  variables jsonb not null default '[]'::jsonb,
  is_default boolean not null default false,
  visibility text check (visibility in ('private','team','org')) not null default 'private',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint templates_user_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

create table if not exists public.compose_settings (
  user_id uuid primary key,
  enabled boolean not null default true,
  default_channel text check (default_channel in ('email','sms','dm')) not null default 'email',
  auto_use_persona_notes boolean not null default true,
  default_template_id uuid references public.templates(id),
  tone text check (tone in ('concise','warm','professional','playful')) not null default 'warm',
  max_length int,
  guardrails jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint compose_settings_user_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

-- Messages provenance
alter table if exists public.messages
  add column if not exists composer_context jsonb;

-- Indexes
create index if not exists idx_persona_notes_user_created on public.persona_notes(user_id, created_at desc);
create index if not exists idx_templates_user_channel on public.templates(user_id, channel);
create index if not exists idx_templates_created on public.templates(created_at desc, id desc);

-- RLS enable + policies
alter table if exists public.persona_notes enable row level security;
alter table if exists public.persona_notes force row level security;

alter table if exists public.templates enable row level security;
alter table if exists public.templates force row level security;

alter table if exists public.compose_settings enable row level security;
alter table if exists public.compose_settings force row level security;

-- Persona notes policies
drop policy if exists persona_notes_select_own on public.persona_notes;
create policy persona_notes_select_own
  on public.persona_notes for select
  using (user_id = auth.uid());

drop policy if exists persona_notes_insert_own on public.persona_notes;
create policy persona_notes_insert_own
  on public.persona_notes for insert
  with check (user_id = auth.uid() or user_id is null);

drop policy if exists persona_notes_update_own on public.persona_notes;
create policy persona_notes_update_own
  on public.persona_notes for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists persona_notes_delete_own on public.persona_notes;
create policy persona_notes_delete_own
  on public.persona_notes for delete
  using (user_id = auth.uid());

-- Templates policies
drop policy if exists templates_select_own on public.templates;
create policy templates_select_own
  on public.templates for select
  using (user_id = auth.uid());

drop policy if exists templates_insert_own on public.templates;
create policy templates_insert_own
  on public.templates for insert
  with check (user_id = auth.uid() or user_id is null);

drop policy if exists templates_update_own on public.templates;
create policy templates_update_own
  on public.templates for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists templates_delete_own on public.templates;
create policy templates_delete_own
  on public.templates for delete
  using (user_id = auth.uid());

-- Compose settings policies
drop policy if exists compose_settings_rw on public.compose_settings;
create policy compose_settings_rw
  on public.compose_settings for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Triggers
-- Use existing tg_assign_owner/tg_set_updated_at utilities
create trigger persona_notes_assign_owner
  before insert on public.persona_notes
  for each row execute function public.tg_assign_owner();

create trigger persona_notes_set_updated
  before update on public.persona_notes
  for each row execute function public.tg_set_updated_at();

create trigger templates_assign_owner
  before insert on public.templates
  for each row execute function public.tg_assign_owner();

create trigger templates_set_updated
  before update on public.templates
  for each row execute function public.tg_set_updated_at();

create trigger compose_settings_set_updated
  before update on public.compose_settings
  for each row execute function public.tg_set_updated_at();
