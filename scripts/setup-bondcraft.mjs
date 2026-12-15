import 'dotenv/config';
import { PrismaClient, Prisma } from '@prisma/client';
import { hash } from 'bcryptjs';

// Production provisioning is insert-only for Bondcraft. It grants the existing
// owner access to Bondcraft, without changing their Happy Bonding account.
const db = new PrismaClient();
const ownerId = 'cmti1m1r80005w4zw9uq6p09k';
const retainedBranchId = 'cmti1m17y0001w4zwwin3hmr8';
const email = 'admin@bondcraft';
const password = process.env.BONDCRAFT_OWNER_PASSWORD;
if (!password || password.length < 8) throw new Error('BONDCRAFT_OWNER_PASSWORD secret is required (minimum 8 characters)');

try {
  const result = await db.$transaction(async tx => {
    const owner = await tx.user.findUniqueOrThrow({ where: { id: ownerId }, include: { role: true } });
    const retained = await tx.branch.findUniqueOrThrow({ where: { id: retainedBranchId } });
    if (owner.email !== 'admin@happybonding.in' || !owner.active || !owner.role.permissions.includes('*') ||
        retained.organizationId !== owner.organizationId || retained.code !== 'PCM' || !retained.active) {
      throw new Error('Production owner / retained branch identity check failed. No changes made.');
    }
    const existingOrganizations = await tx.organization.findMany({ where: { name: { equals: 'Bondcraft', mode: 'insensitive' } } });
    const existingUser = await tx.user.findUnique({ where: { email } });
    if (existingOrganizations.length || existingUser) {
      if (existingOrganizations.length !== 1 || !existingUser || existingUser.organizationId !== existingOrganizations[0].id || existingUser.active !== true) {
        throw new Error('Bondcraft setup is partial or conflicts with an existing login. No changes made.');
      }
      const org = existingOrganizations[0];
      const [branch, role, membership] = await Promise.all([
        tx.branch.findFirst({ where: { organizationId: org.id, code: 'MAIN', active: true } }),
        tx.role.findFirst({ where: { organizationId: org.id, name: 'Owner', permissions: { has: '*' } } }),
        tx.organizationMembership.findUnique({ where: { userId_organizationId: { userId: owner.id, organizationId: org.id } } }),
      ]);
      if (!branch || !role || !membership?.active || membership.roleId !== role.id) throw new Error('Bondcraft setup is incomplete. No changes made.');
      return { mode: 'already-configured', organizationId: org.id, branchId: branch.id, login: email };
    }

    const organization = await tx.organization.create({ data: { name: 'Bondcraft' } });
    const branch = await tx.branch.create({ data: { organizationId: organization.id, code: 'MAIN', name: 'Bondcraft Main' } });
    const role = await tx.role.create({ data: { organizationId: organization.id, name: 'Owner', permissions: ['*'] } });
    await tx.organizationMembership.create({ data: { userId: owner.id, organizationId: organization.id, roleId: role.id } });
    await tx.user.create({ data: { organizationId: organization.id, roleId: role.id, name: 'Bondcraft Owner', email, passwordHash: await hash(password, 12), branches: { create: { branchId: branch.id } } } });
    await tx.invoiceSetting.create({ data: { organizationId: organization.id, branchId: branch.id, invoicePrefix: 'BC/SL', terms: '', signatureText: 'Authorized signatory for Bondcraft' } });
    await tx.taxRate.createMany({ data: [0, 5, 12, 18, 28].map(rate => ({ organizationId: organization.id, name: `GST ${rate}%`, rate })) });
    return { mode: 'created', organizationId: organization.id, branchId: branch.id, login: email, existingHappyBondingRowsChanged: 0 };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Bondcraft setup failed');
  process.exitCode = 1;
} finally { await db.$disconnect(); }
