-- 26_entitlements.sql
-- DIY subscriptions/entitlements data model (portable across App Store, Google Play, Stripe)
-- Idempotent and safe to run multiple times.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Product catalog (logical plans)
CREATE TABLE IF NOT EXISTS public.products (
  id text PRIMARY KEY,
  display_name text NOT NULL,
  period text NOT NULL CHECK (period IN ('month','year')),
  active boolean NOT NULL DEFAULT true
);

-- Mapping to store product identifiers
CREATE TABLE IF NOT EXISTS public.product_skus (
  product_id text NOT NULL REFERENCES public.products(id),
  store text NOT NULL CHECK (store IN ('app_store','play','stripe')),
  sku text NOT NULL,
  PRIMARY KEY (product_id, store)
);

-- User subscriptions (historical + current)
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  product_id text NOT NULL REFERENCES public.products(id),
  store text NOT NULL CHECK (store IN ('app_store','play','stripe')),
  store_account_id text,
  status text NOT NULL CHECK (status IN (
    'trial','active','grace','paused','past_due','canceled','expired','refunded'
  )),
  started_at timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz NOT NULL,
  cancel_at timestamptz,
  canceled_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON public.subscriptions(user_id);

-- Raw receipts/transactions (append-only audit)
CREATE TABLE IF NOT EXISTS public.store_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  store text NOT NULL CHECK (store IN ('app_store','play','stripe')),
  external_tx_id text NOT NULL,
  payload jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store, external_tx_id)
);

CREATE INDEX IF NOT EXISTS idx_store_receipts_user ON public.store_receipts(user_id);

-- Derived entitlements for fast checks
CREATE TABLE IF NOT EXISTS public.entitlements (
  user_id uuid PRIMARY KEY,
  plan text NOT NULL CHECK (plan IN ('free','pro')),
  valid_until timestamptz,
  source text NOT NULL CHECK (source IN ('app_store','play','stripe','manual')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE IF EXISTS public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.product_skus ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.store_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.entitlements ENABLE ROW LEVEL SECURITY;

ALTER TABLE IF EXISTS public.products FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.product_skus FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.subscriptions FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.store_receipts FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.entitlements FORCE ROW LEVEL SECURITY;

-- Policies
DO $$ BEGIN
  -- products: readable by anyone; writable by service role
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='products_select_all' AND n.nspname='public' AND c.relname='products') THEN
    CREATE POLICY products_select_all ON public.products FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='products_service_all' AND n.nspname='public' AND c.relname='products') THEN
    CREATE POLICY products_service_all ON public.products USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
  END IF;

  -- product_skus: readable by anyone; writable by service role
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='product_skus_select_all' AND n.nspname='public' AND c.relname='product_skus') THEN
    CREATE POLICY product_skus_select_all ON public.product_skus FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='product_skus_service_all' AND n.nspname='public' AND c.relname='product_skus') THEN
    CREATE POLICY product_skus_service_all ON public.product_skus USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
  END IF;

  -- subscriptions: user can read own; writes only by service role
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='subscriptions_select_own' AND n.nspname='public' AND c.relname='subscriptions') THEN
    CREATE POLICY subscriptions_select_own ON public.subscriptions FOR SELECT USING (user_id = auth.uid());
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='subscriptions_service_all' AND n.nspname='public' AND c.relname='subscriptions') THEN
    CREATE POLICY subscriptions_service_all ON public.subscriptions USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
  END IF;

  -- store_receipts: user can read own; writes only by service role
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='store_receipts_select_own' AND n.nspname='public' AND c.relname='store_receipts') THEN
    CREATE POLICY store_receipts_select_own ON public.store_receipts FOR SELECT USING (user_id = auth.uid());
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='store_receipts_service_all' AND n.nspname='public' AND c.relname='store_receipts') THEN
    CREATE POLICY store_receipts_service_all ON public.store_receipts USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
  END IF;

  -- entitlements: user can read own; writes only by service role
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='entitlements_select_own' AND n.nspname='public' AND c.relname='entitlements') THEN
    CREATE POLICY entitlements_select_own ON public.entitlements FOR SELECT USING (user_id = auth.uid());
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE p.polname='entitlements_service_all' AND n.nspname='public' AND c.relname='entitlements') THEN
    CREATE POLICY entitlements_service_all ON public.entitlements USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
  END IF;
END $$;

COMMIT;
