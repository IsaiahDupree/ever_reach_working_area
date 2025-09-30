-- 29_products_seed.sql
-- Seed logical products referenced by subscriptions/entitlements
-- Idempotent

BEGIN;

INSERT INTO public.products (id, display_name, period, active)
VALUES
  ('pro_monthly','Core Monthly','month', true),
  ('pro_yearly', 'Core Annual', 'year',  true)
ON CONFLICT (id) DO UPDATE
SET display_name = EXCLUDED.display_name,
    period = EXCLUDED.period,
    active = EXCLUDED.active;

COMMIT;
