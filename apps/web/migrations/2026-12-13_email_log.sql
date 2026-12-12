-- HeyVera v3.7: trial emails (day 2 tips, day 6 "trial ends tomorrow", day 8 "trial ended").
-- Run once in the Neon SQL Editor (project "vera", branch production, database neondb)
-- BEFORE the v3.7 code goes live. Safe to run more than once.

-- Which email each user has already received, so no one gets the same email twice.
CREATE TABLE IF NOT EXISTS email_log (
  "userId" TEXT NOT NULL,
  kind TEXT NOT NULL,              -- 'trial_tips' | 'trial_ending' | 'trial_ended'
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY ("userId", kind)
);

-- People who clicked "unsubscribe" in one of these emails.
CREATE TABLE IF NOT EXISTS email_prefs (
  "userId" TEXT PRIMARY KEY,
  unsubscribed_at TIMESTAMPTZ
);

-- Check
SELECT table_name FROM information_schema.tables
WHERE table_name IN ('email_log', 'email_prefs') ORDER BY table_name;
