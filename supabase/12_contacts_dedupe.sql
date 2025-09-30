-- 12_contacts_dedupe.sql
-- Add primary_email generated column and unique index per user for dedupe

alter table if exists public.contacts
  add column if not exists primary_email text generated always as (
    case when array_length(emails,1) >= 1 then trim(both from emails[1]) else null end
  ) stored;

-- Unique per (user_id, lower(primary_email)) where primary_email is not null
create unique index if not exists uniq_contacts_user_email
  on public.contacts (user_id, lower(primary_email))
  where primary_email is not null;

-- Helper function to merge array fields uniquely
create or replace function public.array_union_distinct(a text[], b text[])
returns text[] language sql immutable as $$
  select coalesce(array(select distinct x from unnest(coalesce(a,'{}'::text[])) as x
                        union
                        select distinct y from unnest(coalesce(b,'{}'::text[])) as y), '{}');
$$;
