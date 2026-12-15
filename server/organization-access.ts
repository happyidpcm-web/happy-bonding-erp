import { db } from './db.js';
import { orderBranches } from './branch-order.js';

export async function resolveOrganizationAccess(userId: string, organizationId?: string) {
  const user = await db.user.findUnique({ where: { id: userId }, include: { role: true, branches: { include: { branch: true } } } });
  if (!user?.active) return null;
  const targetId = organizationId || user.organizationId;
  let role = user.role;
  if (targetId !== user.organizationId) {
    const membership = await db.organizationMembership.findUnique({ where: { userId_organizationId: { userId, organizationId: targetId } }, include: { role: true } });
    if (!membership?.active || membership.role.organizationId !== targetId) return null;
    role = membership.role;
  }
  if (role.organizationId !== targetId) return null;
  const branches = role.permissions.includes('*')
    ? await db.branch.findMany({ where: { organizationId: targetId, active: true } })
    : user.branches.map(row => row.branch).filter(branch => branch.active && branch.organizationId === targetId);
  return { userId: user.id, organizationId: targetId, tokenVersion: user.tokenVersion, permissions: role.permissions, branchIds: orderBranches(branches).map(branch => branch.id) };
}
