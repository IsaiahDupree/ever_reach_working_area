-- 17_message_status.sql
-- Normalize message delivery status fields

-- Enum for message delivery status
do $$ begin
  create type public.message_delivery_status as enum ('draft','queued','sent','delivered','failed');
exception when duplicate_object then null; end $$;

alter table if exists public.messages
  add column if not exists delivery_status public.message_delivery_status not null default 'draft',
  add column if not exists provider_message_id text,
  add column if not exists sent_at timestamptz,
  add column if not exists delivered_at timestamptz,
  add column if not exists failed_at timestamptz,
  add column if not exists error text;

create index if not exists idx_messages_delivery_status on public.messages(delivery_status);
create index if not exists idx_messages_sent_at on public.messages(sent_at desc);
