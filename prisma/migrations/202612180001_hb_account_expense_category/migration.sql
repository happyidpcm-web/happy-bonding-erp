ALTER TABLE "HBAccountEntry"
ADD COLUMN "category" TEXT NOT NULL DEFAULT 'Other';

UPDATE "HBAccountEntry" SET "category" = CASE "category" WHEN 'Bonacraft' THEN 'Bondcraft' WHEN 'EM' THEN 'EMI' ELSE "category" END WHERE "category" IN ('Bonacraft', 'EM');