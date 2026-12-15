import 'dotenv/config';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== '127.0.0.1' || url.port !== '5544' || url.pathname !== '/bondcraft_dev') throw new Error('Dev database required');
const db = new PrismaClient();
const base = 'http://127.0.0.1:4016/api';
async function call(path, token, branch, body, expected = 200) {
  const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(branch ? { 'x-branch-id': branch } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json();
  assert.equal(r.status, expected, `${path}: ${JSON.stringify(data)}`);
  return data;
}
try {
  const original = await db.organization.findFirstOrThrow({ where: { name: 'Happy Bonding (DEV SAMPLE)' } });
  const snapshot = JSON.stringify(await db.party.findMany({ where: { organizationId: original.id } }));
  const login = await call('/auth/login', null, null, { email: 'owner@dev.local', password: 'DevOwner!2026' });
  const hbBranch = login.branchIds[0];
  const list = await call('/organizations', login.token);
  assert.equal(list.organizations.length, 2);
  const bc = list.organizations.find(o => o.name === 'Bondcraft');
  const switched = await call('/organizations/switch', login.token, null, { organizationId: bc.id });
  const bcBranch = switched.branchIds[0];
  assert.equal((await call('/parties', switched.token, bcBranch)).length, 0);
  assert.equal((await call('/sales', switched.token, bcBranch)).length, 0);
  assert.equal((await call('/products', switched.token, bcBranch)).length, 0);
  const settings = await call('/settings/invoice', switched.token, bcBranch);
  assert.equal(settings.business.name, 'Bondcraft');
  assert.equal(settings.invoicePrefix, 'BC/SL');
  assert.ok(!settings.signatureUrl && !settings.upiId && !settings.accountNumber);
  await call('/parties', switched.token, hbBranch, undefined, 403);
  await call('/parties', login.token, bcBranch, undefined, 403);
  const hbParty = (await db.party.findMany({ where: { organizationId: original.id } }))[0];
  await call(`/parties/${hbParty.id}/ledger`, switched.token, bcBranch, undefined, 404);
  const backup = await call('/backup/export', switched.token, bcBranch);
  assert.equal(backup.organizationId, bc.id);
  assert.equal(backup.data.parties.length, 0);
  await call('/backup/restore', switched.token, bcBranch, { doubleConfirmation: true, understandingText: 'RESTORE', backupData: { organizationId: original.id, data: { parties: [hbParty] } } }, 403);
  const staff = await call('/auth/login', null, null, { email: 'staff@dev.local', password: 'DevStaff!2026' });
  assert.equal((await call('/organizations', staff.token)).organizations.length, 1);
  await call('/organizations/switch', staff.token, null, { organizationId: bc.id }, 403);
  const bcLogin = await call('/auth/login', null, null, { email: 'bondcraft@dev.local', password: 'DevBondcraft!2026' });
  await call('/organizations/switch', bcLogin.token, null, { organizationId: original.id }, 403);
  const requestedLogin = await call('/auth/login', null, null, { email: 'admin@bondcraft', password: 'Bond@1990' });
  assert.deepEqual((await call('/organizations', requestedLogin.token)).organizations.map(o => o.name), ['Bondcraft']);
  await call('/organizations/switch', requestedLogin.token, null, { organizationId: original.id }, 403);
  const back = await call('/organizations/switch', switched.token, null, { organizationId: original.id });
  assert.equal((await call('/parties', back.token, back.branchIds[0]))[0].name, 'DEV ONLY - HB customer');
  assert.ok(!(await call('/branches', login.token)).some(b => b.code === 'AMBAI'));
  // Revoking a grant must invalidate an already-issued token on the next request.
  await db.organizationMembership.update({ where: { userId_organizationId: { userId: login.user.id, organizationId: bc.id } }, data: { active: false } });
  try { await call('/parties', switched.token, bcBranch, undefined, 401); }
  finally { await db.organizationMembership.update({ where: { userId_organizationId: { userId: login.user.id, organizationId: bc.id } }, data: { active: true } }); }
  assert.equal(JSON.stringify(await db.party.findMany({ where: { organizationId: original.id } })), snapshot);
  console.log('PASS: owner switching, empty Bondcraft, settings separation, foreign branch/record denial, backup isolation, staff denial, Bondcraft-only login denial, revoked grant, inactive Ambasamudram, preserved HB sample data');
} finally { await db.$disconnect(); }
