import { Router, type Request } from "express";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { groupShirtAmountTotals, groupShirtExpenseCategories, orderAmounts, paidProductionAmounts, productionAmounts, productionPaymentStatuses, shirtSizes, orderStatuses, stitchingPaymentStatuses, type GroupShirtInput, type GroupShirtAmountSummary, type GroupShirtPayment, type GroupShirtProductionPayment } from "../src/pages/group-shirts/types.js";
import { z } from "zod";
import { db } from "./db.js";
import { requireBranch, requirePermission } from "./auth.js";

const photo = z.string().max(700000).refine(v => !v || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(v), "Invalid photo");
export const groupShirtInput = z.object({
  fabricSupplier: z.string().trim().max(150).default(""),
  fabricMetres: z.number().min(0).max(1000000).default(0),
  fabricPrice: z.number().min(0).max(1000000).default(0),
  transportCost: z.number().min(0).max(100000000).default(0),
  stitchingQuantity: z.number().int().min(0).max(1000000).default(0),
  stitchingPrice: z.number().min(0).max(1000000).default(0),
  vestiPurchaseQuantity: z.number().int().min(0).max(10000).default(0),
  vestiPurchaseRate: z.number().min(0).max(100000).default(0),
  groupName: z.string().trim().min(1).max(150), customerName: z.string().trim().min(1).max(150),
  phone: z.string().trim().regex(/^[+\d ()-]{7,20}$/),
  orderDate: z.iso.date().optional(),
  advanceCash: z.number().min(0).max(100000000).optional(),
  advanceUpi: z.number().min(0).max(100000000).optional(),
  advancePaymentDate: z.iso.date().optional(),
  advancePaymentAt: z.iso.datetime().optional(),
  advanceReference: z.string().trim().max(150).optional(),
  deliveryDate: z.iso.date(), fabric: z.string().trim().max(150), colour: z.string().trim().max(100),
  sleeve: z.enum(["Half sleeve", "Full sleeve", "Mixed sleeve"]), printing: z.string().trim().max(1000), notes: z.string().trim().max(2000),
  shirtRate: z.number().min(0).max(100000), discount: z.number().min(0).max(100000000),
  vestiQuantity: z.number().int().min(0).max(10000), vestiRate: z.number().min(0).max(100000),
  otherAccessoriesQuantity: z.number().int().min(0).max(10000).default(0), otherAccessoriesRate: z.number().min(0).max(100000).default(0),
  photo, advance: z.number().min(0).max(100000000),
  fabricPaymentStatus: z.enum(productionPaymentStatuses).default("PENDING"),
  vestiPaymentStatus: z.enum(productionPaymentStatuses).default("PENDING"),
  stitchingPaymentStatus: z.enum(stitchingPaymentStatuses).default("PENDING"),
  lines: z.array(z.object({ size: z.enum(shirtSizes), quantity: z.number().int().min(0).max(10000), halfSleeveQuantity: z.number().int().min(0).max(10000).optional(), fullSleeveQuantity: z.number().int().min(0).max(10000).optional(), rate: z.literal(0), photo: z.literal("") })).length(shirtSizes.length),
}).refine(v => new Set(v.lines.map(l => l.size)).size === shirtSizes.length, "Sizes must be unique")
  .refine(v => v.lines.every(line => line.halfSleeveQuantity === undefined && line.fullSleeveQuantity === undefined || line.quantity === (line.halfSleeveQuantity || 0) + (line.fullSleeveQuantity || 0)), "Each size total must equal its half and full sleeve quantities")
  .refine(v => v.lines.some(l => l.quantity > 0), "Enter at least one shirt quantity")
  .refine(v => v.discount <= orderAmounts(v).subtotal, "Discount cannot exceed subtotal")
  .refine(v => v.advance <= orderAmounts(v).total, "Advance cannot exceed order total")
  .refine(v => v.advanceCash === undefined && v.advanceUpi === undefined || Math.abs((v.advanceCash || 0) + (v.advanceUpi || 0) - v.advance) < 0.005, "Cash and UPI advances must equal the advance amount.");

export const groupShirtStatusInput = z.object({ status: z.enum(orderStatuses) }).strict();
export const groupShirtCostStatusInput = z.object({
  fabricPaymentStatus: z.enum(productionPaymentStatuses),
  vestiPaymentStatus: z.enum(productionPaymentStatuses),
  stitchingPaymentStatus: z.enum(stitchingPaymentStatuses),
}).strict();
const groupShirtOpeningInput = z.object({ openingAmount: z.number().min(0).max(100000000) }).strict();
const groupShirtPaymentItemInput = z.object({ amount: z.number().positive().max(100000000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001), method: z.enum(["CASH", "UPI"]), payerName: z.string().trim().min(1).max(150), date: z.iso.date(), paymentAt: z.iso.datetime().optional(), reference: z.string().trim().max(150).optional(), idempotencyKey: z.string().trim().min(8).max(120).optional() }).strict();
const customerPaymentInput = groupShirtPaymentItemInput.extend({ paymentAt: z.iso.datetime().optional(), reference: z.string().trim().max(150).optional(), idempotencyKey: z.string().trim().min(8).max(120) });
const additionalAdvanceInput = z.object({ amount: z.number().positive().max(100000000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001), method: z.enum(["CASH", "UPI"]), date: z.iso.date(), paymentAt: z.iso.datetime().optional(), reference: z.string().trim().max(150).optional(), idempotencyKey: z.string().trim().min(8).max(120) }).strict();
const groupShirtDeliverInput = z.object({ payments: z.array(customerPaymentInput).max(2) }).strict().refine(value => new Set(value.payments.map(payment => payment.method)).size === value.payments.length, "Enter one Cash amount and one UPI amount.");
const groupShirtAccountEntryInput = z.object({ type: z.enum(["PROFIT", "PURCHASED"]), amount: z.number().positive().max(100000000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001), recipient: z.string().trim().min(1).max(150), date: z.iso.date(), note: z.string().trim().max(500).default("") }).strict();
const groupShirtCostInput = z.object({ type: z.enum(["FABRIC", "VESTI", "STITCHING", "OTHER"]), supplier: z.string().trim().max(150).default(""), description: z.string().trim().max(500).default(""), quantity: z.number().min(0).max(1000000).default(0), unit: z.string().trim().max(40).default(""), amount: z.number().positive().max(100000000), purchaseAt: z.iso.datetime(), invoiceReference: z.string().trim().max(150).default(""), notes: z.string().trim().max(1000).default("") }).strict();
const groupShirtCostEditInput = groupShirtCostInput.partial().extend({ reason: z.string().trim().min(3).max(500), void: z.boolean().optional() }).strict();
const groupShirtProductionPaymentInput = z.object({ amount: z.number().positive().max(100000000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001), method: z.enum(["CASH", "UPI"]), paidAt: z.iso.datetime(), reference: z.string().trim().max(150).optional(), idempotencyKey: z.string().trim().min(8).max(120) }).strict();
const groupShirtCostCreateInput = groupShirtCostInput.extend({ initialPayment: groupShirtProductionPaymentInput.optional() });
const groupShirtEditInput = z.object({ reason: z.string().trim().min(3).max(500), amount: z.number().positive().max(100000000).optional(), method: z.enum(["CASH", "UPI"]).optional(), date: z.iso.date().optional(), paymentAt: z.iso.datetime().optional(), reference: z.string().trim().max(150).optional(), void: z.boolean().optional() }).strict();
export const groupShirtCashInput = z.object({
  type: z.enum(["INWARD", "EXPENSE"]),
  category: z.enum(groupShirtExpenseCategories).default("Other"),
  amount: z.number().positive().max(100000000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001, "Use at most two decimal places."),
  date: z.iso.date(),
  description: z.string().trim().min(1).max(500),
}).strict();
export const groupShirtsRouter = Router();

const istDate = (value = new Date()) => value.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const instantForDate = (date: string) => new Date(`${date}T12:00:00+05:30`);
const orderInclude = { payments: true, productionCosts: { include: { payments: true } }, productionPayments: true, statusHistory: { orderBy: { changedAt: "asc" as const } }, auditRecords: { orderBy: { occurredAt: "desc" as const } } };
function actor(req: Request) {
  return { actorId: req.session!.userId, actorName: req.session!.userId };
}
async function writeAudit(tx: Prisma.TransactionClient, req: Request, input: { organizationId: string; branchId: string; orderId?: string; entityType: string; entityId: string; action: string; before?: unknown; after?: unknown; reason?: string }) {
  await tx.groupShirtAuditRecord.create({ data: { ...input, before: input.before as never, after: input.after as never, reason: input.reason || "", ...actor(req) } });
}
async function allocateOrderNumber(tx: Prisma.TransactionClient, organizationId: string, branchId: string, date: Date) {
  const year = Number(date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 4));
  const rows = await tx.$queryRaw<{ lastNumber: number }[]>`
    INSERT INTO "GroupShirtOrderSequence" ("id", "organizationId", "branchId", "year", "lastNumber")
    VALUES (${randomUUID()}, ${organizationId}, ${branchId}, ${year}, 1)
    ON CONFLICT ("organizationId", "branchId", "year")
    DO UPDATE SET "lastNumber" = "GroupShirtOrderSequence"."lastNumber" + 1
    RETURNING "lastNumber"`;
  return `GS-${year}-${String(rows[0].lastNumber).padStart(3, "0")}`;
}
async function addLegacyCostRows(tx: Prisma.TransactionClient, order: { id: string; organizationId: string; branchId: string; orderDate: Date; fabricSupplier: string; fabricMetres: number; fabricPrice: number; transportCost: number; vestiPurchaseQuantity: number; vestiPurchaseRate: number; stitchingQuantity: number; stitchingPrice: number; fabricPaymentStatus: string; vestiPaymentStatus: string; stitchingPaymentStatus: string }) {
  const rows = [
    { type: "FABRIC", legacyKey: "LEGACY_FABRIC", supplier: order.fabricSupplier, description: "Fabric purchase", quantity: order.fabricMetres, unit: "metres", amount: Math.round((order.fabricMetres * order.fabricPrice * 1.05 + order.transportCost) * 100) / 100, paid: order.fabricPaymentStatus === "PAID" },
    { type: "VESTI", legacyKey: "LEGACY_VESTI", supplier: "", description: "Vesti purchase", quantity: order.vestiPurchaseQuantity, unit: "pieces", amount: Math.round(order.vestiPurchaseQuantity * order.vestiPurchaseRate * 100) / 100, paid: order.vestiPaymentStatus === "PAID" },
    { type: "STITCHING", legacyKey: "LEGACY_STITCHING", supplier: "", description: "Stitching cost", quantity: order.stitchingQuantity, unit: "pieces", amount: Math.round(order.stitchingQuantity * order.stitchingPrice * 100) / 100, paid: order.stitchingPaymentStatus === "PAID" },
  ] as const;
  for (const row of rows) {
    if (row.amount <= 0) continue;
    const cost = await tx.groupShirtProductionCost.create({ data: { organizationId: order.organizationId, branchId: order.branchId, orderId: order.id, type: row.type, supplier: row.supplier, description: row.description, quantity: row.quantity, unit: row.unit, amount: row.amount, purchaseAt: order.orderDate, invoiceReference: "", notes: "Captured from the order production fields", legacyKey: row.legacyKey } });
  }
}
async function amountSummary(organizationId: string, branchId: string): Promise<GroupShirtAmountSummary> {
  const [opening, orders, entries, customerPayments, productionPayments] = await Promise.all([
    db.groupShirtAmountOpening.findUnique({ where: { organizationId_branchId: { organizationId, branchId } } }),
    db.groupShirtOrder.findMany({ where: { organizationId, branchId }, include: { productionCosts: { where: { voidedAt: null } }, productionPayments: { where: { voidedAt: null } } }, orderBy: { orderDate: "desc" } }),
    db.groupShirtCashEntry.findMany({ where: { organizationId, branchId }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
    db.groupShirtPayment.findMany({ where: { organizationId, branchId, voidedAt: null }, include: { order: { select: { id: true, orderNumber: true, groupName: true, customerName: true, status: true } } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
    db.groupShirtProductionPayment.findMany({ where: { organizationId, branchId, voidedAt: null }, include: { order: { select: { id: true, orderNumber: true, customerName: true, status: true } }, cost: { select: { type: true, description: true, supplier: true } } }, orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }] }),
  ]);
  const manualEntries = entries.map(entry => ({ ...entry, category: (entry.category === "Bonacraft" ? "Bondcraft" : entry.category === "EM" ? "EMI" : entry.category) as (typeof groupShirtExpenseCategories)[number], type: entry.type as "INWARD" | "EXPENSE", createdAt: entry.createdAt.toISOString(), source: "MANUAL" as const }));
  const cashEntries = manualEntries.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const totals = groupShirtAmountTotals(orders as unknown as GroupShirtInput[], opening?.openingAmount ?? 0, manualEntries, customerPayments as unknown as GroupShirtPayment[], productionPayments as unknown as GroupShirtProductionPayment[]);
  return {
    ...totals,
    cashEntries,
    transactions: orders.map(order => {
      const input = order as unknown as GroupShirtInput;
      const costs = paidProductionAmounts(input, order.productionPayments as unknown as GroupShirtProductionPayment[]);
      const production = productionAmounts(input);
      return {
        id: order.id, orderNumber: order.orderNumber, createdAt: order.createdAt.toISOString(), groupName: order.groupName, customerName: order.customerName, status: order.status,
        fabricPurchase: production.fabricPurchase, vestiPurchase: production.vestiPurchase, stitching: production.stitching, otherProduction: production.otherProduction,
        productionCost: production.production, orderSubtotal: orderAmounts(input).subtotal, discount: order.discount, netSales: orderAmounts(input).total, shirtProfit: production.profit,
        profitStatus: order.status === "DELIVERED" ? "FINAL" : "ESTIMATED",
      };
    }),
  };
}

groupShirtsRouter.get("/amount-transactions", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  res.json(await amountSummary(req.session!.organizationId, branchId));
});

groupShirtsRouter.put("/amount-transactions/opening", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtOpeningInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Opening amount must be between 0 and 10 crore." });
  await db.groupShirtAmountOpening.upsert({
    where: { organizationId_branchId: { organizationId: req.session!.organizationId, branchId } },
    create: { organizationId: req.session!.organizationId, branchId, openingAmount: parsed.data.openingAmount },
    update: { openingAmount: parsed.data.openingAmount },
  });
  res.json(await amountSummary(req.session!.organizationId, branchId));
});

groupShirtsRouter.post("/amount-transactions/entries", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtCashInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  await db.groupShirtCashEntry.create({ data: { ...parsed.data, organizationId: req.session!.organizationId, branchId } });
  res.status(201).json(await amountSummary(req.session!.organizationId, branchId));
});

groupShirtsRouter.put("/amount-transactions/entries/:id", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtCashInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const result = await db.groupShirtCashEntry.updateMany({
    where: { id: String(req.params.id), organizationId: req.session!.organizationId, branchId },
    data: parsed.data,
  });
  if (!result.count) return res.status(404).json({ error: "Transaction not found" });
  res.json(await amountSummary(req.session!.organizationId, branchId));
});

groupShirtsRouter.delete("/amount-transactions/entries/:id", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const result = await db.groupShirtCashEntry.deleteMany({
    where: { id: String(req.params.id), organizationId: req.session!.organizationId, branchId },
  });
  if (!result.count) return res.status(404).json({ error: "Transaction not found" });
  res.json(await amountSummary(req.session!.organizationId, branchId));
});

groupShirtsRouter.get("/payments", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const orgId = req.session!.organizationId;
  const [payments, deliveredOrders] = await Promise.all([
    db.groupShirtPayment.findMany({ where: { organizationId: orgId, branchId }, include: { order: { select: { id: true, orderNumber: true, groupName: true, customerName: true, phone: true, status: true, discount: true, advance: true, createdAt: true, deliveryDate: true, shirtRate: true, vestiQuantity: true, vestiRate: true, lines: true } } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
    db.groupShirtOrder.findMany({ where: { organizationId: orgId, branchId, advance: { gt: 0 }, archivedAt: null }, select: { id: true, orderNumber: true, groupName: true, customerName: true, phone: true, status: true, advance: true, createdAt: true, deliveryDate: true, shirtRate: true, vestiQuantity: true, vestiRate: true, discount: true, lines: true } }),
  ]);
  const paymentOrderIds = new Set(payments.filter(payment => payment.kind === "ADVANCE" && !payment.voidedAt).map(payment => payment.orderId));
  const legacyAdvanceRows = deliveredOrders.filter(order => order.advance > 0 && !paymentOrderIds.has(order.id)).map(order => ({ id: `legacy-advance-${order.id}`, orderId: order.id, organizationId: orgId, branchId, amount: order.advance, method: "UNKNOWN", kind: "ADVANCE", payerName: order.customerName, date: order.createdAt.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), paymentAt: order.createdAt, reference: "Legacy advance; original method was not recorded", createdAt: order.createdAt, order }));
  res.json([...payments, ...legacyAdvanceRows].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.getTime() - a.createdAt.getTime()));
});

groupShirtsRouter.patch("/payments/:paymentId", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtEditInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const organizationId = req.session!.organizationId;
  const payment = await db.groupShirtPayment.findFirst({ where: { id: String(req.params.paymentId), organizationId, branchId }, include: { order: true } });
  if (!payment) return res.status(404).json({ error: "Payment not found" });
  if (payment.id.startsWith("legacy-advance-")) return res.status(409).json({ error: "This legacy advance needs to be recorded as a new payment before it can be edited." });
  const nextAmount = parsed.data.void ? 0 : parsed.data.amount ?? payment.amount;
  const active = await db.groupShirtPayment.findMany({ where: { orderId: payment.orderId, organizationId, branchId, voidedAt: null } });
  const total = active.reduce((sum, row) => sum + (row.id === payment.id ? nextAmount : row.amount), 0);
  if (!parsed.data.void && total > orderAmounts(payment.order as unknown as GroupShirtInput).total + 0.005) return res.status(400).json({ error: "Customer payments cannot exceed the net order value." });
  const updated = await db.$transaction(async tx => {
    const row = await tx.groupShirtPayment.update({ where: { id: payment.id }, data: parsed.data.void ? { voidedAt: new Date(), voidReason: parsed.data.reason } : {
      amount: nextAmount, method: parsed.data.method ?? payment.method, date: parsed.data.date ?? payment.date,
      paymentAt: parsed.data.paymentAt ? new Date(parsed.data.paymentAt) : parsed.data.date ? instantForDate(parsed.data.date) : payment.paymentAt,
      reference: parsed.data.reference ?? payment.reference,
    } });
    await writeAudit(tx, req, { organizationId, branchId, orderId: payment.orderId, entityType: "CUSTOMER_PAYMENT", entityId: payment.id, action: parsed.data.void ? "VOIDED" : "EDITED", before: payment, after: row, reason: parsed.data.reason });
    if (payment.kind === "ADVANCE") {
      const advances = await tx.groupShirtPayment.findMany({ where: { orderId: payment.orderId, organizationId, branchId, kind: "ADVANCE", voidedAt: null } });
      await tx.groupShirtOrder.update({ where: { id: payment.orderId }, data: { advance: advances.reduce((sum, item) => sum + item.amount, 0) } });
    }
    return row;
  });
  res.json(updated);
});

groupShirtsRouter.post("/:id/advances", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = additionalAdvanceInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message || "Enter a valid additional advance." });
  const where = { id: String(req.params.id), organizationId: req.session!.organizationId, branchId, archivedAt: null };
  const order = await db.groupShirtOrder.findFirst({ where, include: { payments: true } });
  if (!order) return res.status(404).json({ error: "Order not found" });
  const duplicate = await db.groupShirtPayment.findFirst({ where: { organizationId: where.organizationId, branchId, idempotencyKey: parsed.data.idempotencyKey } });
  if (duplicate) return res.json(await db.groupShirtOrder.findFirst({ where, include: orderInclude }));
  const existingAdvances = order.payments.filter(payment => payment.kind === "ADVANCE" && !payment.voidedAt).reduce((sum, payment) => sum + payment.amount, 0);
  const baseAdvance = order.payments.some(payment => payment.kind === "ADVANCE" && !payment.voidedAt) ? existingAdvances : order.advance;
  if (baseAdvance + parsed.data.amount > orderAmounts(order as unknown as GroupShirtInput).total + 0.005) return res.status(400).json({ error: "Total advances cannot exceed the net order value." });
  await db.$transaction(async tx => {
    if (!order.payments.some(payment => payment.kind === "ADVANCE" && !payment.voidedAt) && order.advance > 0.005) {
      const legacy = await tx.groupShirtPayment.create({ data: { organizationId: where.organizationId, branchId, orderId: order.id, amount: order.advance, method: "UNKNOWN", kind: "ADVANCE", payerName: order.customerName, date: istDate(), reference: "Existing advance before additional payment tracking", idempotencyKey: `legacy-advance:${order.id}` } });
      await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: order.id, entityType: "CUSTOMER_PAYMENT", entityId: legacy.id, action: "LEGACY_ADVANCE_MIGRATED", after: legacy });
    }
    const payment = await tx.groupShirtPayment.create({ data: { organizationId: where.organizationId, branchId, orderId: order.id, amount: parsed.data.amount, method: parsed.data.method, kind: "ADVANCE", payerName: order.customerName, date: parsed.data.date, paymentAt: parsed.data.paymentAt ? new Date(parsed.data.paymentAt) : instantForDate(parsed.data.date), reference: parsed.data.reference, idempotencyKey: parsed.data.idempotencyKey } });
    const updatedOrder = await tx.groupShirtOrder.update({ where: { id: order.id }, data: { advance: baseAdvance + parsed.data.amount } });
    await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: order.id, entityType: "CUSTOMER_PAYMENT", entityId: payment.id, action: "ADDITIONAL_ADVANCE_RECORDED", after: payment });
    await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: order.id, entityType: "ORDER", entityId: order.id, action: "ADVANCE_TOTAL_UPDATED", before: { advance: order.advance }, after: { advance: updatedOrder.advance } });
  });
  res.json(await db.groupShirtOrder.findFirst({ where, include: orderInclude }));
});

groupShirtsRouter.patch("/:id/collections", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtDeliverInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message || "Enter valid Cash or UPI payments." });
  const where = { id: String(req.params.id), organizationId: req.session!.organizationId, branchId, archivedAt: null };
  const order = await db.groupShirtOrder.findFirst({ where });
  if (!order) return res.status(404).json({ error: "Order not found" });
  const payments = parsed.data.payments.map(payment => ({ ...payment, idempotencyKey: payment.idempotencyKey || randomUUID() }));
  try {
    await db.$transaction(async tx => {
      const matchingKeys = payments.length ? await tx.groupShirtPayment.findMany({ where: { organizationId: where.organizationId, branchId, orderId: order.id, idempotencyKey: { in: payments.map(payment => payment.idempotencyKey) } } }) : [];
      if (payments.length > 0 && matchingKeys.length === payments.length && payments.every(requested => {
        const row = matchingKeys.find(candidate => candidate.idempotencyKey === requested.idempotencyKey);
        return row && !row.voidedAt && row.kind === "COLLECTION" && row.amount === requested.amount && row.method === requested.method && row.date === requested.date;
      })) return;
      if (matchingKeys.length) throw new Error("This payment edit request was already used with different values. Reload the order and try again.");
      const [advances, current] = await Promise.all([
        tx.groupShirtPayment.findMany({ where: { organizationId: where.organizationId, branchId, orderId: order.id, kind: "ADVANCE", voidedAt: null } }),
        tx.groupShirtPayment.findMany({ where: { organizationId: where.organizationId, branchId, orderId: order.id, kind: "COLLECTION", voidedAt: null } }),
      ]);
      const total = advances.reduce((sum, row) => sum + row.amount, 0) + payments.reduce((sum, row) => sum + row.amount, 0);
      if (total > orderAmounts(order as unknown as GroupShirtInput).total + 0.005) throw new Error("Advance and collections cannot exceed the net order value.");
      for (const row of current) {
        const voided = await tx.groupShirtPayment.update({ where: { id: row.id }, data: { voidedAt: new Date(), voidReason: "Replaced through customer payment edit" } });
        await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: order.id, entityType: "CUSTOMER_PAYMENT", entityId: row.id, action: "REPLACED", before: row, after: voided, reason: "Replaced through customer payment edit" });
      }
      for (const payment of payments) {
        const row = await tx.groupShirtPayment.create({ data: { organizationId: where.organizationId, branchId, orderId: order.id, amount: payment.amount, method: payment.method, kind: "COLLECTION", payerName: order.customerName, date: payment.date, paymentAt: payment.paymentAt ? new Date(payment.paymentAt) : instantForDate(payment.date), reference: payment.reference, idempotencyKey: payment.idempotencyKey } });
        await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: order.id, entityType: "CUSTOMER_PAYMENT", entityId: row.id, action: "CREATED_BY_EDIT", after: row });
      }
    });
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : "Unable to update customer payment." });
  }
  res.json(await db.groupShirtOrder.findFirst({ where: { id: order.id }, include: orderInclude }));
});

groupShirtsRouter.get("/account-entries", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  res.json(await db.groupShirtAccountEntry.findMany({ where: { organizationId: req.session!.organizationId, branchId, source: "MANUAL" }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }));
});

groupShirtsRouter.post("/account-entries", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtAccountEntryInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message || "Enter valid account transaction details." });
  const entry = await db.groupShirtAccountEntry.create({ data: { ...parsed.data, source: "MANUAL", direction: "CREDIT", organizationId: req.session!.organizationId, branchId } });
  res.status(201).json(entry);
});

groupShirtsRouter.post("/:id/deliver", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtDeliverInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message || "Enter valid Cash or UPI payments." });
  const where = { id: String(req.params.id), organizationId: req.session!.organizationId, branchId };
  const order = await db.groupShirtOrder.findFirst({ where: { ...where, archivedAt: null }, include: { payments: true } });
  if (!order) return res.status(404).json({ error: "Order not found" });
  const nextPayments = parsed.data.payments;
  try {
    await db.$transaction(async tx => {
      const keyedPayments = nextPayments.map(payment => ({ ...payment, idempotencyKey: payment.idempotencyKey || randomUUID() }));
      const duplicateKeys = keyedPayments.length ? await tx.groupShirtPayment.findMany({ where: { organizationId: where.organizationId, branchId, idempotencyKey: { in: keyedPayments.map(payment => payment.idempotencyKey) } } }) : [];
      const alreadyRecorded = new Set(duplicateKeys.map(payment => payment.idempotencyKey));
      const activePayments = await tx.groupShirtPayment.findMany({ where: { orderId: order.id, organizationId: where.organizationId, branchId, voidedAt: null } });
      const newPayments = keyedPayments.filter(payment => !alreadyRecorded.has(payment.idempotencyKey));
      const collected = activePayments.reduce((sum, payment) => sum + payment.amount, 0) + newPayments.reduce((sum, payment) => sum + payment.amount, 0);
      if (collected > orderAmounts(order as unknown as GroupShirtInput).total + 0.005) throw new Error("Payments cannot exceed the net order value.");
      for (const payment of newPayments) await tx.groupShirtPayment.create({ data: {
        amount: payment.amount, method: payment.method, kind: "COLLECTION", payerName: order.customerName, date: payment.date,
        paymentAt: payment.paymentAt ? new Date(payment.paymentAt) : instantForDate(payment.date), reference: payment.reference,
        idempotencyKey: payment.idempotencyKey, orderId: order.id, organizationId: where.organizationId, branchId,
      } });
      if (order.status !== "DELIVERED") {
        await tx.groupShirtOrder.update({ where, data: { status: "DELIVERED", deliveredAt: new Date() } });
        await tx.groupShirtOrderStatusHistory.create({ data: { organizationId: where.organizationId, branchId, orderId: order.id, fromStatus: order.status, toStatus: "DELIVERED", actorId: req.session!.userId, actorName: req.session!.userId } });
        await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: order.id, entityType: "ORDER", entityId: order.id, action: "DELIVERED", before: { status: order.status }, after: { status: "DELIVERED" } });
      }
    });
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : "Unable to deliver order." });
  }
  res.json(await db.groupShirtOrder.findFirst({ where, include: orderInclude }));
});

groupShirtsRouter.post("/:id/costs", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtCostCreateInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  if (parsed.data.initialPayment && parsed.data.initialPayment.amount > parsed.data.amount + 0.005) return res.status(400).json({ error: "Paid amount cannot exceed this production cost." });
  const where = { id: String(req.params.id), organizationId: req.session!.organizationId, branchId, archivedAt: null };
  const order = await db.groupShirtOrder.findFirst({ where });
  if (!order) return res.status(404).json({ error: "Order not found" });
  const { initialPayment, ...costInput } = parsed.data;
  const result = await db.$transaction(async tx => {
    const cost = await tx.groupShirtProductionCost.create({ data: { ...costInput, purchaseAt: new Date(costInput.purchaseAt), orderId: order.id, organizationId: where.organizationId, branchId } });
    await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: order.id, entityType: "PRODUCTION_COST", entityId: cost.id, action: "CREATED", after: cost });
    if (initialPayment) {
      const payment = await tx.groupShirtProductionPayment.create({ data: { ...initialPayment, paidAt: new Date(initialPayment.paidAt), costId: cost.id, orderId: order.id, organizationId: where.organizationId, branchId } });
      await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: order.id, entityType: "PRODUCTION_PAYMENT", entityId: payment.id, action: "CREATED", after: payment });
    }
    return cost;
  });
  res.status(201).json(result);
});

groupShirtsRouter.patch("/:id/costs/:costId", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtCostEditInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const where = { id: String(req.params.costId), orderId: String(req.params.id), organizationId: req.session!.organizationId, branchId, voidedAt: null };
  const existing = await db.groupShirtProductionCost.findFirst({ where, include: { payments: { where: { voidedAt: null } } } });
  if (!existing) return res.status(404).json({ error: "Production cost not found" });
  const { reason, void: voidCost, purchaseAt, ...patch } = parsed.data;
  const nextAmount = patch.amount ?? existing.amount;
  const paid = existing.payments.reduce((sum, payment) => sum + payment.amount, 0);
  if (!voidCost && paid > nextAmount + 0.005) return res.status(400).json({ error: "Cost amount cannot be less than the payments already recorded." });
  const updated = await db.$transaction(async tx => {
    const row = await tx.groupShirtProductionCost.update({ where: { id: existing.id }, data: voidCost ? { voidedAt: new Date(), voidReason: reason } : { ...patch, ...(purchaseAt ? { purchaseAt: new Date(purchaseAt) } : {}) } });
    await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: where.orderId, entityType: "PRODUCTION_COST", entityId: existing.id, action: voidCost ? "VOIDED" : "EDITED", before: existing, after: row, reason });
    if (voidCost) for (const payment of existing.payments) {
      const voidedPayment = await tx.groupShirtProductionPayment.update({ where: { id: payment.id }, data: { voidedAt: new Date(), voidReason: `Production cost voided: ${reason}` } });
      await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: where.orderId, entityType: "PRODUCTION_PAYMENT", entityId: payment.id, action: "VOIDED_WITH_COST", before: payment, after: voidedPayment, reason });
    }
    return row;
  });
  res.json(updated);
});

groupShirtsRouter.post("/:id/costs/:costId/payments", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtProductionPaymentInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const where = { id: String(req.params.costId), orderId: String(req.params.id), organizationId: req.session!.organizationId, branchId, voidedAt: null };
  const cost = await db.groupShirtProductionCost.findFirst({ where, include: { payments: { where: { voidedAt: null } } } });
  if (!cost) return res.status(404).json({ error: "Production cost not found" });
  const duplicate = await db.groupShirtProductionPayment.findFirst({ where: { organizationId: where.organizationId, branchId, idempotencyKey: parsed.data.idempotencyKey } });
  if (duplicate) return res.json(duplicate);
  if (cost.payments.reduce((sum, payment) => sum + payment.amount, 0) + parsed.data.amount > cost.amount + 0.005) return res.status(400).json({ error: "Total payments cannot exceed the production cost." });
  const result = await db.$transaction(async tx => {
    const row = await tx.groupShirtProductionPayment.create({ data: { ...parsed.data, paidAt: new Date(parsed.data.paidAt), costId: cost.id, orderId: cost.orderId, organizationId: where.organizationId, branchId } });
    await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: cost.orderId, entityType: "PRODUCTION_PAYMENT", entityId: row.id, action: "CREATED", after: row });
    return row;
  });
  res.status(201).json(result);
});

groupShirtsRouter.patch("/:id/production-payments/:paymentId", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtEditInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const payment = await db.groupShirtProductionPayment.findFirst({ where: { id: String(req.params.paymentId), orderId: String(req.params.id), organizationId: req.session!.organizationId, branchId, voidedAt: null }, include: { cost: true } });
  if (!payment) return res.status(404).json({ error: "Production payment not found" });
  const nextAmount = parsed.data.void ? 0 : parsed.data.amount ?? payment.amount;
  if (!parsed.data.void && payment.costId && payment.cost) {
    const rows = await db.groupShirtProductionPayment.findMany({ where: { costId: payment.costId, voidedAt: null } });
    if (rows.reduce((sum, row) => sum + (row.id === payment.id ? nextAmount : row.amount), 0) > payment.cost.amount + 0.005) return res.status(400).json({ error: "Payments cannot exceed the production cost." });
  }
  const updated = await db.$transaction(async tx => {
    const row = await tx.groupShirtProductionPayment.update({ where: { id: payment.id }, data: parsed.data.void ? { voidedAt: new Date(), voidReason: parsed.data.reason } : { amount: nextAmount, method: parsed.data.method ?? payment.method, paidAt: parsed.data.paymentAt ? new Date(parsed.data.paymentAt) : parsed.data.date ? instantForDate(parsed.data.date) : payment.paidAt, reference: parsed.data.reference ?? payment.reference } });
    await writeAudit(tx, req, { organizationId: payment.organizationId, branchId, orderId: payment.orderId, entityType: "PRODUCTION_PAYMENT", entityId: payment.id, action: parsed.data.void ? "VOIDED" : "EDITED", before: payment, after: row, reason: parsed.data.reason });
    return row;
  });
  res.json(updated);
});
groupShirtsRouter.patch("/:id/cost-status", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtCostStatusInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Choose valid fabric, vesti and stitching payment statuses." });
  const where = { id: String(req.params.id), organizationId: req.session!.organizationId, branchId };
  const existing = await db.groupShirtOrder.findFirst({ where });
  if (!existing) return res.status(404).json({ error: "Order not found" });
  const statusFields = [
    ["FABRIC", "fabricPaymentStatus"],
    ["VESTI", "vestiPaymentStatus"],
    ["STITCHING", "stitchingPaymentStatus"],
  ] as const;
  const now = new Date();
  try {
    await db.$transaction(async tx => {
      for (const [type, field] of statusFields) {
        const nextStatus = parsed.data[field];
        const costs = await tx.groupShirtProductionCost.findMany({
          where: { orderId: existing.id, organizationId: where.organizationId, branchId, type, voidedAt: null },
          include: { payments: { where: { voidedAt: null } } },
        });
        const paid = costs.reduce((sum, cost) => sum + cost.payments.reduce((total, payment) => total + payment.amount, 0), 0);
        if (nextStatus !== "PAID" && paid > 0.005) {
          throw new Error(`${type} already has recorded payments. Keep its status as Paid or correct the payment with an audited adjustment.`);
        }
        if (nextStatus !== "PAID") continue;
        for (const cost of costs) {
          const costPaid = cost.payments.reduce((sum, payment) => sum + payment.amount, 0);
          const remaining = Math.round((cost.amount - costPaid) * 100) / 100;
          if (remaining <= 0.005) continue;
          const payment = await tx.groupShirtProductionPayment.create({ data: {
            organizationId: where.organizationId, branchId, orderId: existing.id, costId: cost.id,
            amount: remaining, method: "UNKNOWN", paidAt: now,
            reference: "Recorded from Paid status; payment method was not specified",
            idempotencyKey: `status-paid:${cost.id}:${randomUUID()}`,
          } });
          await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: existing.id, entityType: "PRODUCTION_PAYMENT", entityId: payment.id, action: "RECORDED_FROM_PAID_STATUS", after: payment });
        }
      }
      const updated = await tx.groupShirtOrder.update({ where, data: parsed.data });
      if (statusFields.some(([, field]) => existing[field] !== parsed.data[field])) {
        await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: existing.id, entityType: "ORDER", entityId: existing.id, action: "PRODUCTION_PAYMENT_STATUS_CHANGED", before: { fabricPaymentStatus: existing.fabricPaymentStatus, vestiPaymentStatus: existing.vestiPaymentStatus, stitchingPaymentStatus: existing.stitchingPaymentStatus }, after: parsed.data });
      }
      return updated;
    });
  } catch (error) {
    return res.status(409).json({ error: error instanceof Error ? error.message : "Unable to update production payment status." });
  }
  res.json(await db.groupShirtOrder.findFirst({ where, include: orderInclude }));
});

groupShirtsRouter.patch("/:id/status", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtStatusInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Choose Processing, Ready for Delivery or Delivered." });
  const where = { id: String(req.params.id), organizationId: req.session!.organizationId, branchId };
  const existing = await db.groupShirtOrder.findFirst({ where: { ...where, archivedAt: null } });
  if (!existing) return res.status(404).json({ error: "Order not found" });
  const status = parsed.data.status;
  if (status === "DELIVERED") return res.status(409).json({ error: "Use the delivery confirmation to record payment and confirm pending balance." });
  if (existing.status === "DELIVERED") return res.status(409).json({ error: "Delivered orders cannot be moved back to an open status. Record a financial correction with its audit reason instead." });
  if (status === existing.status) return res.json(await db.groupShirtOrder.findFirst({ where, include: orderInclude }));
  const updated = await db.$transaction(async tx => {
    const changedAt = new Date();
    const row = await tx.groupShirtOrder.update({ where, data: { status, ...(status === "COMPLETED" ? { readyToDeliverAt: changedAt } : {}) } });
    await tx.groupShirtOrderStatusHistory.create({ data: { organizationId: where.organizationId, branchId, orderId: row.id, fromStatus: existing.status, toStatus: status, changedAt, ...actor(req) } });
    await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: row.id, entityType: "ORDER", entityId: row.id, action: "STATUS_CHANGED", before: { status: existing.status }, after: { status } });
    return row;
  });
  res.json(await db.groupShirtOrder.findFirst({ where: { id: updated.id, archivedAt: null }, include: orderInclude }));
});
const legacyEditInput = z.object({
  ...groupShirtInput.shape,
  shirtRate: z.null(),
  lines: z.array(z.object({ size: z.enum(shirtSizes), quantity: z.number().int().min(0).max(10000), halfSleeveQuantity: z.number().int().min(0).max(10000).optional(), fullSleeveQuantity: z.number().int().min(0).max(10000).optional(), rate: z.number().min(0).max(100000), photo })).length(shirtSizes.length),
}).refine(v => new Set(v.lines.map(l => l.size)).size === shirtSizes.length, "Sizes must be unique")
  .refine(v => v.lines.every(line => line.halfSleeveQuantity === undefined && line.fullSleeveQuantity === undefined || line.quantity === (line.halfSleeveQuantity || 0) + (line.fullSleeveQuantity || 0)), "Each size total must equal its half and full sleeve quantities")
  .refine(v => v.lines.some(l => l.quantity > 0), "Enter at least one shirt quantity")
  .refine(v => v.discount <= orderAmounts(v).subtotal, "Discount cannot exceed subtotal")
  .refine(v => v.advance <= orderAmounts(v).total, "Advance cannot exceed order total");
groupShirtsRouter.put("/:id", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const where = { id: String(req.params.id), organizationId: req.session!.organizationId, branchId };
  const existing = await db.groupShirtOrder.findFirst({ where: { ...where, archivedAt: null } });
  if (!existing) return res.status(404).json({ error: "Order not found" });
  const parsed = (existing.shirtRate === null && req.body.shirtRate === null ? legacyEditInput : groupShirtInput).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const activeAdvances = await db.groupShirtPayment.findMany({ where: { organizationId: where.organizationId, branchId, orderId: existing.id, kind: "ADVANCE", voidedAt: null } });
  const recordedAdvance = activeAdvances.reduce((sum, payment) => sum + payment.amount, 0);
  if (activeAdvances.length && (parsed.data.advanceCash === undefined || parsed.data.advanceUpi === undefined)) return res.status(400).json({ error: "Enter the cash and UPI split to update recorded advances." });
  if (activeAdvances.length && Math.abs((parsed.data.advanceCash || 0) + (parsed.data.advanceUpi || 0) - parsed.data.advance) > 0.005) return res.status(400).json({ error: "Cash and UPI advances must equal the advance amount." });
  const updated = await db.$transaction(async tx => {
    const { advanceCash: _advanceCash, advanceUpi: _advanceUpi, advancePaymentDate: _advancePaymentDate, advancePaymentAt: _advancePaymentAt, advanceReference: _advanceReference, orderDate: _orderDate, ...orderData } = parsed.data;
    const data = { ...orderData, orderDate: parsed.data.orderDate ? instantForDate(parsed.data.orderDate) : existing.orderDate, advance: parsed.data.advance };
    const row = await tx.groupShirtOrder.update({ where, data });
    if (parsed.data.advance > 0.005 && activeAdvances.length === 0) {
      const cash = parsed.data.advanceCash ?? parsed.data.advance;
      const upi = parsed.data.advanceUpi ?? 0;
      for (const [method, amount] of [["CASH", cash], ["UPI", upi]] as const) if (amount > 0.005) await tx.groupShirtPayment.create({ data: { organizationId: where.organizationId, branchId, orderId: row.id, amount, method, kind: "ADVANCE", payerName: row.customerName, date: parsed.data.advancePaymentDate ?? istDate(), paymentAt: parsed.data.advancePaymentAt ? new Date(parsed.data.advancePaymentAt) : new Date(), reference: parsed.data.advanceReference } });
    } else if (activeAdvances.length && (Math.abs(parsed.data.advance - recordedAdvance) > 0.005
      || Math.abs((parsed.data.advanceCash || 0) - activeAdvances.filter(payment => payment.method === "CASH" || payment.method === "UNKNOWN").reduce((sum, payment) => sum + payment.amount, 0)) > 0.005
      || Math.abs((parsed.data.advanceUpi || 0) - activeAdvances.filter(payment => payment.method === "UPI").reduce((sum, payment) => sum + payment.amount, 0)) > 0.005)) {
      const reason = "Advance amount updated from order editor";
      for (const method of ["CASH", "UPI"] as const) {
        const matching = activeAdvances.filter(payment => payment.method === method || (method === "CASH" && payment.method === "UNKNOWN"));
        const targetAmount = method === "CASH" ? (parsed.data.advanceCash || 0) : (parsed.data.advanceUpi || 0);
        const [first, ...rest] = matching;
        if (first && targetAmount > 0.005) {
          const revised = await tx.groupShirtPayment.update({ where: { id: first.id }, data: { amount: targetAmount, method, date: parsed.data.advancePaymentDate ?? first.date, paymentAt: parsed.data.advancePaymentAt ? new Date(parsed.data.advancePaymentAt) : first.paymentAt, reference: parsed.data.advanceReference ?? first.reference } });
          await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: row.id, entityType: "CUSTOMER_PAYMENT", entityId: first.id, action: "EDITED", before: first, after: revised, reason });
        } else if (!first && targetAmount > 0.005) {
          const created = await tx.groupShirtPayment.create({ data: { organizationId: where.organizationId, branchId, orderId: row.id, amount: targetAmount, method, kind: "ADVANCE", payerName: row.customerName, date: parsed.data.advancePaymentDate ?? istDate(), paymentAt: parsed.data.advancePaymentAt ? new Date(parsed.data.advancePaymentAt) : new Date(), reference: parsed.data.advanceReference } });
          await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: row.id, entityType: "CUSTOMER_PAYMENT", entityId: created.id, action: "CREATED_BY_ORDER_EDIT", after: created, reason });
        } else if (first) {
          const voided = await tx.groupShirtPayment.update({ where: { id: first.id }, data: { voidedAt: new Date(), voidReason: reason } });
          await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: row.id, entityType: "CUSTOMER_PAYMENT", entityId: first.id, action: "VOIDED", before: first, after: voided, reason });
        }
        for (const payment of rest) {
          const voided = await tx.groupShirtPayment.update({ where: { id: payment.id }, data: { voidedAt: new Date(), voidReason: reason } });
          await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: row.id, entityType: "CUSTOMER_PAYMENT", entityId: payment.id, action: "VOIDED", before: payment, after: voided, reason });
        }
      }
      await tx.groupShirtOrder.update({ where: { id: row.id }, data: { advance: parsed.data.advance } });
    }
    await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: row.id, entityType: "ORDER", entityId: row.id, action: "EDITED", before: existing, after: row });
    return row;
  });
  res.json(await db.groupShirtOrder.findFirst({ where: { id: updated.id, archivedAt: null }, include: orderInclude }));
});
groupShirtsRouter.get("/", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  res.json(await db.groupShirtOrder.findMany({ where: { organizationId: req.session!.organizationId, branchId, archivedAt: null }, include: orderInclude, orderBy: { orderDate: "desc" } }));
});
groupShirtsRouter.post("/", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const order = await db.$transaction(async tx => {
    const organizationId = req.session!.organizationId;
    const orderDate = parsed.data.orderDate ? instantForDate(parsed.data.orderDate) : new Date();
    const orderNumber = await allocateOrderNumber(tx, organizationId, branchId, orderDate);
    const { advanceCash: _advanceCash, advanceUpi: _advanceUpi, advancePaymentDate: _advancePaymentDate, advancePaymentAt: _advancePaymentAt, advanceReference: _advanceReference, orderDate: _orderDate, ...orderData } = parsed.data;
    const created = await tx.groupShirtOrder.create({ data: { ...orderData, orderDate, orderNumber, status: "PROCESSING", organizationId, branchId } });
    await addLegacyCostRows(tx, created);
    const advanceCash = parsed.data.advanceCash ?? parsed.data.advance;
    const advanceUpi = parsed.data.advanceUpi ?? 0;
    for (const [method, amount] of [["CASH", advanceCash], ["UPI", advanceUpi]] as const) if (amount > 0.005) await tx.groupShirtPayment.create({ data: { organizationId, branchId, orderId: created.id, amount, method, kind: "ADVANCE", payerName: parsed.data.customerName, date: parsed.data.advancePaymentDate ?? istDate(), paymentAt: parsed.data.advancePaymentAt ? new Date(parsed.data.advancePaymentAt) : new Date(), reference: parsed.data.advanceReference } });
    await tx.groupShirtOrderStatusHistory.create({ data: { organizationId, branchId, orderId: created.id, fromStatus: null, toStatus: "PROCESSING", actorId: req.session!.userId, actorName: req.session!.userId } });
    await writeAudit(tx, req, { organizationId, branchId, orderId: created.id, entityType: "ORDER", entityId: created.id, action: "CREATED", after: created });
    return created;
  });
  res.status(201).json(await db.groupShirtOrder.findFirst({ where: { id: order.id }, include: orderInclude }));
});

// Permanently delete an order and its linked financial records only on explicit user request.
groupShirtsRouter.delete("/:id/permanent", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const existing = await db.groupShirtOrder.findFirst({
    where: { id: String(req.params.id), organizationId, branchId, archivedAt: null },
    include: { payments: true, productionCosts: { include: { payments: true } }, productionPayments: true, accountEntries: true, statusHistory: true, auditRecords: true },
  });
  if (!existing) return res.status(404).json({ error: "Order not found" });
  await db.$transaction(async tx => {
    await tx.auditEvent.create({ data: {
      organizationId, actorId: req.session!.userId, action: "group_shirt.order_permanently_deleted",
      entityType: "GroupShirtOrder", entityId: existing.id,
      metadata: { orderNumber: existing.orderNumber, groupName: existing.groupName, customerName: existing.customerName, advance: existing.advance, paymentCount: existing.payments.length, productionCostCount: existing.productionCosts.length, productionPaymentCount: existing.productionPayments.length, accountEntryCount: existing.accountEntries.length },
    } });
    await tx.groupShirtAuditRecord.deleteMany({ where: { organizationId, branchId, orderId: existing.id } });
    await tx.groupShirtOrderStatusHistory.deleteMany({ where: { organizationId, branchId, orderId: existing.id } });
    await tx.groupShirtAccountEntry.deleteMany({ where: { organizationId, branchId, orderId: existing.id } });
    await tx.groupShirtProductionPayment.deleteMany({ where: { organizationId, branchId, orderId: existing.id } });
    await tx.groupShirtProductionCost.deleteMany({ where: { organizationId, branchId, orderId: existing.id } });
    await tx.groupShirtPayment.deleteMany({ where: { organizationId, branchId, orderId: existing.id } });
    await tx.groupShirtOrder.delete({ where: { id: existing.id } });
  });
  res.json({ success: true, deleted: true });
});

// Archive records instead of deleting financial or customer history.
groupShirtsRouter.delete("/:id", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const where = { id: String(req.params.id), organizationId: req.session!.organizationId, branchId, archivedAt: null };
  const existing = await db.groupShirtOrder.findFirst({ where });
  if (!existing) return res.status(404).json({ error: "Order not found" });
  await db.$transaction(async tx => {
    const archivedAt = new Date();
    await tx.groupShirtOrder.update({ where: { id: existing.id }, data: { archivedAt } });
    await writeAudit(tx, req, { organizationId: where.organizationId, branchId, orderId: existing.id, entityType: "ORDER", entityId: existing.id, action: "ARCHIVED", before: existing, after: { archivedAt } });
  });
  res.json({ success: true, archived: true });
});
