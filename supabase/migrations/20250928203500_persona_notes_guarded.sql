-- persona_notes_guarded migration
-- Ensures persona_notes exists with status column + RLS/policies/triggers

BEGIN;

-- Table
CREATE TABLE IF NOT EXISTS public.persona_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid,
  user_id uuid NOT NULL,
  type text CHECK (type IN ('text','voice')) NOT NULL,
  title text,
  body_text text,
  file_url text,
  duration_sec int,
  transcript text,
  tags text[] DEFAULT '{}'::text[],
  status text CHECK (status IN ('pending','processing','ready','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_persona_notes_user_created ON public.persona_notes(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_persona_notes_status ON public.persona_notes(status);

-- RLS + policies
ALTER TABLE IF EXISTS public.persona_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.persona_notes FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='persona_notes_select_own' AND n.nspname='public' AND c.relname='persona_notes'
  ) THEN
    CREATE POLICY persona_notes_select_own
      ON public.persona_notes FOR SELECT USING (user_id = auth.uid());
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='persona_notes_insert_own' AND n.nspname='public' AND c.relname='persona_notes'
  ) THEN
    CREATE POLICY persona_notes_insert_own
      ON public.persona_notes FOR INSERT WITH CHECK (user_id = auth.uid() OR user_id IS NULL);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='persona_notes_update_own' AND n.nspname='public' AND c.relname='persona_notes'
  ) THEN
    CREATE POLICY persona_notes_update_own
      ON public.persona_notes FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='persona_notes_delete_own' AND n.nspname='public' AND c.relname='persona_notes'
  ) THEN
    CREATE POLICY persona_notes_delete_own
      ON public.persona_notes FOR DELETE USING (user_id = auth.uid());
  END IF;
END $$;

-- Triggers (guarded)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname='persona_notes_assign_owner' AND tgrelid='public.persona_notes'::regclass
  ) THEN
    CREATE TRIGGER persona_notes_assign_owner
      BEFORE INSERT ON public.persona_notes
      FOR EACH ROW EXECUTE FUNCTION public.tg_assign_owner();
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname='persona_notes_set_updated' AND tgrelid='public.persona_notes'::regclass
  ) THEN
    CREATE TRIGGER persona_notes_set_updated
      BEFORE UPDATE ON public.persona_notes
      FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
  END IF;
END $$;

COMMIT;
