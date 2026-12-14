CREATE TABLE "DailyCashDenominationCount" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "date" TEXT NOT NULL CHECK ("date" ~ '^\d{4}-\d{2}-\d{2}$'),
  "note500" INTEGER NOT NULL DEFAULT 0 CHECK ("note500" >= 0),
  "note200" INTEGER NOT NULL DEFAULT 0 CHECK ("note200" >= 0),
  "note100" INTEGER NOT NULL DEFAULT 0 CHECK ("note100" >= 0),
  "note50" INTEGER NOT NULL DEFAULT 0 CHECK ("note50" >= 0),
  "note20" INTEGER NOT NULL DEFAULT 0 CHECK ("note20" >= 0),
  "note10" INTEGER NOT NULL DEFAULT 0 CHECK ("note10" >= 0),
  "note5" INTEGER NOT NULL DEFAULT 0 CHECK ("note5" >= 0),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "DailyCashDenominationCount_organizationId_branchId_date_key"
  ON "DailyCashDenominationCount"("organizationId", "branchId", "date");