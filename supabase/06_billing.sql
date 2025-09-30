-- 06_billing.sql
-- Billing-related columns on public.profiles to track Stripe subscriptions

-- Add columns if they don't already exist
alter table if exists public.profiles
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_subscription_id text,
  add column if not exists stripe_price_id text,
  add column if not exists subscription_status text,
  add column if not exists current_period_end timestamptz;

-- Optional helpful index if you expect to look up by customer id
create index if not exists idx_profiles_stripe_customer on public.profiles (stripe_customer_id);
