-- 28_product_skus_seed_apple.sql
-- Seed Apple App Store SKUs and map to internal product IDs
-- Idempotent

BEGIN;

INSERT INTO public.product_skus (product_id, store, sku)
VALUES
  ('pro_monthly', 'app_store', 'com.everreach.core.monthly'),
  ('pro_yearly',  'app_store', 'com.everreach.core.yearly')
ON CONFLICT (product_id, store) DO UPDATE SET sku = EXCLUDED.sku;

COMMIT;
