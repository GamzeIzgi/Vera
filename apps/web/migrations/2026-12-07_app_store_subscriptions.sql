-- HeyVera v2.3: subscriptions bought in the iPhone app (Apple in-app purchase via RevenueCat).
-- Run once in the Neon SQL Editor (project "vera", branch production, database neondb)
-- BEFORE the v2.3 code goes live. Safe to run more than once.

-- One row per user with an App Store subscription, kept up to date from RevenueCat
-- (webhook + a check right after each purchase / restore in the app).
CREATE TABLE IF NOT EXISTS app_store_subscriptions (
  "userId" TEXT PRIMARY KEY,
  plan TEXT,                    -- 'plus' | 'pro'
  billing_interval TEXT,        -- 'month' | 'year'
  product_id TEXT,              -- App Store product, e.g. heyvera_plus_monthly
  store TEXT,                   -- 'app_store' (RevenueCat also reports 'play_store' etc.)
  period_start TIMESTAMPTZ,     -- start of the current billing period
  expires_at TIMESTAMPTZ,       -- access ends here unless renewed
  will_renew BOOLEAN DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Check
SELECT column_name, data_type FROM information_schema.columns
WHERE table_name = 'app_store_subscriptions' ORDER BY ordinal_position;
