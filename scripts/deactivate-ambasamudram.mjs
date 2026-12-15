import 'dotenv/config';
import { PrismaClient, Prisma } from '@prisma/client';

// User approved ONLY this branch becoming inactive, with all history preserved.
// No deletes, membership edits, credential resets, or changes to other branches.
const db = new PrismaClient();
const targetId = 'cmtgun1pn0005w4fcala3r2v5';
const retainedId = 'cmti1m17y0001w4zwwin3hmr8';
try {
  const result = await db.$transaction(async tx => {
    const branch = await tx.branch.findUniqueOrThrow({ where: { id: targetId } });
    const retained = await tx.branch.findUniqueOrThrow({ where: { id: retainedId } });
    if (branch.code !== 'AMBAI' || branch.name.trim().toUpperCase() !== 'AMBASAMUDRAM' ||
        retained.code !== 'PCM' || !retained.active || retained.organizationId !== branch.organizationId) {
      throw new Error('Branch identity check failed. No changes made.');
    }
    const before = { id: branch.id, name: branch.name, code: branch.code, active: branch.active };
    if (!process.argv.includes('--apply')) return { mode: 'read-only', before, proposed: { active: false }, transactions: 'preserved' };
    if (branch.active) await tx.branch.update({ where: { id: targetId }, data: { active: false } });
    const after = await tx.branch.findUniqueOrThrow({ where: { id: targetId }, select: { id: true, active: true } });
    return { mode: 'applied', before, after, transactions: 'preserved' };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Branch update failed');
  process.exitCode = 1;
} finally { await db.$disconnect(); }
