export type Page =
  | "group_shirts" | "daily_summary" | "hb_account_transactions"
  | "dashboard" | "parties" | "items" | "sales" | "purchases" | "reports" | "cash" | "pos" | "staff" | "settings"
  | "quotation" | "payment_in" | "sales_return" | "credit_note" | "delivery_challan" | "proforma_invoice"
  | "payment_out" | "purchase_return" | "debit_note" | "purchase_orders" | "expenses" | "reminders"
  | "factory_fabric" | "factory_cutting" | "factory_jobwork" | "factory_button" | "factory_qc" | "factory_finished";

export interface VoucherRecord {
  id: string;
  date: string;
  number: string;
  party: string;
  amount: number;
  invoiceRef?: string;
  dueIn?: string;
  status: string;
  notes?: string;
  items?: Array<{ variantId?: string; name: string; hsn: string; qty: number; price: number; amount: number; mrp?: number; discount?: number; tax?: number }>;
  details?: { paidAmount?: number; paymentMode?: string; terms?: string; additionalCharges?: number; discount?: number; roundOff?: boolean; dueDate?: string; signatureUrl?: string; signatoryName?: string };
}

export interface Expense {
  id: string;
  category: string;
  amount: number;
  paymentMode: string;
  paidTo?: string;
  notes?: string;
  expenseDate: string;
}

export interface Product {
  id: string | number; name: string; sku: string; category: string; size: string;
  stock: number; purchasePrice: number; sellingPrice: number; mrp: number; hsnCode?: string; taxRate?: number; unit?: string; color?: string;
}

export interface Party {
  id: string | number; name: string; phone: string; type: "Customer" | "Supplier"; balance: number;
  email?: string; gstin?: string; pan?: string; category?: string; address?: string; shippingAddress?: string; sameAsBilling?: boolean;
  openingBalanceType?: "TO_COLLECT" | "TO_PAY"; creditPeriodDays?: number; creditLimit?: number;
  contactPersonName?: string; contactPersonDob?: string;
  bankName?: string; bankAccountName?: string; bankAccountNumber?: string; bankIfsc?: string; bankBranch?: string;
  customBirthday?: string; customKovilThiruvila?: string;
}

export interface InvoiceLineItem {
  variantId?: string;
  mrp?: number;
  itemName: string;
  sku: string;
  hsnCode?: string;
  quantity: number;
  unitPrice: number;
  purchasePrice?: number;
  discount: number;
  taxRate: number;
  taxableAmount?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  total: number;
}

export interface Invoice {
  dateISO?: string;
  id: string | number;
  number: string;
  date: string;
  party: string;
  partyId?: string;
  partyPhone?: string;
  partyAddress?: string;
  partyGstin?: string;
  amount: number;
  paidAmount?: number;
  paymentMode?: string;
  paymentBreakdown?: Array<{ mode: string; amount: number }>;
  subtotal?: number;
  discountTotal?: number;
  invoiceDiscount?: number;
  couponDiscount?: number;
  additionalCharges?: number;
  taxableTotal?: number;
  taxTotal?: number;
  cgstTotal?: number;
  sgstTotal?: number;
  igstTotal?: number;
  notes?: string;
  dueDate?: string;
  status: "Paid" | "Partially paid" | "Unpaid" | "Cancelled";
  dueDays?: number;
  lines?: InvoiceLineItem[];
  payments?: { amount: number; payment: { paidAt: string; mode: string; } }[];
}

export interface InvoiceSetting {
  business?: { name: string; phone: string; address: string; gstin: string; pan: string };
  invoicePrefix: string; paymentTermsDays: number; terms: string;
  bankName?: string; accountName?: string; accountNumber?: string; ifsc?: string;
  upiId?: string; qrText?: string; signatureText?: string; signatureUrl?: string;
  sequenceNumber?: string; showPurchasePrice?: boolean; showItemImage?: boolean; priceHistory?: boolean; theme?: string;
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  memberships?: Array<{ user?: { id: string; name: string; email: string; role?: { name: string } } }>;
}


export interface OwnerBranchSummary {
  branchId: string;
  branchName: string;
  code: string;
  salesTotal: number;
  paymentIn: number;
  paymentOut: number;
  stockQty: number;
  invoiceCount: number;
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  branches: Branch[];
}

/** A staff profile used exclusively for attendance; it cannot sign in. */
export interface AttendanceStaff {
  id: string;
  name: string;
  phone?: string | null;
  role: string;
  active: boolean;
}

export type StaffAttendanceStatus = "PRESENT" | "ABSENT" | "LEAVE" | "HALF_DAY";
export interface StaffAttendance {
  id: string;
  staffId: string;
  attendanceDate: string;
  status: StaffAttendanceStatus;
  checkIn?: string | null;
  checkOut?: string | null;
  notes?: string | null;
}
