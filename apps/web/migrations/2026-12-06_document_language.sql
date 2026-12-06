-- Vera v0.7: documents in other languages.
-- Run once in the Neon SQL Editor (project "vera", branch production, database neondb)
-- BEFORE the v0.7 code goes live. Safe to run more than once.

-- 1) Detected language of each document ('en', 'tr', 'de', 'fr', 'es', 'it').
--    Older documents stay NULL; their language is detected the first time they are narrated.
ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS detected_language TEXT;

-- 2) narrations.language may only allow 'tr'/'en' (older schema). Drop such a check so
--    the new languages can be saved. The app validates the value itself.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'narrations'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%language%'
  LOOP
    EXECUTE format('ALTER TABLE narrations DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

-- Check: should list detected_language.
SELECT column_name, data_type FROM information_schema.columns
WHERE table_name = 'documents' AND column_name = 'detected_language';
