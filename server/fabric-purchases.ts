import { Router } from 'express';
import { z } from 'zod';
import { db } from './db.js';
import { requireBranch, requirePermission } from './auth.js';

export const fabricPurchasesRouter = Router();
const lineSchema = z.object({
  fabricName: z.string().trim().min(1).max(120), hsnCode: z.string().trim().max(12).optional(), color: z.string().trim().min(1).max(60),
  rollNumber: z.string().trim().max(60).optional(), width: z.string().trim().max(30).optional(), gsm: z.string().trim().max(30).optional(),
  meterQty: z.coerce.number().positive().max(1_000_000), ratePerMeter: z.coerce.number().nonnegative().max(1_000_000),
  taxRate: z.coerce.number().min(0).max(28),
});
const invoiceSchema = z.object({
  supplierName: z.string().trim().min(1).max(160), supplierGstin: z.string().trim().max(15).optional(),
  supplierStateCode: z.string().trim().regex(/^\d{2}$/), invoiceNumber: z.string().trim().min(1).max(60), supplierInvoiceNumber: z.string().trim().max(60).optional(),
  invoiceDate: z.coerce.date(), paymentTermsDays: z.coerce.number().int().min(0).max(365).default(30), dueDate: z.preprocess(v => v === '' || v == null ? undefined : v, z.coerce.date().optional()),
  notes: z.string().trim().max(1500).optional(), lines: z.array(lineSchema).min(1).max(100),
});
const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
function calculateLines(input: z.infer<typeof invoiceSchema>, companyStateCode: string) {
  const intraState = companyStateCode === input.supplierStateCode;
  const lines = input.lines.map(line => {
    const taxableAmount = money(line.meterQty * line.ratePerMeter);
    const tax = money(taxableAmount * line.taxRate / 100);
    const cgst = intraState ? money(tax / 2) : 0;
    const sgst = intraState ? money(tax - cgst) : 0;
    const igst = intraState ? 0 : tax;
    return { ...line, taxableAmount, cgst, sgst, igst, total: money(taxableAmount + tax) };
  });
  const subtotal = money(lines.reduce((sum, line) => sum + line.taxableAmount, 0));
  const cgstTotal = money(lines.reduce((sum, line) => sum + line.cgst, 0));
  const sgstTotal = money(lines.reduce((sum, line) => sum + line.sgst, 0));
  const igstTotal = money(lines.reduce((sum, line) => sum + line.igst, 0));
  return { lines, subtotal, cgstTotal, sgstTotal, igstTotal, grandTotal: money(subtotal + cgstTotal + sgstTotal + igstTotal) };
}

fabricPurchasesRouter.get('/invoices', async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const rows = await db.fabricPurchaseInvoice.findMany({ where: { organizationId: req.session!.organizationId, branchId }, include: { lines: { include: { stockRoll: true } } }, orderBy: [{ invoiceDate: 'desc' }, { createdAt: 'desc' }] });
  res.json(rows.map(row => ({ ...row, subtotal: Number(row.subtotal), cgstTotal: Number(row.cgstTotal), sgstTotal: Number(row.sgstTotal), igstTotal: Number(row.igstTotal), grandTotal: Number(row.grandTotal), lines: row.lines.map(line => ({ ...line, meterQty: Number(line.meterQty), ratePerMeter: Number(line.ratePerMeter), taxRate: Number(line.taxRate), taxableAmount: Number(line.taxableAmount), cgst: Number(line.cgst), sgst: Number(line.sgst), igst: Number(line.igst), total: Number(line.total), stockRoll: line.stockRoll ? { ...line.stockRoll, receivedMeters: Number(line.stockRoll.receivedMeters), availableMeters: Number(line.stockRoll.availableMeters) } : null })) })));
});

fabricPurchasesRouter.get('/stock', async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const rolls = await db.fabricStockRoll.findMany({ where: { organizationId: req.session!.organizationId, branchId, availableMeters: { gt: 0 } }, include: { invoiceLine: { include: { invoice: { select: { invoiceNumber: true } } } } }, orderBy: [{ fabricName: 'asc' }, { color: 'asc' }, { createdAt: 'asc' }] });
  res.json(rolls.map(row => ({ ...row, purchaseInvoiceNumber: row.invoiceLine.invoice.invoiceNumber, receivedMeters: Number(row.receivedMeters), availableMeters: Number(row.availableMeters) })));
});

fabricPurchasesRouter.post('/invoices', requirePermission('production.write'), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = invoiceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid fabric purchase invoice' });
  const input = parsed.data;
  const organizationId = req.session!.organizationId;
  const [organization, duplicate] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { stateCode: true } }),
    db.fabricPurchaseInvoice.findFirst({ where: { organizationId, branchId, invoiceNumber: input.invoiceNumber } }),
  ]);
  if (duplicate) return res.status(409).json({ error: 'This supplier invoice number is already recorded in this branch.' });
  const { lines, subtotal, cgstTotal, sgstTotal, igstTotal, grandTotal } = calculateLines(input, organization.stateCode);
  const invoice = await db.$transaction(async tx => {
    const created = await tx.fabricPurchaseInvoice.create({ data: {
      organizationId, branchId, supplierName: input.supplierName, supplierGstin: input.supplierGstin || null,
      supplierStateCode: input.supplierStateCode, invoiceNumber: input.invoiceNumber, supplierInvoiceNumber: input.supplierInvoiceNumber || null,
      invoiceDate: input.invoiceDate, paymentTermsDays: input.paymentTermsDays, dueDate: input.dueDate || null,
      subtotal, cgstTotal, sgstTotal, igstTotal, grandTotal, notes: input.notes || null,
      lines: { create: lines.map(line => ({
        fabricName: line.fabricName, hsnCode: line.hsnCode || null, color: line.color, rollNumber: line.rollNumber || null, width: line.width || null, gsm: line.gsm || null,
        meterQty: line.meterQty, ratePerMeter: line.ratePerMeter, taxRate: line.taxRate, taxableAmount: line.taxableAmount,
        cgst: line.cgst, sgst: line.sgst, igst: line.igst, total: line.total,
        stockRoll: { create: { organizationId, branchId, fabricName: line.fabricName, color: line.color, rollNumber: line.rollNumber || null, width: line.width || null, gsm: line.gsm || null, receivedMeters: line.meterQty, availableMeters: line.meterQty } },
      })) },
    }, include: { lines: true } });
    await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: 'fabric.purchase_invoice_created', entityType: 'FabricPurchaseInvoice', entityId: created.id, metadata: { invoiceNumber: created.invoiceNumber, lineCount: lines.length, grandTotal } } });
    return created;
  });
  res.status(201).json({ ...invoice, subtotal: Number(invoice.subtotal), cgstTotal: Number(invoice.cgstTotal), sgstTotal: Number(invoice.sgstTotal), igstTotal: Number(invoice.igstTotal), grandTotal: Number(invoice.grandTotal) });
});

fabricPurchasesRouter.put('/invoices/:id', requirePermission('production.write'), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = invoiceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid fabric purchase invoice' });
  const input = parsed.data;
  const organizationId = req.session!.organizationId;
  const existing = await db.fabricPurchaseInvoice.findFirst({ where: { id: String(req.params.id), organizationId, branchId }, include: { lines: { include: { stockRoll: true } } } });
  if (!existing) return res.status(404).json({ error: 'Fabric purchase invoice not found' });
  const duplicate = await db.fabricPurchaseInvoice.findFirst({ where: { organizationId, branchId, invoiceNumber: input.invoiceNumber, id: { not: existing.id } } });
  if (duplicate) return res.status(409).json({ error: 'This purchase invoice number is already used in this branch.' });
  if (existing.lines.some(line => !line.stockRoll || Number(line.stockRoll.availableMeters) !== Number(line.stockRoll.receivedMeters))) return res.status(409).json({ error: 'This invoice fabric has already been used in production. Edit is blocked to preserve fabric stock history.' });
  const organization = await db.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { stateCode: true } });
  const totals = calculateLines(input, organization.stateCode);
  const invoice = await db.$transaction(async tx => {
    await tx.fabricPurchaseLine.deleteMany({ where: { invoiceId: existing.id } });
    const updated = await tx.fabricPurchaseInvoice.update({ where: { id: existing.id }, data: {
      supplierName: input.supplierName, supplierGstin: input.supplierGstin || null, supplierStateCode: input.supplierStateCode,
      invoiceNumber: input.invoiceNumber, supplierInvoiceNumber: input.supplierInvoiceNumber || null, invoiceDate: input.invoiceDate,
      paymentTermsDays: input.paymentTermsDays, dueDate: input.dueDate || null, notes: input.notes || null,
      subtotal: totals.subtotal, cgstTotal: totals.cgstTotal, sgstTotal: totals.sgstTotal, igstTotal: totals.igstTotal, grandTotal: totals.grandTotal,
      lines: { create: totals.lines.map(line => ({ fabricName: line.fabricName, hsnCode: line.hsnCode || null, color: line.color, rollNumber: line.rollNumber || null, width: line.width || null, gsm: line.gsm || null, meterQty: line.meterQty, ratePerMeter: line.ratePerMeter, taxRate: line.taxRate, taxableAmount: line.taxableAmount, cgst: line.cgst, sgst: line.sgst, igst: line.igst, total: line.total, stockRoll: { create: { organizationId, branchId, fabricName: line.fabricName, color: line.color, rollNumber: line.rollNumber || null, width: line.width || null, gsm: line.gsm || null, receivedMeters: line.meterQty, availableMeters: line.meterQty } } })) },
    }, include: { lines: true } });
    await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: 'fabric.purchase_invoice_updated', entityType: 'FabricPurchaseInvoice', entityId: updated.id, metadata: { invoiceNumber: updated.invoiceNumber, grandTotal: totals.grandTotal } } });
    return updated;
  });
  res.json(invoice);
});

fabricPurchasesRouter.delete('/invoices/:id', requirePermission('production.write'), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const invoice = await db.fabricPurchaseInvoice.findFirst({ where: { id: String(req.params.id), organizationId, branchId }, include: { lines: { include: { stockRoll: true } } } });
  if (!invoice) return res.status(404).json({ error: 'Fabric purchase invoice not found' });
  if (invoice.lines.some(line => !line.stockRoll || Number(line.stockRoll.availableMeters) !== Number(line.stockRoll.receivedMeters))) return res.status(409).json({ error: 'This invoice fabric has already been used in production. Delete is blocked to preserve fabric stock history.' });
  await db.$transaction(async tx => {
    await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: 'fabric.purchase_invoice_deleted', entityType: 'FabricPurchaseInvoice', entityId: invoice.id, metadata: { invoiceNumber: invoice.invoiceNumber } } });
    await tx.fabricPurchaseInvoice.delete({ where: { id: invoice.id } });
  });
  res.json({ ok: true });
});
