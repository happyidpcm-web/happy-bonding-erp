CREATE TABLE "GroupShirtAccountEntry" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "type" TEXT NOT NULL CHECK ("type" IN ('PROFIT', 'PURCHASED')),
  "amount" DOUBLE PRECISION NOT NULL CHECK ("amount" > 0),
  "recipient" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "GroupShirtAccountEntry_organizationId_branchId_type_date_idx" ON "GroupShirtAccountEntry"("organizationId", "branchId", "type", "date");
