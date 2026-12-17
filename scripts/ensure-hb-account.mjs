import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
try {
  const sql = await readFile(new URL('../prisma/migrations/202612040001_hb_account_transactions/migration.sql', import.meta.url), 'utf8');
  const statements = sql
    .replace(/CREATE TABLE /g, 'CREATE TABLE IF NOT EXISTS ')
    .replace(/CREATE UNIQUE INDEX /g, 'CREATE UNIQUE INDEX IF NOT EXISTS ')
    .replace(/CREATE INDEX /g, 'CREATE INDEX IF NOT EXISTS ')
    .split(';').map(statement => statement.trim()).filter(Boolean);
  await prisma.$transaction(async tx => {
    for (const statement of statements) await tx.$executeRawUnsafe(statement);
    await tx.$executeRawUnsafe('ALTER TABLE "HBAccountEntry" ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT \'Other\'');
    await tx.$executeRawUnsafe('UPDATE "HBAccountEntry" SET "category" = CASE "category" WHEN \'Bonacraft\' THEN \'Bondcraft\' WHEN \'EM\' THEN \'EMI\' ELSE "category" END WHERE "category" IN (\'Bonacraft\', \'EM\')');
    await tx.hBAccountOpening.findFirst();
    await tx.hBAccountEntry.findFirst();
  });
  console.log('HB Account opening and transaction tables verified.');
} finally {
  await prisma.$disconnect();
}
