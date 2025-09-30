-- 04_indexes.sql
-- Helpful indexes for performance and search

-- Contacts
create index if not exists idx_contacts_user_id on public.contacts(user_id);
create index if not exists idx_contacts_search on public.contacts using gin (search_tsv);
create index if not exists idx_contacts_tags on public.contacts using gin (tags);
-- Pagination (cursor by created_at + tie-breaker id)
create index if not exists idx_contacts_created_id on public.contacts (created_at desc, id desc);
-- Trigram search on display_name
create index if not exists idx_contacts_name_trgm on public.contacts using gin (display_name gin_trgm_ops);
-- Emails array GIN for containment queries
create index if not exists idx_contacts_emails_gin on public.contacts using gin (emails);

-- Message threads
create index if not exists idx_message_threads_user_id on public.message_threads(user_id);

-- Messages
create index if not exists idx_messages_user_id on public.messages(user_id);
create index if not exists idx_messages_thread_id on public.messages(thread_id);

-- Attachments
create index if not exists idx_attachments_user_id on public.attachments(user_id);
create index if not exists idx_attachments_message_id on public.attachments(message_id);
create index if not exists idx_attachments_contact_id on public.attachments(contact_id);

-- Interactions
create index if not exists idx_interactions_user_id on public.interactions(user_id);
create index if not exists idx_interactions_contact_id on public.interactions(contact_id);
create index if not exists idx_interactions_created_id on public.interactions (created_at desc, id desc);

-- Tasks
create index if not exists idx_tasks_user_id on public.tasks(user_id);
create index if not exists idx_tasks_due_at on public.tasks(due_at);
