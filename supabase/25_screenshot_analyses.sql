-- 25_screenshot_analyses.sql
-- Screenshot analyses table and RLS (idempotent)

BEGIN;

CREATE TABLE IF NOT EXISTS public.screenshot_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  file_url text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending','processing','ready','failed')) DEFAULT 'pending',
  ocr_text text,
  inferred_goal_id uuid REFERENCES public.message_goals(id) ON DELETE SET NULL,
  inferred_goal_text text,
  variables jsonb NOT NULL DEFAULT '{}'::jsonb,
  confidence numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_screenshot_analyses_owner_created ON public.screenshot_analyses(owner_user_id, created_at DESC);

ALTER TABLE IF EXISTS public.screenshot_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.screenshot_analyses FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='screenshot_analyses_all' AND n.nspname='public' AND c.relname='screenshot_analyses'
  ) THEN
    CREATE POLICY screenshot_analyses_all ON public.screenshot_analyses
      USING (owner_user_id = auth.uid())
      WITH CHECK (owner_user_id = auth.uid());
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname='screenshot_analyses_set_updated' AND tgrelid='public.screenshot_analyses'::regclass
  ) THEN
    CREATE TRIGGER screenshot_analyses_set_updated
      BEFORE UPDATE ON public.screenshot_analyses
      FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
  END IF;
END $$;

COMMIT;
