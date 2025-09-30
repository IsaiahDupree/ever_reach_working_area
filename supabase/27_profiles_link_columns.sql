-- 27_profiles_link_columns.sql
-- Optional link columns on profiles to map store accounts -> user_id
-- Idempotent

BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS app_account_token uuid,
  ADD COLUMN IF NOT EXISTS play_obfuscated_account_id text;

CREATE INDEX IF NOT EXISTS idx_profiles_app_account_token ON public.profiles(app_account_token);
CREATE INDEX IF NOT EXISTS idx_profiles_play_obf_id ON public.profiles(play_obfuscated_account_id);

COMMIT;
