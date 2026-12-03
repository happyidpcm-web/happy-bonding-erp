CREATE TABLE "GroupShirtCashEntry" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "type" TEXT NOT NULL CHECK ("type" IN ('INWARD', 'EXPENSE')),
 "amount" DOUBLE PRECISION NOT NULL CHECK ("amount" > 0),
 "date" TEXT NOT NULL,
 "description" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "GroupShirtCashEntry_organizationId_branchId_date_idx" ON "GroupShirtCashEntry"("organizationId", "branchId", "date");
