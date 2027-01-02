-- HeyVera: how many installs reach each step of the iPhone app (first open, sample played,
-- sign-in tapped, first document). Totals per day only: no user, device or IP address.
-- Run once BEFORE the code goes live. Safe to run more than once.
CREATE TABLE IF NOT EXISTS app_counts (
  day DATE NOT NULL,
  step TEXT NOT NULL,                -- 'open' | 'sample' | 'signin' | 'document'
  version TEXT NOT NULL,             -- app version, e.g. 1.0.6
  country TEXT NOT NULL,             -- two letters, '' when unknown
  total INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, step, version, country)
);
