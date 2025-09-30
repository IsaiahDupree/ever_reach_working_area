-- 18_voice_status.sql
-- Add status tracking to persona_notes for voice pipeline SLAs

alter table if exists public.persona_notes
  add column if not exists status text check (status in ('pending','processing','ready','failed'));

create index if not exists idx_persona_notes_status on public.persona_notes(status);
