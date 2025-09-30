-- 02_rls.sql
-- Enable RLS and define policies (per-user tenancy)

-- Profiles (one row per user)
alter table if exists public.profiles enable row level security;
alter table if exists public.profiles force row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles for select
  using (user_id = auth.uid());

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self
  on public.profiles for insert
  with check (user_id = auth.uid());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own
  on public.profiles for delete
  using (user_id = auth.uid());

-- Contacts
alter table if exists public.contacts enable row level security;
alter table if exists public.contacts force row level security;

drop policy if exists contacts_select_own on public.contacts;
create policy contacts_select_own
  on public.contacts for select
  using (user_id = auth.uid());

drop policy if exists contacts_insert_own on public.contacts;
create policy contacts_insert_own
  on public.contacts for insert
  with check (
    user_id = auth.uid() or user_id is null
  );

drop policy if exists contacts_update_own on public.contacts;
create policy contacts_update_own
  on public.contacts for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists contacts_delete_own on public.contacts;
create policy contacts_delete_own
  on public.contacts for delete
  using (user_id = auth.uid());

-- Message threads
alter table if exists public.message_threads enable row level security;
alter table if exists public.message_threads force row level security;

drop policy if exists message_threads_select_own on public.message_threads;
create policy message_threads_select_own
  on public.message_threads for select
  using (user_id = auth.uid());

drop policy if exists message_threads_insert_own on public.message_threads;
create policy message_threads_insert_own
  on public.message_threads for insert
  with check (user_id = auth.uid() or user_id is null);

drop policy if exists message_threads_update_own on public.message_threads;
create policy message_threads_update_own
  on public.message_threads for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists message_threads_delete_own on public.message_threads;
create policy message_threads_delete_own
  on public.message_threads for delete
  using (user_id = auth.uid());

-- Messages
alter table if exists public.messages enable row level security;
alter table if exists public.messages force row level security;

drop policy if exists messages_select_own on public.messages;
create policy messages_select_own
  on public.messages for select
  using (user_id = auth.uid());

drop policy if exists messages_insert_own on public.messages;
create policy messages_insert_own
  on public.messages for insert
  with check (user_id = auth.uid() or user_id is null);

drop policy if exists messages_update_own on public.messages;
create policy messages_update_own
  on public.messages for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists messages_delete_own on public.messages;
create policy messages_delete_own
  on public.messages for delete
  using (user_id = auth.uid());

-- Attachments
alter table if exists public.attachments enable row level security;
alter table if exists public.attachments force row level security;

drop policy if exists attachments_select_own on public.attachments;
create policy attachments_select_own
  on public.attachments for select
  using (user_id = auth.uid());

drop policy if exists attachments_insert_own on public.attachments;
create policy attachments_insert_own
  on public.attachments for insert
  with check (user_id = auth.uid() or user_id is null);

drop policy if exists attachments_update_own on public.attachments;
create policy attachments_update_own
  on public.attachments for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists attachments_delete_own on public.attachments;
create policy attachments_delete_own
  on public.attachments for delete
  using (user_id = auth.uid());

-- Interactions
alter table if exists public.interactions enable row level security;
alter table if exists public.interactions force row level security;

drop policy if exists interactions_select_own on public.interactions;
create policy interactions_select_own
  on public.interactions for select
  using (user_id = auth.uid());

drop policy if exists interactions_insert_own on public.interactions;
create policy interactions_insert_own
  on public.interactions for insert
  with check (user_id = auth.uid() or user_id is null);

drop policy if exists interactions_update_own on public.interactions;
create policy interactions_update_own
  on public.interactions for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists interactions_delete_own on public.interactions;
create policy interactions_delete_own
  on public.interactions for delete
  using (user_id = auth.uid());

-- Tasks
alter table if exists public.tasks enable row level security;
alter table if exists public.tasks force row level security;

drop policy if exists tasks_select_own on public.tasks;
create policy tasks_select_own
  on public.tasks for select
  using (user_id = auth.uid());

drop policy if exists tasks_insert_own on public.tasks;
create policy tasks_insert_own
  on public.tasks for insert
  with check (user_id = auth.uid() or user_id is null);

drop policy if exists tasks_update_own on public.tasks;
create policy tasks_update_own
  on public.tasks for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists tasks_delete_own on public.tasks;
create policy tasks_delete_own
  on public.tasks for delete
  using (user_id = auth.uid());
