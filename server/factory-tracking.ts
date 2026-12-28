import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db } from './db.js';
import { requireBranch, requirePermission } from './auth.js';

export const factoryTrackingRouter = Router();
const stages = ['FABRIC', 'CUTTING', 'STITCHING', 'BUTTON', 'IRONING_QC', 'FINISHED'] as const;
const statuses = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'REJECTED'] as const;
const input = z.object({
  stage: z.enum(stages), batchNumber: z.string().trim().min(1).max(40), itemName: z.string().trim().min(1).max(120),
  quantity: z.coerce.number().positive().max(1_000_000), unit: z.enum(['METER', 'PIECE']),
  status: z.enum(statuses).default('PENDING'), vendor: z.string().trim().max(120).optional(),
  processDate: z.coerce.date().optional(), expectedDate: z.preprocess(v => v === '' || v == null ? undefined : v, z.coerce.date().optional()),
  notes: z.string().trim().max(1000).optional(), stockRollId: z.string().trim().min(1).optional(),
  fabricMetersUsed: z.coerce.number().positive().max(1_000_000).optional(),
});

const garmentSizes = ['S', 'M', 'L', 'XL', 'XXL', '3XL'] as const;
type QcBreakdown = { lines?: Array<{ size?: string; acceptedQuantity?: number }> };

/** Mirror QC accepted quantities into normal inventory balances so sales use the same stock ledger. */
factoryTrackingRouter.post('/sync-finished-stock', requirePermission('products.write'), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const syncStock = () => db.$transaction(async tx => {
    const organization = await tx.organization.findUnique({ where: { id: organizationId }, select: { name: true } });
    const shareStylePrice = organization?.name.toLocaleLowerCase().includes('bondcraft') || false;
    const records = await tx.factoryTrackingRecord.findMany({
      where: { organizationId, branchId, stage: 'IRONING_QC' },
      select: { id: true, itemName: true, notes: true },
    });
    const totals = new Map<string, { product: string; colour: string; size: typeof garmentSizes[number]; quantity: number }>();
    for (const record of records) {
      const serialized = record.notes?.match(/\[QC_BREAKDOWN\](\{.*\})/s)?.[1];
      if (!serialized) continue;
      let breakdown: QcBreakdown;
      try { breakdown = JSON.parse(serialized) as QcBreakdown; } catch { continue; }
      const [productPart, colourPart] = record.itemName.split('/').map(value => value.trim());
      const product = productPart || record.itemName.trim();
      const colour = colourPart || 'Unspecified colour';
      if (!product) continue;
      for (const line of breakdown.lines || []) {
        if (!garmentSizes.includes(line.size as typeof garmentSizes[number])) continue;
        const size = line.size as typeof garmentSizes[number];
        const quantity = Math.max(0, Number(line.acceptedQuantity) || 0);
        if (!quantity) continue;
        const key = `${product.toLocaleLowerCase()}::${colour.toLocaleLowerCase()}::${size}`;
        const current = totals.get(key) || { product, colour, size, quantity: 0 };
        current.quantity += quantity;
        totals.set(key, current);
      }
    }

    if (!totals.size) return { changedVariants: 0, stockVariants: 0 };

    const tax = await tx.taxRate.upsert({
      where: { organizationId_rate: { organizationId, rate: new Prisma.Decimal(5) } },
      create: { organizationId, name: 'GST 5%', rate: 5 },
      update: {},
    });
    const products = await tx.product.findMany({
      where: { organizationId, branchId, active: true },
      include: { variants: { where: { active: true } } },
    });
    const productByName = new Map(products.map(product => [product.name.trim().toLocaleLowerCase(), product]));
    const movements = await tx.stockMovement.findMany({ where: { branchId, referenceType: 'FactoryQCStock' }, select: { variantId: true, quantity: true } });
    const syncedByVariant = new Map<string, number>();
    for (const movement of movements) syncedByVariant.set(movement.variantId, (syncedByVariant.get(movement.variantId) || 0) + Number(movement.quantity));

    let changedVariants = 0;
    for (const row of totals.values()) {
      let product = productByName.get(row.product.toLocaleLowerCase());
      if (!product) {
        product = await tx.product.create({ data: { organizationId, branchId, name: row.product, category: 'Finished Goods', hsnCode: '6205', taxRateId: tax.id }, include: { variants: true } });
        productByName.set(row.product.toLocaleLowerCase(), product);
      }
      let variant = product.variants.find(item => item.size === row.size && item.color?.trim().toLocaleLowerCase() === row.colour.toLocaleLowerCase());
      if (!variant) {
        const sku = `FG-${row.colour}-${row.size}`.toLocaleUpperCase().replace(/[^A-Z0-9-]+/g, '-').replace(/-+/g, '-').slice(0, 80);
        const sharedPrice = shareStylePrice ? product.variants.find(item => Number(item.sellingPrice) > 0) : undefined;
        const sharedCost = shareStylePrice ? product.variants.find(item => Number(item.purchasePrice) > 0) : undefined;
        variant = await tx.productVariant.create({ data: { productId: product.id, sku, size: row.size, color: row.colour, purchasePrice: Number(sharedCost?.purchasePrice || 0), sellingPrice: Number(sharedPrice?.sellingPrice || 0), mrp: Number(sharedPrice?.mrp || 0) } });
        product.variants.push(variant);
      } else if (shareStylePrice) {
        const sharedPrice = product.variants.find(item => item.id !== variant!.id && Number(item.sellingPrice) > 0);
        const sharedCost = product.variants.find(item => item.id !== variant!.id && Number(item.purchasePrice) > 0);
        const priceUpdate = {
          ...(Number(variant.sellingPrice) > 0 || !(Number(sharedPrice?.sellingPrice) > 0) ? {} : { sellingPrice: sharedPrice!.sellingPrice, mrp: sharedPrice!.mrp }),
          ...(Number(variant.purchasePrice) > 0 || !(Number(sharedCost?.purchasePrice) > 0) ? {} : { purchasePrice: sharedCost!.purchasePrice }),
        };
        if (Object.keys(priceUpdate).length) {
          variant = await tx.productVariant.update({ where: { id: variant.id }, data: priceUpdate });
          product.variants = product.variants.map(item => item.id === variant!.id ? variant! : item);
        }
      }
      const desired = row.quantity;
      const previouslySynced = syncedByVariant.get(variant.id) || 0;
      const delta = Number((desired - previouslySynced).toFixed(3));
      if (!delta) continue;
      const balance = await tx.stockBalance.findUnique({ where: { branchId_variantId: { branchId, variantId: variant.id } } });
      const currentStock = Number(balance?.quantity || 0);
      if (delta < 0 && currentStock + delta < -0.0005) throw new Error(`QC_STOCK_ALREADY_SOLD:${row.product} ${row.colour} ${row.size}`);
      await tx.stockBalance.upsert({
        where: { branchId_variantId: { branchId, variantId: variant.id } },
        create: { branchId, variantId: variant.id, quantity: delta },
        update: { quantity: { increment: delta } },
      });
      await tx.stockMovement.create({ data: { branchId, variantId: variant.id, type: delta > 0 ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT', quantity: delta, unitCost: variant.purchasePrice, referenceType: 'FactoryQCStock', referenceId: `${product.id}:${variant.id}` } });
      syncedByVariant.set(variant.id, desired);
      changedVariants++;
    }
    if (changedVariants) await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: 'factory.finished_stock_synced', entityType: 'StockMovement', entityId: branchId, metadata: { branchId, changedVariants } } });
    return { changedVariants, stockVariants: totals.size };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
  let synced: { changedVariants: number; stockVariants: number };
  for (let attempt = 0; ; attempt++) {
    try {
      synced = await syncStock();
      break;
    } catch (error) {
      const retryable = (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034')
        || (error instanceof Error && /write conflict|deadlock/i.test(error.message));
      if (!retryable || attempt >= 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 40 * (attempt + 1) + Math.floor(Math.random() * 40)));
    }
  }
  res.json({ ok: true, ...synced });
});

factoryTrackingRouter.get('/', async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const stage = z.enum(stages).optional().safeParse(req.query.stage);
  if (!stage.success) return res.status(400).json({ error: 'Invalid factory stage' });
  const rows = await db.factoryTrackingRecord.findMany({ where: { organizationId: req.session!.organizationId, branchId, ...(stage.data ? { stage: stage.data } : {}) }, include: { stockRoll: { include: { invoiceLine: { include: { invoice: { select: { invoiceNumber: true } } } } } } }, orderBy: [{ processDate: 'desc' }, { createdAt: 'desc' }] });
  res.json(rows.map(row => ({ ...row, quantity: Number(row.quantity), fabricMetersUsed: row.fabricMetersUsed == null ? null : Number(row.fabricMetersUsed), stockRoll: row.stockRoll ? { id: row.stockRoll.id, fabricName: row.stockRoll.fabricName, color: row.stockRoll.color, rollNumber: row.stockRoll.rollNumber, receivedMeters: Number(row.stockRoll.receivedMeters), availableMeters: Number(row.stockRoll.availableMeters), purchaseInvoiceNumber: row.stockRoll.invoiceLine.invoice.invoiceNumber } : null })));
});

factoryTrackingRouter.post('/', requirePermission('production.write'), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = input.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid production record' });
  const { stockRollId, fabricMetersUsed, ...recordData } = parsed.data;
  if (recordData.stage === 'CUTTING' && (!stockRollId || !fabricMetersUsed)) return res.status(400).json({ error: 'Cutting-ku raw fabric roll-um used metres-um select pannunga.' });
  if (recordData.stage !== 'CUTTING' && (stockRollId || fabricMetersUsed)) return res.status(400).json({ error: 'Fabric stock link cutting stage-ku mattum.' });
  const organizationId = req.session!.organizationId;
  try {
    const row = await db.$transaction(async tx => {
      if (stockRollId && fabricMetersUsed) {
        const roll = await tx.fabricStockRoll.findFirst({ where: { id: stockRollId, organizationId, branchId, availableMeters: { gte: fabricMetersUsed } }, include: { invoiceLine: { include: { invoice: { select: { invoiceNumber: true } } } } } });
        if (!roll) throw new Error('SELECTED_ROLL_UNAVAILABLE');
        const updated = await tx.fabricStockRoll.updateMany({ where: { id: roll.id, organizationId, branchId, availableMeters: { gte: fabricMetersUsed } }, data: { availableMeters: { decrement: fabricMetersUsed } } });
        if (updated.count !== 1) throw new Error('SELECTED_ROLL_UNAVAILABLE');
        const stockDescription = `Fabric: ${roll.fabricName} · ${roll.color}${roll.rollNumber ? ` · Roll ${roll.rollNumber}` : ''} · Purchase invoice: ${roll.invoiceLine.invoice.invoiceNumber}`;
        const notes = [recordData.notes, stockDescription].filter(Boolean).join(' · ');
        const created = await tx.factoryTrackingRecord.create({ data: { ...recordData, notes: notes || undefined, stockRollId: roll.id, fabricMetersUsed, organizationId, branchId } });
        await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: 'factory.record_created', entityType: 'FactoryTrackingRecord', entityId: created.id, metadata: { stage: created.stage, batchNumber: created.batchNumber, stockRollId: roll.id, fabricMetersUsed, purchaseInvoiceNumber: roll.invoiceLine.invoice.invoiceNumber } } });
        return created;
      }
      const created = await tx.factoryTrackingRecord.create({ data: { ...recordData, organizationId, branchId } });
      await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: 'factory.record_created', entityType: 'FactoryTrackingRecord', entityId: created.id, metadata: { stage: created.stage, batchNumber: created.batchNumber } } });
      return created;
    });
    res.status(201).json({ ...row, quantity: Number(row.quantity), fabricMetersUsed: row.fabricMetersUsed == null ? null : Number(row.fabricMetersUsed) });
  } catch (error) {
    if (error instanceof Error && error.message === 'SELECTED_ROLL_UNAVAILABLE') return res.status(409).json({ error: 'Indha roll-la enough fabric metres illa. Stock refresh panni try pannunga.' });
    throw error;
  }
});

const cuttingEditInput = input.pick({ batchNumber: true, itemName: true, quantity: true, vendor: true, expectedDate: true, notes: true, stockRollId: true, fabricMetersUsed: true });
factoryTrackingRouter.put('/:id', requirePermission('production.write'), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = cuttingEditInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid cutting record' });
  const inputData = parsed.data;
  const organizationId = req.session!.organizationId;
  const record = await db.factoryTrackingRecord.findFirst({ where: { id: String(req.params.id), organizationId, branchId, stage: 'CUTTING' } });
  if (!record) return res.status(404).json({ error: 'Cutting record not found' });
  if (!record.stockRollId || record.fabricMetersUsed == null) return res.status(409).json({ error: 'Indha cutting record-ku fabric stock link illa; edit panna mudiyala.' });
  try {
    const updated = await db.$transaction(async tx => {
      const oldMeters = Number(record.fabricMetersUsed);
      const newMeters = inputData.fabricMetersUsed!;
      const nextRoll = await tx.fabricStockRoll.findFirst({ where: { id: inputData.stockRollId, organizationId, branchId }, include: { invoiceLine: { include: { invoice: { select: { invoiceNumber: true } } } } } });
      if (!nextRoll) throw new Error('SELECTED_ROLL_UNAVAILABLE');
      if (record.stockRollId === nextRoll.id) {
        const delta = newMeters - oldMeters;
        if (delta > 0) {
          const changed = await tx.fabricStockRoll.updateMany({ where: { id: nextRoll.id, organizationId, branchId, availableMeters: { gte: delta } }, data: { availableMeters: { decrement: delta } } });
          if (changed.count !== 1) throw new Error('SELECTED_ROLL_UNAVAILABLE');
        } else if (delta < 0) {
          await tx.fabricStockRoll.update({ where: { id: nextRoll.id }, data: { availableMeters: { increment: -delta } } });
        }
      } else {
        await tx.fabricStockRoll.update({ where: { id: record.stockRollId! }, data: { availableMeters: { increment: oldMeters } } });
        const changed = await tx.fabricStockRoll.updateMany({ where: { id: nextRoll.id, organizationId, branchId, availableMeters: { gte: newMeters } }, data: { availableMeters: { decrement: newMeters } } });
        if (changed.count !== 1) throw new Error('SELECTED_ROLL_UNAVAILABLE');
      }
      const stockDescription = `Fabric: ${nextRoll.fabricName} · ${nextRoll.color}${nextRoll.rollNumber ? ` · Roll ${nextRoll.rollNumber}` : ''} · Purchase invoice: ${nextRoll.invoiceLine.invoice.invoiceNumber}`;
      const notes = [inputData.notes, stockDescription].filter(Boolean).join(' · ');
      const saved = await tx.factoryTrackingRecord.update({ where: { id: record.id }, data: { batchNumber: inputData.batchNumber, itemName: inputData.itemName, quantity: inputData.quantity, vendor: inputData.vendor || null, expectedDate: inputData.expectedDate || null, notes, stockRollId: nextRoll.id, fabricMetersUsed: newMeters } });
      await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: 'factory.cutting_record_updated', entityType: 'FactoryTrackingRecord', entityId: saved.id, metadata: { batchNumber: saved.batchNumber, previousStockRollId: record.stockRollId, stockRollId: nextRoll.id, previousFabricMetersUsed: oldMeters, fabricMetersUsed: newMeters } } });
      return saved;
    });
    res.json({ ...updated, quantity: Number(updated.quantity), fabricMetersUsed: updated.fabricMetersUsed == null ? null : Number(updated.fabricMetersUsed) });
  } catch (error) {
    if (error instanceof Error && error.message === 'SELECTED_ROLL_UNAVAILABLE') return res.status(409).json({ error: 'Indha roll-la enough fabric metres illa. Stock refresh panni try pannunga.' });
    throw error;
  }
});

const generalEditInput = z.object({ batchNumber: z.string().trim().min(1).max(40), itemName: z.string().trim().min(1).max(120), quantity: z.coerce.number().positive().max(1_000_000), vendor: z.string().trim().max(120).optional(), expectedDate: z.preprocess(v => v === '' || v == null ? undefined : v, z.coerce.date().optional()), notes: z.string().trim().max(1000).optional() });
factoryTrackingRouter.put('/:id/general', requirePermission('production.write'), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = generalEditInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid production record' });
  const organizationId = req.session!.organizationId;
  const record = await db.factoryTrackingRecord.findFirst({ where: { id: String(req.params.id), organizationId, branchId, stage: { not: 'CUTTING' } } });
  if (!record) return res.status(404).json({ error: 'Production record not found' });
  const saved = await db.factoryTrackingRecord.update({ where: { id: record.id }, data: { batchNumber: parsed.data.batchNumber, itemName: parsed.data.itemName, quantity: parsed.data.quantity, vendor: parsed.data.vendor || null, expectedDate: parsed.data.expectedDate || null, notes: parsed.data.notes || null } });
  await db.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: 'factory.record_updated', entityType: 'FactoryTrackingRecord', entityId: saved.id, metadata: { stage: saved.stage, batchNumber: saved.batchNumber } } });
  res.json({ ...saved, quantity: Number(saved.quantity), fabricMetersUsed: saved.fabricMetersUsed == null ? null : Number(saved.fabricMetersUsed) });
});

factoryTrackingRouter.delete('/:id', requirePermission('production.write'), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const record = await db.factoryTrackingRecord.findFirst({ where: { id: String(req.params.id), organizationId, branchId } });
  if (!record) return res.status(404).json({ error: 'Factory record not found' });
  await db.$transaction(async tx => {
    if (record.stage === 'CUTTING' && record.stockRollId && record.fabricMetersUsed != null) {
      await tx.fabricStockRoll.updateMany({ where: { id: record.stockRollId, organizationId, branchId }, data: { availableMeters: { increment: record.fabricMetersUsed } } });
    }
    await tx.factoryTrackingRecord.delete({ where: { id: record.id } });
    await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: 'factory.record_deleted', entityType: 'FactoryTrackingRecord', entityId: record.id, metadata: { stage: record.stage, batchNumber: record.batchNumber, stockRollId: record.stockRollId, fabricMetersRestored: record.fabricMetersUsed == null ? 0 : Number(record.fabricMetersUsed) } } });
  });
  res.json({ ok: true });
});

factoryTrackingRouter.put('/:id/status', requirePermission('production.write'), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const parsed = z.object({ status: z.enum(statuses) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid status' });
  const record = await db.factoryTrackingRecord.findFirst({ where: { id: String(req.params.id), organizationId: req.session!.organizationId, branchId } });
  if (!record) return res.status(404).json({ error: 'Factory record not found' });
  const updated = await db.factoryTrackingRecord.update({ where: { id: record.id }, data: { status: parsed.data.status } });
  await db.auditEvent.create({ data: { organizationId: req.session!.organizationId, actorId: req.session!.userId, action: 'factory.record_status_changed', entityType: 'FactoryTrackingRecord', entityId: record.id, metadata: { from: record.status, to: updated.status } } });
  res.json({ ...updated, quantity: Number(updated.quantity) });
});
