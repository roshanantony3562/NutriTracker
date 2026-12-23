-- The water goal gets its own basis so it can follow body details on its own.
ALTER TABLE "NutritionGoal" ADD COLUMN "waterBasis" TEXT NOT NULL DEFAULT 'general_reference';

-- Existing rows: water came from the same source as the other targets, except a reference row whose
-- water was changed in Settings (that editor only touched waterMl), which the person set themselves.
UPDATE "NutritionGoal"
SET "waterBasis" = CASE
  WHEN "basis" = 'general_reference' AND "waterMl" <> 2000 THEN 'user_set'
  WHEN "basis" IN ('general_reference', 'user_set', 'personalised') THEN "basis"
  ELSE 'general_reference'
END;
