# Guarded, Idempotent Migrations

This repo uses idempotent Postgres/Supabase migrations. Re-running the same
migration multiple times should be safe (no duplicate_object errors) and produce
no-op behavior when objects already exist.

## Copy/Paste Template

Save new migrations under `supabase/` using a timestamped, descriptive filename,
e.g. `YYYYMMDD_HHMM_feature.sql`. Wrap DDL with guards as shown:

```sql
BEGIN;

-- Extensions
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Types (ENUM)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace
    WHERE t.typname='message_role' AND n.nspname='public'
  ) THEN
    CREATE TYPE public.message_role AS ENUM ('system','user','assistant','tool');
  END IF;
END $$;

-- Tables
CREATE TABLE IF NOT EXISTS public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- columns…
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Columns (only add if missing)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='contacts' AND column_name='search_tsv'
  ) THEN
    ALTER TABLE public.contacts ADD COLUMN search_tsv tsvector;
  END IF;
END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_contacts_search_tsv
  ON public.contacts USING GIN (search_tsv);

-- Constraints
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname='contacts_user_id_fkey'
  ) THEN
    ALTER TABLE public.contacts
      ADD CONSTRAINT contacts_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES auth.users(id);
  END IF;
END $$;

-- Functions (use OR REPLACE)
CREATE OR REPLACE FUNCTION public.tg_set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END; $$;

-- Triggers (guard via pg_trigger)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname='contacts_set_updated' AND tgrelid='public.contacts'::regclass
  ) THEN
    CREATE TRIGGER contacts_set_updated
    BEFORE UPDATE ON public.contacts
    FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
  END IF;
END $$;

-- RLS Policies
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='Allow read own files' AND n.nspname='storage' AND c.relname='objects'
  ) THEN
    CREATE POLICY "Allow read own files"
      ON storage.objects FOR SELECT
      USING (bucket_id='attachments' AND owner=auth.uid());
  END IF;
END $$;

COMMIT;
```

## Guard Patterns Cheatsheet

- Extension: `CREATE EXTENSION IF NOT EXISTS ext;`
- Type (enum): `DO $$ IF NOT EXISTS (pg_type...) THEN CREATE TYPE ... END IF; $$;`
- Table: `CREATE TABLE IF NOT EXISTS schema.table (...);`
- Column: `DO $$ IF NOT EXISTS (information_schema.columns...) THEN ALTER TABLE ... ADD COLUMN ...; END IF; $$;`
- Index: `CREATE INDEX IF NOT EXISTS ...;`
- Constraint: Guard via `pg_constraint` check in a DO block
- Function: `CREATE OR REPLACE FUNCTION ...`
- Trigger: Guard via `pg_trigger`; Postgres has no `CREATE OR REPLACE TRIGGER`
- Policy: Guard via `pg_policy` with matching table/schema

## Verification Steps

1) Run a new migration 3x in a row; ensure zero errors.
2) Quick asserts:
```sql
SELECT polname FROM pg_policy pol
JOIN pg_class c ON c.oid=pol.polrelid
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='storage' AND c.relname='objects'
ORDER BY polname;

SELECT tgname, pg_get_triggerdef(t.oid)
FROM pg_trigger t
WHERE t.tgrelid='public.contacts'::regclass
ORDER BY tgname;
```

## CI Guard (example)

Add a step in CI to block unsafe patterns:

```bash
#!/usr/bin/env bash
set -euo pipefail
# Disallow raw CREATE TRIGGER without guard
if grep -RIn --include="*.sql" -E "^[[:space:]]*CREATE[[:space:]]+TRIGGER" supabase; then
  echo "ERROR: Use guarded trigger creation (pg_trigger check in DO $$ ...)."
  exit 1
fi
# Disallow CREATE TYPE without guard
if grep -RIn --include="*.sql" -E "^[[:space:]]*CREATE[[:space:]]+TYPE[[:space:]]" supabase; then
  echo "ERROR: Guard CREATE TYPE via pg_type check."
  exit 1
fi
# Add more patterns as needed…
```

## How to Change a Trigger Later

- Use an explicit `DROP TRIGGER IF EXISTS ... ON table;` then recreate inside a guarded block.

## Backfill Pattern

- Wrap updates in a transaction; make re-runnable using `WHERE column IS NULL` or another idempotent predicate.

## Definition of Done

- Template in this doc.
- CI guard running.
- First new migration using this pattern.
- Team notified and PR proves idempotent runs.
