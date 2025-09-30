-- 30_product_skus_seed_stripe.sql
-- Seed Stripe price IDs and map to internal product IDs (pro_monthly/pro_yearly)
-- Idempotent

BEGIN;

INSERT INTO public.product_skus (product_id, store, sku)
VALUES
  ('pro_monthly', 'stripe', 'price_1SCCoND7MP3Gp2rw3dkn4A8g'),
  ('pro_yearly',  'stripe', 'price_1SCreQD7MP3Gp2rwc9mlUnfH')
ON CONFLICT (product_id, store) DO UPDATE SET sku = EXCLUDED.sku;

COMMIT;
