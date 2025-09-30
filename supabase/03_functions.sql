-- 03_functions.sql
-- Utility functions and triggers (timestamps, owner assignment, search)

-- Set updated_at = now()
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;$$;

-- Assign owner on insert when NEW.user_id is null
create or replace function public.tg_assign_owner()
returns trigger language plpgsql as $$
begin
  if new.user_id is null then
    new.user_id := auth.uid();
  end if;
  return new;
end;$$;

-- Compute contacts.search_tsv from important text fields
create or replace function public.tg_contacts_tsv()
returns trigger language plpgsql as $$
declare
  v_text text;
begin
  v_text := coalesce(new.display_name,'') || ' ' || coalesce(new.company,'') || ' ' || coalesce(new.notes,'') ||
            ' ' || coalesce(array_to_string(new.emails,' '),'') || ' ' || coalesce(array_to_string(new.phones,' '),'') ||
            ' ' || coalesce(array_to_string(new.tags,' '),'');
  new.search_tsv := to_tsvector('simple', unaccent(v_text));
  return new;
end;$$;

-- Triggers for contacts
create trigger contacts_assign_owner
  before insert on public.contacts
  for each row execute function public.tg_assign_owner();

create trigger contacts_set_tsv
  before insert or update on public.contacts
  for each row execute function public.tg_contacts_tsv();

create trigger contacts_set_updated
  before update on public.contacts
  for each row execute function public.tg_set_updated_at();

-- Triggers for message_threads
create trigger message_threads_assign_owner
  before insert on public.message_threads
  for each row execute function public.tg_assign_owner();

create trigger message_threads_set_updated
  before update on public.message_threads
  for each row execute function public.tg_set_updated_at();

-- Triggers for messages
create trigger messages_assign_owner
  before insert on public.messages
  for each row execute function public.tg_assign_owner();

create trigger messages_set_updated
  before update on public.messages
  for each row execute function public.tg_set_updated_at();

-- Triggers for attachments
create trigger attachments_assign_owner
  before insert on public.attachments
  for each row execute function public.tg_assign_owner();

create trigger attachments_set_updated
  before update on public.attachments
  for each row execute function public.tg_set_updated_at();

-- Triggers for interactions
create trigger interactions_assign_owner
  before insert on public.interactions
  for each row execute function public.tg_assign_owner();

create trigger interactions_set_updated
  before update on public.interactions
  for each row execute function public.tg_set_updated_at();

-- Triggers for tasks
create trigger tasks_assign_owner
  before insert on public.tasks
  for each row execute function public.tg_assign_owner();

create trigger tasks_set_updated
  before update on public.tasks
  for each row execute function public.tg_set_updated_at();
