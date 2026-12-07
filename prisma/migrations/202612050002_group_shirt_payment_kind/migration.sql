ALTER TABLE "GroupShirtPayment" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'COLLECTION';
ALTER TABLE "GroupShirtPayment" ADD CONSTRAINT "GroupShirtPayment_kind_check" CHECK ("kind" IN ('ADVANCE', 'COLLECTION'));
UPDATE "GroupShirtPayment" payment SET "kind" = 'ADVANCE'
FROM "GroupShirtOrder" order_row
WHERE payment."orderId" = order_row."id"
  AND payment."method" = 'CASH'
  AND payment."amount" = order_row."advance"
  AND payment."payerName" = order_row."customerName"
  AND payment."kind" = 'COLLECTION'
  AND payment."id" = (
    SELECT candidate."id" FROM "GroupShirtPayment" candidate
    WHERE candidate."orderId" = order_row."id"
    ORDER BY candidate."createdAt" ASC LIMIT 1
  );
