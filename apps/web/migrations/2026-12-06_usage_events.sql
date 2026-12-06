-- Vera v1.3: usage metering for plans (7-day trial, then free minutes per month).
-- Run once in the Neon SQL Editor (project "vera", branch production, database neondb)
-- BEFORE the v1.3 code goes live. Safe to run more than once.

-- One row per generated part of a narration: how many seconds of new audio it made.
-- Listening again costs nothing, so only generation is counted.
CREATE TABLE IF NOT EXISTS usage_events (
  id UUID PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "narrationId" UUID,
  seconds REAL NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS usage_events_user_time ON usage_events ("userId", created_at);

-- Check
SELECT column_name, data_type FROM information_schema.columns
WHERE table_name = 'usage_events' ORDER BY ordinal_position;
