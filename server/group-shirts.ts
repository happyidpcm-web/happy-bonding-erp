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
  res.json(await db.groupShirtOrder.update({ where, data: parsed.data }));
});
groupShirtsRouter.get("/", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  res.json(await db.groupShirtOrder.findMany({ where: { organizationId: req.session!.organizationId, branchId }, orderBy: { createdAt: "desc" } }));
});
groupShirtsRouter.post("/", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = groupShirtInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const now = new Date();
  const order = await db.groupShirtOrder.create({ data: {
    ...parsed.data,
    status: "PROCESSING",
    createdAt: now,
    fabricPaidAt: parsed.data.fabricPaymentStatus === "PAID" ? now : null,
    vestiPurchasedAt: parsed.data.vestiPaymentStatus === "PENDING" ? null : now,
    stitchingPaidAt: parsed.data.stitchingPaymentStatus === "PAID" ? now : null,
    organizationId: req.session!.organizationId,
    branchId,
  } });
  res.status(201).json(order);
});

// Scope deletion to the signed-in organization and selected branch.
groupShirtsRouter.delete("/:id", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const result = await db.groupShirtOrder.deleteMany({ where: { id: String(req.params.id), organizationId: req.session!.organizationId, branchId } });
  if (!result.count) return res.status(404).json({ error: "Order not found" });
  res.json({ success: true });
});
