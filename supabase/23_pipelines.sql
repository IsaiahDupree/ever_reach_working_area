-- 23_pipelines.sql
-- Pipelines, stages, and per-contact state/history (idempotent)

BEGIN;

-- Pipelines (global)
CREATE TABLE IF NOT EXISTS public.pipelines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Pipeline stages (global)
CREATE TABLE IF NOT EXISTS public.pipeline_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_id uuid NOT NULL REFERENCES public.pipelines(id) ON DELETE CASCADE,
  key text NOT NULL,
  name text NOT NULL,
  order_index smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pipeline_stages_uni UNIQUE (pipeline_id, key)
);

-- Current pipeline state per contact (owned by user)
CREATE TABLE IF NOT EXISTS public.contact_pipeline_state (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  pipeline_id uuid NOT NULL REFERENCES public.pipelines(id) ON DELETE RESTRICT,
  stage_id uuid NOT NULL REFERENCES public.pipeline_stages(id) ON DELETE RESTRICT,
  entered_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT contact_pipeline_state_uniq UNIQUE (user_id, contact_id)
);

-- History of movements between stages (owned by user)
CREATE TABLE IF NOT EXISTS public.contact_pipeline_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  from_stage_id uuid REFERENCES public.pipeline_stages(id) ON DELETE SET NULL,
  to_stage_id uuid NOT NULL REFERENCES public.pipeline_stages(id) ON DELETE RESTRICT,
  moved_at timestamptz NOT NULL DEFAULT now(),
  reason text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_contact_pipeline_state_user_contact
  ON public.contact_pipeline_state(user_id, contact_id);
CREATE INDEX IF NOT EXISTS idx_contact_pipeline_history_user_contact
  ON public.contact_pipeline_history(user_id, contact_id);
CREATE INDEX IF NOT EXISTS idx_contact_pipeline_history_moved_at
  ON public.contact_pipeline_history(moved_at);

-- Triggers (assign user_id on insert if NULL; update updated_at)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname='contact_pipeline_state_assign_owner' AND tgrelid='public.contact_pipeline_state'::regclass
  ) THEN
    CREATE TRIGGER contact_pipeline_state_assign_owner
      BEFORE INSERT ON public.contact_pipeline_state
      FOR EACH ROW EXECUTE FUNCTION public.tg_assign_owner();
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname='contact_pipeline_state_set_updated' AND tgrelid='public.contact_pipeline_state'::regclass
  ) THEN
    CREATE TRIGGER contact_pipeline_state_set_updated
      BEFORE UPDATE ON public.contact_pipeline_state
      FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
  END IF;
END $$;

-- RLS
ALTER TABLE IF EXISTS public.contact_pipeline_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.contact_pipeline_state FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.contact_pipeline_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.contact_pipeline_history FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='contact_pipeline_state_all' AND n.nspname='public' AND c.relname='contact_pipeline_state'
  ) THEN
    CREATE POLICY contact_pipeline_state_all ON public.contact_pipeline_state
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='contact_pipeline_history_all' AND n.nspname='public' AND c.relname='contact_pipeline_history'
  ) THEN
    CREATE POLICY contact_pipeline_history_all ON public.contact_pipeline_history
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- Global read for pipelines/stages: allow authenticated users to select
ALTER TABLE IF EXISTS public.pipelines ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.pipeline_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.pipelines FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.pipeline_stages FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='pipelines_select_all_auth' AND n.nspname='public' AND c.relname='pipelines'
  ) THEN
    CREATE POLICY pipelines_select_all_auth ON public.pipelines
      FOR SELECT USING (auth.role() = 'authenticated');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='pipeline_stages_select_all_auth' AND n.nspname='public' AND c.relname='pipeline_stages'
  ) THEN
    CREATE POLICY pipeline_stages_select_all_auth ON public.pipeline_stages
      FOR SELECT USING (auth.role() = 'authenticated');
  END IF;
END $$;

-- Seed pipelines (idempotent)
INSERT INTO public.pipelines(key, name)
VALUES
  ('networking','Networking'),
  ('personal','Personal'),
  ('business','Business')
ON CONFLICT (key) DO NOTHING;

-- Seed minimal stages for each pipeline (idempotent)
-- networking
INSERT INTO public.pipeline_stages(pipeline_id, key, name, order_index)
SELECT id, 'new', 'New', 0 FROM public.pipelines WHERE key='networking'
ON CONFLICT (pipeline_id, key) DO NOTHING;
INSERT INTO public.pipeline_stages(pipeline_id, key, name, order_index)
SELECT id, 'contacted', 'Contacted', 1 FROM public.pipelines WHERE key='networking'
ON CONFLICT (pipeline_id, key) DO NOTHING;
INSERT INTO public.pipeline_stages(pipeline_id, key, name, order_index)
SELECT id, 'engaged', 'Engaged', 2 FROM public.pipelines WHERE key='networking'
ON CONFLICT (pipeline_id, key) DO NOTHING;
INSERT INTO public.pipeline_stages(pipeline_id, key, name, order_index)
SELECT id, 'maintain', 'Maintain', 3 FROM public.pipelines WHERE key='networking'
ON CONFLICT (pipeline_id, key) DO NOTHING;

-- personal
INSERT INTO public.pipeline_stages(pipeline_id, key, name, order_index)
SELECT id, 'new', 'New', 0 FROM public.pipelines WHERE key='personal'
ON CONFLICT (pipeline_id, key) DO NOTHING;
INSERT INTO public.pipeline_stages(pipeline_id, key, name, order_index)
SELECT id, 'checkin', 'Check-in', 1 FROM public.pipelines WHERE key='personal'
ON CONFLICT (pipeline_id, key) DO NOTHING;
INSERT INTO public.pipeline_stages(pipeline_id, key, name, order_index)
SELECT id, 'maintain', 'Maintain', 2 FROM public.pipelines WHERE key='personal'
ON CONFLICT (pipeline_id, key) DO NOTHING;

-- business
INSERT INTO public.pipeline_stages(pipeline_id, key, name, order_index)
SELECT id, 'new', 'New', 0 FROM public.pipelines WHERE key='business'
ON CONFLICT (pipeline_id, key) DO NOTHING;
INSERT INTO public.pipeline_stages(pipeline_id, key, name, order_index)
SELECT id, 'qualified', 'Qualified', 1 FROM public.pipelines WHERE key='business'
ON CONFLICT (pipeline_id, key) DO NOTHING;
INSERT INTO public.pipeline_stages(pipeline_id, key, name, order_index)
SELECT id, 'proposal', 'Proposal', 2 FROM public.pipelines WHERE key='business'
ON CONFLICT (pipeline_id, key) DO NOTHING;
INSERT INTO public.pipeline_stages(pipeline_id, key, name, order_index)
SELECT id, 'won', 'Won', 3 FROM public.pipelines WHERE key='business'
ON CONFLICT (pipeline_id, key) DO NOTHING;
INSERT INTO public.pipeline_stages(pipeline_id, key, name, order_index)
SELECT id, 'lost', 'Lost', 4 FROM public.pipelines WHERE key='business'
ON CONFLICT (pipeline_id, key) DO NOTHING;

COMMIT;
