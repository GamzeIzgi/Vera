-- HeyVera: the language a person uses, so emails go out in that language.
-- Adds one empty column; existing rows stay as they are. Safe to run more than once.
ALTER TABLE email_prefs ADD COLUMN IF NOT EXISTS lang TEXT;
