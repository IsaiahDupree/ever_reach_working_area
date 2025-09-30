-- goals_compose_guarded migration

BEGIN;

-- Ensure templates table exists (guarded) for FK reference
CREATE TABLE IF NOT EXISTS public.templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid,
  user_id uuid NOT NULL,
  channel text CHECK (channel IN ('email','sms','dm')) NOT NULL,
  name text NOT NULL,
  description text,
  subject_tmpl text,
  body_tmpl text NOT NULL,
  closing_tmpl text,
  variables jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_default boolean NOT NULL DEFAULT false,
  visibility text CHECK (visibility IN ('private','team','org')) NOT NULL DEFAULT 'private',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Message goals (some global, some per-user)
CREATE TABLE IF NOT EXISTS public.message_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid,
  owner_user_id uuid,
  kind text NOT NULL CHECK (kind IN ('business','network','personal')),
  name text NOT NULL,
  description text,
  channel_suggestions text[] NOT NULL DEFAULT '{}'::text[] CHECK (coalesce(channel_suggestions,'{}'::text[]) <@ ARRAY['email','sms','dm']::text[]),
  variables_schema jsonb NOT NULL DEFAULT '{}'::jsonb,
  default_template_id uuid REFERENCES public.templates(id),
  is_active boolean NOT NULL DEFAULT true,
  popularity_score numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_message_goals_popularity ON public.message_goals(popularity_score DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_message_goals_active_kind ON public.message_goals(is_active, kind);

ALTER TABLE IF EXISTS public.message_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.message_goals FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='message_goals_select_all_auth' AND n.nspname='public' AND c.relname='message_goals'
  ) THEN
    CREATE POLICY message_goals_select_all_auth ON public.message_goals
      FOR SELECT USING (auth.role() = 'authenticated');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='message_goals_insert_own' AND n.nspname='public' AND c.relname='message_goals'
  ) THEN
    CREATE POLICY message_goals_insert_own ON public.message_goals
      FOR INSERT WITH CHECK (owner_user_id = auth.uid());
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='message_goals_update_own' AND n.nspname='public' AND c.relname='message_goals'
  ) THEN
    CREATE POLICY message_goals_update_own ON public.message_goals
      FOR UPDATE USING (owner_user_id = auth.uid()) WITH CHECK (owner_user_id = auth.uid());
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='message_goals_delete_own' AND n.nspname='public' AND c.relname='message_goals'
  ) THEN
    CREATE POLICY message_goals_delete_own ON public.message_goals
      FOR DELETE USING (owner_user_id = auth.uid());
  END IF;
END $$;

-- User goal preferences (pinning, usage counters)
CREATE TABLE IF NOT EXISTS public.user_goal_prefs (
  user_id uuid NOT NULL,
  goal_id uuid NOT NULL REFERENCES public.message_goals(id) ON DELETE CASCADE,
  pinned boolean NOT NULL DEFAULT false,
  uses int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, goal_id)
);

ALTER TABLE IF EXISTS public.user_goal_prefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_goal_prefs FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='user_goal_prefs_all' AND n.nspname='public' AND c.relname='user_goal_prefs'
  ) THEN
    CREATE POLICY user_goal_prefs_all ON public.user_goal_prefs
      USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- Per-contact goal overrides
CREATE TABLE IF NOT EXISTS public.contact_goal_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  goal_id uuid NOT NULL REFERENCES public.message_goals(id) ON DELETE CASCADE,
  score numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT contact_goal_overrides_uniq UNIQUE (user_id, contact_id, goal_id)
);

CREATE INDEX IF NOT EXISTS idx_contact_goal_overrides_contact ON public.contact_goal_overrides(contact_id);
ALTER TABLE IF EXISTS public.contact_goal_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.contact_goal_overrides FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='contact_goal_overrides_all' AND n.nspname='public' AND c.relname='contact_goal_overrides'
  ) THEN
    CREATE POLICY contact_goal_overrides_all ON public.contact_goal_overrides
      USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- Compose sessions provenance
CREATE TABLE IF NOT EXISTS public.compose_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  goal_id uuid REFERENCES public.message_goals(id) ON DELETE SET NULL,
  goal_text text,
  channel text CHECK (channel IN ('email','sms','dm')),
  template_id uuid REFERENCES public.templates(id) ON DELETE SET NULL,
  variables jsonb NOT NULL DEFAULT '{}'::jsonb,
  sources jsonb NOT NULL DEFAULT '{}'::jsonb,
  draft jsonb,
  safety jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_compose_sessions_user_created ON public.compose_sessions(user_id, created_at DESC);

ALTER TABLE IF EXISTS public.compose_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.compose_sessions FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid=p.polrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='compose_sessions_all' AND n.nspname='public' AND c.relname='compose_sessions'
  ) THEN
    CREATE POLICY compose_sessions_all ON public.compose_sessions
      USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- Triggers: assign user_id (existing utility) + updated_at
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname='user_goal_prefs_set_updated' AND tgrelid='public.user_goal_prefs'::regclass
  ) THEN
    CREATE TRIGGER user_goal_prefs_set_updated BEFORE UPDATE ON public.user_goal_prefs
    FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname='contact_goal_overrides_assign_owner' AND tgrelid='public.contact_goal_overrides'::regclass
  ) THEN
    CREATE TRIGGER contact_goal_overrides_assign_owner BEFORE INSERT ON public.contact_goal_overrides
    FOR EACH ROW EXECUTE FUNCTION public.tg_assign_owner();
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname='contact_goal_overrides_set_updated' AND tgrelid='public.contact_goal_overrides'::regclass
  ) THEN
    CREATE TRIGGER contact_goal_overrides_set_updated BEFORE UPDATE ON public.contact_goal_overrides
    FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname='compose_sessions_assign_owner' AND tgrelid='public.compose_sessions'::regclass
  ) THEN
    CREATE TRIGGER compose_sessions_assign_owner BEFORE INSERT ON public.compose_sessions
    FOR EACH ROW EXECUTE FUNCTION public.tg_assign_owner();
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname='compose_sessions_set_updated' AND tgrelid='public.compose_sessions'::regclass
  ) THEN
    CREATE TRIGGER compose_sessions_set_updated BEFORE UPDATE ON public.compose_sessions
    FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
  END IF;
END $$;

COMMIT;
