# Supabase Schema for AI-Enhanced Personal CRM

This folder contains a future‑proof, multi-device friendly schema for the Personal CRM. It is optimized for:

- Per-user tenancy (RLS on `user_id`) with room to evolve toward teams/orgs later
- Clean RLS policies that block cross-tenant access
- Reasonable indexing and search (tsvector) for contacts
- Consistent timestamps and ownership via triggers
- Private Storage bucket for attachments

Files

- 01_schema.sql — Tables, extensions, types
- 02_rls.sql — RLS enable + policies
- 03_functions.sql — Trigger functions and triggers
- 04_indexes.sql — Helpful indexes (GIN/BTREE)
- 05_storage.sql — Storage bucket + policies for attachments

Apply order (psql)

```bash
# Use your Supabase pooled Postgres URL for serverless workloads
# Example: postgresql://user:pass@db.pooler.supabase.com:6543/postgres
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f 01_schema.sql -f 03_functions.sql -f 02_rls.sql -f 04_indexes.sql -f 05_storage.sql
```

Or apply via Supabase SQL Editor in the same order.

Environment assumptions

- Authentication handled by Supabase Auth; `auth.users` is the source of truth
- The app sends a Bearer access token to your Vercel backend; backend verifies via `supabase.auth.getUser(token)`

Acceptance (A4)

- Cross-tenant reads/writes blocked by RLS
- Happy-path CRUD works for the authenticated user

Quick validation snippets

```sql
-- Expect: your row(s) only
select id, display_name from contacts where user_id = auth.uid();

-- INSERT should auto-assign your user_id (if null) and set timestamps
insert into contacts (display_name, emails, tags) values ('Test Contact', array['c@example.com'], array['vip']);

-- UPDATE should succeed for your rows only
update contacts set notes = 'hello' where id = '<your-contact-id>';

-- DELETE should succeed for your rows only
delete from contacts where id = '<your-contact-id>';
```

Notes

- If you later need multi-user orgs, add a `tenants` table + `tenant_members` and switch tables to `tenant_id` with RLS policies `EXISTS (select 1 from tenant_members where tenant_id = <row>.tenant_id and user_id = auth.uid())`. The current per-user model keeps things simpler now.
