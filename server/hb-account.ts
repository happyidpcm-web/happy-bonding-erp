import { Router } from "express";
import { z } from "zod";
import { db } from "./db.js";
import { requireBranch, requirePermission } from "./auth.js";
import { hbExpenseCategories } from "../src/pages/hb-account/types.js";

const openingInput = z.object({ openingAmount: z.number().min(0).max(100000000) }).strict();
const entryInput = z.object({
  type: z.enum(["INWARD", "EXPENSE"]),
  category: z.enum(hbExpenseCategories).default("Other"),
  amount: z.number().positive().max(100000000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.00001, "Use at most two decimal places."),
  date: z.iso.date(),
  description: z.string().trim().min(1).max(500),
}).strict();

export const hbAccountRouter = Router();

async function getSummary(organizationId: string, branchId: string) {
  const [opening, rows] = await Promise.all([
    db.hBAccountOpening.findUnique({ where: { organizationId_branchId: { organizationId, branchId } } }),
    db.hBAccountEntry.findMany({ where: { organizationId, branchId }, orderBy: [{ date: "desc" }, { createdAt: "desc" }] }),
  ]);
  const inwardAmount = rows.filter(row => row.type === "INWARD").reduce((sum, row) => sum + row.amount, 0);
  const expenses = rows.filter(row => row.type === "EXPENSE").reduce((sum, row) => sum + row.amount, 0);
  const openingAmount = opening?.openingAmount ?? 0;
  const round = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;
  return {
    openingAmount: round(openingAmount), inwardAmount: round(inwardAmount), expenses: round(expenses),
    availableAmount: round(openingAmount + inwardAmount - expenses),
    entries: rows.map(row => ({ ...row, type: row.type as "INWARD" | "EXPENSE", createdAt: row.createdAt.toISOString() })),
  };
}

hbAccountRouter.get("/", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  res.json(await getSummary(req.session!.organizationId, branchId));
});

hbAccountRouter.put("/opening", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = openingInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Opening amount must be between 0 and 10 crore." });
  await db.hBAccountOpening.upsert({
    where: { organizationId_branchId: { organizationId: req.session!.organizationId, branchId } },
    create: { organizationId: req.session!.organizationId, branchId, openingAmount: parsed.data.openingAmount },
    update: { openingAmount: parsed.data.openingAmount },
  });
  res.json(await getSummary(req.session!.organizationId, branchId));
});

hbAccountRouter.post("/entries", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = entryInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  await db.hBAccountEntry.create({ data: { ...parsed.data, organizationId: req.session!.organizationId, branchId } });
  res.status(201).json(await getSummary(req.session!.organizationId, branchId));
});

hbAccountRouter.put("/entries/:id", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = entryInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const result = await db.hBAccountEntry.updateMany({
    where: { id: String(req.params.id), organizationId: req.session!.organizationId, branchId }, data: parsed.data,
  });
  if (!result.count) return res.status(404).json({ error: "Transaction not found" });
  res.json(await getSummary(req.session!.organizationId, branchId));
});

hbAccountRouter.delete("/entries/:id", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const result = await db.hBAccountEntry.deleteMany({ where: { id: String(req.params.id), organizationId: req.session!.organizationId, branchId } });
  if (!result.count) return res.status(404).json({ error: "Transaction not found" });
  res.json(await getSummary(req.session!.organizationId, branchId));
});
