import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';

// Match the existing deployment's additive schema updates without resetting data.
const migrations = [
  '202611230001_group_shirts',
  '202611230002_group_shirt_pricing',
  '202611230003_group_shirt_production',
  '202611240001_group_shirt_vesti_purchase',
  '202611250001_group_shirt_amount_opening',
  '202611250002_group_shirt_cost_payment_status',
  '202612030001_group_shirt_cash_entries',
  '202612030002_group_shirt_status_times',
  '202612050001_group_shirt_payments',
  '202612050002_group_shirt_payment_kind',
  '202612050003_group_shirt_account_entries',
];
const prisma = new PrismaClient();
try {
  const statements = [];
  for (const name of migrations) {
    const sql = await readFile(new URL(`../prisma/migrations/${name}/migration.sql`, import.meta.url), 'utf8');
    // Add this check constraint separately so this additive setup remains safe to rerun.
    const paymentKindConstraint = name === '202612050002_group_shirt_payment_kind'
      ? 'ALTER TABLE "GroupShirtPayment" ADD CONSTRAINT "GroupShirtPayment_kind_check" CHECK ("kind" IN (\'ADVANCE\', \'COLLECTION\'))'
      : null;
    statements.push(...sql.replace(/CREATE TABLE /g, 'CREATE TABLE IF NOT EXISTS ')
      .replace(/CREATE UNIQUE INDEX /g, 'CREATE UNIQUE INDEX IF NOT EXISTS ')
      .replace(/CREATE INDEX /g, 'CREATE INDEX IF NOT EXISTS ')
      .replace(/ADD COLUMN /g, 'ADD COLUMN IF NOT EXISTS ')
      .replace(/ALTER TABLE "GroupShirtPayment" ADD CONSTRAINT "GroupShirtPayment_kind_check" CHECK \("kind" IN \('ADVANCE', 'COLLECTION'\)\);/g, '')
      .split(';').map(statement => statement.trim()).filter(Boolean));
    if (paymentKindConstraint) statements.push(paymentKindConstraint);
  }
  await prisma.$transaction(async tx => {
    for (const statement of statements) {
      if (statement.includes('GroupShirtPayment_kind_check')) {
        const rows = await tx.$queryRawUnsafe('SELECT 1 FROM pg_constraint WHERE conname = $1 AND conrelid = $2::regclass LIMIT 1', 'GroupShirtPayment_kind_check', '"GroupShirtPayment"');
        if (rows.length) continue;
      }
      await tx.$executeRawUnsafe(statement);
    }
    // Select every model field to verify both new and previously created tables.
    await tx.groupShirtOrder.findFirst();
    await tx.groupShirtPayment.findFirst();
    await tx.groupShirtAccountEntry.findFirst();
  });
  console.log('Group Shirts orders, production costs, payments and account tables verified.');
} finally {
  await prisma.$disconnect();
}
