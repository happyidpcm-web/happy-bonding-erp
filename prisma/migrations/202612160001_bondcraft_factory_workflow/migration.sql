CREATE TABLE "FabricPurchaseInvoice" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "supplierName" TEXT NOT NULL,
    "supplierGstin" TEXT,
    "supplierStateCode" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "supplierInvoiceNumber" TEXT,
    "invoiceDate" TIMESTAMP(3) NOT NULL,
    "paymentTermsDays" INTEGER NOT NULL DEFAULT 30,
    "dueDate" TIMESTAMP(3),
    "subtotal" DECIMAL(14,2) NOT NULL,
    "cgstTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sgstTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "igstTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "grandTotal" DECIMAL(14,2) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FabricPurchaseInvoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FabricPurchaseLine" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "fabricName" TEXT NOT NULL,
    "hsnCode" TEXT,
    "color" TEXT NOT NULL,
    "rollNumber" TEXT,
    "width" TEXT,
    "gsm" TEXT,
    "meterQty" DECIMAL(14,3) NOT NULL,
    "ratePerMeter" DECIMAL(14,2) NOT NULL,
    "taxRate" DECIMAL(5,2) NOT NULL,
    "taxableAmount" DECIMAL(14,2) NOT NULL,
    "cgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "igst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL,
    CONSTRAINT "FabricPurchaseLine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FabricStockRoll" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "invoiceLineId" TEXT NOT NULL,
    "fabricName" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "rollNumber" TEXT,
    "width" TEXT,
    "gsm" TEXT,
    "receivedMeters" DECIMAL(14,3) NOT NULL,
    "availableMeters" DECIMAL(14,3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FabricStockRoll_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FactoryTrackingRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "batchNumber" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "unit" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "vendor" TEXT,
    "processDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expectedDate" TIMESTAMP(3),
    "notes" TEXT,
    "stockRollId" TEXT,
    "fabricMetersUsed" DECIMAL(14,3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FactoryTrackingRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FabricPurchaseInvoice_organizationId_branchId_invoiceNumber_key"
ON "FabricPurchaseInvoice"("organizationId", "branchId", "invoiceNumber");
CREATE INDEX "FabricPurchaseInvoice_organizationId_branchId_invoiceDate_idx"
ON "FabricPurchaseInvoice"("organizationId", "branchId", "invoiceDate");
CREATE INDEX "FabricPurchaseLine_invoiceId_idx" ON "FabricPurchaseLine"("invoiceId");
CREATE UNIQUE INDEX "FabricStockRoll_invoiceLineId_key" ON "FabricStockRoll"("invoiceLineId");
CREATE INDEX "FabricStockRoll_organizationId_branchId_fabricName_color_idx"
ON "FabricStockRoll"("organizationId", "branchId", "fabricName", "color");
CREATE INDEX "FactoryTrackingRecord_organizationId_branchId_stage_processDate_idx"
ON "FactoryTrackingRecord"("organizationId", "branchId", "stage", "processDate");
CREATE INDEX "FactoryTrackingRecord_organizationId_branchId_batchNumber_idx"
ON "FactoryTrackingRecord"("organizationId", "branchId", "batchNumber");

ALTER TABLE "FabricPurchaseInvoice" ADD CONSTRAINT "FabricPurchaseInvoice_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FabricPurchaseInvoice" ADD CONSTRAINT "FabricPurchaseInvoice_branchId_fkey"
FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FabricPurchaseLine" ADD CONSTRAINT "FabricPurchaseLine_invoiceId_fkey"
FOREIGN KEY ("invoiceId") REFERENCES "FabricPurchaseInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FabricStockRoll" ADD CONSTRAINT "FabricStockRoll_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FabricStockRoll" ADD CONSTRAINT "FabricStockRoll_branchId_fkey"
FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FabricStockRoll" ADD CONSTRAINT "FabricStockRoll_invoiceLineId_fkey"
FOREIGN KEY ("invoiceLineId") REFERENCES "FabricPurchaseLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FactoryTrackingRecord" ADD CONSTRAINT "FactoryTrackingRecord_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FactoryTrackingRecord" ADD CONSTRAINT "FactoryTrackingRecord_branchId_fkey"
FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FactoryTrackingRecord" ADD CONSTRAINT "FactoryTrackingRecord_stockRollId_fkey"
FOREIGN KEY ("stockRollId") REFERENCES "FabricStockRoll"("id") ON DELETE SET NULL ON UPDATE CASCADE;
