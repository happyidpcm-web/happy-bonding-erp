-- Additive Group Shirts lifecycle/accounting schema. Existing order IDs and rows remain intact.
ALTER TABLE "GroupShirtOrder"
  ADD COLUMN "orderNumber" TEXT,
  ADD COLUMN "orderDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "financialRevision" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "archivedAt" TIMESTAMP(3);

UPDATE "GroupShirtOrder" SET "orderDate" = "createdAt";

WITH numbered AS (
  SELECT "id", EXTRACT(YEAR FROM ("createdAt" AT TIME ZONE 'Asia/Kolkata'))::INTEGER AS year,
         ROW_NUMBER() OVER (
           PARTITION BY "organizationId", "branchId", EXTRACT(YEAR FROM ("createdAt" AT TIME ZONE 'Asia/Kolkata'))
           ORDER BY "createdAt", "id"
         ) AS seq
  FROM "GroupShirtOrder"
)
UPDATE "GroupShirtOrder" AS orders
SET "orderNumber" = 'GS-' || numbered.year::TEXT || '-' || LPAD(numbered.seq::TEXT, 3, '0')
FROM numbered
WHERE orders."id" = numbered."id";

ALTER TABLE "GroupShirtOrder" ALTER COLUMN "orderNumber" SET NOT NULL;
CREATE UNIQUE INDEX "GroupShirtOrder_organizationId_branchId_orderNumber_key"
  ON "GroupShirtOrder"("organizationId", "branchId", "orderNumber");
CREATE INDEX "GroupShirtOrder_organizationId_branchId_orderDate_idx"
  ON "GroupShirtOrder"("organizationId", "branchId", "orderDate");

ALTER TABLE "GroupShirtPayment"
  ADD COLUMN "paymentAt" TIMESTAMP(3),
  ADD COLUMN "reference" TEXT,
  ADD COLUMN "voidedAt" TIMESTAMP(3),
  ADD COLUMN "voidReason" TEXT,
  ADD COLUMN "idempotencyKey" TEXT,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
-- The application represents legacy payments with an unknown payment mode.
ALTER TABLE "GroupShirtPayment" DROP CONSTRAINT "GroupShirtPayment_method_check";
ALTER TABLE "GroupShirtPayment"
  ADD CONSTRAINT "GroupShirtPayment_method_check" CHECK ("method" IN ('CASH', 'UPI', 'UNKNOWN'));
ALTER TABLE "GroupShirtPayment" DROP CONSTRAINT "GroupShirtPayment_orderId_fkey";
ALTER TABLE "GroupShirtPayment"
  ADD CONSTRAINT "GroupShirtPayment_orderId_fkey" FOREIGN KEY ("orderId")
  REFERENCES "GroupShirtOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
UPDATE "GroupShirtPayment"
SET "paymentAt" = CASE WHEN "date" ~ '^\d{4}-\d{2}-\d{2}$' THEN ("date"::DATE::TIMESTAMP AT TIME ZONE 'Asia/Kolkata') ELSE "createdAt" END;
ALTER TABLE "GroupShirtPayment" ALTER COLUMN "updatedAt" DROP DEFAULT;
CREATE UNIQUE INDEX "GroupShirtPayment_organizationId_branchId_idempotencyKey_key"
  ON "GroupShirtPayment"("organizationId", "branchId", "idempotencyKey");

ALTER TABLE "GroupShirtAccountEntry"
  ADD COLUMN "orderId" TEXT,
  ADD COLUMN "customerName" TEXT,
  ADD COLUMN "source" TEXT NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "direction" TEXT NOT NULL DEFAULT 'CREDIT',
  ADD COLUMN "idempotencyKey" TEXT;
ALTER TABLE "GroupShirtAccountEntry"
  ADD CONSTRAINT "GroupShirtAccountEntry_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "GroupShirtOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "GroupShirtAccountEntry_organizationId_branchId_idempotencyKey_key"
  ON "GroupShirtAccountEntry"("organizationId", "branchId", "idempotencyKey");

CREATE TABLE "GroupShirtProductionCost" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "orderId" TEXT NOT NULL REFERENCES "GroupShirtOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "type" TEXT NOT NULL CHECK ("type" IN ('FABRIC', 'VESTI', 'STITCHING', 'OTHER')),
  "supplier" TEXT NOT NULL DEFAULT '',
  "description" TEXT NOT NULL DEFAULT '',
  "quantity" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "unit" TEXT NOT NULL DEFAULT '',
  "amount" DOUBLE PRECISION NOT NULL CHECK ("amount" > 0),
  "purchaseAt" TIMESTAMP(3) NOT NULL,
  "invoiceReference" TEXT NOT NULL DEFAULT '',
  "notes" TEXT NOT NULL DEFAULT '',
  "legacyKey" TEXT,
  "voidedAt" TIMESTAMP(3),
  "voidReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GroupShirtProductionCost_orderId_legacyKey_key" UNIQUE ("orderId", "legacyKey")
);
CREATE INDEX "GroupShirtProductionCost_organizationId_branchId_orderId_type_purchaseAt_idx"
  ON "GroupShirtProductionCost"("organizationId", "branchId", "orderId", "type", "purchaseAt");

CREATE TABLE "GroupShirtProductionPayment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "orderId" TEXT NOT NULL REFERENCES "GroupShirtOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "costId" TEXT REFERENCES "GroupShirtProductionCost"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amount" DOUBLE PRECISION NOT NULL CHECK ("amount" > 0),
  "method" TEXT NOT NULL DEFAULT 'UNKNOWN',
  "paidAt" TIMESTAMP(3) NOT NULL,
  "reference" TEXT,
  "idempotencyKey" TEXT,
  "voidedAt" TIMESTAMP(3),
  "voidReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "GroupShirtProductionPayment_organizationId_branchId_idempotencyKey_key"
  ON "GroupShirtProductionPayment"("organizationId", "branchId", "idempotencyKey");
CREATE INDEX "GroupShirtProductionPayment_organizationId_branchId_orderId_paidAt_idx"
  ON "GroupShirtProductionPayment"("organizationId", "branchId", "orderId", "paidAt");
CREATE INDEX "GroupShirtProductionPayment_costId_paidAt_idx"
  ON "GroupShirtProductionPayment"("costId", "paidAt");

CREATE TABLE "GroupShirtOrderStatusHistory" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "orderId" TEXT NOT NULL REFERENCES "GroupShirtOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "fromStatus" TEXT,
  "toStatus" TEXT NOT NULL,
  "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actorId" TEXT,
  "actorName" TEXT NOT NULL DEFAULT ''
);
CREATE INDEX "GroupShirtOrderStatusHistory_organizationId_branchId_orderId_changedAt_idx"
  ON "GroupShirtOrderStatusHistory"("organizationId", "branchId", "orderId", "changedAt");

CREATE TABLE "GroupShirtAuditRecord" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "orderId" TEXT REFERENCES "GroupShirtOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "before" JSONB,
  "after" JSONB,
  "reason" TEXT NOT NULL DEFAULT '',
  "actorId" TEXT,
  "actorName" TEXT NOT NULL DEFAULT '',
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "GroupShirtAuditRecord_organizationId_branchId_orderId_occurredAt_idx"
  ON "GroupShirtAuditRecord"("organizationId", "branchId", "orderId", "occurredAt");
CREATE INDEX "GroupShirtAuditRecord_entityType_entityId_occurredAt_idx"
  ON "GroupShirtAuditRecord"("entityType", "entityId", "occurredAt");

CREATE TABLE "GroupShirtOrderSequence" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "branchId" TEXT NOT NULL REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "year" INTEGER NOT NULL,
  "lastNumber" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "GroupShirtOrderSequence_organizationId_branchId_year_key" UNIQUE ("organizationId", "branchId", "year")
);

WITH numbered AS (
  SELECT "organizationId", "branchId", EXTRACT(YEAR FROM ("createdAt" AT TIME ZONE 'Asia/Kolkata'))::INTEGER AS year,
         MAX(SPLIT_PART("orderNumber", '-', 3)::INTEGER) AS last_number
  FROM "GroupShirtOrder"
  GROUP BY "organizationId", "branchId", EXTRACT(YEAR FROM ("createdAt" AT TIME ZONE 'Asia/Kolkata'))
)
INSERT INTO "GroupShirtOrderSequence" ("id", "organizationId", "branchId", "year", "lastNumber")
SELECT gen_random_uuid()::TEXT, "organizationId", "branchId", year, last_number FROM numbered;

-- Preserve existing scalar advances by adding a payment row only where no advance row exists.
INSERT INTO "GroupShirtPayment"
  ("id", "organizationId", "branchId", "orderId", "amount", "method", "kind", "payerName", "date", "createdAt", "paymentAt", "reference", "updatedAt")
SELECT gen_random_uuid()::TEXT, orders."organizationId", orders."branchId", orders."id", orders."advance", 'UNKNOWN', 'ADVANCE',
       orders."customerName", TO_CHAR(orders."createdAt" AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD'), orders."createdAt", orders."createdAt",
       'Legacy advance; original payment method and time were not recorded', CURRENT_TIMESTAMP
FROM "GroupShirtOrder" orders
WHERE orders."advance" > 0
  AND NOT EXISTS (
    SELECT 1 FROM "GroupShirtPayment" payments
    WHERE payments."orderId" = orders."id" AND payments."kind" = 'ADVANCE' AND payments."voidedAt" IS NULL
  );

-- Copy legacy order-level costs into linked cost records; keep every original scalar field unchanged.
INSERT INTO "GroupShirtProductionCost"
  ("id", "organizationId", "branchId", "orderId", "type", "supplier", "description", "quantity", "unit", "amount", "purchaseAt", "invoiceReference", "notes", "legacyKey", "createdAt", "updatedAt")
SELECT gen_random_uuid()::TEXT, "organizationId", "branchId", "id", 'FABRIC', COALESCE("fabricSupplier", ''), 'Legacy fabric purchase',
       COALESCE("fabricMetres", 0), 'metres', ROUND((COALESCE("fabricMetres", 0) * COALESCE("fabricPrice", 0) * 1.05 + COALESCE("transportCost", 0))::NUMERIC, 2)::DOUBLE PRECISION,
       "createdAt", '', 'Backfilled from preserved order fields', 'LEGACY_FABRIC', "createdAt", CURRENT_TIMESTAMP
FROM "GroupShirtOrder"
WHERE ROUND((COALESCE("fabricMetres", 0) * COALESCE("fabricPrice", 0) * 1.05 + COALESCE("transportCost", 0))::NUMERIC, 2) > 0;
INSERT INTO "GroupShirtProductionCost"
  ("id", "organizationId", "branchId", "orderId", "type", "description", "quantity", "unit", "amount", "purchaseAt", "invoiceReference", "notes", "legacyKey", "createdAt", "updatedAt")
SELECT gen_random_uuid()::TEXT, "organizationId", "branchId", "id", 'VESTI', 'Legacy vesti purchase', COALESCE("vestiPurchaseQuantity", 0), 'pieces',
       ROUND((COALESCE("vestiPurchaseQuantity", 0) * COALESCE("vestiPurchaseRate", 0))::NUMERIC, 2)::DOUBLE PRECISION,
       "createdAt", '', 'Backfilled from preserved order fields', 'LEGACY_VESTI', "createdAt", CURRENT_TIMESTAMP
FROM "GroupShirtOrder"
WHERE ROUND((COALESCE("vestiPurchaseQuantity", 0) * COALESCE("vestiPurchaseRate", 0))::NUMERIC, 2) > 0;
INSERT INTO "GroupShirtProductionCost"
  ("id", "organizationId", "branchId", "orderId", "type", "description", "quantity", "unit", "amount", "purchaseAt", "invoiceReference", "notes", "legacyKey", "createdAt", "updatedAt")
SELECT gen_random_uuid()::TEXT, "organizationId", "branchId", "id", 'STITCHING', 'Legacy stitching cost', COALESCE("stitchingQuantity", 0), 'pieces',
       ROUND((COALESCE("stitchingQuantity", 0) * COALESCE("stitchingPrice", 0))::NUMERIC, 2)::DOUBLE PRECISION,
       "createdAt", '', 'Backfilled from preserved order fields', 'LEGACY_STITCHING', "createdAt", CURRENT_TIMESTAMP
FROM "GroupShirtOrder"
WHERE ROUND((COALESCE("stitchingQuantity", 0) * COALESCE("stitchingPrice", 0))::NUMERIC, 2) > 0;

-- Preserve paid-stage totals as linked historical payments. Their original mode/time is unknown.
INSERT INTO "GroupShirtProductionPayment"
  ("id", "organizationId", "branchId", "orderId", "costId", "amount", "method", "paidAt", "reference", "idempotencyKey", "createdAt", "updatedAt")
SELECT gen_random_uuid()::TEXT, cost."organizationId", cost."branchId", cost."orderId", cost."id", cost."amount", 'UNKNOWN', cost."purchaseAt",
       'Legacy paid status; original payment method and time were not recorded', 'legacy:' || cost."orderId" || ':' || cost."type", cost."createdAt", CURRENT_TIMESTAMP
FROM "GroupShirtProductionCost" cost
JOIN "GroupShirtOrder" orders ON orders."id" = cost."orderId"
WHERE cost."legacyKey" IS NOT NULL
  AND ((cost."type" = 'FABRIC' AND orders."fabricPaymentStatus" = 'PAID')
    OR (cost."type" = 'VESTI' AND orders."vestiPaymentStatus" = 'PAID')
    OR (cost."type" = 'STITCHING' AND orders."stitchingPaymentStatus" = 'PAID'));

-- Seed status history without deleting or rewriting the current status.
INSERT INTO "GroupShirtOrderStatusHistory" ("id", "organizationId", "branchId", "orderId", "fromStatus", "toStatus", "changedAt", "actorName")
SELECT gen_random_uuid()::TEXT, "organizationId", "branchId", "id", NULL, 'PROCESSING', "createdAt", 'Legacy initial state'
FROM "GroupShirtOrder";
INSERT INTO "GroupShirtOrderStatusHistory" ("id", "organizationId", "branchId", "orderId", "fromStatus", "toStatus", "changedAt", "actorName")
SELECT gen_random_uuid()::TEXT, "organizationId", "branchId", "id", NULL, 'COMPLETED', "readyToDeliverAt", 'Legacy status timestamp'
FROM "GroupShirtOrder" WHERE "readyToDeliverAt" IS NOT NULL;
INSERT INTO "GroupShirtOrderStatusHistory" ("id", "organizationId", "branchId", "orderId", "fromStatus", "toStatus", "changedAt", "actorName")
SELECT gen_random_uuid()::TEXT, "organizationId", "branchId", "id", NULL, 'DELIVERED', "deliveredAt", 'Legacy status timestamp'
FROM "GroupShirtOrder" WHERE "deliveredAt" IS NOT NULL;

-- Existing delivered orders receive one linked, idempotent purchased/profit posting.
WITH order_costs AS (
  SELECT orders."id", orders."organizationId", orders."branchId", orders."customerName", COALESCE(orders."deliveredAt", orders."createdAt") AS "deliveredAt",
         COALESCE(SUM(cost."amount"), 0)::DOUBLE PRECISION AS production_cost,
         (CASE WHEN orders."shirtRate" IS NULL THEN
           COALESCE((SELECT SUM((line.value->>'quantity')::DOUBLE PRECISION * (line.value->>'rate')::DOUBLE PRECISION)
                     FROM jsonb_array_elements(orders."lines"::JSONB) AS line(value)), 0)
           ELSE COALESCE((SELECT SUM((line.value->>'quantity')::DOUBLE PRECISION)
                          FROM jsonb_array_elements(orders."lines"::JSONB) AS line(value)), 0) * orders."shirtRate" END
           + orders."vestiQuantity" * orders."vestiRate" - orders."discount")::DOUBLE PRECISION AS net_sales
  FROM "GroupShirtOrder" orders
  LEFT JOIN "GroupShirtProductionCost" cost ON cost."orderId" = orders."id" AND cost."voidedAt" IS NULL
  WHERE orders."status" = 'DELIVERED'
  GROUP BY orders."id"
)
INSERT INTO "GroupShirtAccountEntry"
  ("id", "organizationId", "branchId", "type", "amount", "recipient", "date", "note", "createdAt", "orderId", "customerName", "source", "direction", "idempotencyKey")
SELECT gen_random_uuid()::TEXT, "organizationId", "branchId", 'PURCHASED', production_cost,
       'Group Shirt order accounting', TO_CHAR("deliveredAt" AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD'),
       'Automatic legacy delivered order posting', CURRENT_TIMESTAMP, "id", "customerName", 'ORDER', 'CREDIT', 'migration:delivery:' || "id" || ':PURCHASED'
FROM order_costs WHERE production_cost > 0
UNION ALL
SELECT gen_random_uuid()::TEXT, "organizationId", "branchId", 'PROFIT', ABS(net_sales - production_cost),
       'Group Shirt order accounting', TO_CHAR("deliveredAt" AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD'),
       'Automatic legacy delivered order posting', CURRENT_TIMESTAMP, "id", "customerName", 'ORDER',
       CASE WHEN net_sales >= production_cost THEN 'CREDIT' ELSE 'DEBIT' END, 'migration:delivery:' || "id" || ':PROFIT'
FROM order_costs WHERE ABS(net_sales - production_cost) > 0.004;
