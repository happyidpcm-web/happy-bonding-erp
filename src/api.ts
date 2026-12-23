import { getMobileServer, isAndroidApp } from "./utils/mobileServer";
import { organizationStorage } from './utils/organizationStorage';
import type { Branch, Expense, Invoice, InvoiceSetting, OwnerBranchSummary, Party, Product, StaffUser, VoucherRecord } from "./types";

const getBaseUrl = () => {
  if (isAndroidApp()) {
    const server = getMobileServer();
    if (!server) throw new Error('Enter your store website address on the sign-in screen.');
    return server.replace(/\/+$/, '');
  }
  if (typeof window !== "undefined" && import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }
  return "/api";
};

const TOKEN_KEY = "hb_erp_token";
const BRANCH_KEY = "hb_erp_branch";

type LoginResult = { token: string; branchIds: string[]; branches?: Branch[]; user: { id: string; name: string; email: string; role?: string } };
export type FactoryTrackingRecord = { id: string; stage: string; batchNumber: string; itemName: string; quantity: number; unit: 'METER' | 'PIECE'; status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED'; vendor?: string | null; processDate: string; expectedDate?: string | null; notes?: string | null; stockRollId?: string | null; fabricMetersUsed?: number | null; stockRoll?: { id: string; fabricName: string; color: string; rollNumber?: string | null; receivedMeters: number; availableMeters: number; purchaseInvoiceNumber: string } | null };
export type FabricInvoiceLine = { id?: string; fabricName: string; hsnCode?: string | null; color: string; rollNumber?: string; width?: string; gsm?: string; meterQty: number; ratePerMeter: number; taxRate: number; taxableAmount?: number; cgst?: number; sgst?: number; igst?: number; total?: number; stockRoll?: { id: string; receivedMeters: number; availableMeters: number } | null };
export type FabricPurchaseInvoice = { id: string; supplierName: string; supplierGstin?: string | null; supplierStateCode: string; invoiceNumber: string; supplierInvoiceNumber?: string | null; invoiceDate: string; paymentTermsDays: number; dueDate?: string | null; subtotal: number; cgstTotal: number; sgstTotal: number; igstTotal: number; grandTotal: number; notes?: string | null; lines: FabricInvoiceLine[] };
export type FabricStockRoll = { id: string; invoiceLineId?: string; fabricName: string; color: string; rollNumber?: string | null; width?: string | null; gsm?: string | null; receivedMeters: number; availableMeters: number; purchaseInvoiceNumber?: string };
type PartyRow = { id:string; name:string; phone:string|null; type:string; openingBalance:string; openingBalanceType?:string|null; email?:string|null; gstin?:string|null; pan?:string|null; category?:string|null; address?:string|null; shippingAddress?:string|null; sameAsBilling?:boolean|null; creditPeriodDays?:number|null; creditLimit?:string|null; contactPersonName?:string|null; contactPersonDob?:string|null; bankName?:string|null; bankAccountName?:string|null; bankAccountNumber?:string|null; bankIfsc?:string|null; bankBranch?:string|null; customBirthday?:string|null; customKovilThiruvila?:string|null };
type PartyInput = Partial<Omit<Party, "id" | "balance">> & { name: string; phone?: string; type: Party["type"]; openingBalance?: number };
type ProductRow = { id:string;sku:string;size:string|null;color?:string|null;purchasePrice:string;sellingPrice:string;mrp:string;product:{name:string;category:string;hsnCode:string;taxRate:{rate:string}};balances:Array<{quantity:string}> };
type SalesRow = {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  createdAt?: string;
  postedAt?: string | null;
  party: { name: string; phone?: string | null; address?: string | null; gstin?: string | null } | null;
  subtotal?: string;
  discountTotal?: string;
  invoiceDiscount?: string;
  couponDiscount?: string;
  additionalCharges?: string;
  taxableTotal?: string;
  cgstTotal?: string;
  sgstTotal?: string;
  igstTotal?: string;
  grandTotal: string;
  paidAmount?: string;
  notes?: string | null;
  paymentStatus: string;
  status?: string;
  payments?: Array<{ amount?: string | number; payment?: { mode?: string | null } | null }>;
  lines?: Array<{
    variantId?: string;
    mrp?: string | null;
    itemName: string;
    sku: string;
    hsnCode?: string | null;
    quantity: number;
    unitPrice: string;
    discount: string;
    taxRate: string;
    variant?: { purchasePrice?: string | null } | null;
    taxableAmount?: string;
    cgst?: string;
    sgst?: string;
    igst?: string;
    total: string;
  }>;
};
type PaymentInRow = {
  id: string;
  mode: string;
  amount: string;
  reference?: string | null;
  paidAt: string;
  allocations?: Array<{
    amount: string;
    salesInvoice?: {
      invoiceNumber: string;
      invoiceDate: string;
      grandTotal: string;
      paidAmount?: string;
      party?: { name: string; phone?: string | null } | null;
    };
  }>;
};
export type PartyLedger = {
  party: PartyRow;
  openingBalance: number;
  invoiceTotal: number;
  paidTotal: number;
  balance: number;
  invoices: Array<{ id: string; invoiceNumber: string; invoiceDate: string; grandTotal: number; paidAmount: number; balance: number; paymentStatus: string }>;
  payments: Array<{ id: string; mode: string; amount: number; reference?: string | null; paidAt: string; allocations: Array<{ invoiceId: string; invoiceNumber: string; amount: number }> }>;
};

async function request<T>(path: string, options?: RequestInit, timeoutMs = 30000): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const branch = localStorage.getItem(BRANCH_KEY);
    const response = await fetch(getBaseUrl() + path, { ...options, signal: controller.signal, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}), ...(branch ? { "x-branch-id": branch } : {}), ...options?.headers }});
    if (response.status === 401 && path !== "/auth/login") {
      localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(BRANCH_KEY);
      window.dispatchEvent(new Event("hb-session-expired"));
    }
    if (!response.headers.get("content-type")?.includes("application/json")) throw new Error(`Backend unavailable: ${path} returned a non-JSON response (HTTP ${response.status}). Check the API reverse proxy and server connection.`);
    const body = await response.json();
    if (token !== localStorage.getItem(TOKEN_KEY) || branch !== localStorage.getItem(BRANCH_KEY)) throw new Error('Workspace changed. Please retry in the selected organisation.');
    if (!response.ok) throw new Error(formatApiError(body));
    return body as T;
  } catch (error) {
    const failure = controller.signal.aborted
      ? new Error(`Backend request timed out (${path}). Check your connection and retry. If you were saving, check the records before saving again.`)
      : error instanceof TypeError && /failed to fetch/i.test(error.message)
        ? new Error("Can't reach the server. Check the app connection and try again.")
        : error;
    window.dispatchEvent(new CustomEvent("hb-api-error", { detail: failure instanceof Error ? failure.message : "Backend request failed" }));
    throw failure;
  } finally { window.clearTimeout(timeout); }
}

const finishedStockSyncs = new Map<string, Promise<{ ok: boolean; changedVariants: number; stockVariants: number }>>();

export const api = {
  hbAccountSummary: () => request<import("./pages/hb-account/types").HBAccountSummary>("/hb-account-transactions"),
  setHBAccountOpeningAmount: (openingAmount: number) => request<import("./pages/hb-account/types").HBAccountSummary>("/hb-account-transactions/opening", { method: "PUT", body: JSON.stringify({ openingAmount }) }),
  addHBAccountEntry: (entry: import("./pages/hb-account/types").HBAccountEntryInput) => request<import("./pages/hb-account/types").HBAccountSummary>("/hb-account-transactions/entries", { method: "POST", body: JSON.stringify(entry) }),
  updateHBAccountEntry: (id: string, entry: import("./pages/hb-account/types").HBAccountEntryInput) => request<import("./pages/hb-account/types").HBAccountSummary>(`/hb-account-transactions/entries/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(entry) }),
  deleteHBAccountEntry: (id: string) => request<import("./pages/hb-account/types").HBAccountSummary>(`/hb-account-transactions/entries/${encodeURIComponent(id)}`, { method: "DELETE" }),
  dailyCashDenominationCount: (date: string) => request<{ date: string; note500: number; note200: number; note100: number; note50: number; note20: number; note10: number; note5: number; updatedAt: string | null }>(`/reports/table/daily-cash-counts/${encodeURIComponent(date)}`),
  saveDailyCashDenominationCount: (date: string, counts: { note500: number; note200: number; note100: number; note50: number; note20: number; note10: number; note5: number }) => request<{ date: string; note500: number; note200: number; note100: number; note50: number; note20: number; note10: number; note5: number; updatedAt: string | null }>(`/reports/table/daily-cash-counts/${encodeURIComponent(date)}`, { method: 'PUT', body: JSON.stringify(counts) }),
  groupShirtAmountTransactions: () => request<import("./pages/group-shirts/types").GroupShirtAmountSummary>("/group-shirts/amount-transactions"),
  addGroupShirtCashEntry: (entry: import("./pages/group-shirts/types").GroupShirtCashInput) => request<import("./pages/group-shirts/types").GroupShirtAmountSummary>("/group-shirts/amount-transactions/entries", { method: "POST", body: JSON.stringify(entry) }),
  updateGroupShirtCashEntry: (id: string, entry: import("./pages/group-shirts/types").GroupShirtCashInput) => request<import("./pages/group-shirts/types").GroupShirtAmountSummary>(`/group-shirts/amount-transactions/entries/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(entry) }),
  deleteGroupShirtCashEntry: (id: string) => request<import("./pages/group-shirts/types").GroupShirtAmountSummary>(`/group-shirts/amount-transactions/entries/${encodeURIComponent(id)}`, { method: "DELETE" }),
  setGroupShirtOpeningAmount: (openingAmount: number) => request<import("./pages/group-shirts/types").GroupShirtAmountSummary>("/group-shirts/amount-transactions/opening", { method: "PUT", body: JSON.stringify({ openingAmount }) }),
  updateGroupShirtCostStatus: (id: string, input: Pick<import("./pages/group-shirts/types").GroupShirtInput, "fabricPaymentStatus" | "vestiPaymentStatus" | "stitchingPaymentStatus">) => request<import("./pages/group-shirts/types").GroupShirtOrder>(`/group-shirts/${encodeURIComponent(id)}/cost-status`, { method: "PATCH", body: JSON.stringify(input) }),
  deleteGroupShirtOrder: (id: string) => request<{ success: boolean }>(`/group-shirts/${encodeURIComponent(id)}`, { method: "DELETE" }),
  permanentlyDeleteGroupShirtOrder: (id: string) => request<{ success: boolean; deleted: boolean }>(`/group-shirts/${encodeURIComponent(id)}/permanent`, { method: "DELETE" }),
  updateGroupShirtOrder: (id: string, input: import("./pages/group-shirts/types").GroupShirtInput) => request<import("./pages/group-shirts/types").GroupShirtOrder>(`/group-shirts/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(input) }),
  updateGroupShirtStatus: (id: string, status: import("./pages/group-shirts/types").GroupShirtStatus) => request<import("./pages/group-shirts/types").GroupShirtOrder>(`/group-shirts/${encodeURIComponent(id)}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
  deliverGroupShirtOrder: (id: string, payments: import("./pages/group-shirts/types").GroupShirtPaymentInput[]) => request<import("./pages/group-shirts/types").GroupShirtOrder>(`/group-shirts/${encodeURIComponent(id)}/deliver`, { method: "POST", body: JSON.stringify({ payments }) }),
  replaceGroupShirtCollections: (id: string, payments: import("./pages/group-shirts/types").GroupShirtPaymentInput[]) => request<import("./pages/group-shirts/types").GroupShirtOrder>(`/group-shirts/${encodeURIComponent(id)}/collections`, { method: "PATCH", body: JSON.stringify({ payments }) }),
  addGroupShirtProductionCost: (id: string, input: Record<string, unknown>) => request<import("./pages/group-shirts/types").GroupShirtProductionCost>(`/group-shirts/${encodeURIComponent(id)}/costs`, { method: "POST", body: JSON.stringify(input) }),
  editGroupShirtProductionCost: (id: string, costId: string, input: Record<string, unknown>) => request<import("./pages/group-shirts/types").GroupShirtProductionCost>(`/group-shirts/${encodeURIComponent(id)}/costs/${encodeURIComponent(costId)}`, { method: "PATCH", body: JSON.stringify(input) }),
  addGroupShirtProductionPayment: (id: string, costId: string, input: Record<string, unknown>) => request<import("./pages/group-shirts/types").GroupShirtProductionPayment>(`/group-shirts/${encodeURIComponent(id)}/costs/${encodeURIComponent(costId)}/payments`, { method: "POST", body: JSON.stringify(input) }),
  editGroupShirtProductionPayment: (id: string, paymentId: string, input: Record<string, unknown>) => request<import("./pages/group-shirts/types").GroupShirtProductionPayment>(`/group-shirts/${encodeURIComponent(id)}/production-payments/${encodeURIComponent(paymentId)}`, { method: "PATCH", body: JSON.stringify(input) }),
  groupShirtPayments: () => request<import("./pages/group-shirts/types").GroupShirtPayment[]>('/group-shirts/payments'),
  editGroupShirtCustomerPayment: (paymentId: string, input: Record<string, unknown>) => request<import("./pages/group-shirts/types").GroupShirtPayment>(`/group-shirts/payments/${encodeURIComponent(paymentId)}`, { method: "PATCH", body: JSON.stringify(input) }),
  addGroupShirtAdvance: (id: string, input: Record<string, unknown>) => request<import("./pages/group-shirts/types").GroupShirtOrder>(`/group-shirts/${encodeURIComponent(id)}/advances`, { method: "POST", body: JSON.stringify(input) }),
  groupShirtAccountEntries: () => request<import("./pages/group-shirts/types").GroupShirtAccountEntry[]>('/group-shirts/account-entries'),
  addGroupShirtAccountEntry: (entry: import("./pages/group-shirts/types").GroupShirtAccountEntryInput) => request<import("./pages/group-shirts/types").GroupShirtAccountEntry>('/group-shirts/account-entries', { method: 'POST', body: JSON.stringify(entry) }),
  groupShirtOrders: () => request<import("./pages/group-shirts/types").GroupShirtOrder[]>("/group-shirts"),
  createGroupShirtOrder: (input: import("./pages/group-shirts/types").GroupShirtInput) => request<import("./pages/group-shirts/types").GroupShirtOrder>("/group-shirts", { method: "POST", body: JSON.stringify(input) }),
  async adjustStock(id: string | number, direction: "increase" | "decrease", quantity: number) {
    return request<{ stock: number }>(`/products/${encodeURIComponent(id)}/adjust-stock`, { method: "POST", body: JSON.stringify({ direction, quantity }) });
  },
  async itemSalesHistory(id: string | number) {
    return request<{ stock: number; soldQuantity: number; salesAmount: number; adjustments?: Array<{ id: string; date: string; quantity: number }>; transactions: Array<{
      id: string; number: string; date: string; party: string; status: string; quantity: number; amount: number;
    }> }>(`/products/${encodeURIComponent(id)}/sales-history`);
  },
  async balanceSummary() {
    return request<{ stockValue: number; negativeStockItems: number; invoiceDue: number; invoiceCredit: number; openingReceivable: number; openingPayable: number; purchaseDue: number; missingPurchasePayments: number; received: number; paid: number; netMovement: number; generatedAt: string }>('/reports/balance-summary');
  },
  async reportTable(kind: string, filter: string, range: { from: string; to: string; fromTime?: string; toTime?: string }) {
    const params = new URLSearchParams({ filter });
    if (filter === 'Custom Range') for (const [key, value] of Object.entries(range)) if (value) params.set(key, value);
    return request<{ rows: Record<string, string | number>[]; columns: string[]; moneyColumns: string[]; note: string; from: string; to: string }>(`/reports/table/${encodeURIComponent(kind)}?${params}`);
  },
  async itemSummary(filter: string, range: { from: string; to: string; fromTime?: string; toTime?: string }) {
    const params = new URLSearchParams({ filter });
    if (filter === 'Custom Range') for (const [key, value] of Object.entries(range)) if (value) params.set(key, value);
    return request<{ rows: Array<{ id: string; name: string; sku: string; category: string; size: string; salesQty: number; purchaseQty: number; currentStock: number; salesAmount: number; purchaseAmount: number }>; from: string; to: string }>(`/reports/item-summary?${params}`);
  },
  async transactions(): Promise<Array<{ id: string; sourceId: string; type: string; number: string; date: string; recordedAt: string; party: string; amount: number }>> { return request("/transactions"); },
  async nextVoucherNumber(type: string, prefix: string): Promise<string> {
    const result = await request<{ number: string }>(`/vouchers/next-number?type=${encodeURIComponent(type)}&prefix=${encodeURIComponent(prefix)}`);
    return result.number;
  },
  async vouchers(type: string): Promise<VoucherRecord[]> {
    const rows = await request<VoucherRecord[]>(`/vouchers?type=${encodeURIComponent(type)}`);
    return rows.map(row => ({ ...row, date: new Date(row.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) }));
  },
  async saveVoucher(type: string, record: VoucherRecord): Promise<VoucherRecord> {
    const saved = await request<VoucherRecord>("/vouchers", { method: "POST", body: JSON.stringify({ ...record, type, date: new Date(record.date).toISOString() }) });
    return { ...saved, date: new Date(saved.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) };
  },
  async updatePurchaseVoucher(record: VoucherRecord): Promise<VoucherRecord> {
    const saved = await request<VoucherRecord>(`/vouchers/${encodeURIComponent(record.id)}`, { method: "PUT", body: JSON.stringify({ ...record, type: "Purchase Invoice", date: new Date(record.date).toISOString() }) });
    return { ...saved, date: new Date(saved.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) };
  },
  async deleteVoucher(id: string): Promise<void> {
    await request(`/vouchers/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
  async health() { return request<{ ok: boolean }>("/health"); },
  async factoryTracking(stage?: string) { return request<FactoryTrackingRecord[]>(`/factory-tracking${stage ? `?stage=${encodeURIComponent(stage)}` : ''}`); },
  async syncFinishedGoodsStock() {
    const key = `${localStorage.getItem(TOKEN_KEY) || ''}:${localStorage.getItem(BRANCH_KEY) || ''}`;
    const pending = finishedStockSyncs.get(key);
    if (pending) return pending;
    const sync = request<{ ok: boolean; changedVariants: number; stockVariants: number }>('/factory-tracking/sync-finished-stock', { method: 'POST', body: JSON.stringify({}) })
      .finally(() => { if (finishedStockSyncs.get(key) === sync) finishedStockSyncs.delete(key); });
    finishedStockSyncs.set(key, sync);
    return sync;
  },
  async createFactoryTracking(input: Omit<FactoryTrackingRecord, 'id' | 'processDate'> & { processDate?: string }) { return request<FactoryTrackingRecord>('/factory-tracking', { method: 'POST', body: JSON.stringify(input) }); },
  async updateFactoryCuttingRecord(id: string, input: { batchNumber: string; itemName: string; quantity: number; vendor?: string; expectedDate?: string; notes?: string; stockRollId: string; fabricMetersUsed: number }) { return request<FactoryTrackingRecord>(`/factory-tracking/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) }); },
  async updateFactoryTrackingRecord(id: string, input: { batchNumber: string; itemName: string; quantity: number; vendor?: string; expectedDate?: string; notes?: string }) { return request<FactoryTrackingRecord>(`/factory-tracking/${encodeURIComponent(id)}/general`, { method: 'PUT', body: JSON.stringify(input) }); },
  async deleteFactoryTrackingRecord(id: string) { return request<{ ok: boolean }>(`/factory-tracking/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
  async updateFactoryTrackingStatus(id: string, status: FactoryTrackingRecord['status']) { return request<FactoryTrackingRecord>(`/factory-tracking/${encodeURIComponent(id)}/status`, { method: 'PUT', body: JSON.stringify({ status }) }); },
  async fabricPurchaseInvoices() { return request<FabricPurchaseInvoice[]>('/fabric-purchases/invoices'); },
  async fabricStock() { return request<FabricStockRoll[]>('/fabric-purchases/stock'); },
  async createFabricPurchaseInvoice(input: Omit<FabricPurchaseInvoice, 'id' | 'subtotal' | 'cgstTotal' | 'sgstTotal' | 'igstTotal' | 'grandTotal'>) { return request<FabricPurchaseInvoice>('/fabric-purchases/invoices', { method: 'POST', body: JSON.stringify(input) }); },
  async updateFabricPurchaseInvoice(id: string, input: Omit<FabricPurchaseInvoice, 'id' | 'subtotal' | 'cgstTotal' | 'sgstTotal' | 'igstTotal' | 'grandTotal'>) { return request<FabricPurchaseInvoice>(`/fabric-purchases/invoices/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) }); },
  async deleteFabricPurchaseInvoice(id: string) { return request<{ ok: boolean }>(`/fabric-purchases/invoices/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
  async organizations() { return request<{ currentOrganizationId: string; organizations: { id: string; name: string }[] }>('/organizations'); },
  async switchOrganization(organizationId: string) {
    const result = await request<{ token: string; branchIds: string[] }>('/organizations/switch', { method: 'POST', body: JSON.stringify({ organizationId }) });
    localStorage.setItem(TOKEN_KEY, result.token);
    localStorage.setItem(BRANCH_KEY, result.branchIds[0]);
    window.location.reload();
  },
  async me() { return request<{ id: string; name: string; email: string; isAdmin: boolean; branchIds: string[] }>("/auth/me"); },
  async login(email: string, password: string) { const result = await request<LoginResult>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }); localStorage.setItem(TOKEN_KEY, result.token); localStorage.setItem(BRANCH_KEY, result.branchIds[0]); return result; },
  logout() { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(BRANCH_KEY); },
  hasSession() { return Boolean(localStorage.getItem(TOKEN_KEY) && localStorage.getItem(TOKEN_KEY) !== "mock_local_token_2026"); },
  currentBranchId() { return localStorage.getItem(BRANCH_KEY) || ""; },
  setCurrentBranch(branchId: string) { localStorage.setItem(BRANCH_KEY, branchId); },
  async branches(): Promise<Branch[]> { return request<Branch[]>("/branches"); },
  async createBranch(input: { code: string; name: string; address?: string; phone?: string; email?: string; password?: string }): Promise<Branch> {
    return request<Branch>("/branches", { method: "POST", body: JSON.stringify(input) });
  },
  async updateBranch(id: string, input: { code: string; name: string; address?: string; phone?: string; email?: string; password?: string }): Promise<Branch> {
    return request<Branch>(`/branches/${id}`, { method: "PUT", body: JSON.stringify(input) });
  },

  async switchBranch(branchId: string, email?: string, password?: string): Promise<{ ok: boolean; token: string; branchId: string; branchName: string }> {
    const res = await request<{ ok: boolean; token: string; branchId: string; branchName: string }>("/branches/switch", {
      method: "POST",
      body: JSON.stringify({ branchId, email, password }),
    });
    if (res.token) localStorage.setItem(TOKEN_KEY, res.token);
    if (res.branchId) localStorage.setItem(BRANCH_KEY, res.branchId);
    return res;
  },

  async ownerSummary(): Promise<OwnerBranchSummary[]> { return request<OwnerBranchSummary[]>("/owner/summary"); },
  async staff(): Promise<StaffUser[]> { return request<StaffUser[]>("/staff"); },
  async staffAttendance(month: string, staffId?: string): Promise<import("./types").StaffAttendance[]> { return request<import("./types").StaffAttendance[]>(`/staff/attendance?month=${encodeURIComponent(month)}${staffId ? `&staffId=${encodeURIComponent(staffId)}` : ""}`); },
  async saveStaffAttendance(staffId: string, date: string, input: { status: import("./types").StaffAttendanceStatus; checkIn?: string | null; checkOut?: string | null; notes?: string }): Promise<import("./types").StaffAttendance> { return request<import("./types").StaffAttendance>(`/staff/${encodeURIComponent(staffId)}/attendance/${encodeURIComponent(date)}`, { method: "PUT", body: JSON.stringify(input) }); },
  async attendanceStaff(): Promise<import("./types").AttendanceStaff[]> { return request<import("./types").AttendanceStaff[]>("/attendance-staff"); },
  async createAttendanceStaff(input: { name: string; phone?: string; role?: string }): Promise<import("./types").AttendanceStaff> { return request<import("./types").AttendanceStaff>("/attendance-staff", { method: "POST", body: JSON.stringify(input) }); },
  async attendanceEntries(month: string, staffId?: string): Promise<import("./types").StaffAttendance[]> { return request<import("./types").StaffAttendance[]>(`/attendance-staff/entries?month=${encodeURIComponent(month)}${staffId ? `&staffId=${encodeURIComponent(staffId)}` : ""}`); },
  async saveAttendanceEntry(staffId: string, date: string, input: { status: import("./types").StaffAttendanceStatus; checkIn?: string | null; checkOut?: string | null; notes?: string }): Promise<import("./types").StaffAttendance> { return request<import("./types").StaffAttendance>(`/attendance-staff/${encodeURIComponent(staffId)}/attendance/${encodeURIComponent(date)}`, { method: "PUT", body: JSON.stringify(input) }); },
  async changePassword(currentPassword: string, newPassword: string): Promise<{ ok: boolean; message: string }> {
      return await request("/auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword, newPassword }) });

  },
  async updateStaffPassword(staffId: string, newPassword: string): Promise<{ ok: boolean; message: string }> {
      return await request(`/staff/${staffId}/password`, { method: "PUT", body: JSON.stringify({ newPassword }) });

  },
  async createStaff(input: { name: string; email: string; phone?: string; password: string; branchIds: string[] }): Promise<StaffUser> {
    return request<StaffUser>("/staff", { method: "POST", body: JSON.stringify(input) });
  },
  async syncStatus(): Promise<{ online: boolean; queue: Array<{ status: string; count: number }> }> { return request("/sync/status"); },
  async pushSync(items: Array<{ branchId?: string; entityType: string; entityId: string; operation: string; payload: unknown }>): Promise<{ ok: boolean; accepted: number }> {
    return request("/sync/push", { method: "POST", body: JSON.stringify({ items }) });
  },
  async parties(): Promise<Party[]> {
      const rows = await request<PartyRow[]>("/parties");
      return rows.map(partyFromApi);

  },
  async partyLedger(id: string | number): Promise<PartyLedger | null> {
      return await request<PartyLedger>(`/parties/${id}/ledger`);

  },
  async createParty(input: PartyInput & { importId?: string; importFileName?: string }): Promise<Party> {
    const payload = cleanPayload({ ...input, phone: input.phone || undefined, type: input.type === "Supplier" ? "SUPPLIER" : "CUSTOMER" });
      const row = await request<PartyRow>("/parties", { method: "POST", body: JSON.stringify(payload) });
      return partyFromApi(row);

  },
  async updateParty(id: string | number, input: PartyInput): Promise<Party> {
    const payload = cleanPayload({ ...input, phone: input.phone || undefined, type: input.type === "Supplier" ? "SUPPLIER" : "CUSTOMER" });
      const row = await request<PartyRow>(`/parties/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      return partyFromApi(row);

  },
  async partyImports(): Promise<Array<{ id: string; fileName: string; createdAt: string; partyIds: string[] }>> {
    return request("/party-imports");
  },
  async removeSelectedParties(ids: string[]): Promise<{ deletedIds: string[]; protectedCount: number }> {
    return request("/parties/remove-selected", { method: "POST", body: JSON.stringify({ ids }) });
  },
  async importParties(contacts: Array<{ name: string; phone: string; email?: string; address?: string }>): Promise<{ imported:number; skipped:number; invalid:number; duplicateInFile:number; duplicateInDb:number }> {
      return await request("/parties/import", { method: "POST", body: JSON.stringify({ contacts }) });

  },
  async products(): Promise<Product[]> {
      const rows = await request<ProductRow[]>("/products");
      return rows.map(productFromApi);

  },
  async bulkCreateProducts(items: Product[]): Promise<void> {
    await request("/products/bulk", { method: "POST", body: JSON.stringify({ items: items.map(item => ({
      name: item.name, sku: item.sku, category: item.category, size: item.size,
      openingStock: item.stock, purchasePrice: item.purchasePrice, sellingPrice: item.sellingPrice,
      mrp: item.mrp ?? item.sellingPrice, hsnCode: item.hsnCode || "6205", taxRate: item.taxRate ?? 5,
    })) }) }, 90000);
  },
  async createProduct(input: { name: string; sku: string; category: string; size: string; openingStock: number; purchasePrice: number; sellingPrice: number; mrp: number; hsnCode?: string; taxRate?: number }): Promise<Product[]> {
      await request("/products", { method: "POST", body: JSON.stringify({ ...input, hsnCode: input.hsnCode || "6205", taxRate: input.taxRate ?? 5 }) });
      return await api.products();

  },
  async updateProduct(id: string | number, input: { name: string; sku: string; category: string; size: string; openingStock: number; purchasePrice: number; sellingPrice: number; mrp: number; hsnCode?: string; taxRate?: number }): Promise<Product[]> {
      await request(`/products/${id}`, { method: "PUT", body: JSON.stringify({ ...input, hsnCode: input.hsnCode || "6205", taxRate: input.taxRate ?? 5 }) });
      return await api.products();

  },
  async deleteProduct(id: string | number): Promise<Product[]> {
      await request<{ ok: boolean }>(`/products/${id}`, { method: "DELETE" });
      return await api.products();

  },
  async deleteProductsBulk(ids: (string | number)[]): Promise<Product[]> {
      await request<{ ok: boolean; count: number }>(`/products/bulk-delete`, { method: "POST", body: JSON.stringify({ ids }) });
      return await api.products();

  },
  async createPurchaseStockReceipt(input: { purchaseDate: Date; purchaseNumber: string; partyName?: string; notes?: string; lines: Array<{ variantId: string | number; quantity: number; unitCost: number }> }): Promise<{ ok: boolean; purchaseNumber: string; lines: number }> {
    return request("/purchases/stock-receipt", {
      method: "POST",
      body: JSON.stringify({
        purchaseDate: input.purchaseDate.toISOString(),
        purchaseNumber: input.purchaseNumber,
        partyName: input.partyName,
        notes: input.notes,
        lines: input.lines.map(line => ({ variantId: String(line.variantId), quantity: line.quantity, unitCost: line.unitCost })),
      }),
    });
  },
  async deletePurchaseStockReceipt(purchaseNumber: string): Promise<{ ok: boolean; purchaseNumber: string }> {
    return request(`/purchases/stock-receipt/${encodeURIComponent(purchaseNumber)}`, { method: "DELETE" });
  },
  async invoiceSetting(): Promise<InvoiceSetting> {
      const res = await request<InvoiceSetting>("/settings/invoice");
      organizationStorage.setItem('business_name', res.business?.name || 'ERP');
      organizationStorage.setItem('business_prefix', res.invoicePrefix);
      return res;

  },
  async businessSettings(): Promise<{name:string;phone:string;gstin:string;pan:string;stateCode:string;branchAddress:string;branchPhone:string}> {
    return request("/settings/business");
  },
  async saveBusinessSettings(input: {name:string;phone:string;gstin:string;pan:string;stateCode:string;branchAddress:string;branchPhone:string}) {
    return request<typeof input>("/settings/business", {method:"PUT", body:JSON.stringify(input)});
  },
  async saveInvoiceSetting(input: InvoiceSetting): Promise<InvoiceSetting> {
      await request<InvoiceSetting>("/settings/invoice", { method: "PUT", body: JSON.stringify(input) });
      return api.invoiceSetting();

  },
  async nextSaleNumber(invoiceDate = new Date()): Promise<{prefix:string;number:number;invoiceNumber:string;financialYear:string}> {
      return await request(`/sales/next-number?invoiceDate=${encodeURIComponent(invoiceDate.toISOString())}`);

  },
  async sales(partyId?: string | number): Promise<Invoice[]> {
      const rows = await request<SalesRow[]>(partyId === undefined ? "/sales" : `/sales?partyId=${encodeURIComponent(String(partyId))}`);
      return rows.map(saleFromApi);

  },
  async sale(id: string | number): Promise<Invoice> {
    const row = await request<SalesRow>(`/sales/${id}`);
    return saleFromApi(row);
  },
  async createSale(input: { idempotencyKey?: string; partyId?: string; invoiceDate?: Date; paymentBreakdown?: Array<{ mode: "Cash" | "UPI"; amount: number }>; markFullyPaid?: boolean; paidAmount: number; paymentMode: "Cash" | "UPI" | "Card" | "Bank"; notes?: string; invoiceDiscount?: number; couponDiscount?: number; additionalCharges?: number; lines: Array<{ variantId: string; quantity: number; unitPrice: number; discount: number; taxRate?: number }> }): Promise<Invoice> {
      const row = await request<SalesRow>("/sales", { method: "POST", body: JSON.stringify({ idempotencyKey: input.idempotencyKey ?? crypto.randomUUID(), partyId: input.partyId, invoiceDate: (input.invoiceDate ?? new Date()).toISOString(), placeOfSupply: "33", paidAmount: input.paidAmount, markFullyPaid: input.markFullyPaid, paymentBreakdown: input.paymentBreakdown, paymentMode: input.paymentMode, notes: input.notes, invoiceDiscount: input.invoiceDiscount ?? 0, couponDiscount: input.couponDiscount ?? 0, additionalCharges: input.additionalCharges ?? 0, lines: input.lines }) }, 60000);
      return saleFromApi(row);

  },
  async updateSale(id: string | number, input: { partyId?: string; invoiceDate?: Date; paymentBreakdown?: Array<{ mode: "Cash" | "UPI"; amount: number }>; markFullyPaid?: boolean; paidAmount: number; paymentMode: "Cash" | "UPI" | "Card" | "Bank"; notes?: string; invoiceDiscount?: number; couponDiscount?: number; additionalCharges?: number; lines: Array<{ variantId: string; quantity: number; unitPrice: number; discount: number; taxRate?: number }> }): Promise<Invoice> {
      // Allow time for the 30s edit transaction plus authentication and response delivery.
      const row = await request<SalesRow>(`/sales/${id}?response=invoice`, { method: "PUT", body: JSON.stringify({ idempotencyKey: `edit-${id}-${Date.now()}`, partyId: input.partyId, invoiceDate: (input.invoiceDate ?? new Date()).toISOString(), placeOfSupply: "33", paidAmount: input.paidAmount, markFullyPaid: input.markFullyPaid, paymentBreakdown: input.paymentBreakdown, paymentMode: input.paymentMode, notes: input.notes, invoiceDiscount: input.invoiceDiscount ?? 0, couponDiscount: input.couponDiscount ?? 0, additionalCharges: input.additionalCharges ?? 0, lines: input.lines }) }, 60000);
      return saleFromApi(row);

  },
  async updateSaleDetails(id: string | number, input: { invoiceDate: string; notes: string }): Promise<Invoice> {
      return saleFromApi(await request<SalesRow>(`/sales/${id}/details`, { method: "PATCH", body: JSON.stringify(input) }));
  },
  async deleteSale(id: string | number): Promise<void> {
      await request(`/sales/${id}`, { method: "DELETE" }, 60000);

  },
  async cancelSale(id: string | number): Promise<Invoice[]> {
      const rows = await request<SalesRow[]>(`/sales/${id}/cancel`, { method: "POST" });
      return rows.map(saleFromApi);

  },
  async createCreditNote(input: { partyId: string; salesInvoiceId: string; date: Date; amount: number; notes?: string; lines: Array<{ variantId: string; itemName: string; quantity: number; unitPrice: number; taxRate: number; total: number }> }) {
      const res = await request<any>("/credit-notes", { method: "POST", body: JSON.stringify(input) });
      return res;

  },
  async paymentIns(): Promise<PaymentInRow[]> {
      return await request<PaymentInRow[]>("/payments/in");

  },
  async nextPaymentInNumber(paidAt = new Date()): Promise<{ prefix: string; number: number; paymentNumber: string; financialYear: string }> {
      return await request(`/payments/in/next-number?paidAt=${encodeURIComponent(paidAt.toISOString())}`);

  },
  async createPaymentIn(input: { amount: number; mode: string; paidAt: Date; reference?: string; partyName?: string; partyPhone?: string; paymentNumber?: string; prefix?: string; number?: string; discount?: number; allocations?: Array<{ salesInvoiceId: string | number; amount: number }> }): Promise<PaymentInRow | null> {
    return await request<PaymentInRow>("/payments/in", { method: "POST", body: JSON.stringify({ amount: input.amount, mode: input.mode, paidAt: input.paidAt.toISOString(), reference: input.reference, partyName: input.partyName, partyPhone: input.partyPhone, paymentNumber: input.paymentNumber, prefix: input.prefix, number: input.number, discount: input.discount, allocations: input.allocations }) });
  },
  async sendReportEmail(payload: { reportName: string; userEmail: string; caEmail?: string }): Promise<{ ok: boolean; message: string }> {
    return request("/reports/send-email", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  async sendBrevoEmail(payload: { reportName: string; userEmail: string; caEmail?: string; base64Excel?: string }): Promise<{ok:boolean;message:string}> {
    return request('/email/report', {method:'POST',body:JSON.stringify(payload)});
  },

  async getExpenses() {
    return request<Expense[]>("/expenses");
  },
  async createExpense(data: Omit<Expense, "id">) {
    return request<Expense>("/expenses", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  async updateExpense(id: string, data: Omit<Expense, "id">) {
    return request<Expense>(`/expenses/${id}`, { method: "PUT", body: JSON.stringify(data) });
  },
  async deleteExpense(id: string) {
    return request<{ ok: boolean }>(`/expenses/${id}`, { method: "DELETE" });
  },
  async exportBackup() {
    return request<any>("/backup/export");
  },
  async restoreBackup(backupData: any, understandingText: string) {
    return request<{ ok: boolean; message: string }>("/backup/restore", {
      method: "POST",
      body: JSON.stringify({ backupData, doubleConfirmation: true, understandingText }),
    });
  },
  async resetTransactions(payload: { doubleConfirmation: string; clearProducts?: boolean; clearParties?: boolean }) {
    return request<{ ok: boolean; message: string }>("/admin/reset-transactions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

function partyFromApi(x: PartyRow): Party { return { id:x.id,name:x.name,phone:x.phone??"",type:x.type==="SUPPLIER"?"Supplier":"Customer",balance:Number(x.openingBalance),openingBalanceType:x.openingBalanceType==="TO_PAY"?"TO_PAY":"TO_COLLECT",email:x.email??"",gstin:x.gstin??"",pan:x.pan??"",category:x.category??"",address:x.address??"",shippingAddress:x.shippingAddress??"",sameAsBilling:x.sameAsBilling??true,creditPeriodDays:x.creditPeriodDays??30,creditLimit:Number(x.creditLimit??0),contactPersonName:x.contactPersonName??"",contactPersonDob:x.contactPersonDob??"",bankName:x.bankName??"",bankAccountName:x.bankAccountName??"",bankAccountNumber:x.bankAccountNumber??"",bankIfsc:x.bankIfsc??"",bankBranch:x.bankBranch??"",customBirthday:x.customBirthday??"",customKovilThiruvila:x.customKovilThiruvila??""}; }
function productFromApi(x: ProductRow): Product { return {id:x.id,name:x.product.name,sku:x.sku,category:x.product.category,size:x.size??"-",color:x.color??undefined,stock:Number(x.balances[0]?.quantity??0),purchasePrice:Number(x.purchasePrice),sellingPrice:Number(x.sellingPrice),mrp:Number(x.mrp),hsnCode:x.product.hsnCode,taxRate:Number(x.product.taxRate.rate)}; }
export function saleFromApi(x: SalesRow): Invoice {
  // Invoice date is a calendar date; midnight UTC is not the billing time.
  const d = new Date(x.invoiceDate);
  const dateStr = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
  const recordedAt = x.createdAt || x.postedAt;
  const timeStr = recordedAt && Number.isFinite(Date.parse(recordedAt))
    ? new Date(recordedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" })
    : "";
  return {
    id: x.id,
    number: x.invoiceNumber,
    dateISO: x.invoiceDate.slice(0, 10),
    date: timeStr ? `${dateStr} ${timeStr}` : dateStr,
    party: x.party?.name ?? "Cash Sale",
    partyId: (x as any).partyId,
    partyPhone: x.party?.phone ?? "",
    partyAddress: x.party?.address ?? "",
    partyGstin: x.party?.gstin ?? "",
    amount: Number(x.grandTotal),
    paidAmount: x.paidAmount == null ? undefined : Number(x.paidAmount),
    paymentMode: [...new Set((x.payments || []).filter(p => Number(p.amount) > 0).map(p => p.payment?.mode).filter(Boolean))].join(' + '),
    paymentBreakdown: (x.payments || []).filter(p => Number(p.amount) > 0).map(p => ({ mode: p.payment?.mode || 'Cash', amount: Number(p.amount) })),
    subtotal: Number(x.subtotal ?? 0),
    discountTotal: Number(x.discountTotal ?? 0),
    invoiceDiscount: Number(x.invoiceDiscount ?? 0),
    couponDiscount: Number(x.couponDiscount ?? 0),
    additionalCharges: Number(x.additionalCharges ?? 0),
    taxableTotal: Number(x.taxableTotal ?? 0),
    cgstTotal: Number(x.cgstTotal ?? 0),
    sgstTotal: Number(x.sgstTotal ?? 0),
    igstTotal: Number(x.igstTotal ?? 0),
    notes: x.notes ?? "",
    status: x.status === "CANCELLED" ? "Cancelled" : x.paymentStatus === "PAID" ? "Paid" : x.paymentStatus === "UNPAID" ? "Unpaid" : "Partially paid",
    lines: (x.lines ?? []).map(l => ({
      variantId: l.variantId,
      mrp: l.mrp == null ? undefined : Number(l.mrp),
      itemName: l.itemName,
      sku: l.sku,
      hsnCode: l.hsnCode ?? "",
      quantity: Number(l.quantity),
      unitPrice: Number(l.unitPrice),
      purchasePrice: Number((l as any).purchasePriceAtSale ?? l.variant?.purchasePrice ?? 0),
      discount: Number(l.discount),
      taxRate: Number(l.taxRate),
      taxableAmount: Number(l.taxableAmount ?? 0),
      cgst: Number(l.cgst ?? 0),
      sgst: Number(l.sgst ?? 0),
      igst: Number(l.igst ?? 0),
      total: Number(l.total),
    })),
  };
}
function formatApiError(body: unknown) {
  if (body && typeof body === "object" && "details" in body && Array.isArray((body as { details: unknown }).details)) {
    const issue = (body as { details: Array<{ path?: Array<string | number>; message?: string }> }).details[0];
    const field = issue?.path?.join(".");
    return `${field ? `${field}: ` : ""}${issue?.message ?? "Validation failed"}`;
  }
  if (body && typeof body === "object" && "error" in body && typeof (body as { error: unknown }).error === "string") return (body as { error: string }).error;
  return "Request failed";
}

function cleanPayload<T extends Record<string, unknown>>(obj: T): T {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === "" || value === null) continue;
    cleaned[key] = value;
  }
  return cleaned as T;
}
