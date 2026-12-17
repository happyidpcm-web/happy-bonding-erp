import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const migrationName = '202612160001_bondcraft_factory_workflow';
const expectedTables = ['FabricPurchaseInvoice', 'FabricPurchaseLine', 'FabricStockRoll', 'FactoryTrackingRecord'];

try {
  const sql = await readFile(new URL(`../prisma/migrations/${migrationName}/migration.sql`, import.meta.url), 'utf8');
  const statements = sql
    .replace(/CREATE TABLE /g, 'CREATE TABLE IF NOT EXISTS ')
    .replace(/CREATE UNIQUE INDEX /g, 'CREATE UNIQUE INDEX IF NOT EXISTS ')
    .replace(/CREATE INDEX /g, 'CREATE INDEX IF NOT EXISTS ')
    .split(';').map(statement => statement.trim()).filter(Boolean);

  await db.$transaction(async tx => {
    for (const statement of statements) {
      const constraint = statement.match(/ALTER TABLE "([^"]+)" ADD CONSTRAINT "([^"]+)"/);
      if (constraint) {
        const [, tableName, constraintName] = constraint;
        const existing = await tx.$queryRaw<Array<{ present: boolean }>>`
          SELECT EXISTS (
            SELECT 1 FROM pg_constraint c
            JOIN pg_class t ON t.oid = c.conrelid
            WHERE t.relname = ${tableName} AND c.conname = ${constraintName}
          ) AS present`;
        if (existing[0]?.present) continue;
      }
      await tx.$executeRawUnsafe(statement);
    }
    for (const table of expectedTables) {
      await tx.$queryRawUnsafe(`SELECT 1 FROM "${table}" LIMIT 0`);
    }
  });
  console.log('Bondcraft factory workflow tables and constraints verified.');
} finally {
  await db.$disconnect();
}
