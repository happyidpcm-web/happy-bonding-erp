import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
try {
  const sql = await readFile(new URL('../prisma/migrations/202612140001_daily_cash_denomination_counts/migration.sql', import.meta.url), 'utf8');
  const statements = sql
    .replace(/CREATE TABLE /g, 'CREATE TABLE IF NOT EXISTS ')
    .replace(/CREATE UNIQUE INDEX /g, 'CREATE UNIQUE INDEX IF NOT EXISTS ')
    .replace(/CREATE INDEX /g, 'CREATE INDEX IF NOT EXISTS ')
    .split(';').map(statement => statement.trim()).filter(Boolean);
  await prisma.$transaction(async tx => {
    for (const statement of statements) await tx.$executeRawUnsafe(statement);
    await tx.dailyCashDenominationCount.findFirst();
  });
  console.log('Daily cash denomination count table verified.');
} finally {
  await prisma.$disconnect();
}