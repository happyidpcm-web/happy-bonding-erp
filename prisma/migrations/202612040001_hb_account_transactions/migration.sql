CREATE TABLE "HBAccountOpening" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "openingAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "HBAccountOpening_organizationId_branchId_key" ON "HBAccountOpening"("organizationId", "branchId");
CREATE INDEX "HBAccountOpening_organizationId_branchId_idx" ON "HBAccountOpening"("organizationId", "branchId");

CREATE TABLE "HBAccountEntry" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "type" TEXT NOT NULL CHECK ("type" IN ('INWARD', 'EXPENSE')),
  "amount" DOUBLE PRECISION NOT NULL CHECK ("amount" > 0),
  "date" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "HBAccountEntry_organizationId_branchId_date_idx" ON "HBAccountEntry"("organizationId", "branchId", "date");
