import { staffAttendanceInput } from "./attendance-validation.js";
import { validateSplit } from "./split-payment.js";
import "dotenv/config";
import express from "express";
import path from "path";
import { randomUUID } from "crypto";
import cors from "cors";
import helmet from "helmet";
import { compare, hash } from "bcryptjs";
import { Prisma, PaymentStatus } from "@prisma/client";
import { z, ZodError } from "zod";
import { db } from "./db.js";
import { createToken, requireAuth, requireBranch, requirePermission } from "./auth.js";
import fs from "fs";
import { voucherRouter } from "./vouchers.js";
import { reportsRouter } from "./reports.js";
import { emailRouter } from "./email.js";
import { orderBranches } from "./branch-order.js";
import { nextAvailableSalesNumber } from "./sales-numbering.js";
import { runSalesTransaction } from "./sales-transaction.js";
import { planInvoiceEdit } from "./invoice-edit.js";
import { transactionsRouter } from "./transactions.js";
import { groupShirtsRouter } from "./group-shirts.js";
import { hbAccountRouter } from "./hb-account.js";
import { organizationRouter } from './organizations.js';
import { factoryTrackingRouter } from './factory-tracking.js';
import { fabricPurchasesRouter } from './fabric-purchases.js';
import { bulkProductInput, expenseInput, invoiceInput, invoiceSettingInput, loginInput, parseInput, partyInput, productInput, purchaseStockInput } from "./validation.js";

const app = express();
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      upgradeInsecureRequests: null,
    },
  },
}));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "25mb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "happy-bonding-api" }));

app.post("/api/auth/login", async (req, res) => {
  const input = parseInput(loginInput, req.body);
  let user = await db.user.findUnique({ where: { email: input.email.toLowerCase() }, include: { role: true, branches: true } });

  if (!user || !user.active || !(await compare(input.password, user.passwordHash))) return res.status(401).json({ error: "Invalid email or password" });

  const isOwner = user.role.permissions.includes("*");
  const allBranches = await db.branch.findMany({
    where: { organizationId: user.organizationId, active: true },
    include: {
      memberships: {
        include: {
          user: { select: { id: true, name: true, email: true, role: { select: { name: true } } } },
        },
      },
    },
    orderBy: { name: "asc" },
  });

  const sessionBranchIds = orderBranches(allBranches.filter(b => isOwner || user.branches.some(m => m.branchId === b.id))).map(b => b.id);

  const session = {
    userId: user.id,
    organizationId: user.organizationId,
    branchIds: sessionBranchIds,
    permissions: user.role.permissions,
    tokenVersion: user.tokenVersion,
  };

  const returnedBranches = isOwner ? allBranches : allBranches.filter(b => sessionBranchIds.includes(b.id));

  res.json({
    token: await createToken(session),
    user: { id: user.id, name: user.name, email: user.email, role: user.role.name },
    branchIds: sessionBranchIds,
    branches: returnedBranches,
  });
});


app.use("/api", requireAuth);
app.use('/api/organizations', organizationRouter);
app.use('/api/factory-tracking', factoryTrackingRouter);
app.use('/api/fabric-purchases', fabricPurchasesRouter);
app.use("/api", (req, res, next) => {
  // These endpoints resolve access independently of a previously selected branch.
  if (req.method === "GET" && ["/branches", "/auth/me"].includes(req.path)) return next();
  const branchId = requireBranch(req, res); if (!branchId) return;
  req.headers["x-branch-id"] = branchId;
  next();
});
app.get("/api/auth/me", async (req, res) => {
  const user = await db.user.findUniqueOrThrow({ where: { id: req.session!.userId }, select: { id: true, name: true, email: true } });
  res.json({ ...user, isAdmin: req.session!.permissions.includes("*"), branchIds: req.session!.branchIds });
});
app.use("/api/vouchers", voucherRouter);
app.use("/api/reports", reportsRouter);
app.use("/api/email", emailRouter);
app.use("/api/transactions", transactionsRouter);
app.use("/api/group-shirts", groupShirtsRouter);
app.use("/api/hb-account-transactions", hbAccountRouter);

app.get("/api/branches", async (req, res) => {
  const isOwner = req.session!.permissions.includes("*");
  const rows = await db.branch.findMany({
    where: {
      organizationId: req.session!.organizationId, active: true,
      ...(isOwner ? {} : { id: { in: req.session!.branchIds } }),
    },
    include: {
      memberships: {
        include: {
          user: { select: { id: true, name: true, email: true, role: { select: { name: true } } } },
        },
      },
    },
    orderBy: { name: "asc" },
  });
  res.json(rows);
});

app.post("/api/branches", requirePermission("*"), async (req, res) => {
  const organizationId = req.session!.organizationId;
  const code = String(req.body?.code ?? "").trim().toUpperCase().slice(0, 12);
  const name = String(req.body?.name ?? "").trim();
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");

  if (!code || !name) return res.status(400).json({ error: "Branch code and name are required" });

  const existing = await db.branch.findFirst({ where: { organizationId, code } });
  if (existing) return res.status(400).json({ error: `Branch code '${code}' already exists` });

  const row = await db.branch.create({
    data: { organizationId, code, name, address: String(req.body?.address ?? ""), phone: String(req.body?.phone ?? "") },
  });
  await db.userBranch.upsert({ where: { userId_branchId: { userId: req.session!.userId, branchId: row.id } }, update: {}, create: { userId: req.session!.userId, branchId: row.id } });

  if (email && password.length >= 6) {
    const existingUser = await db.user.findUnique({ where: { email } });
    if (!existingUser) {
      const role = await db.role.upsert({
        where: { organizationId_name: { organizationId, name: "Staff" } },
        update: {},
        create: { organizationId, name: "Staff", permissions: ["parties.write", "products.write", "sales.write", "reports.read"] },
      });
      await db.user.create({
        data: {
          organizationId,
          roleId: role.id,
          name: `${name} Staff`,
          email,
          phone: String(req.body?.phone ?? ""),
          passwordHash: await hash(password, 12),
          branches: { create: [{ branchId: row.id }] },
        },
      });
    } else {
      await db.userBranch.upsert({ where: { userId_branchId: { userId: existingUser.id, branchId: row.id } }, update: {}, create: { userId: existingUser.id, branchId: row.id } });
    }
  }

  await audit(req, "branch.created", "Branch", row.id, { code, name, email });
  const freshRow = await db.branch.findUnique({
    where: { id: row.id },
    include: {
      memberships: {
        include: {
          user: { select: { id: true, name: true, email: true, role: { select: { name: true } } } },
        },
      },
    },
  });
  res.status(201).json(freshRow || row);
});

app.put("/api/branches/:id", requirePermission("*"), async (req, res) => {
  const organizationId = req.session!.organizationId;
  const branchId = String(req.params.id || "");
  const code = String(req.body?.code ?? "").trim().toUpperCase().slice(0, 12);
  const name = String(req.body?.name ?? "").trim();
  const phone = String(req.body?.phone ?? "").trim();
  const address = String(req.body?.address ?? "").trim();
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");

  if (!code || !name) return res.status(400).json({ error: "Branch code and name are required" });

  const existingBranch = await db.branch.findFirst({ where: { id: branchId, organizationId } });
  if (!existingBranch) return res.status(404).json({ error: "Branch not found" });

  const duplicateCode = await db.branch.findFirst({ where: { organizationId, code, NOT: { id: branchId } } });
  if (duplicateCode) return res.status(400).json({ error: `Branch code '${code}' already in use` });

  await db.branch.update({
    where: { id: branchId },
    data: { code, name, phone, address },
  });

  if (email) {
    const memberships = await db.userBranch.findMany({
      where: { branchId },
      include: { user: { include: { role: true } } },
    });

    const existingStaffMembership = memberships.find(m => m.user.role.name !== "Owner" && m.user.email.toLowerCase() !== "admin@happybonding.in") || memberships.find(m => m.user.role.name !== "Owner");


    if (existingStaffMembership) {
      const staffUser = existingStaffMembership.user;
      const existingOtherUser = await db.user.findFirst({
        where: { email, NOT: { id: staffUser.id } },
      });
      if (existingOtherUser) {
        return res.status(400).json({ error: `Username/Email '${email}' is already used by another user` });
      }

      const updateData: any = {
        email,
        name: `${name} Staff`,
        phone: phone || staffUser.phone,
      };
      if (password.length >= 6) {
        updateData.passwordHash = await hash(password, 12);
      }

      await db.user.update({
        where: { id: staffUser.id },
        data: updateData,
      });
    } else {
      let targetUser = await db.user.findUnique({ where: { email } });
      if (targetUser && targetUser.organizationId !== organizationId) return res.status(403).json({ error: 'User belongs to another organisation' });
      if (!targetUser) {
        const role = await db.role.upsert({
          where: { organizationId_name: { organizationId, name: "Staff" } },
          update: {},
          create: { organizationId, name: "Staff", permissions: ["parties.write", "products.write", "sales.write", "reports.read"] },
        });
        targetUser = await db.user.create({
          data: {
            organizationId,
            roleId: role.id,
            name: `${name} Staff`,
            email,
            phone,
            passwordHash: await hash(password.length >= 6 ? password : "HappyBonding@2026", 12),
            branches: { create: [{ branchId }] },
          },
        });
      } else {
        await db.userBranch.upsert({
          where: { userId_branchId: { userId: targetUser.id, branchId } },
          update: {},
          create: { userId: targetUser.id, branchId },
        });
        if (password.length >= 6) {
          await db.user.update({
            where: { id: targetUser.id },
            data: { passwordHash: await hash(password, 12) },
          });
        }
      }
    }
  }

  await audit(req, "branch.updated", "Branch", branchId, { code, name, email });

  const freshBranch = await db.branch.findUnique({
    where: { id: branchId },
    include: {
      memberships: {
        include: {
          user: { select: { id: true, name: true, email: true, role: { select: { name: true } } } },
        },
      },
    },
  });

  res.json(freshBranch);
});



app.post("/api/branches/switch", requirePermission("*"), async (req, res) => {
  const branchId = String(req.body?.branchId || "");
  const branch = await db.branch.findFirst({ where: { id: branchId, organizationId: req.session!.organizationId, active: true } });
  if (!branch) return res.status(404).json({ error: "Branch not found" });
  res.json({ ok: true, token: await createToken(req.session!), branchId, branchName: branch.name });
});

app.get("/api/owner/summary", requirePermission("*"), async (req, res) => {
  const organizationId = req.session!.organizationId;
  const branches = await db.branch.findMany({ where: { organizationId, active: true }, orderBy: { name: "asc" } });
  const summary = await Promise.all(branches.map(async branch => {
    const [salesAgg, paymentInAgg, paymentOutAgg, stockAgg, invoiceCount] = await Promise.all([
      db.salesInvoice.aggregate({ where: { organizationId, branchId: branch.id }, _sum: { grandTotal: true } }),
      db.payment.aggregate({ where: { organizationId, branchId: branch.id, direction: "IN" }, _sum: { amount: true } }),
      db.payment.aggregate({ where: { organizationId, branchId: branch.id, direction: "OUT" }, _sum: { amount: true } }),
      db.stockBalance.aggregate({ where: { branchId: branch.id }, _sum: { quantity: true } }),
      db.salesInvoice.count({ where: { organizationId, branchId: branch.id } }),
    ]);
    return {
      branchId: branch.id,
      branchName: branch.name,
      code: branch.code,
      salesTotal: Number(salesAgg._sum.grandTotal ?? 0),
      paymentIn: Number(paymentInAgg._sum.amount ?? 0),
      paymentOut: Number(paymentOutAgg._sum.amount ?? 0),
      stockQty: Number(stockAgg._sum.quantity ?? 0),
      invoiceCount,
    };
  }));
  res.json(summary);
});

app.get("/api/staff", requirePermission("*"), async (req, res) => {
  const rows = await db.user.findMany({
    where: { organizationId: req.session!.organizationId, active: true },
    include: { role: true, branches: { include: { branch: true } } },
    orderBy: { name: "asc" },
  });
  res.json(rows.map(user => ({ id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role.name, branches: user.branches.map(x => x.branch) })));
});

const attendanceDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid attendance date").refine(value => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}, "Use a valid attendance date");
const attendanceStaffInput = z.object({
  name: z.string().trim().min(1, "Enter the staff name").max(150),
  phone: z.string().trim().max(25).optional().default(""),
  role: z.string().trim().min(1, "Enter the staff role").max(80).optional().default("Staff"),
}).strict();

app.get("/api/attendance-staff", requirePermission("*"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const rows = await db.attendanceStaff.findMany({
    where: { organizationId: req.session!.organizationId, branchId, active: true },
    orderBy: { name: "asc" },
  });
  res.json(rows);
});

app.post("/api/attendance-staff", requirePermission("*"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const input = attendanceStaffInput.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: input.error.issues[0].message });
  const row = await db.attendanceStaff.create({
    data: { organizationId: req.session!.organizationId, branchId, ...input.data },
  });
  await audit(req, "attendance_staff.created", "AttendanceStaff", row.id, { name: row.name, role: row.role });
  res.status(201).json(row);
});

app.get("/api/attendance-staff/entries", requirePermission("*"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const month = String(req.query.month || new Date().toISOString().slice(0, 7));
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ error: "Use month in YYYY-MM format" });
  const staffId = req.query.staffId ? String(req.query.staffId) : undefined;
  const rows = await db.attendanceEntry.findMany({
    where: { organizationId: req.session!.organizationId, branchId, attendanceDate: { startsWith: `${month}-` }, ...(staffId ? { staffId } : {}) },
    orderBy: { attendanceDate: "desc" },
  });
  res.json(rows);
});

app.put("/api/attendance-staff/:id/attendance/:date", requirePermission("*"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const dateResult = attendanceDate.safeParse(String(req.params.date));
  const input = staffAttendanceInput.safeParse(req.body);
  if (!dateResult.success) return res.status(400).json({ error: dateResult.error.issues[0].message });
  if (!input.success) return res.status(400).json({ error: input.error.issues[0].message });
  const staff = await db.attendanceStaff.findFirst({ where: { id: String(req.params.id), organizationId: req.session!.organizationId, branchId, active: true }, select: { id: true } });
  if (!staff) return res.status(404).json({ error: "Attendance staff member not found" });
  const values = { ...input.data, checkIn: (input.data.status === "PRESENT" || input.data.status === "HALF_DAY") ? input.data.checkIn : null, checkOut: (input.data.status === "PRESENT" || input.data.status === "HALF_DAY") ? input.data.checkOut : null };
  const row = await db.attendanceEntry.upsert({
    where: { organizationId_branchId_staffId_attendanceDate: { organizationId: req.session!.organizationId, branchId, staffId: staff.id, attendanceDate: dateResult.data } },
    create: { organizationId: req.session!.organizationId, branchId, staffId: staff.id, attendanceDate: dateResult.data, ...values },
    update: values,
  });
  await audit(req, "attendance_entry.saved", "AttendanceEntry", row.id, { staffId: staff.id, date: dateResult.data, status: values.status });
  res.json(row);
});

app.get("/api/staff/attendance", requirePermission("*"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const month = String(req.query.month || new Date().toISOString().slice(0, 7));
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ error: "Use month in YYYY-MM format" });
  const staffId = req.query.staffId ? String(req.query.staffId) : undefined;
  const rows = await db.staffAttendance.findMany({
    where: { organizationId: req.session!.organizationId, branchId, attendanceDate: { startsWith: `${month}-` }, ...(staffId ? { staffId } : {}) },
    orderBy: { attendanceDate: "desc" },
  });
  res.json(rows);
});

app.put("/api/staff/:id/attendance/:date", requirePermission("*"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const dateResult = attendanceDate.safeParse(String(req.params.date));
  const input = staffAttendanceInput.safeParse(req.body);
  if (!dateResult.success) return res.status(400).json({ error: dateResult.error.issues[0].message });
  if (!input.success) return res.status(400).json({ error: input.error.issues[0].message });
  const staff = await db.user.findFirst({ where: { id: String(req.params.id), organizationId: req.session!.organizationId, active: true }, select: { id: true } });
  if (!staff) return res.status(404).json({ error: "Staff member not found" });
  const values = { ...input.data, checkIn: (input.data.status === "PRESENT" || input.data.status === "HALF_DAY") ? input.data.checkIn : null, checkOut: (input.data.status === "PRESENT" || input.data.status === "HALF_DAY") ? input.data.checkOut : null };
  const row = await db.staffAttendance.upsert({
    where: { organizationId_branchId_staffId_attendanceDate: { organizationId: req.session!.organizationId, branchId, staffId: staff.id, attendanceDate: dateResult.data } },
    create: { organizationId: req.session!.organizationId, branchId, staffId: staff.id, attendanceDate: dateResult.data, ...values },
    update: values,
  });
  await audit(req, "staff.attendance_saved", "StaffAttendance", row.id, { staffId: staff.id, date: dateResult.data, status: values.status });
  res.json(row);
});

app.post("/api/staff", requirePermission("*"), async (req, res) => {
  const organizationId = req.session!.organizationId;
  const name = String(req.body?.name ?? "").trim();
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  const branchIds = Array.isArray(req.body?.branchIds) ? req.body.branchIds.map(String) : [];
  if (!name || !email || password.length < 8 || branchIds.length === 0) return res.status(400).json({ error: "Name, email, password and at least one branch are required" });
  const validBranches = await db.branch.findMany({ where: { organizationId, id: { in: branchIds } }, select: { id: true } });
  if (validBranches.length !== new Set(branchIds).size) return res.status(400).json({ error: "Invalid branch access" });
  const role = await db.role.upsert({
    where: { organizationId_name: { organizationId, name: "Staff" } },
    update: {},
    create: { organizationId, name: "Staff", permissions: ["parties.write", "products.write", "sales.write", "reports.read"] },
  });
  const user = await db.user.create({
    data: {
      organizationId,
      roleId: role.id,
      name,
      email,
      phone: String(req.body?.phone ?? ""),
      passwordHash: await hash(password, 12),
      branches: { create: branchIds.map((branchId: string) => ({ branchId })) },
    },
    include: { role: true, branches: { include: { branch: true } } },
  });
  await audit(req, "staff.created", "User", user.id, { email, branchIds });
  res.status(201).json({ id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role.name, branches: user.branches.map(x => x.branch) });
});

app.post("/api/auth/change-password", async (req, res) => {
  const userId = req.session!.userId;
  const currentPassword = String(req.body?.currentPassword ?? "");
  const newPassword = String(req.body?.newPassword ?? "");
  if (!currentPassword || newPassword.length < 6) {
    return res.status(400).json({ error: "Current password and new password (minimum 6 characters) are required" });
  }
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || !(await compare(currentPassword, user.passwordHash))) {
    return res.status(401).json({ error: "Current password is incorrect" });
  }
  const newHash = await hash(newPassword, 12);
  await db.user.update({
    where: { id: userId },
    data: { passwordHash: newHash, tokenVersion: { increment: 1 } },
  });
  await audit(req, "auth.password_changed", "User", userId);
  res.json({ ok: true, message: "Password updated successfully" });
});

app.put("/api/staff/:id/password", requirePermission("*"), async (req, res) => {
  const organizationId = req.session!.organizationId;
  const staffId = String(req.params.id || "");
  const newPassword = String(req.body?.newPassword ?? "");
  if (newPassword.length < 6) {
    return res.status(400).json({ error: "New password must be at least 6 characters" });
  }
  const staffUser = await db.user.findFirst({ where: { id: staffId, organizationId, active: true } });
  if (!staffUser) return res.status(404).json({ error: "Staff user not found" });
  const newHash = await hash(newPassword, 12);
  await db.user.update({
    where: { id: staffUser.id },
    data: { passwordHash: newHash, tokenVersion: { increment: 1 } },
  });
  await audit(req, "staff.password_reset", "User", staffUser.id, { staffEmail: staffUser.email });
  res.json({ ok: true, message: "Staff password reset successfully" });
});

app.get("/api/sync/status", async (req, res) => {
  const rows = await db.offlineSyncQueue.groupBy({
    by: ["status"],
    where: { organizationId: req.session!.organizationId },
    _count: { _all: true },
  });
  res.json({ online: true, queue: rows.map(x => ({ status: x.status, count: x._count._all })) });
});

app.post("/api/sync/push", async (req, res) => {
  const organizationId = req.session!.organizationId;
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const batch = items.slice(0, 500);
  const allowedBranchIds = new Set(req.session!.branchIds);
  const requestedBranchIds = new Set(batch
    .map((item: any) => item?.branchId == null || item.branchId === "" ? null : String(item.branchId))
    .filter((branchId: string | null): branchId is string => branchId !== null));
  if ([...requestedBranchIds].some(branchId => !allowedBranchIds.has(branchId))) {
    return res.status(403).json({ error: "Offline sync contains a branch outside your organisation access." });
  }
  const rows = await db.offlineSyncQueue.createMany({
    data: batch.map((item: any) => ({
      organizationId,
      branchId: item.branchId ? String(item.branchId) : null,
      entityType: String(item.entityType ?? "Unknown"),
      entityId: String(item.entityId ?? randomUUID()),
      operation: String(item.operation ?? "UPSERT"),
      payload: item.payload ?? {},
      status: "SYNCED",
      syncedAt: new Date(),
    })),
  });
  res.json({ ok: true, accepted: rows.count });
});

app.get("/api/settings/invoice", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const setting = await getInvoiceSetting(req.session!.organizationId, requireBranch(req, res)!);
  const organization = await db.organization.findUniqueOrThrow({ where: { id: req.session!.organizationId } });
  const branch = await db.branch.findUniqueOrThrow({ where: { id: branchId } });
  res.json({ ...setting, business: { name: organization.name, phone: branch.phone || organization.phone || "", address: branch.address || "", gstin: organization.gstin || "", pan: organization.pan || "" } });
});

app.put("/api/settings/invoice", requirePermission("*"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const input = parseInput(invoiceSettingInput, req.body);
  const row = await db.invoiceSetting.upsert({
    where: { organizationId_branchId: { organizationId: req.session!.organizationId, branchId } },
    create: { ...input, branchId, organizationId: req.session!.organizationId },
    update: input,
  });
  await audit(req, "invoice_setting.updated", "InvoiceSetting", row.id);
  res.json(row);
});

app.get("/api/parties", async (req, res) => {
  const search = String(req.query.search ?? "").trim();
  const limit = req.query.limit ? Number(req.query.limit) : 50000;
  const organizationId = req.session!.organizationId;
  const branchId = String(req.header("x-branch-id") || "");
  const rows = await db.party.findMany({ where: { organizationId, branchId, active: true, ...(search ? { OR: [{ name: { contains: search, mode: "insensitive" } }, { phone: { contains: search } }] } : {}) }, orderBy: { name: "asc" }, take: limit });
  const partyIds = rows.map(row => row.id);
  const invoiceRows = partyIds.length ? await db.salesInvoice.findMany({
    where: { organizationId, ...(branchId ? { branchId } : {}), partyId: { in: partyIds }, status: "POSTED" },
    select: { partyId: true, grandTotal: true, paidAmount: true },
  }) : [];
  const invoiceDueByParty = new Map<string, number>();
  for (const invoice of invoiceRows) {
    if (!invoice.partyId) continue;
    const due = Math.max(0, Number(invoice.grandTotal) - Number(invoice.paidAmount));
    invoiceDueByParty.set(invoice.partyId, (invoiceDueByParty.get(invoice.partyId) || 0) + due);
  }
  res.json(rows.map(row => {
    const opening = Number(row.openingBalance);
    const salesDue = row.type === "CUSTOMER" ? (invoiceDueByParty.get(row.id) || 0) : 0;
    const balance = Math.round((opening + salesDue) * 100) / 100;
    return { ...row, openingBalance: balance.toFixed(2), outstandingBalance: balance.toFixed(2) };
  }));
});

// Import membership is recorded atomically with each new party in the audit log.
app.post("/api/parties/remove-selected", requirePermission("parties.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const ids = req.body?.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 20000 || ids.some(id => typeof id !== "string")) return res.status(400).json({ error: "Select 1 to 20,000 contacts" });
  const organizationId = req.session!.organizationId;
  const deletedIds = await db.$transaction(async tx => {
    const eligible = await tx.party.findMany({ where: { organizationId, branchId, id: { in: ids }, active: true, openingBalance: 0, invoices: { none: {} }, creditNotes: { none: {} } }, select: { id: true } });
    const removed = eligible.map(p => p.id);
    await tx.party.updateMany({ where: { organizationId, branchId, id: { in: removed } }, data: { active: false } });
    await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: "parties.removed", entityType: "Party", entityId: branchId, metadata: { branchId, partyIds: removed } } });
    return removed;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  res.json({ deletedIds, protectedCount: new Set(ids).size - deletedIds.length });
});

app.get("/api/party-imports", requirePermission("parties.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const events = await db.auditEvent.findMany({ where: { organizationId: req.session!.organizationId, action: "party.created", metadata: { path: ["branchId"], equals: branchId } }, orderBy: { occurredAt: "desc" } });
  const groups = new Map<string, { id: string; fileName: string; createdAt: Date; partyIds: string[] }>();
  for (const event of events) {
    const meta = event.metadata as { importId?: string; fileName?: string } | null;
    if (!meta?.importId) continue;
    const group = groups.get(meta.importId) || { id: meta.importId, fileName: meta.fileName || "Manual entry", createdAt: event.occurredAt, partyIds: [] };
    group.partyIds.push(event.entityId); groups.set(group.id, group);
  }
  res.json([...groups.values()]);
});

app.post("/api/parties", requirePermission("parties.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const input = parseInput(partyInput, req.body);
  if (input.phone) {
    const norm = normalizePhone(input.phone);
    if (norm) {
      const existingPhone = await db.party.findFirst({ where: { organizationId: req.session!.organizationId, branchId, active: true, phone: norm } });
      if (existingPhone) return res.status(400).json({ error: `Mobile number ${norm} is already registered to customer '${existingPhone.name}'` });
    }
  }
  const importId = typeof req.body.importId === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(req.body.importId) ? req.body.importId : undefined;
  const fileName = typeof req.body.importFileName === "string" ? req.body.importFileName.slice(0, 255) : "Manual entry";
  const row = await db.$transaction(async tx => {
    const party = await tx.party.create({ data: { ...input, branchId, organizationId: req.session!.organizationId } });
    await tx.auditEvent.create({ data: { organizationId: req.session!.organizationId, actorId: req.session!.userId, action: "party.created", entityType: "Party", entityId: party.id, metadata: { branchId, ...(importId ? { importId, fileName } : {}) } } });
    return party;
  });
  res.status(201).json(row);
});

app.put("/api/parties/:id", requirePermission("parties.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const input = parseInput(partyInput, req.body);
  const partyId = String(req.params.id);
  const existing = await db.party.findFirst({ where: { id: partyId, organizationId: req.session!.organizationId, branchId, active: true } });
  if (!existing) return res.status(404).json({ error: "Party not found" });
  const row = await db.party.update({ where: { id: existing.id }, data: input });
  await audit(req, "party.updated", "Party", row.id);
  res.json(row);
});

app.get("/api/parties/:id/ledger", async (req, res) => {
  const organizationId = req.session!.organizationId;
  const branchId = requireBranch(req, res); if (!branchId) return;
  const partyId = String(req.params.id);
  const party = await db.party.findFirst({ where: { id: partyId, organizationId, branchId, active: true } });
  if (!party) return res.status(404).json({ error: "Party not found" });
  const invoices = await db.salesInvoice.findMany({
    where: { organizationId, branchId, partyId, status: "POSTED" },
    orderBy: [{ invoiceDate: "desc" }, { createdAt: "desc" }],
    select: { id: true, invoiceNumber: true, invoiceDate: true, grandTotal: true, paidAmount: true, paymentStatus: true },
  });
  const payments = await db.payment.findMany({
    where: { organizationId, branchId, direction: "IN", allocations: { some: { salesInvoice: { partyId } } } },
    orderBy: { paidAt: "desc" },
    include: { allocations: { where: { salesInvoice: { partyId } }, include: { salesInvoice: { select: { id: true, invoiceNumber: true } } } } },
  });
  const creditNotes = await db.creditNote.findMany({
    where: { organizationId, branchId, partyId },
    orderBy: { date: "desc" },
  });
  const invoiceTotal = invoices.reduce((sum, inv) => sum + Number(inv.grandTotal), 0);
  const paidTotal = invoices.reduce((sum, inv) => sum + Number(inv.paidAmount), 0);
  const creditNoteTotal = creditNotes.reduce((sum, cn) => sum + Number(cn.amount), 0);
  const openingBalance = Number(party.openingBalance);
  const balance = Math.round((openingBalance + Math.max(0, invoiceTotal - paidTotal - creditNoteTotal)) * 100) / 100;
  res.json({
    party,
    openingBalance,
    invoiceTotal,
    paidTotal,
    creditNoteTotal,
    balance,
    invoices: invoices.map(inv => ({
      ...inv,
      grandTotal: Number(inv.grandTotal),
      paidAmount: Number(inv.paidAmount),
      balance: Math.max(0, Number(inv.grandTotal) - Number(inv.paidAmount)),
    })),
    payments: payments.map(payment => ({
      id: payment.id,
      mode: payment.mode,
      amount: Number(payment.amount),
      reference: payment.reference,
      paidAt: payment.paidAt,
      allocations: payment.allocations.map(allocation => ({
        invoiceId: allocation.salesInvoiceId,
        invoiceNumber: allocation.salesInvoice.invoiceNumber,
        amount: Number(allocation.amount),
      })),
    })),
    creditNotes: creditNotes.map(cn => ({
      id: cn.id,
      creditNoteNumber: cn.creditNoteNumber,
      date: cn.date,
      amount: Number(cn.amount),
    })),
  });
});

app.post("/api/parties/import", requirePermission("parties.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const contacts = Array.isArray(req.body?.contacts) ? req.body.contacts : [];
  if (!contacts.length) return res.status(400).json({ error: "No contacts found to import" });
  if (contacts.length > 20000) return res.status(400).json({ error: "Maximum 20,000 contacts allowed per import" });
  const existing = await db.party.findMany({ where: { organizationId, branchId, active: true, phone: { not: null } }, select: { phone: true } });
  const existingPhones = new Set(existing.map(row => normalizePhone(row.phone)).filter(Boolean));
  const seen = new Set<string>();
  let invalid = 0; let duplicateInFile = 0; let duplicateInDb = 0;
  const rows: Prisma.PartyCreateManyInput[] = [];
  for (const raw of contacts) {
    const phone = normalizePhone(String(raw?.phone ?? raw?.mobile ?? raw?.Mobile ?? raw?.Phone ?? ""));
    const name = String(raw?.name ?? raw?.Name ?? raw?.["Given Name"] ?? raw?.["Full Name"] ?? raw?.phone ?? "").trim();
    if (!phone || !name) { invalid++; continue; }
    if (seen.has(phone)) { duplicateInFile++; continue; }
    seen.add(phone);
    if (existingPhones.has(phone)) { duplicateInDb++; continue; }
    rows.push({
      organizationId, branchId, type: "CUSTOMER", name: name.slice(0, 120), phone,
      email: String(raw?.email ?? raw?.Email ?? raw?.["E-mail 1 - Value"] ?? "").trim() || undefined,
      address: String(raw?.address ?? raw?.Address ?? raw?.["Address 1 - Formatted"] ?? "").trim() || undefined,
    });
  }
  for (let index = 0; index < rows.length; index += 1000) await db.party.createMany({ data: rows.slice(index, index + 1000) });
  await audit(req, "party.imported", "Party", organizationId, { imported: rows.length, invalid, duplicateInFile, duplicateInDb });
  res.json({ imported: rows.length, skipped: invalid + duplicateInFile + duplicateInDb, invalid, duplicateInFile, duplicateInDb });
});

app.get("/api/products", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const search = String(req.query.search ?? "").trim();
  const limit = req.query.limit ? Number(req.query.limit) : 50000;
  const rows = await db.productVariant.findMany({ where: { active: true, product: { organizationId: req.session!.organizationId, branchId, active: true, ...(search ? { OR: [{ name: { contains: search, mode: "insensitive" } }, { variants: { some: { OR: [{ sku: { contains: search, mode: "insensitive" } }, { barcode: search }] } } }] } : {}) } }, include: { product: { include: { taxRate: true } }, balances: { where: { branchId } } }, take: limit });
  res.json(rows);
});

app.post("/api/products/:id/adjust-stock", requirePermission("products.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const variantId = String(req.params.id);
  const input = parseInput(z.object({ direction: z.enum(["increase", "decrease"]), quantity: z.number().positive().max(99999999999).multipleOf(0.001) }), req.body);
  const result = await db.$transaction(async tx => {
    const variant = await tx.productVariant.findFirst({ where: { id: variantId, active: true, product: { organizationId, branchId, active: true } } });
    if (!variant) return null;
    const quantity = input.direction === "increase" ? input.quantity : -input.quantity;
    const balance = await tx.stockBalance.upsert({ where: { branchId_variantId: { branchId, variantId } }, create: { branchId, variantId, quantity }, update: { quantity: { increment: quantity } } });
    const movement = await tx.stockMovement.create({ data: { branchId, variantId, type: quantity > 0 ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT", quantity, unitCost: variant.purchasePrice, referenceType: "StockAdjustment", referenceId: randomUUID() } });
    await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: "stock.adjusted", entityType: "StockMovement", entityId: movement.id, metadata: { variantId, branchId, quantity, stock: Number(balance.quantity) } } });
    return { stock: Number(balance.quantity) };
  });
  if (!result) return res.status(404).json({ error: "Item not found" });
  res.json(result);
});

app.get("/api/products/:id/sales-history", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const variantId = String(req.params.id);
  const result = await db.$transaction(async tx => {
    const variant = await tx.productVariant.findFirst({
      where: { id: variantId, product: { organizationId, branchId } },
      include: { balances: { where: { branchId } } },
    });
    if (!variant) return null;
    const invoices = await tx.salesInvoice.findMany({
      where: { organizationId, branchId, status: "POSTED", lines: { some: { variantId } } },
      orderBy: [{ invoiceDate: "desc" }, { id: "desc" }],
      select: { id: true, invoiceNumber: true, invoiceDate: true, paymentStatus: true,
        party: { select: { name: true } },
        lines: { where: { variantId }, select: { quantity: true, total: true } } },
    });
    const movements = await tx.stockMovement.findMany({ where: { branchId, variantId, referenceType: "StockAdjustment" }, orderBy: [{ occurredAt: "desc" }, { id: "desc" }] });
    const adjustments = movements.map(row => ({ id: row.id, date: row.occurredAt.toISOString(), quantity: Number(row.quantity) }));
    const transactions = invoices.map(invoice => ({
      id: invoice.id, number: invoice.invoiceNumber, date: invoice.invoiceDate.toISOString(),
      party: invoice.party?.name || "Walk-in Customer", status: invoice.paymentStatus,
      quantity: invoice.lines.reduce((sum, line) => sum + Number(line.quantity), 0),
      amount: invoice.lines.reduce((sum, line) => sum + Number(line.total), 0),
    }));
    return { stock: variant.balances.reduce((sum, balance) => sum + Number(balance.quantity), 0),
      soldQuantity: transactions.reduce((sum, row) => sum + row.quantity, 0),
      salesAmount: transactions.reduce((sum, row) => sum + row.amount, 0), transactions, adjustments };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  if (!result) return res.status(404).json({ error: "Item not found" });
  res.json(result);
});

app.post("/api/products", requirePermission("products.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const input = parseInput(productInput, req.body);
  const row = await db.$transaction(async tx => {
    const tax = await tx.taxRate.upsert({ where: { organizationId_rate: { organizationId: req.session!.organizationId, rate: new Prisma.Decimal(input.taxRate) } }, create: { organizationId: req.session!.organizationId, name: `GST ${input.taxRate}%`, rate: input.taxRate }, update: {} });
    const product = await tx.product.create({ data: { branchId, organizationId: req.session!.organizationId, name: input.name, category: input.category, brand: input.brand, hsnCode: input.hsnCode, taxRateId: tax.id, variants: { create: { sku: input.sku, barcode: input.barcode, size: input.size, color: input.color, purchasePrice: input.purchasePrice, sellingPrice: input.sellingPrice, mrp: input.mrp } } }, include: { variants: true } });
    const variant = product.variants[0];
    if (input.openingStock > 0) { await tx.stockBalance.create({ data: { branchId, variantId: variant.id, quantity: input.openingStock } }); await tx.stockMovement.create({ data: { branchId, variantId: variant.id, type: "OPENING", quantity: input.openingStock, unitCost: input.purchasePrice, referenceType: "Product", referenceId: product.id } }); }
    return product;
  });
  await audit(req, "product.created", "Product", row.id); res.status(201).json(row);
});

app.post("/api/products/bulk", requirePermission("products.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const { items } = parseInput(bulkProductInput, req.body);
  const organizationId = req.session!.organizationId;
  await db.$transaction(async tx => {
    const existing = await tx.productVariant.findMany({ where: { active: true, product: { organizationId, branchId, active: true } }, select: { sku: true } });
    const codes = new Set(existing.map(row => row.sku.toLowerCase()));
    const duplicate = items.find(item => codes.has(item.sku.toLowerCase()));
    if (duplicate) throw new Error("Item code already exists: " + duplicate.sku);
    const taxIds = new Map<number, string>();
    for (const rate of new Set(items.map(item => item.taxRate))) {
      const tax = await tx.taxRate.upsert({ where: { organizationId_rate: { organizationId, rate: new Prisma.Decimal(rate) } }, create: { organizationId, name: "GST " + rate + "%", rate }, update: {} });
      taxIds.set(rate, tax.id);
    }
    for (let offset = 0; offset < items.length; offset += 500) {
      const batch = items.slice(offset, offset + 500).map(item => ({ ...item, productId: randomUUID(), variantId: randomUUID() }));
      await tx.product.createMany({ data: batch.map(item => ({ id: item.productId, organizationId, branchId, name: item.name, category: item.category, brand: item.brand, hsnCode: item.hsnCode, taxRateId: taxIds.get(item.taxRate)! })) });
      await tx.productVariant.createMany({ data: batch.map(item => ({ id: item.variantId, productId: item.productId, sku: item.sku, barcode: item.barcode, size: item.size, color: item.color, purchasePrice: item.purchasePrice, sellingPrice: item.sellingPrice, mrp: item.mrp })) });
      const stocked = batch.filter(item => item.openingStock > 0);
      if (stocked.length) {
        await tx.stockBalance.createMany({ data: stocked.map(item => ({ branchId, variantId: item.variantId, quantity: item.openingStock })) });
        await tx.stockMovement.createMany({ data: stocked.map(item => ({ branchId, variantId: item.variantId, type: "OPENING", quantity: item.openingStock, unitCost: item.purchasePrice, referenceType: "Product", referenceId: item.productId })) });
      }
    }
    await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: "products.bulk_created", entityType: "Product", entityId: branchId, metadata: { count: items.length } } });
  }, { timeout: 60000 });
  res.status(201).json({ count: items.length });
});

app.put("/api/products/:id", requirePermission("products.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const targetId = String(req.params.id || "");
  const organizationId = req.session!.organizationId;
  const input = parseInput(productInput, req.body);

  const variant = await db.productVariant.findFirst({
    where: {
      OR: [{ id: targetId }, { productId: targetId }],
      product: { organizationId, branchId },
    },
    include: { product: true },
  });

  if (!variant) return res.status(404).json({ error: "Item not found" });

  const updated = await db.$transaction(async tx => {
    const tax = await tx.taxRate.upsert({
      where: { organizationId_rate: { organizationId, rate: new Prisma.Decimal(input.taxRate) } },
      create: { organizationId, name: `GST ${input.taxRate}%`, rate: input.taxRate },
      update: {},
    });

    await tx.product.update({
      where: { id: variant.productId },
      data: {
        name: input.name,
        category: input.category,
        brand: input.brand,
        hsnCode: input.hsnCode,
        taxRateId: tax.id,
      },
    });

    const updatedVariant = await tx.productVariant.update({
      where: { id: variant.id },
      data: {
        sku: input.sku,
        barcode: input.barcode,
        size: input.size,
        color: input.color,
        purchasePrice: input.purchasePrice,
        sellingPrice: input.sellingPrice,
        mrp: input.mrp,
      },
    });

    // Bondcraft garment styles use one selling rate across every colour and size.
    // Keep the product's variants aligned when its shared rate is edited.
    const organization = await tx.organization.findUnique({ where: { id: organizationId }, select: { name: true } });
    if (organization?.name.toLocaleLowerCase().includes("bondcraft")) {
      await tx.productVariant.updateMany({
        where: { productId: variant.productId, id: { not: variant.id } },
        data: { purchasePrice: input.purchasePrice, sellingPrice: input.sellingPrice, mrp: input.mrp },
      });
    }

    if (input.openingStock >= 0) {
      await tx.stockBalance.upsert({
        where: { branchId_variantId: { branchId, variantId: variant.id } },
        create: { branchId, variantId: variant.id, quantity: input.openingStock },
        update: { quantity: input.openingStock },
      });
    }

    return updatedVariant;
  });

  await audit(req, "product.updated", "Product", variant.productId);
  res.json(updated);
});

app.delete("/api/products/:id", requirePermission("products.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const targetId = String(req.params.id || "");
  const organizationId = req.session!.organizationId;

  const variant = await db.productVariant.findFirst({
    where: {
      OR: [{ id: targetId }, { productId: targetId }],
      product: { organizationId, branchId },
    },
  });

  if (!variant) return res.status(404).json({ error: "Item not found" });

  await db.productVariant.update({
    where: { id: variant.id },
    data: { active: false },
  });

  await db.product.update({
    where: { id: variant.productId },
    data: { active: false },
  });

  await audit(req, "product.deleted", "Product", variant.productId);
  res.json({ ok: true, message: "Item deleted successfully" });
});

app.post("/api/products/bulk-delete", requirePermission("products.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
  if (!ids.length) return res.status(400).json({ error: "No product IDs provided" });
  const organizationId = req.session!.organizationId;

  const variants = await db.productVariant.findMany({
    where: {
      OR: [{ id: { in: ids } }, { productId: { in: ids } }],
      product: { organizationId, branchId },
    },
  });

  const variantIds = variants.map(v => v.id);
  const productIds = variants.map(v => v.productId);

  await db.productVariant.updateMany({
    where: { id: { in: variantIds } },
    data: { active: false },
  });

  await db.product.updateMany({
    where: { id: { in: productIds } },
    data: { active: false },
  });

  await audit(req, "products.bulk_deleted", "Product", organizationId, { count: variants.length });
  res.json({ ok: true, count: variants.length });
});

app.post("/api/purchases/stock-receipt", requirePermission("products.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const input = parseInput(purchaseStockInput, req.body);
  const organizationId = req.session!.organizationId;
  const variants = await db.productVariant.findMany({
    where: { id: { in: input.lines.map(x => x.variantId) }, product: { organizationId, branchId } },
    include: { product: true },
  });
  if (variants.length !== new Set(input.lines.map(x => x.variantId)).size) return res.status(400).json({ error: "One or more purchase items are invalid" });
  const result = await db.$transaction(async tx => {
    for (const line of input.lines) {
      const variant = variants.find(v => v.id === line.variantId)!;
      await tx.stockBalance.upsert({
        where: { branchId_variantId: { branchId, variantId: line.variantId } },
        create: { branchId, variantId: line.variantId, quantity: line.quantity },
        update: { quantity: { increment: line.quantity } },
      });
      await tx.stockMovement.create({
        data: {
          branchId,
          variantId: line.variantId,
          type: "PURCHASE",
          quantity: line.quantity,
          unitCost: line.unitCost,
          referenceType: "PurchaseInvoice",
          referenceId: input.purchaseNumber,
          occurredAt: input.purchaseDate,
        },
      });
      await audit(req, "purchase.stock_added", "ProductVariant", variant.id, {
        purchaseNumber: input.purchaseNumber,
        partyName: input.partyName,
        itemName: variant.product.name,
        quantity: line.quantity,
      });
    }
    return { ok: true, purchaseNumber: input.purchaseNumber, lines: input.lines.length };
  });
  res.status(201).json(result);
});

app.delete("/api/purchases/stock-receipt/:purchaseNumber", requirePermission("products.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const purchaseNumber = decodeURIComponent(String(req.params.purchaseNumber || ""));
  const movements = await db.stockMovement.findMany({
    where: { branchId, referenceType: "PurchaseInvoice", referenceId: purchaseNumber, type: "PURCHASE" },
    include: { variant: { include: { product: true } } },
  });
  if (!movements.length) return res.status(404).json({ error: "Purchase stock receipt not found" });
  await db.$transaction(async tx => {
    for (const move of movements) {
      const qty = Number(move.quantity);
      const balance = await tx.stockBalance.findUnique({ where: { branchId_variantId: { branchId, variantId: move.variantId } } });
      if (Number(balance?.quantity ?? 0) < qty) throw new Error(`Insufficient stock to delete purchase for ${move.variant.sku}`);
      await tx.stockBalance.update({ where: { branchId_variantId: { branchId, variantId: move.variantId } }, data: { quantity: { decrement: qty } } });
      await tx.stockMovement.create({ data: { branchId, variantId: move.variantId, type: "ADJUSTMENT_OUT", quantity: -qty, unitCost: move.unitCost, referenceType: "PurchaseInvoiceDelete", referenceId: purchaseNumber } });
    }
    await tx.stockMovement.deleteMany({ where: { branchId, referenceType: "PurchaseInvoice", referenceId: purchaseNumber, type: "PURCHASE" } });
    await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: "purchase.deleted", entityType: "PurchaseInvoice", entityId: purchaseNumber, metadata: { purchaseNumber } } });
  });
  res.json({ ok: true, purchaseNumber });
});

app.get("/api/sales", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const partyId = typeof req.query.partyId === "string" ? req.query.partyId : undefined;
  const limit = req.query.limit ? Number(req.query.limit) : 50000;
  const rows = await db.salesInvoice.findMany({ where: { organizationId: req.session!.organizationId, branchId, ...(partyId ? { partyId } : {}) }, include: { party: true, lines: { include: { variant: true } } }, orderBy: [{ invoiceDate: "desc" }, { createdAt: "desc" }], take: partyId ? undefined : limit });
  res.json(rows);
});

app.get("/api/sales/next-number", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const invoiceDate = req.query.invoiceDate ? new Date(String(req.query.invoiceDate)) : new Date();
  const fy = financialYear(invoiceDate);
  const setting = await getInvoiceSetting(organizationId, branchId);
  const prefix = `${setting.invoicePrefix}/${fy}/`;
  const [nextAvailable, sequence] = await Promise.all([
    nextAvailableSalesNumber(db, organizationId, branchId, prefix),
    db.documentSequence.findUnique({ where: { organizationId_branchId_documentType_financialYear: { organizationId, branchId, documentType: "SALES", financialYear: fy } } }),
  ]);
  const nextNumber = Math.max(sequence?.nextNumber ?? 1, nextAvailable);
  res.json({ prefix, number: nextNumber, invoiceNumber: `${prefix}${nextNumber}`, financialYear: fy });
});

app.get("/api/sales/:id", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const row = await db.salesInvoice.findFirst({
    where: { id: String(req.params.id), organizationId: req.session!.organizationId, branchId },
    include: { party: true, lines: { orderBy: { id: "asc" }, include: { variant: true } }, payments: { include: { payment: true } } },
  });
  if (!row) return res.status(404).json({ error: "Sales invoice not found" });
  res.json(row);
});

app.get("/api/sales/:id/history", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  if (!await db.salesInvoice.findFirst({ where: { id: String(req.params.id), organizationId: req.session!.organizationId, branchId } })) return res.status(404).json({ error: "Invoice not found" });
  const events = await db.auditEvent.findMany({
    where: { entityId: String(req.params.id), entityType: "SALES_INVOICE", organizationId: req.session!.organizationId },
    orderBy: { occurredAt: "desc" },
    include: { actor: { select: { name: true } } }
  });
  res.json(events);
});

app.post("/api/sales", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const input = parseInput(invoiceInput, req.body);
  const organizationId = req.session!.organizationId;
  const savedInvoiceInclude = { party: true, lines: { include: { variant: true } }, payments: { include: { payment: true } } };
  // These independent reads can share one wait for a remote database.
  const [party, existing] = await Promise.all([
    input.partyId ? db.party.findFirst({ where: { id: input.partyId, branchId, organizationId, active: true }, select: { id: true } }) : Promise.resolve(null),
    db.salesInvoice.findUnique({ where: { organizationId_branchId_idempotencyKey: { organizationId, branchId, idempotencyKey: input.idempotencyKey } }, include: savedInvoiceInclude }),
  ]);
  if (input.partyId && !party) return res.status(400).json({ error: "Party does not belong to this branch" });
  if (existing) return res.json(existing);
  const [organization, variants, setting] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { name: true, stateCode: true } }),
    db.productVariant.findMany({ where: { id: { in: input.lines.map(x => x.variantId) }, product: { organizationId, branchId } }, include: { product: { include: { taxRate: true } } } }),
    getInvoiceSetting(organizationId, branchId),
  ]);
  if (variants.length !== new Set(input.lines.map(x => x.variantId)).size) return res.status(400).json({ error: "One or more variants are invalid" });
  const isBondcraft = organization.name.toLocaleLowerCase().includes("bondcraft");
  const variantsById = new Map(variants.map(variant => [variant.id, variant]));
  const isInterState = input.placeOfSupply !== organization.stateCode;
  const lineBaseBeforeInvoiceDiscount = input.lines.reduce((sum, line) => sum + Math.max(0, line.quantity * line.unitPrice - line.discount), 0);
  const calculated = input.lines.map(line => {
    const v = variantsById.get(line.variantId)!;
    const baseTaxable = round2(Math.max(0, line.quantity * line.unitPrice - line.discount));
    const invoiceDiscountShare = lineBaseBeforeInvoiceDiscount > 0 ? input.invoiceDiscount * (baseTaxable / lineBaseBeforeInvoiceDiscount) : 0;
    const taxable = round2(Math.max(0, baseTaxable - invoiceDiscountShare));
    const rate = Number(line.taxRate ?? v.product.taxRate.rate);
    const tax = round2(taxable * rate / 100);
    return { input: line, v, taxable, rate, cgst: isInterState ? 0 : round2(tax / 2), sgst: isInterState ? 0 : round2(tax / 2), igst: isInterState ? tax : 0, total: round2(taxable + tax) };
  });
  const lineSubtotal = round2(calculated.reduce((s, x) => s + x.input.quantity * x.input.unitPrice, 0));
  const lineDiscount = round2(calculated.reduce((s, x) => s + x.input.discount, 0));
  const lineTaxable = round2(calculated.reduce((s, x) => s + x.taxable, 0));
  const grandTotal = Math.max(0, round2(calculated.reduce((s, x) => s + x.total, 0) + input.additionalCharges - input.couponDiscount));
  const finalPaidAmount = input.markFullyPaid ? grandTotal : round2(Math.min(input.paidAmount, grandTotal));
  validateSplit(input.paymentBreakdown, finalPaidAmount);
  const row = await runSalesTransaction(options => db.$transaction(async tx => {
    // Check and decrement once per variant, using current stock in the same
    // transaction. Duplicate item lines cannot oversell the available balance.
    const quantities = new Map<string, number>();
    for (const line of calculated) quantities.set(line.v.id, Math.round(((quantities.get(line.v.id) ?? 0) + line.input.quantity) * 1000) / 1000);
    for (const [variantId, quantity] of [...quantities].sort(([a], [b]) => a.localeCompare(b))) {
      const updated = await tx.stockBalance.updateMany({
        where: { branchId, variantId, quantity: { gte: quantity } },
        data: { quantity: { decrement: quantity } },
      });
      if (updated.count !== 1) throw new Error(`Insufficient stock for ${variantsById.get(variantId)!.sku}`);
    }
    const fy = financialYear(input.invoiceDate);
    const prefix = `${setting.invoicePrefix}/${fy}/`;
    const nextAvailable = await nextAvailableSalesNumber(tx, organizationId, branchId, prefix);
    const sequence = await tx.documentSequence.upsert({
      where: { organizationId_branchId_documentType_financialYear: { organizationId, branchId, documentType: "SALES", financialYear: fy } },
      create: { organizationId, branchId, documentType: "SALES", financialYear: fy, prefix, nextNumber: nextAvailable + 1 },
      update: { nextNumber: { increment: 1 } }
    });
    const seqNum = sequence.nextNumber - 1;
    const numToUse = Math.max(seqNum, nextAvailable);
    if (sequence.nextNumber <= numToUse) {
      await tx.documentSequence.update({
        where: { id: sequence.id },
        data: { nextNumber: numToUse + 1 }
      });
    }
    const number = `${prefix}${numToUse}`;
    const invoice = await tx.salesInvoice.create({ data: { organizationId, branchId, partyId: input.partyId, invoiceNumber: number, invoiceDate: input.invoiceDate, status: "POSTED", paymentStatus: paymentStatus(finalPaidAmount, grandTotal), placeOfSupply: input.placeOfSupply, subtotal: lineSubtotal, discountTotal: round2(lineDiscount + input.invoiceDiscount), invoiceDiscount: input.invoiceDiscount, couponDiscount: input.couponDiscount, additionalCharges: input.additionalCharges, taxableTotal: lineTaxable, cgstTotal: calculated.reduce((s,x)=>s+x.cgst,0), sgstTotal: calculated.reduce((s,x)=>s+x.sgst,0), igstTotal: calculated.reduce((s,x)=>s+x.igst,0), grandTotal, paidAmount: finalPaidAmount, notes: input.notes, idempotencyKey: input.idempotencyKey, postedAt: new Date(), lines: { createMany: { data: calculated.map(x => ({ variantId: x.v.id, itemName: isBondcraft ? invoiceVariantLabel(x.v.product.name, x.v.color, x.v.size) : x.v.product.name, sku: x.v.sku, hsnCode: x.v.product.hsnCode ?? "", quantity: x.input.quantity, unitPrice: x.input.unitPrice, mrp: x.input.mrp ?? x.v.mrp, purchasePriceAtSale: x.v.purchasePrice, totalCostAtSale: Number(x.v.purchasePrice) * x.input.quantity, discount: x.input.discount, taxableAmount: x.taxable, taxRate: x.rate, cgst: x.cgst, sgst: x.sgst, igst: x.igst, total: x.total })) } } } });
    await tx.stockMovement.createMany({ data: calculated.map(x => ({ branchId, variantId: x.v.id, type: "SALE" as const, quantity: -x.input.quantity, referenceType: "SalesInvoice", referenceId: invoice.id })) });
    for (const part of input.paymentBreakdown ?? [{ mode: input.paymentMode, amount: finalPaidAmount }]) {
      if (part.amount <= 0) continue;
      const payment = await tx.payment.create({ data: { organizationId, branchId, direction: "IN", mode: part.mode, amount: part.amount } });
      await tx.paymentAllocation.create({ data: { paymentId: payment.id, salesInvoiceId: invoice.id, amount: part.amount } });
    }
    await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: "sales.posted", entityType: "SalesInvoice", entityId: invoice.id, metadata: { invoiceNumber: number } } });
    return tx.salesInvoice.findUniqueOrThrow({ where: { id: invoice.id }, include: savedInvoiceInclude });
  }, options)).catch(async error => {
    // A concurrent retry may encounter a duplicate key or depleted stock after
    // the first request commits. A lost commit response is also recoverable.
    const committed = await db.salesInvoice.findUnique({ where: { organizationId_branchId_idempotencyKey: { organizationId, branchId, idempotencyKey: input.idempotencyKey } }, include: savedInvoiceInclude }).catch(() => null);
    if (committed) return committed;
    throw error;
  });
  res.status(201).json(row);
});

app.patch("/api/sales/:id/details", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const input = parseInput(z.object({ invoiceDate: z.coerce.date(), notes: z.string() }).strict(), req.body);
  const organizationId = req.session!.organizationId;
  const invoiceId = String(req.params.id);
  const invoice = await db.$transaction(async tx => {
    const previous = await tx.salesInvoice.findFirst({ where: { id: invoiceId, organizationId, branchId } });
    if (!previous) return null;
    if (previous.status === "CANCELLED") throw new Error("Cancelled invoice cannot be edited");
    const updated = await tx.salesInvoice.update({
      where: { id: previous.id },
      data: { invoiceDate: input.invoiceDate, notes: input.notes },
      include: { party: true, lines: { include: { variant: true } }, payments: { include: { payment: true } } },
    });
    await tx.auditEvent.create({ data: {
      organizationId, actorId: req.session!.userId, action: "sales.updated", entityType: "SalesInvoice", entityId: previous.id,
      metadata: { invoiceNumber: previous.invoiceNumber, previousDate: previous.invoiceDate.toISOString(), invoiceDate: input.invoiceDate.toISOString(), previousNotes: previous.notes, notes: input.notes },
    } });
    return updated;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  if (!invoice) return res.status(404).json({ error: "Sales invoice not found" });
  res.json(invoice);
});

app.put("/api/sales/:id", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const input = parseInput(invoiceInput, { ...req.body, idempotencyKey: String(req.body?.idempotencyKey || `edit-${req.params.id}`) });
  const organizationId = req.session!.organizationId;
  const invoiceId = String(req.params.id || "");
  const oldInvoice = await db.salesInvoice.findFirst({
    where: { id: invoiceId, organizationId, branchId },
    include: { lines: true, payments: true },
  });
  if (!oldInvoice) return res.status(404).json({ error: "Sales invoice not found" });
  if (oldInvoice.status === "CANCELLED") return res.status(400).json({ error: "Cancelled invoice cannot be edited" });

  const organization = await db.organization.findUniqueOrThrow({ where: { id: organizationId } });
  const isBondcraft = organization.name.toLocaleLowerCase().includes("bondcraft");
  const variants = await db.productVariant.findMany({ where: { id: { in: input.lines.map(x => x.variantId) }, product: { organizationId, branchId } }, include: { product: { include: { taxRate: true } } } });
  if (variants.length !== new Set(input.lines.map(x => x.variantId)).size) return res.status(400).json({ error: "One or more variants are invalid" });
  const isInterState = input.placeOfSupply !== organization.stateCode;
  const lineBaseBeforeInvoiceDiscount = input.lines.reduce((sum, line) => sum + Math.max(0, line.quantity * line.unitPrice - line.discount), 0);
  const calculated = input.lines.map(line => {
    const v = variants.find(x => x.id === line.variantId)!;
    const baseTaxable = round2(Math.max(0, line.quantity * line.unitPrice - line.discount));
    const invoiceDiscountShare = lineBaseBeforeInvoiceDiscount > 0 ? input.invoiceDiscount * (baseTaxable / lineBaseBeforeInvoiceDiscount) : 0;
    const taxable = round2(Math.max(0, baseTaxable - invoiceDiscountShare));
    const rate = Number(line.taxRate ?? v.product.taxRate.rate);
    const tax = round2(taxable * rate / 100);
    return { input: line, v, taxable, rate, cgst: isInterState ? 0 : round2(tax / 2), sgst: isInterState ? 0 : round2(tax / 2), igst: isInterState ? tax : 0, total: round2(taxable + tax) };
  });
  const lineSubtotal = round2(calculated.reduce((s, x) => s + x.input.quantity * x.input.unitPrice, 0));
  const lineDiscount = round2(calculated.reduce((s, x) => s + x.input.discount, 0));
  const lineTaxable = round2(calculated.reduce((s, x) => s + x.taxable, 0));
  const grandTotal = Math.max(0, round2(calculated.reduce((s, x) => s + x.total, 0) + input.additionalCharges - input.couponDiscount));

  const calculatedGrandTotal = grandTotal;

  const savedInvoice = await db.$transaction(async tx => {
    // Read receipts inside the transaction to protect concurrent payment edits.
    const oldInvoice = await tx.salesInvoice.findFirstOrThrow({
      where: { id: invoiceId, organizationId, branchId },
      include: { lines: true, payments: { include: { payment: true } } },
    });
    if (oldInvoice.status === "CANCELLED") throw new Error("Cancelled invoice cannot be edited");
    const changes = planInvoiceEdit(oldInvoice, input);
    // Use the committed invoice total for payment-only edits, preserving
    // historical totals even if product defaults have since changed.
    const grandTotal = changes.linesChanged ? calculatedGrandTotal
      : changes.totalsChanged ? Math.max(0, round2(oldInvoice.lines.reduce((sum, line) => sum + Number(line.total), 0) + input.additionalCharges - input.couponDiscount))
      : Number(oldInvoice.grandTotal);
    // Settle the authoritative total, including any per-line rounding difference.
    const finalPaidAmount = input.markFullyPaid ? grandTotal : round2(Math.min(grandTotal, input.paidAmount));
    validateSplit(input.paymentBreakdown, finalPaidAmount);
    const linkedPaid = round2(oldInvoice.payments.reduce((sum, p) => sum + Number(p.amount), 0));
    const existingPaymentTotal = Math.max(Number(oldInvoice.paidAmount), linkedPaid);
    const newlyReceived = round2(Math.max(0, finalPaidAmount - existingPaymentTotal));
    const paymentCorrections: { paymentId: string; allocationId: string; before: number; after: number }[] = [];
    let reduction = round2(Math.max(0, linkedPaid - finalPaidAmount));
    // Reduce only this invoice's share of each receipt, retaining zero rows
    // and audit history. Never guess links for imported, unallocated receipts.
    const allocations = [...oldInvoice.payments].sort((a, b) => b.payment.paidAt.getTime() - a.payment.paidAt.getTime());
    const modeTotals = new Map<string, number>();
    for (const allocation of allocations) modeTotals.set(allocation.payment.mode, round2((modeTotals.get(allocation.payment.mode) || 0) + Number(allocation.amount)));
    const targets = input.paymentBreakdown && new Map(input.paymentBreakdown.map(part => [part.mode as string, part.amount]));
    if (targets && round2(Number(oldInvoice.paidAmount)) !== linkedPaid) throw new Error('This older invoice has unlinked payments. Reconcile its receipts before changing payment modes.');
    for (const allocation of allocations) {
      const mode = allocation.payment.mode;
      if (targets) reduction = round2(Math.max(0, (modeTotals.get(mode) || 0) - (targets.get(mode) || 0)));
      if (reduction <= 0) { if (targets) continue; else break; }
      const before = Number(allocation.amount);
      const decrease = Math.min(before, reduction);
      if (decrease <= 0) continue;
      const payment = await tx.payment.findFirstOrThrow({ where: { id: allocation.paymentId, organizationId, branchId, direction: "IN" } });
      if (Number(payment.amount) < decrease) throw new Error("Payment records are inconsistent; review the linked receipt before correcting this invoice.");
      const after = round2(before - decrease);
      await tx.paymentAllocation.update({ where: { id: allocation.id }, data: { amount: after } });
      await tx.payment.update({ where: { id: payment.id }, data: { amount: { decrement: decrease } } });
      paymentCorrections.push({ paymentId: payment.id, allocationId: allocation.id, before, after });
      reduction = round2(reduction - decrease);
      modeTotals.set(mode, round2((modeTotals.get(mode) || 0) - decrease));
    }
    if (changes.stockChanged) {
      for (const line of oldInvoice.lines) {
        const qty = Number(line.quantity);
        await tx.stockBalance.upsert({
          where: { branchId_variantId: { branchId, variantId: line.variantId } },
          update: { quantity: { increment: qty } },
          create: { branchId, variantId: line.variantId, quantity: qty },
        });
      }

      for (const [variantId, quantity] of changes.newQuantities) {
        const balance = await tx.stockBalance.findUnique({ where: { branchId_variantId: { branchId, variantId } } });
        const stock = Number(balance?.quantity ?? 0);
        if (stock < quantity) throw new Error(`Insufficient stock for ${variants.find(v => v.id === variantId)!.sku}`);
      }
      await tx.stockMovement.deleteMany({ where: { branchId, referenceType: "SalesInvoice", referenceId: oldInvoice.id, type: "SALE" } });
    }

    // Preserve receipt rows; corrections are recorded in the audit event.
    if (changes.linesChanged) await tx.salesInvoiceLine.deleteMany({ where: { invoiceId: oldInvoice.id } });

    await tx.salesInvoice.update({
      where: { id: oldInvoice.id },
      data: {
        partyId: input.partyId,
        invoiceDate: input.invoiceDate,
        paymentStatus: paymentStatus(finalPaidAmount, grandTotal),
        placeOfSupply: input.placeOfSupply,
        ...(changes.linesChanged ? {
          subtotal: lineSubtotal,
          discountTotal: round2(lineDiscount + input.invoiceDiscount),
          invoiceDiscount: input.invoiceDiscount,
          taxableTotal: lineTaxable,
          cgstTotal: calculated.reduce((s, x) => s + x.cgst, 0),
          sgstTotal: calculated.reduce((s, x) => s + x.sgst, 0),
          igstTotal: calculated.reduce((s, x) => s + x.igst, 0),
        } : {}),
        ...(changes.totalsChanged ? {
          additionalCharges: input.additionalCharges,
          couponDiscount: input.couponDiscount,
          grandTotal,
        } : {}),
        paidAmount: finalPaidAmount,
        notes: input.notes,
        lines: changes.linesChanged ? { createMany: { data: calculated.map(x => ({ variantId: x.v.id, itemName: isBondcraft ? invoiceVariantLabel(x.v.product.name, x.v.color, x.v.size) : x.v.product.name, sku: x.v.sku, hsnCode: x.v.product.hsnCode ?? "", quantity: x.input.quantity, unitPrice: x.input.unitPrice, mrp: x.input.mrp ?? x.v.mrp, purchasePriceAtSale: x.v.purchasePrice, totalCostAtSale: Number(x.v.purchasePrice) * x.input.quantity, discount: x.input.discount, taxableAmount: x.taxable, taxRate: x.rate, cgst: x.cgst, sgst: x.sgst, igst: x.igst, total: x.total })) } } : undefined,
      },
    });
    if (changes.stockChanged) {
      for (const x of calculated) {
        await tx.stockBalance.update({ where: { branchId_variantId: { branchId, variantId: x.v.id } }, data: { quantity: { decrement: x.input.quantity } } });
      }
      await tx.stockMovement.createMany({ data: calculated.map(x => ({ branchId, variantId: x.v.id, type: "SALE" as const, quantity: -x.input.quantity, referenceType: "SalesInvoice", referenceId: oldInvoice.id })) });
    }
    const additions = targets ? [...targets].map(([mode, amount]) => ({ mode, amount: round2(Math.max(0, amount - (modeTotals.get(mode) || 0))) })) : [{ mode: input.paymentMode, amount: newlyReceived }];
    for (const part of additions) {
      if (part.amount <= 0) continue;
      const payment = await tx.payment.create({ data: { organizationId, branchId, direction: "IN", mode: part.mode, amount: part.amount } });
      await tx.paymentAllocation.create({ data: { paymentId: payment.id, salesInvoiceId: oldInvoice.id, amount: part.amount } });
    }
    await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: "sales.updated", entityType: "SalesInvoice", entityId: oldInvoice.id, metadata: { invoiceNumber: oldInvoice.invoiceNumber, previousTotal: Number(oldInvoice.grandTotal), total: grandTotal, previousPaidAmount: Number(oldInvoice.paidAmount), paidAmount: finalPaidAmount, paymentCorrections, unlinkedPaidCorrection: round2(Math.max(0, existingPaymentTotal - linkedPaid) - Math.max(0, finalPaidAmount - linkedPaid - newlyReceived)) } } });
    return tx.salesInvoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { party: true, lines: { include: { variant: true } }, payments: { include: { payment: true } } } });
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    // Editing also reconciles stock and receipts; Prisma's default 5s can
    // expire before the final read, rolling back an otherwise valid update.
    timeout: 30_000,
  });

  if (req.query.response === "invoice") return res.json(savedInvoice);
  const rows = await db.salesInvoice.findMany({ where: { organizationId, branchId }, include: { party: true, lines: { include: { variant: true } } }, orderBy: { invoiceDate: "desc" }, take: 50000 });
  res.json(rows);
});

app.delete("/api/sales/:id", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organizationId = req.session!.organizationId;
  try {
    await db.$transaction(async tx => {
      const invoice = await tx.salesInvoice.findFirst({ where: { id: String(req.params.id), organizationId, branchId }, include: { creditNotes: true, payments: { include: { payment: true } } } });
      if (!invoice) throw new Error("Invoice not found or already deleted. Reload the list.");
      if (invoice.creditNotes.length) throw new Error("This invoice has linked credit notes. Resolve those before deleting it.");
      // Deleting a bill does not represent returned goods; preserve stock and movement history.
      for (const allocation of invoice.payments) {
        const payment = allocation.payment;
        if (payment.organizationId !== organizationId || payment.branchId !== branchId || Number(payment.amount) < Number(allocation.amount)) throw new Error("Payment history requires review before deletion.");
        await tx.paymentAllocation.delete({ where: { id: allocation.id } });
        const remaining = Number(payment.amount) - Number(allocation.amount);
        if (remaining > 0) await tx.payment.update({ where: { id: payment.id }, data: { amount: { decrement: allocation.amount } } });
        else await tx.payment.delete({ where: { id: payment.id } });
      }
      await tx.salesInvoice.delete({ where: { id: invoice.id } });
      await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: "sales.deleted", entityType: "SalesInvoice", entityId: invoice.id, metadata: { before: JSON.parse(JSON.stringify(invoice)) } } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
    res.json({ ok: true });
  } catch (error) { res.status(409).json({ error: error instanceof Error ? error.message : "Invoice deletion failed. Reload and retry." }); }
});

app.get("/api/settings/business", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organization = await db.organization.findUniqueOrThrow({ where: { id: req.session!.organizationId } });
  const branch = await db.branch.findFirstOrThrow({ where: { id: branchId, organizationId: organization.id } });
  res.json({ name: organization.name, phone: organization.phone || "", gstin: organization.gstin || "", pan: organization.pan || "", stateCode: organization.stateCode, branchAddress: branch.address || "", branchPhone: branch.phone || "" });
});

app.put("/api/settings/business", requirePermission("*"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const schema = z.object({ name: z.string().trim().min(2).max(160), phone: z.string().trim().max(20), gstin: z.string().trim().toUpperCase().refine(v => !v || /^[0-9]{2}[A-Z0-9]{13}$/.test(v), "GSTIN must contain 15 characters"), pan: z.string().trim().toUpperCase().refine(v => !v || /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v), "Invalid PAN format"), stateCode: z.string().regex(/^\d{2}$/), branchAddress: z.string().trim().max(500), branchPhone: z.string().trim().max(20) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const {branchAddress, branchPhone, ...profile} = parsed.data;
  const organizationId = req.session!.organizationId;
  await db.$transaction(async tx => {
    await tx.organization.update({ where: { id: organizationId }, data: profile });
    await tx.branch.update({ where: { id: branchId, organizationId }, data: { address: branchAddress, phone: branchPhone } });
    await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: "business.settings_updated", entityType: "Organization", entityId: organizationId, metadata: { branchId } } });
  });
  res.json(parsed.data);
});


app.post("/api/sales/:id/cancel", requirePermission("sales.write"), async (req, res) => {
  return res.status(409).json({ error: "Direct cancellation is disabled for saved sales invoices to prevent incorrect stock restoration. Use Edit for corrections." });
});

app.get("/api/payments/in", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const rows = await db.payment.findMany({
    where: { organizationId: req.session!.organizationId, branchId, direction: "IN", reference: { contains: "\"paymentNumber\"" } },
    include: { allocations: { include: { salesInvoice: { include: { party: true } } } } },
    orderBy: { paidAt: "desc" },
    take: 50000,
  });
  res.json(rows);
});

app.get("/api/payments/in/next-number", async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const paidAt = req.query.paidAt ? new Date(String(req.query.paidAt)) : new Date();
  const fy = financialYear(paidAt);
  const count = await db.payment.count({
    where: {
      organizationId: req.session!.organizationId,
      branchId,
      direction: "IN",
      reference: { contains: "\"paymentNumber\"" },
      paidAt: {
        gte: new Date(paidAt.getMonth() >= 3 ? paidAt.getFullYear() : paidAt.getFullYear() - 1, 3, 1),
        lt: new Date(paidAt.getMonth() >= 3 ? paidAt.getFullYear() + 1 : paidAt.getFullYear(), 3, 1),
      },
    },
  });
  const prefix = `HB/PI/${fy}/`;
  const number = count + 1;
  res.json({ prefix, number, paymentNumber: `${prefix}${number}`, financialYear: fy });
});

app.post("/api/payments/in", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const amount = Number(req.body?.amount ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: "Amount must be greater than zero" });
  const organizationId = req.session!.organizationId;
  const allocations = Array.isArray(req.body?.allocations) ? req.body.allocations : [];
  const reference = JSON.stringify({
    paymentNumber: String(req.body?.paymentNumber ?? ""),
    prefix: String(req.body?.prefix ?? ""),
    number: String(req.body?.number ?? ""),
    partyName: String(req.body?.partyName ?? ""),
    partyPhone: String(req.body?.partyPhone ?? ""),
    discount: Number(req.body?.discount ?? 0),
    notes: String(req.body?.reference ?? req.body?.notes ?? "").trim(),
  });
  const row = await db.$transaction(async tx => {
    const payment = await tx.payment.create({
      data: {
        organizationId,
        branchId,
        direction: "IN",
        mode: String(req.body?.mode ?? "Cash"),
        amount,
        reference,
        paidAt: req.body?.paidAt ? new Date(String(req.body.paidAt)) : new Date(),
      },
    });
    for (const raw of allocations) {
      const salesInvoiceId = String(raw?.salesInvoiceId ?? "");
      const allocationAmount = Number(raw?.amount ?? 0);
      if (!salesInvoiceId || !Number.isFinite(allocationAmount) || allocationAmount <= 0) continue;
      const invoice = await tx.salesInvoice.findFirst({ where: { id: salesInvoiceId, organizationId, branchId } });
      if (!invoice) continue;
      const safeAmount = Math.min(allocationAmount, Number(invoice.grandTotal) - Number(invoice.paidAmount));
      if (safeAmount <= 0) continue;
      const nextPaid = Number(invoice.paidAmount) + safeAmount;
      await tx.paymentAllocation.create({ data: { paymentId: payment.id, salesInvoiceId, amount: safeAmount } });
      await tx.salesInvoice.update({
        where: { id: invoice.id },
        data: { paidAmount: nextPaid, paymentStatus: paymentStatus(nextPaid, Number(invoice.grandTotal)) },
      });
    }
    return tx.payment.findUniqueOrThrow({
      where: { id: payment.id },
      include: { allocations: { include: { salesInvoice: { include: { party: true } } } } },
    });
  });
  await audit(req, "payment_in.created", "Payment", row.id, { amount, mode: row.mode });
  res.status(201).json(row);
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof ZodError) return res.status(400).json({ error: "Validation failed", details: error.issues });
  console.error(error); res.status(500).json({ error: error instanceof Error ? error.message : "Unexpected server error" });
});
const creditNoteInput = z.object({
  partyId: z.string(),
  salesInvoiceId: z.string(),
  date: z.coerce.date(),
  amount: z.number().min(0),
  notes: z.string().optional(),
  lines: z.array(z.object({
    variantId: z.string(),
    itemName: z.string(),
    quantity: z.number().min(0),
    unitPrice: z.number().min(0),
    taxRate: z.number().min(0),
    total: z.number().min(0)
  }))
});

app.post("/api/credit-notes", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const input = parseInput(creditNoteInput, req.body);
  
  const inv = await db.salesInvoice.findFirst({ where: { id: input.salesInvoiceId, organizationId, branchId }});
  if (!inv) return res.status(404).json({ error: "Original invoice not found" });

  if (input.partyId !== inv.partyId) return res.status(400).json({ error: "Credit note party must match invoice" });
  const variants = await db.productVariant.count({ where: { id: { in: input.lines.map(l => l.variantId) }, product: { organizationId, branchId } } });
  if (variants !== new Set(input.lines.map(l => l.variantId)).size) return res.status(400).json({ error: "Invalid branch items" });
  const creditNote = await db.$transaction(async tx => {
    const fy = financialYear(input.date);
    const sequence = await tx.documentSequence.upsert({
      where: { organizationId_branchId_documentType_financialYear: { organizationId, branchId, documentType: "CN", financialYear: fy } },
      create: { organizationId, branchId, documentType: "CN", financialYear: fy, prefix: `HB/CN/${fy}/`, nextNumber: 2 },
      update: { nextNumber: { increment: 1 } },
    });
    const num = `${sequence.prefix}${sequence.nextNumber - 1}`;
    const cn = await tx.creditNote.create({
      data: {
        organizationId,
        branchId,
        partyId: input.partyId,
        salesInvoiceId: input.salesInvoiceId,
        creditNoteNumber: num,
        date: input.date,
        amount: input.amount,
        notes: input.notes,
        lines: {
          create: input.lines.map(line => ({
            variantId: line.variantId,
            itemName: line.itemName,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            taxRate: line.taxRate,
            total: line.total
          }))
        }
      }
    });

    for (const line of input.lines) {
      if (line.quantity > 0) {
        await tx.stockBalance.upsert({
          where: { branchId_variantId: { branchId, variantId: line.variantId } },
          update: { quantity: { increment: line.quantity } },
          create: { branchId, variantId: line.variantId, quantity: line.quantity },
        });
        await tx.stockMovement.create({
          data: {
            branchId,
            variantId: line.variantId,
            type: "ADJUSTMENT_IN",
            quantity: line.quantity,
            referenceType: "CreditNote",
            referenceId: cn.id
          }
        });
      }
    }
    
    await tx.auditEvent.create({ data: { organizationId, actorId: req.session!.userId, action: "creditnote.created", entityType: "CreditNote", entityId: cn.id, metadata: { creditNoteNumber: num } } });
    return cn;
  });

  res.json(creditNote);
});

// --- EXPENSES API ---
app.get("/api/expenses", async (req, res) => {
  const branchId = requireBranch(req, res);
  if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const rows = await db.expense.findMany({
    where: { organizationId, branchId },
    orderBy: { expenseDate: "desc" },
  });
  res.json(rows);
});

app.post("/api/expenses", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res);
  if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const input = parseInput(expenseInput, req.body);

  const expense = await db.$transaction(async tx => {
    const exp = await tx.expense.create({
      data: {
        organizationId,
        branchId,
        category: input.category,
        amount: input.amount,
        paymentMode: input.paymentMode,
        paidTo: input.paidTo,
        notes: input.notes,
        expenseDate: input.expenseDate,
      },
    });

    await tx.payment.create({
      data: {
        organizationId,
        branchId,
        direction: "OUT",
        mode: input.paymentMode,
        amount: input.amount,
        reference: `Expense: ${input.category}${input.paidTo ? ` (${input.paidTo})` : ""}`,
        paidAt: input.expenseDate,
      },
    });

    await tx.auditEvent.create({
      data: {
        organizationId,
        actorId: req.session!.userId,
        action: "expense.created",
        entityType: "Expense",
        entityId: exp.id,
        metadata: { category: input.category, amount: input.amount, paymentMode: input.paymentMode },
      },
    });

    return exp;
  });

  res.status(201).json(expense);
});

app.put("/api/expenses/:id", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res);
  if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const input = parseInput(expenseInput, req.body);
  const result = await db.$transaction(async tx => {
    const expense = await tx.expense.findFirst({ where: { id: String(req.params.id), organizationId, branchId } });
    if (!expense) return { error: "Expense not found", status: 404 } as const;
    const paymentChanged = Number(expense.amount) !== input.amount || expense.paymentMode !== input.paymentMode || expense.expenseDate.getTime() !== input.expenseDate.getTime() || expense.category !== input.category || (expense.paidTo || "") !== (input.paidTo || "");
    if (paymentChanged) {
      const payments = await tx.payment.findMany({ where: {
        organizationId, branchId, direction: "OUT", mode: expense.paymentMode,
        amount: expense.amount, paidAt: expense.expenseDate,
        reference: `Expense: ${expense.category}${expense.paidTo ? ` (${expense.paidTo})` : ""}`,
      }, take: 2 });
      if (payments.length !== 1) return { error: "Cannot identify the original expense payment uniquely. Please reconcile its payment entry before editing.", status: 409 } as const;
      await tx.payment.update({ where: { id: payments[0].id }, data: {
        amount: input.amount, mode: input.paymentMode, paidAt: input.expenseDate,
        reference: `Expense: ${input.category}${input.paidTo ? ` (${input.paidTo})` : ""}`,
      } });
    }
    const updated = await tx.expense.update({ where: { id: expense.id }, data: input });
    await tx.auditEvent.create({ data: {
      organizationId, actorId: req.session!.userId, action: "expense.updated",
      entityType: "Expense", entityId: expense.id,
      metadata: { category: input.category, amount: input.amount, paymentMode: input.paymentMode },
    } });
    return { expense: updated };
  });
  if ("error" in result) return res.status(result.status!).json({ error: result.error });
  res.json(result.expense);
});

app.delete("/api/expenses/:id", requirePermission("sales.write"), async (req, res) => {
  const branchId = requireBranch(req, res);
  if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const expense = await db.expense.findFirst({
    where: { id: String(req.params.id), organizationId, branchId },
  });
  if (!expense) return res.status(404).json({ error: "Expense not found" });
  await db.expense.delete({ where: { id: expense.id } });
  await audit(req, "expense.deleted", "Expense", expense.id);
  res.json({ ok: true });
});

// --- BACKUP & RESTORE API ---
async function generateFullBackupData(organizationId: string) {
  const [
    branches, users, parties, products, taxRates, stockBalances, stockMovements,
    invoices, invoiceLines, payments, expenses, invoiceSetting, paymentAllocations, vouchers
  ] = await Promise.all([
    db.branch.findMany({ where: { organizationId } }),
    db.user.findMany({ where: { organizationId }, select: { id: true, name: true, email: true, phone: true, roleId: true } }),
    db.party.findMany({ where: { organizationId } }),
    db.product.findMany({ where: { organizationId }, include: { variants: true } }),
    db.taxRate.findMany({ where: { organizationId } }),
    db.stockBalance.findMany({ where: { branch: { organizationId } } }),
    db.stockMovement.findMany({ where: { branch: { organizationId } } }),
    db.salesInvoice.findMany({ where: { organizationId }, include: { lines: true } }),
    db.salesInvoiceLine.findMany({ where: { invoice: { organizationId } } }),
    db.payment.findMany({ where: { organizationId } }),
    db.expense.findMany({ where: { organizationId } }),
    db.invoiceSetting.findMany({ where: { organizationId } }),
    db.paymentAllocation.findMany({ where: { payment: { organizationId } } }),
    db.voucher.findMany({ where: { organizationId } }),
  ]);

  return {
    version: "1.0",
    createdAt: new Date().toISOString(),
    organizationId,
    data: {
      branches, users, parties, products, taxRates, stockBalances, stockMovements,
      invoices, invoiceLines, payments, expenses, invoiceSetting, paymentAllocations, vouchers
    }
  };
}

app.get("/api/backup/export", requirePermission("*"), async (req, res) => {
  const organizationId = req.session!.organizationId;
  const backup = await generateFullBackupData(organizationId);
  res.json(backup);
});

app.post("/api/backup/restore", requirePermission("*"), async (req, res) => {
  const branchId = requireBranch(req, res); if (!branchId) return;
  const organizationId = req.session!.organizationId;
  const { backupData, doubleConfirmation, understandingText } = req.body;

  if (!doubleConfirmation || understandingText !== "RESTORE" || !backupData || !backupData.data) {
    return res.status(400).json({ error: "Safety verification failed. Please double confirm with 'RESTORE'." });
  }

  // Step 1: Create Auto Pre-Restore Backup
  if (backupData.organizationId !== organizationId) return res.status(403).json({ error: 'Backup belongs to another organisation' });
  const restoreParties = backupData.data.parties;
  if (Array.isArray(restoreParties)) {
    const ids = restoreParties.map((p: any) => String(p.id));
    const foreign = await db.party.count({ where: { id: { in: ids }, OR: [{ organizationId: { not: organizationId } }, { branchId: { not: branchId } }] } });
    if (foreign || restoreParties.some((p: any) => p.organizationId !== organizationId || p.branchId !== branchId)) return res.status(403).json({ error: 'Backup contains records outside this workspace' });
  }
  try {
    const preBackup = await generateFullBackupData(organizationId);
    const backupsDir = path.join(process.cwd(), "backups");
    if (!fs.existsSync(backupsDir)) fs.mkdirSync(backupsDir, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    fs.writeFileSync(path.join(backupsDir, `pre-restore-${timestamp}.json`), JSON.stringify(preBackup, null, 2));
  } catch (err: any) {
    console.error("Pre-restore backup failed:", err);
  }

  // Step 2: Restore Data
  try {
    const d = backupData.data;
    if (Array.isArray(d.parties)) {
      for (const p of d.parties) {
        await db.party.upsert({
          where: { id: p.id },
          update: { name: p.name, phone: p.phone, email: p.email, gstin: p.gstin, customBirthday: p.customBirthday, customKovilThiruvila: p.customKovilThiruvila, openingBalance: p.openingBalance },
          create: { id: p.id, organizationId, branchId, type: p.type || "CUSTOMER", name: p.name, phone: p.phone, email: p.email, gstin: p.gstin, customBirthday: p.customBirthday, customKovilThiruvila: p.customKovilThiruvila, openingBalance: p.openingBalance },
        });
      }
    }
    await audit(req, "backup.restored", "Organization", organizationId, { countParties: d.parties?.length || 0 });
    res.json({ ok: true, message: "Database successfully restored." });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to restore database: " + err.message });
  }
});

app.post("/api/admin/reset-transactions", requirePermission("*"), async (req, res) => {
  const organizationId = req.session!.organizationId;
  const { doubleConfirmation, clearProducts, clearParties } = req.body;

  if (String(doubleConfirmation ?? "").trim().toUpperCase() !== "RESET_LIVE") {
    return res.status(400).json({ error: "Safety check failed. Type 'RESET_LIVE' to confirm." });
  }

  try {
    await db.salesInvoiceLine.deleteMany({ where: { invoice: { organizationId } } });
    await db.paymentAllocation.deleteMany({ where: { salesInvoice: { organizationId } } });
    await db.payment.deleteMany({ where: { organizationId } });
    await db.creditNoteLine.deleteMany({ where: { creditNote: { organizationId } } });
    await db.creditNote.deleteMany({ where: { organizationId } });
    await db.salesInvoice.deleteMany({ where: { organizationId } });

    await db.expense.deleteMany({ where: { organizationId } });

    await db.stockMovement.deleteMany({ where: { branch: { organizationId } } });
    await db.stockBalance.updateMany({
      where: { branch: { organizationId } },
      data: { quantity: 0 },
    });

    await db.documentSequence.updateMany({
      where: { organizationId },
      data: { nextNumber: 1 },
    });

    await db.auditEvent.deleteMany({ where: { organizationId } });
    await db.offlineSyncQueue.deleteMany({ where: { organizationId } });

    if (clearProducts) {
      await db.stockBalance.deleteMany({ where: { branch: { organizationId } } });
      await db.productVariant.deleteMany({ where: { product: { organizationId } } });
      await db.product.deleteMany({ where: { organizationId } });
    }

    if (clearParties) {
      await db.party.deleteMany({ where: { organizationId } });
    }

    await audit(req, "database.reset_for_live", "Organization", organizationId, { clearProducts, clearParties });

    res.json({ ok: true, message: "Database test data cleared successfully! Ready for Live sales." });
  } catch (err: any) {
    console.error("Database reset error:", err);
    res.status(500).json({ error: "Failed to reset database: " + err.message });
  }
});

// Daily Automated Local Backup Service
function setupDailyBackupScheduler() {
  const backupsDir = path.join(process.cwd(), "backups");
  if (!fs.existsSync(backupsDir)) fs.mkdirSync(backupsDir, { recursive: true });

  const runBackup = async () => {
    try {
      const org = await db.organization.findFirst();
      if (!org) return;
      const backup = await generateFullBackupData(org.id);
      const dateStr = new Date().toISOString().split("T")[0];
      const filePath = path.join(backupsDir, `backup-${dateStr}.json`);
      if ((backup.data?.parties?.length || 0) === 0 && fs.existsSync(filePath)) {
        console.log(`[Automated Daily Backup] Skipped overwriting backup with empty database data.`);
        return;
      }
      fs.writeFileSync(filePath, JSON.stringify(backup, null, 2));
      console.log(`[Automated Daily Backup] Backup saved: ${filePath}`);
    } catch (err: any) {
      console.error("[Automated Daily Backup] Backup failed:", err.message);
    }
  };

  runBackup();
  setInterval(runBackup, 24 * 60 * 60 * 1000);
}

function round2(value: number) { return Math.round((value + Number.EPSILON) * 100) / 100; }
function invoiceVariantLabel(productName: string, color?: string | null, size?: string | null) {
  return [productName, color?.trim(), size && size !== "-" ? size.trim() : ""].filter(Boolean).join(" · ");
}
function financialYear(date: Date) { const year = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1; return `${String(year).slice(-2)}-${String(year + 1).slice(-2)}`; }
function paymentStatus(paid: number, total: number): PaymentStatus { return paid <= 0 ? "UNPAID" : paid >= total ? "PAID" : "PARTIALLY_PAID"; }
function normalizePhone(value: unknown) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length < 7) return "";
  return digits.length > 10 ? digits.slice(-10) : digits;
}
async function audit(req: express.Request, action: string, entityType: string, entityId: string, metadata?: Prisma.InputJsonValue) { await db.auditEvent.create({ data: { organizationId: req.session!.organizationId, actorId: req.session!.userId, action, entityType, entityId, metadata } }); }
async function getInvoiceSetting(organizationId: string, branchId: string) { return db.invoiceSetting.upsert({ where: { organizationId_branchId: { organizationId, branchId } }, create: { organizationId, branchId }, update: {} }); }

const distPath = path.join(process.cwd(), "dist");
app.use(express.static(distPath));
app.use((req, res) => {
  if (req.path.startsWith("/api")) return res.status(404).json({ error: "API route not found" });
  res.sendFile(path.join(distPath, "index.html"));
});

const port = Number(process.env.PORT || process.env.API_PORT || 4000);
app.listen(port, process.env.HOST || "0.0.0.0", () => {
  console.log(`Happy Bonding API running on 0.0.0.0:${port}`);
  if (process.env.DISABLE_BACKUP_SCHEDULER !== 'true') setupDailyBackupScheduler();
  if (process.env.AUTO_SETUP_DATABASE === "true") import("child_process").then(({ exec }) => {
    exec("npx prisma db push && tsx prisma/seed.ts", (err, stdout) => {
      if (err) console.error("Auto DB push/seed warning:", err.message);
      else console.log("Auto DB push & seed result:", stdout);
    });
  });
});
