-- Dados de saúde guardados antes do consentimento (LGPD, art. 11, I) não têm base legal:
-- apaga o perfil do cardio e as sessões de cardio de quem não marcou a caixa, como faz
-- revokeHealthConsent. A conta, os treinos e as sessões de musculação ficam.
-- Os ids vão para deleted_records, para um cardio antigo na fila de uma aba não voltar.
INSERT INTO "deleted_records" ("user_id", "id")
SELECT c."user_id", c."id" FROM "cardio_sessions" c
WHERE NOT EXISTS (
  SELECT 1 FROM "user_settings" s WHERE s."user_id" = c."user_id" AND s."health_consent_at" IS NOT NULL
)
ON CONFLICT DO NOTHING;
--> statement-breakpoint
DELETE FROM "cardio_sessions" c
WHERE NOT EXISTS (
  SELECT 1 FROM "user_settings" s WHERE s."user_id" = c."user_id" AND s."health_consent_at" IS NOT NULL
);
--> statement-breakpoint
UPDATE "user_settings" SET "cardio_profile" = NULL
WHERE "health_consent_at" IS NULL AND "cardio_profile" IS NOT NULL;
