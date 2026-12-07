import { Router } from "express";
import { groupShirtAmountTotals, orderAmounts, paidProductionAmounts, productionAmounts, productionPaymentStatuses, shirtSizes, orderStatuses, stitchingPaymentStatuses, type GroupShirtInput, type GroupShirtAmountSummary } from "../src/pages/group-shirts/types.js";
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
  deliveryDate: z.iso.date(), fabric: z.string().trim().max(150), colour: z.string().trim().max(100),
  sleeve: z.enum(["Half sleeve", "Full sleeve", "Mixed sleeve"]), printing: z.string().trim().max(1000), notes: z.string().trim().max(2000),
  shirtRate: z.number().min(0).max(100000), discount: z.number().min(0).max(100000000),
  vestiQuantity: z.number().int().min(0).max(10000), vestiRate: z.number().min(0).max(100000),
  photo, advance: z.number().min(0).max(100000000),
  fabricPaymentStatus: z.enum(productionPaymentStatuses).default("PENDING"),
  vestiPaymentStatus: z.enum(productionPaymentStatuses).default("PENDING"),
  stitchingPaymentStatus: z.enum(stitchingPaymentStatuses).default("PENDING"),
  lines: z.array(z.object({ size: z.enum(shirtSizes), quantity: z.number().int().min(0).max(10000), halfSleeveQuantity: z.number().int().min(0).max(10000).optional(), fullSleeveQuantity: z.number().int().min(0).max(10000).optional(), rate: z.literal(0), photo: z.literal("") })).length(shirtSizes.length),
}).refine(v => new Set(v.lines.map(l => l.size)).size === shirtSizes.length, "Sizes must be unique")
  .refine(v => v.lines.every(line => line.halfSleeveQuantity === undefined && line.fullSleeveQuantity === undefined || line.quantity === (line.halfSleeveQuantity || 0) + (line.fullSleeveQuantity || 0)), "Each size total must equal its half and full sleeve quantities")
  .refine(v => v.lines.some(l => l.quantity > 0), "Enter at least one shirt quantity")
  .refine(v => v.discount <= orderAmounts(v).subtotal, "Discount cannot exceed subtotal")
  .refine(v => v.advance <= orderAmounts(v).total, "Advance cannot exceed order total");

export const groupShirtStatusInput = z.object({ status: z.enum(orderStatuses) }).strict();
export const groupShirtCostStatusInput = z.discriminatedUnion("field", [
  z.object({ field: z.literal("fabricPaymentStatus"), value: z.enum(productionPaymentStatuses) }).strict(),
  z.object({ field: z.literal("vestiPaymentStatus"), value: z.enum(productionPaymentStatuses) }).strict(),
  z.object({ field: z.literal("stitchingPaymentStatus"), value: z.enum(stitchingPaymentStatuses) }).strict(),
]);
const groupShirtOpeningInput = z.object({ openingAmount: z.number().min(0).max(100000000) }).strict();
const groupShirtPaymentItemInput = z.object({ amount: z.number().positive().max(100000000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001), method: z.enum(["CASH", "UPI"]), payerName: z.string().trim().min(1).max(150), date: z.iso.date() }).strict();
const groupShirtDeliverInput = z.object({ payments: z.array(groupShirtPaymentItemInput).max(2) }).strict().refine(value => new Set(value.payments.map(payment => payment.method)).size === value.payments.length, "Enter one Cash amount and one UPI amount.");
const groupShirtAccountEntryInput = z.object({ type: z.enum(["PROFIT", "PURCHASED"]), amount: z.number().positive().max(100000000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001), recipient: z.string().trim().min(1).max(150), date: z.iso.date(), note: z.string().trim().max(500).default("") }).strict();
export const groupShirtCashInput = z.object({
  type: z.enum(["INWARD", "EXPENSE"]),
  amount: z.number().positive().max(100000000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001, "Use at most two decimal places."),
  date: z.iso.date(),
  description: z.string().trim().min(1).max(500),
}).strict();
export const groupShirtsRouter = Router();

async function amountSummary(organizationId: string, branchId: string): Promise<GroupShirtAmountSummary> {
  const [opening, orders, entries] = await Promise.all([
    db.groupShirtAmountOpening.findUnique({ where: { organizationId_branchId: { organizationId, branchId } } }),
    db.groupShirtOrder.findMany({ where: { organizationId, branchId }, orderBy: { createdAt: "desc" } }),
    db.groupShirtCashEntry.findMany({ where: { organizationId, branchId }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
  ]);
  const cashEntries = entries.map(entry => ({ ...entry, type: entry.type as "INWARD" | "EXPENSE", createdAt: entry.createdAt.toISOString() }));
  const totals = groupShirtAmountTotals(orders as unknown as GroupShirtInput[], opening?.openingAmount ?? 0, cashEntries);
  return {
    ...totals,
    cashEntries,
    transactions: orders.map(order => {
      const input = order as unknown as GroupShirtInput;
      const costs = paidProductionAmounts(input);
      return {
        id: order.id, createdAt: order.createdAt.toISOString(), groupName: order.groupName, customerName: order.customerName,
        fabricPurchase: costs.fabricPurchase, vestiPurchase: costs.vestiPurchase, stitching: costs.stitching,
        productionCost: costs.production, orderSubtotal: orderAmounts(input).subtotal, shirtProfit: productionAmounts(input).profit,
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
  const result = await db.groupShirtCashEntry.deleteMany({ where: { id: String(req.params.id), organizationId: req.session!.organizationId, branchId } });
  if (!result.count) return res.status(404).json({ error: "Transaction not found" });
  res.json(await amountSummary(req.session!.organizationId, branchId));
});

groupShirtsRouter.get("/payments", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const orgId = req.session!.organizationId;
  const [payments, deliveredOrders] = await Promise.all([
    db.groupShirtPayment.findMany({ where: { organizationId: orgId, branchId, order: { status: "DELIVERED" } }, include: { order: { select: { id: true, groupName: true, customerName: true, phone: true, status: true } } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
    db.groupShirtOrder.findMany({ where: { organizationId: orgId, branchId, status: "DELIVERED" }, select: { id: true, groupName: true, customerName: true, phone: true, status: true, advance: true, createdAt: true, payments: true } }),
  ]);
  const paymentOrderIds = new Set(payments.filter(payment => payment.kind === "ADVANCE").map(payment => payment.orderId));
  const legacyAdvanceRows = deliveredOrders.filter(order => order.advance > 0 && !paymentOrderIds.has(order.id)).map(order => ({ id: `advance-${order.id}`, orderId: order.id, organizationId: orgId, branchId, amount: order.advance, method: "CASH", kind: "ADVANCE", payerName: order.customerName, date: order.createdAt.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), createdAt: order.createdAt, order: { id: order.id, groupName: order.groupName, customerName: order.customerName, phone: order.phone, status: order.status } }));
  const knownOrderIds = new Set(payments.map(payment => payment.orderId));
  const emptyDeliveredRows = deliveredOrders.filter(order => !knownOrderIds.has(order.id) && order.advance === 0).map(order => ({ id: `delivered-${order.id}`, orderId: order.id, organizationId: orgId, branchId, amount: 0, method: "CASH", kind: "COLLECTION", payerName: order.customerName, date: order.createdAt.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), createdAt: order.createdAt, order: { id: order.id, groupName: order.groupName, customerName: order.customerName, phone: order.phone, status: order.status } }));
  res.json([...payments, ...legacyAdvanceRows, ...emptyDeliveredRows].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.getTime() - a.createdAt.getTime()));
});

groupShirtsRouter.get("/account-entries", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const [entries, deliveredOrders] = await Promise.all([
    db.groupShirtAccountEntry.findMany({ where: { organizationId, branchId }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
    db.groupShirtOrder.findMany({ where: { organizationId, branchId, status: "DELIVERED" }, orderBy: [{ deliveredAt: "desc" }, { createdAt: "desc" }] }),
  ]);
  const orderAccountEntries = deliveredOrders.flatMap(order => {
    const amounts = productionAmounts(order as unknown as GroupShirtInput);
    const date = (order.deliveredAt ?? order.createdAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const shared = { recipient: "Delivered Group Shirt order", date, createdAt: order.deliveredAt ?? order.createdAt, note: `${order.groupName} · ${order.customerName}` };
    return [
      ...(amounts.production > 0 ? [{ id: `order-purchased-${order.id}`, type: "PURCHASED" as const, amount: amounts.production, ...shared }] : []),
      ...(amounts.profit !== 0 ? [{ id: `order-profit-${order.id}`, type: "PROFIT" as const, amount: amounts.profit, ...shared }] : []),
    ];
  });
  res.json([...entries, ...orderAccountEntries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.getTime() - a.createdAt.getTime()));
});

groupShirtsRouter.post("/account-entries", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtAccountEntryInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message || "Enter valid account transaction details." });
  const entry = await db.groupShirtAccountEntry.create({ data: { ...parsed.data, organizationId: req.session!.organizationId, branchId } });
  res.status(201).json(entry);
});

groupShirtsRouter.post("/:id/deliver", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtDeliverInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message || "Enter valid Cash or UPI payments." });
  const where = { id: String(req.params.id), organizationId: req.session!.organizationId, branchId };
  const order = await db.groupShirtOrder.findFirst({ where });
  if (!order) return res.status(404).json({ error: "Order not found" });
  const nextPayments = parsed.data.payments;
  const existingPayments = await db.groupShirtPayment.findMany({ where: { orderId: order.id, organizationId: where.organizationId, branchId, kind: "ADVANCE" } });
  const collected = [...existingPayments, ...nextPayments].reduce((sum, payment) => sum + payment.amount, 0);
  const input = order as unknown as GroupShirtInput;
  if (collected > orderAmounts(input).total + 0.005) return res.status(400).json({ error: "Payments cannot exceed the order total." });
  await db.$transaction(async tx => {
    await tx.groupShirtPayment.deleteMany({ where: { orderId: order.id, organizationId: where.organizationId, branchId, kind: "COLLECTION" } });
    if (nextPayments.length) await tx.groupShirtPayment.createMany({ data: nextPayments.map(payment => ({ ...payment, kind: "COLLECTION", payerName: order.customerName, orderId: order.id, organizationId: where.organizationId, branchId })) });
    await tx.groupShirtOrder.update({ where, data: { status: "DELIVERED", deliveredAt: order.status === "DELIVERED" ? order.deliveredAt : new Date() } });
  });
  res.json(await db.groupShirtOrder.findFirst({ where, include: { payments: true } }));
});

groupShirtsRouter.patch("/:id/cost-status", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtCostStatusInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Choose valid fabric, vesti and stitching payment statuses." });
  const where = { id: String(req.params.id), organizationId: req.session!.organizationId, branchId };
  const existing = await db.groupShirtOrder.findFirst({ where });
  if (!existing) return res.status(404).json({ error: "Order not found" });
  const now = new Date();
  const { field, value } = parsed.data;
  const data = field === "fabricPaymentStatus"
    ? { fabricPaymentStatus: value, fabricPaidAt: value === "PAID" ? existing.fabricPaidAt ?? now : null }
    : field === "vestiPaymentStatus"
      ? { vestiPaymentStatus: value, vestiPurchasedAt: value === "PENDING" ? null : existing.vestiPurchasedAt ?? now }
      : { stitchingPaymentStatus: value, stitchingPaidAt: value === "PAID" ? existing.stitchingPaidAt ?? now : null };
  res.json(await db.groupShirtOrder.update({ where, data }));
});

groupShirtsRouter.patch("/:id/status", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtStatusInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Choose Processing, Ready to Delivered or Delivered." });
  const where = { id: String(req.params.id), organizationId: req.session!.organizationId, branchId };
  const existing = await db.groupShirtOrder.findFirst({ where });
  if (!existing) return res.status(404).json({ error: "Order not found" });
  const status = parsed.data.status;
  // A repeated request must not replace the time of the actual transition.
  await db.groupShirtOrder.updateMany({ where: { ...where, status: { not: status } }, data: {
    status,
    ...(status === "COMPLETED" ? { readyToDeliverAt: new Date() } : {}),
    ...(status === "DELIVERED" ? { deliveredAt: new Date() } : {}),
  } });
  res.json(await db.groupShirtOrder.findFirst({ where }));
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
  const existing = await db.groupShirtOrder.findFirst({ where });
  if (!existing) return res.status(404).json({ error: "Order not found" });
  const parsed = (existing.shirtRate === null && req.body.shirtRate === null ? legacyEditInput : groupShirtInput).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const updated = await db.$transaction(async tx => {
    const row = await tx.groupShirtOrder.update({ where, data: parsed.data });
    const advancePayment = await tx.groupShirtPayment.findFirst({ where: { organizationId: where.organizationId, branchId, orderId: row.id, kind: "ADVANCE" } });
    if (parsed.data.advance > 0) {
      if (advancePayment) await tx.groupShirtPayment.update({ where: { id: advancePayment.id }, data: { amount: parsed.data.advance, payerName: parsed.data.customerName } });
      else await tx.groupShirtPayment.create({ data: { organizationId: where.organizationId, branchId, orderId: row.id, amount: parsed.data.advance, method: "CASH", kind: "ADVANCE", payerName: parsed.data.customerName, date: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) } });
    } else if (advancePayment) await tx.groupShirtPayment.delete({ where: { id: advancePayment.id } });
    return row;
  });
  res.json(updated);
});
groupShirtsRouter.get("/", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  res.json(await db.groupShirtOrder.findMany({ where: { organizationId: req.session!.organizationId, branchId }, include: { payments: true }, orderBy: { createdAt: "desc" } }));
});
groupShirtsRouter.post("/", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const now = new Date();
  const order = await db.$transaction(async tx => {
    const created = await tx.groupShirtOrder.create({ data: {
      ...parsed.data,
      status: "PROCESSING",
      createdAt: now,
      fabricPaidAt: parsed.data.fabricPaymentStatus === "PAID" ? now : null,
      vestiPurchasedAt: parsed.data.vestiPaymentStatus === "PENDING" ? null : now,
      stitchingPaidAt: parsed.data.stitchingPaymentStatus === "PAID" ? now : null,
      organizationId: req.session!.organizationId,
      branchId,
    } });
    if (parsed.data.advance > 0) await tx.groupShirtPayment.create({ data: { organizationId: req.session!.organizationId, branchId, orderId: created.id, amount: parsed.data.advance, method: "CASH", kind: "ADVANCE", payerName: parsed.data.customerName, date: now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) } });
    return created;
  });
  res.status(201).json(order);
});

// Scope deletion to the signed-in organization and selected branch.
groupShirtsRouter.delete("/:id", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const result = await db.groupShirtOrder.deleteMany({ where: { id: String(req.params.id), organizationId: req.session!.organizationId, branchId } });
  if (!result.count) return res.status(404).json({ error: "Order not found" });
  res.json({ success: true });
});
