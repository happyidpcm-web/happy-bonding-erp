import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== '127.0.0.1' || url.port !== '5544' || url.pathname !== '/bondcraft_dev') throw new Error('Isolated Bondcraft development database required');
const db = new PrismaClient();
try {
  if (await db.organization.count()) throw new Error('Dev database is already initialized; refusing to replace data');
  await db.$transaction(async tx => {
    const hb = await tx.organization.create({ data: { name: 'Happy Bonding (DEV SAMPLE)' } });
    const bc = await tx.organization.create({ data: { name: 'Bondcraft' } });
    const pcm = await tx.branch.create({ data: { organizationId: hb.id, name: 'Pavoorchatram (DEV)', code: 'PCM' } });
    await tx.branch.create({ data: { organizationId: hb.id, name: 'AMBASAMUDRAM (DEV)', code: 'AMBAI', active: false } });
    const main = await tx.branch.create({ data: { organizationId: bc.id, name: 'Bondcraft Main', code: 'MAIN' } });
    const ownerRole = await tx.role.create({ data: { organizationId: hb.id, name: 'Owner', permissions: ['*'] } });
    const bcRole = await tx.role.create({ data: { organizationId: bc.id, name: 'Owner', permissions: ['*'] } });
    const staffRole = await tx.role.create({ data: { organizationId: hb.id, name: 'Staff', permissions: ['parties.write', 'reports.read'] } });
    const owner = await tx.user.create({ data: { organizationId: hb.id, roleId: ownerRole.id, name: 'Development Owner', email: 'owner@dev.local', passwordHash: await hash('DevOwner!2026', 12) } });
    await tx.organizationMembership.create({ data: { userId: owner.id, organizationId: bc.id, roleId: bcRole.id } });
    await tx.user.create({ data: { organizationId: bc.id, roleId: bcRole.id, name: 'Bondcraft Owner', email: 'admin@bondcraft', passwordHash: await hash('Bond@1990', 12) } });
    await tx.user.create({ data: { organizationId: hb.id, roleId: staffRole.id, name: 'Development Staff', email: 'staff@dev.local', passwordHash: await hash('DevStaff!2026', 12), branches: { create: { branchId: pcm.id } } } });
    await tx.party.create({ data: { organizationId: hb.id, branchId: pcm.id, type: 'CUSTOMER', name: 'DEV ONLY - HB customer' } });
    for (const [org, branch, prefix] of [[hb, pcm, 'HB/SL'], [bc, main, 'BC/SL']]) {
      await tx.invoiceSetting.create({ data: { organizationId: org.id, branchId: branch.id, invoicePrefix: prefix, terms: '', signatureText: `Authorized signatory for ${org.name}` } });
      await tx.taxRate.createMany({ data: [0, 5, 12, 18, 28].map(rate => ({ organizationId: org.id, name: `GST ${rate}%`, rate })) });
    }
  }, { timeout: 30000 });
  console.log('Isolated development fixtures created. No live data copied.');
} finally { await db.$disconnect(); }
