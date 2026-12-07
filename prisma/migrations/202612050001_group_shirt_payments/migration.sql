CREATE TABLE "GroupShirtPayment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "orderId" TEXT NOT NULL REFERENCES "GroupShirtOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "amount" DOUBLE PRECISION NOT NULL CHECK ("amount" > 0),
  "method" TEXT NOT NULL CHECK ("method" IN ('CASH', 'UPI')),
  "payerName" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "GroupShirtPayment_organizationId_branchId_date_idx" ON "GroupShirtPayment"("organizationId", "branchId", "date");
CREATE INDEX "GroupShirtPayment_orderId_createdAt_idx" ON "GroupShirtPayment"("orderId", "createdAt");
