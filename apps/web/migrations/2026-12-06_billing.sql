-- Vera v1.4: paid plans with Stripe (Managed Payments).
-- Run once in the Neon SQL Editor (project "vera", branch production, database neondb)
-- BEFORE the v1.4 code goes live. Safe to run more than once.

-- One row per user who started a checkout: their Stripe customer and, once they pay,
-- the subscription (kept up to date by the Stripe webhook).
CREATE TABLE IF NOT EXISTS billing (
  "userId" TEXT PRIMARY KEY,
  stripe_customer_id TEXT NOT NULL,
  stripe_subscription_id TEXT,
  plan TEXT,                 -- 'plus' | 'pro'
  billing_interval TEXT,     -- 'month' | 'year'
  status TEXT,               -- Stripe subscription status (active, past_due, canceled, ...)
  cancel_at_period_end BOOLEAN DEFAULT false,
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS billing_subscription ON billing (stripe_subscription_id);

-- Check
SELECT column_name, data_type FROM information_schema.columns
WHERE table_name = 'billing' ORDER BY ordinal_position;
