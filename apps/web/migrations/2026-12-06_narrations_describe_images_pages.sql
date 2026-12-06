-- Vera v0.6 — narrations tablosuna iki sütun.
-- Neon SQL Editor'de (proje "vera", veritabanı "neondb") BİR KEZ çalıştırın,
-- v0.6 kodu canlıya alınmadan ÖNCE. Tekrar çalıştırmak zararsızdır (IF NOT EXISTS).
--
-- describe_images: "Görselleri anlat" seçimi (v0.5). NULL = mod varsayılanı
--                  (Explain açık, Read kapalı; Kısa özet her zaman açık).
--                  v0.5 kodu bu sütunu çalışırken kendisi ekliyordu; artık eklemiyor.
-- pages:           Sayfa seçimi, ör. "1-3, 5" (v0.6). NULL = tüm sayfalar.

ALTER TABLE narrations
  ADD COLUMN IF NOT EXISTS describe_images BOOLEAN,
  ADD COLUMN IF NOT EXISTS pages TEXT;

-- Kontrol: iki satır dönmeli.
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'narrations' AND column_name IN ('describe_images', 'pages');
