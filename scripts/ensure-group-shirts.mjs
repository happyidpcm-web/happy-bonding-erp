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
  '202612170001_group_shirt_cash_expense_category',
  '202612030002_group_shirt_status_times',
  '202612050001_group_shirt_payments',
  '202612050002_group_shirt_payment_kind',
  '202612050003_group_shirt_account_entries',
  '202612190001_group_shirt_other_accessories',
];
const lifecycleMigration = '202612070001_group_shirt_lifecycle';
function splitSqlStatements(sql) {
  const statements = [];
  let statement = '';
  let singleQuoted = false;
  let doubleQuoted = false;
  let lineComment = false;
  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];
    const next = sql[index + 1];
    if (lineComment) {
      statement += character;
      if (character === '\n') lineComment = false;
      continue;
    }
    if (!singleQuoted && !doubleQuoted && character === '-' && next === '-') {
      lineComment = true;
      statement += character + next;
      index += 1;
      continue;
    }
    if (singleQuoted) {
      statement += character;
      if (character === "'" && next === "'") { statement += next; index += 1; }
      else if (character === "'") singleQuoted = false;
      continue;
    }
    if (doubleQuoted) {
      statement += character;
      if (character === '"' && next === '"') { statement += next; index += 1; }
      else if (character === '"') doubleQuoted = false;
      continue;
    }
    if (character === "'") { singleQuoted = true; statement += character; continue; }
    if (character === '"') { doubleQuoted = true; statement += character; continue; }
    if (character === ';') {
      if (statement.trim()) statements.push(statement.trim());
      statement = '';
      continue;
    }
    statement += character;
  }
  if (statement.trim()) statements.push(statement.trim());
  return statements;
}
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
    // The production deploy runs this ensure script on every release. Apply the
    // lifecycle backfill once, in the same transaction, and refuse partial schemas.
    await tx.$executeRawUnsafe('CREATE TABLE IF NOT EXISTS "ERPSetupMigration" ("name" TEXT PRIMARY KEY, "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    const recorded = await tx.$queryRawUnsafe('SELECT 1 FROM "ERPSetupMigration" WHERE "name" = $1 LIMIT 1', lifecycleMigration);
    if (!recorded.length) {
      const state = await tx.$queryRawUnsafe(`SELECT
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'GroupShirtOrder' AND column_name = 'orderNumber') AS order_number,
        to_regclass('"GroupShirtProductionCost"') IS NOT NULL AS production_cost,
        to_regclass('"GroupShirtProductionPayment"') IS NOT NULL AS production_payment,
        to_regclass('"GroupShirtOrderStatusHistory"') IS NOT NULL AS status_history,
        to_regclass('"GroupShirtAuditRecord"') IS NOT NULL AS audit_record,
        to_regclass('"GroupShirtOrderSequence"') IS NOT NULL AS order_sequence,
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'GroupShirtPayment' AND column_name = 'paymentAt') AS payment_metadata,
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'GroupShirtAccountEntry' AND column_name = 'orderId') AS account_linkage`);
      const flags = Object.values(state[0]);
      if (flags.every(Boolean)) {
        await tx.$executeRawUnsafe('INSERT INTO "ERPSetupMigration" ("name") VALUES ($1) ON CONFLICT ("name") DO NOTHING', lifecycleMigration);
      } else if (flags.some(Boolean)) {
        throw new Error('Partial Group Shirts lifecycle schema detected; refusing to run the migration automatically.');
      } else {
        const sql = await readFile(new URL(`../prisma/migrations/${lifecycleMigration}/migration.sql`, import.meta.url), 'utf8');
        const lifecycleStatements = splitSqlStatements(sql);
        for (const statement of lifecycleStatements) await tx.$executeRawUnsafe(statement);
        await tx.$executeRawUnsafe('INSERT INTO "ERPSetupMigration" ("name") VALUES ($1) ON CONFLICT ("name") DO NOTHING', lifecycleMigration);
      }
    }
    // Select every model field to verify both new and previously created tables.
    await tx.groupShirtOrder.findFirst();
    await tx.groupShirtPayment.findFirst();
    await tx.groupShirtAccountEntry.findFirst();
    await tx.groupShirtProductionCost.findFirst();
    await tx.groupShirtProductionPayment.findFirst();
  });
  console.log('Group Shirts orders, production costs, payments and account tables verified.');
} finally {
  await prisma.$disconnect();
}
