import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
try {
  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "OrganizationMembership" (
      "userId" TEXT NOT NULL,
      "organizationId" TEXT NOT NULL,
      "roleId" TEXT NOT NULL,
      "active" BOOLEAN NOT NULL DEFAULT TRUE,
      CONSTRAINT "OrganizationMembership_pkey" PRIMARY KEY ("userId", "organizationId"),
      CONSTRAINT "OrganizationMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "OrganizationMembership_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "OrganizationMembership_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE
    )`);
  await db.$queryRaw`SELECT "userId" FROM "OrganizationMembership" LIMIT 0`;
  console.log('Organisation membership table ready.');
} finally { await db.$disconnect(); }
