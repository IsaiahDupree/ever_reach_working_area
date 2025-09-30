-- 05_storage.sql
-- Storage configuration for private attachments

-- Create a private bucket; only owner can read/write
insert into storage.buckets (id, name, public)
values ('attachments', 'attachments', false)
on conflict (id) do nothing;

-- Allow users to manage files under a user-scoped path, e.g., attachments/{user_id}/*
drop policy if exists "Allow read own files" on storage.objects;
create policy "Allow read own files"
  on storage.objects for select
  using (
    bucket_id = 'attachments'
    and owner = auth.uid()
  );

drop policy if exists "Allow insert own files" on storage.objects;
create policy "Allow insert own files"
  on storage.objects for insert
  with check (
    bucket_id = 'attachments'
    and owner = auth.uid()
  );

drop policy if exists "Allow update own files" on storage.objects;
create policy "Allow update own files"
  on storage.objects for update
  using (
    bucket_id = 'attachments'
    and owner = auth.uid()
  )
  with check (
    bucket_id = 'attachments'
    and owner = auth.uid()
  );

drop policy if exists "Allow delete own files" on storage.objects;
create policy "Allow delete own files"
  on storage.objects for delete
  using (
    bucket_id = 'attachments'
    and owner = auth.uid()
  );
