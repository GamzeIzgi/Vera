-- Page view (v3.16): the document pages each part goes through, saved when a Read/Explain
-- listen is created: [[page, start 0-1], ...]. NULL = older listen or Abstract.
-- Run once in the Neon SQL Editor. Safe to run again.
ALTER TABLE narration_segments ADD COLUMN IF NOT EXISTS pages TEXT;
