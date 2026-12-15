import { Router } from 'express';
import { db } from './db.js';
import { createToken } from './auth.js';
import { resolveOrganizationAccess } from './organization-access.js';

export const organizationRouter = Router();
organizationRouter.get('/', async (req, res) => {
  const user = await db.user.findUniqueOrThrow({ where: { id: req.session!.userId }, include: { organization: true, organizationMemberships: { where: { active: true }, include: { organization: true, role: true } } } });
  const rows = [user.organization, ...user.organizationMemberships.filter(m => m.role.organizationId === m.organizationId).map(m => m.organization)];
  res.json({ currentOrganizationId: req.session!.organizationId, organizations: [...new Map(rows.map(o => [o.id, { id: o.id, name: o.name }])).values()] });
});
organizationRouter.post('/switch', async (req, res) => {
  const organizationId = String(req.body?.organizationId || '');
  if (!organizationId) return res.status(400).json({ error: 'Select an organisation' });
  const session = await resolveOrganizationAccess(req.session!.userId, organizationId);
  if (!session) return res.status(403).json({ error: 'Organisation access denied' });
  if (!session.branchIds.length) return res.status(403).json({ error: 'No active branches available' });
  res.json({ token: await createToken(session), organizationId, branchIds: session.branchIds });
});
