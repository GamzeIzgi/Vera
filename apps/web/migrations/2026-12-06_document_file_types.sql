-- Vera v0.8: new document types (Word, text, Markdown, RTF, web links).
-- Run once in the Neon SQL Editor (project "vera", branch production, database neondb)
-- BEFORE the v0.8 code goes live. Safe to run more than once.
--
-- documents.file_type may only allow 'pdf'/'pptx' (older schema). Drop such a check so
-- 'docx', 'txt', 'md', 'rtf' and 'web' can be saved. The app validates the value itself.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'documents'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%file_type%'
  LOOP
    EXECUTE format('ALTER TABLE documents DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

-- Check: should return no rows.
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
WHERE conrelid = 'documents'::regclass AND contype = 'c'
  AND pg_get_constraintdef(oid) ILIKE '%file_type%';
