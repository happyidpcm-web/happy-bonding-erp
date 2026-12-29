import { businessName, isHappyBonding } from './utils/businessBrand';
import { useAndroidBack } from "./hooks/useAndroidBack";
import { getMobileServer, isAndroidApp, saveMobileServer } from "./utils/mobileServer";
import ownerSignatureUrl from "./assets/owner-signature.png";
import { findInvoiceParty } from "./utils/invoiceParty";
import { matchesItemSearch } from "./utils/itemSearch";
import { indexParties, searchParties } from "./utils/partySearch";
import { useDismissibleDropdown } from "./hooks/useDismissibleDropdown";
import { invoiceExcelDate, timeFilterRange, isInvoiceInDateRange, isValidCustomDateRange, type CustomDateRange, type DateRangeSelection } from "./utils/invoiceDateRange";
export { isInvoiceInDateRange, type CustomDateRange } from "./utils/invoiceDateRange";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, BarChart3, Banknote, Boxes, Building2, Calendar, CheckSquare, ChevronDown, ExternalLink, Eye, EyeOff, Gift, IndianRupee as CircleIndianRupee,
  ClipboardList, CreditCard, Download, FileSpreadsheet, FileText, Keyboard, LayoutDashboard, Mail, Menu, MessageCircle, MessageSquare, MoreVertical, PackagePlus,
  Pencil, Percent, Plus, Printer, Receipt, ReceiptIndianRupee, Search, Settings, Share2, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles, Star, Tag, Trash2,
  TrendingUp, Upload, UserRoundPlus, Users, UsersRound, WalletCards, X, XCircle, QrCode, History, Factory, Scissors, ClipboardCheck, PackageCheck
} from "lucide-react";
import { money } from "./data";
import { api } from "./api";
import { OrganizationSwitcher } from './components/OrganizationSwitcher';
import { organizationStorage } from './utils/organizationStorage';
import { NumberInput } from "./components/NumberInput";
import { EditableInvoiceNumber } from "./components/EditableInvoiceNumber";
import { DiscountInput } from "./components/DiscountInput";
import type { Branch, Expense, Invoice, InvoiceLineItem, InvoiceSetting, OwnerBranchSummary, Page, Party, Product, StaffUser } from "./types";
import * as XLSX from "xlsx";
import { BillOfSupplyTemplate } from "./components/BillOfSupplyTemplate";
import { downloadInvoicePdf } from "./utils/pdf";
import { InvoicePdfShare } from "./components/InvoicePdfShare";
import { GARMENT_HSN_CODES } from "./data/hsnCodes";
import { ThermalReceiptTemplate } from "./components/ThermalReceiptTemplate";
import { BarcodeGeneratorModal } from "./components/BarcodeGeneratorModal";
import { RemindersModule } from "./pages/reminders/RemindersModule";
import { GroupShirtWorkspace } from "./pages/group-shirts/GroupShirtWorkspace";
import { HBAccountTransactions } from "./pages/hb-account/HBAccountTransactions";
import { ExpensesModule } from "./pages/expenses/ExpensesModule";
import { CashBank } from "./pages/cash-bank/CashBank";
import { DailySummary } from "./pages/reports/DailySummary";
import { Staff, StaffManagementModal } from "./pages/staff/Staff";
import { Parties, PartyCreateForm, partyPayloadFromForm } from "./pages/parties/Parties";
import { Items, ItemModal, type ItemFormState } from "./pages/inventory/Items";
import { Reports, RateListReportScreen, StockSummaryReportScreen, LowStockSummaryReportScreen, ItemSalesSummaryReportScreen, SalesSummaryReportScreen, DayBookReportScreen, BillWiseProfitReportScreen, EmailExcelReportModal } from "./pages/reports/Reports";
import { SettingsPage } from "./pages/settings/SettingsPage";
import { DashboardLive } from "./pages/dashboard/DashboardLive";
import { PaymentInModule } from "./pages/payment-in/PaymentInModule";
import { GenericVoucherPage } from "./pages/vouchers/GenericVoucherPage";
import { FactoryTrackingPage } from './pages/factory/FactoryTrackingPage';
import { FabricInwardPage } from './pages/factory/FabricInwardPage';

export function shareWhatsAppInvoice(opts: { phone?: string; partyName?: string; number: string; amount: number; paidAmount?: number; paymentMode?: string }) {
  const name = opts.partyName || "Valued Customer";
  const num = opts.number || "Invoice";
  const total = `₹${opts.amount.toLocaleString("en-IN")}`;
  const paid = opts.paidAmount !== undefined ? `₹${opts.paidAmount.toLocaleString("en-IN")}` : total;
  const mode = opts.paymentMode || "Cash";
  const digits = (opts.phone ?? "").replace(/\D/g, "");
  const targetPhone = digits.length === 10 ? `91${digits}` : digits.length > 10 ? digits : "";

  const text = `👔 *Happy Bonding Men's Wear - Pavoorchatram*
--------------------------------------------
Hello *${name}*! Thank you for shopping with us.

🧾 *Invoice No:* ${num}
📅 *Date:* ${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
🏷️ *Total Bill Amount:* ${total}
💳 *Amount Received:* ${paid} (${mode})
--------------------------------------------
Visit us again for premium men's clothing!
📍 West Bus Stand, Pavoorchatram (Near Railway Gate)`;

  const url = targetPhone
    ? `https://wa.me/${targetPhone}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank");
}

const nav: { section: string; items: { id: Page; label: string; icon: typeof LayoutDashboard }[] }[] = [
  { section: "WORKSPACE", items: [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "factory_fabric", label: "Fabric Inward", icon: Factory },
    { id: "factory_cutting", label: "Cutting", icon: Scissors },
    { id: "factory_jobwork", label: "Stitching Job Work", icon: ClipboardCheck },
    { id: "factory_button", label: "Gaja / Button Job Work", icon: ClipboardCheck },
    { id: "factory_qc", label: "Ironing & Quality Check", icon: ClipboardCheck },
    { id: "factory_finished", label: "Finished Goods", icon: PackageCheck },
    { id: "parties", label: "Parties", icon: UsersRound },
    { id: "items", label: "Items & Inventory", icon: Boxes },
    { id: "sales", label: "Sales", icon: ReceiptIndianRupee },
    { id: "group_shirts", label: "Group Shirts", icon: UsersRound },
    { id: "hb_account_transactions", label: "HB Account Transactions", icon: WalletCards },
    { id: "purchases", label: "Purchases", icon: ShoppingBag },
    { id: "reports", label: "Reports", icon: BarChart3 },
  ]},
  { section: "FINANCE", items: [
    { id: "daily_summary", label: "Daily Summary", icon: BarChart3 },
    { id: "cash", label: "Cash & Bank", icon: WalletCards },
    { id: "expenses", label: "Store Expenses", icon: Receipt },
    { id: "pos", label: "POS Billing", icon: ShoppingCart },
  ]},
  { section: "BUSINESS", items: [
    { id: "reminders", label: "Reminders & WhatsApp", icon: MessageCircle },
    { id: "staff", label: "Staff & Payroll", icon: Users },
    { id: "settings", label: "Settings & Backup", icon: Settings },
  ]},
];

export const defaultSignatureUrl = ownerSignatureUrl;
const happyBondingLogo = "/happy-bonding-logo.png?v=2";

export const defaultInvoiceSetting: InvoiceSetting = { invoicePrefix: "HB/SL", paymentTermsDays: 30, terms: "NO REFUND ONCE SOLD. EXCHANGE ONLY AS PER STORE POLICY.", bankName: "", accountName: "", accountNumber: "", ifsc: "", upiId: "", qrText: "", signatureText: "Authorized signatory for Happy Bonding Men's Wear", signatureUrl: "" };

function BarcodeIcon() {
  return <div className="barcode-icon" title="Barcode Scanner"><span/><span/><span/><span/><span/><span/><span/></div>;
}


export default function App() {
  const apiMode = true;
  const [authenticated, setAuthenticated] = useState(api.hasSession());
  const [page, setPage] = useState<Page>("dashboard");
  const [sidebar, setSidebar] = useState(false);
  useAndroidBack(sidebar, () => setSidebar(false));
  const [productRows, setProductRows] = useState<Product[]>([]);
  const [partyRows, setPartyRows] = useState<Party[]>([]);
  const [invoiceRows, setInvoiceRows] = useState<Invoice[]>([]);
  const [invoiceSetting, setInvoiceSetting] = useState<InvoiceSetting>(defaultInvoiceSetting);
  const [branchRows, setBranchRows] = useState<Branch[]>([]);
  const [currentBranchId, setCurrentBranchId] = useState(api.currentBranchId());
  const [ownerSummary, setOwnerSummary] = useState<OwnerBranchSummary[]>([]);
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [changePasswordModalOpen, setChangePasswordModalOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [salesView, setSalesView] = useState({ key: 0, create: false });

  const [activeInvoiceModal, setActiveInvoiceModal] = useState<Invoice | null>(null);

  const handleLogout = () => {
    ++loadSequence.current;
    initializedWorkspace.current = false;
    api.logout();
    setAuthenticated(false);
    notify("Logged out successfully");
  };


  const [dataError, setDataError] = useState("");
  const [dataLoading, setDataLoading] = useState(true);
  const loadSequence = useRef(0);
  const initializedWorkspace = useRef(false);
  const refreshAppData = async () => {
    const sequence = ++loadSequence.current;
    const branchAtStart = api.currentBranchId();
    setDataLoading(true); setDataError("");
    try {
      // Resolve the default before requesting branch data, including existing sessions.
      if (!initializedWorkspace.current) {
        const accessibleBranches = await api.branches();
        if (sequence !== loadSequence.current || branchAtStart !== api.currentBranchId()) return;
        const preferred = accessibleBranches.find(b => b.code.trim().toUpperCase() === "PCM")
          ?? accessibleBranches.find(b => b.name.trim().toLowerCase() === "pavoorchatram")
          ?? accessibleBranches.find(b => b.id === branchAtStart)
          ?? accessibleBranches[0];
        initializedWorkspace.current = true;
        if (preferred && preferred.id !== branchAtStart) {
          api.setCurrentBranch(preferred.id);
          setCurrentBranchId(preferred.id);
          return;
        }
      }
      const session = await api.me();
      if (sequence !== loadSequence.current || branchAtStart !== api.currentBranchId()) return;
      const [nextProducts, nextParties, nextInvoices, nextSetting, nextBranches, nextSummary] = await Promise.all([api.products(), api.parties(), api.sales(), api.invoiceSetting(), api.branches(), session.isAdmin ? api.ownerSummary() : Promise.resolve([])]);
      if (sequence !== loadSequence.current || branchAtStart !== api.currentBranchId()) return;
      setProductRows(nextProducts); setPartyRows(nextParties); setInvoiceRows(nextInvoices);
      setInvoiceSetting(nextSetting); setBranchRows(nextBranches); setOwnerSummary(nextSummary);
      const branch = nextBranches.find(b => b.id === api.currentBranchId()) ?? nextBranches[0];
      if (branch) { api.setCurrentBranch(branch.id); setCurrentBranchId(branch.id); }
    } catch (error) { if (sequence === loadSequence.current) setDataError(error instanceof Error ? error.message : "Could not load backend data"); }
    finally { if (sequence === loadSequence.current) setDataLoading(false); }
  };
  useEffect(() => {
    const failed = (event: Event) => setToast((event as CustomEvent<string>).detail);
    const expired = () => { ++loadSequence.current; setAuthenticated(false); setProductRows([]); setPartyRows([]); setInvoiceRows([]); };
    window.addEventListener("hb-api-error", failed); window.addEventListener("hb-session-expired", expired);
    return () => { window.removeEventListener("hb-api-error", failed); window.removeEventListener("hb-session-expired", expired); };
  }, []);

  useEffect(() => {
    if (authenticated) {
      void refreshAppData();
    }
  }, [authenticated, currentBranchId]);

  const [expandedNav, setExpandedNav] = useState<"sales" | "purchases" | "parties" | null>(null);
  const [createDropdownOpen, setCreateDropdownOpen] = useState(false);
  const createDropdownRef = useDismissibleDropdown(createDropdownOpen, () => setCreateDropdownOpen(false));
  const [autoOpenShareLedger, setAutoOpenShareLedger] = useState(false);
  const [activeReportSubScreen, setActiveReportSubScreen] = useState<string | null>(null);
  const [reportDateSelection, setReportDateSelection] = useState<DateRangeSelection>();

  const handleNavigateReportsFromSales = (reportName: string, selection?: DateRangeSelection) => {
    setReportDateSelection(selection);
    setPage("reports");
    if (reportName === "sales_summary") setActiveReportSubScreen("Sales summary");
    else if (reportName === "daybook") setActiveReportSubScreen("DayBook");
    else if (reportName === "bill_wise_profit") setActiveReportSubScreen("Bill-wise profit");
    else if (reportName === "gstr1") setActiveReportSubScreen("GSTR-1 sales");
    else setActiveReportSubScreen(reportName);
  };

  const go = (id: Page) => {
    if (id === "reports") setReportDateSelection(undefined);
    if (id === "sales") setSalesView(view => ({ key: view.key + 1, create: false }));
    setPage(id);
    setSidebar(false);
    setCreateDropdownOpen(false);
    if (id === "parties") {
      setExpandedNav("parties");
    } else if (["sales", "quotation", "payment_in", "sales_return", "credit_note", "delivery_challan", "proforma_invoice"].includes(id)) {
      setExpandedNav("sales");
    } else if (["purchases", "payment_out", "purchase_return", "debit_note", "purchase_orders", "expenses"].includes(id)) {
      setExpandedNav("purchases");
    }
  };
  const openSalesInvoice = () => {
    setPage("sales");
    setSalesView(view => ({ key: view.key + 1, create: true }));
    setSidebar(false);
    setCreateDropdownOpen(false);
  };
  const openFinishedGoodsInvoice = async () => {
    try {
      await api.syncFinishedGoodsStock();
      setProductRows(await api.products());
      openSalesInvoice();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Finished stock could not be prepared for invoicing.");
    }
  };
  const [pendingSwitchBranch, setPendingSwitchBranch] = useState<{ id: string; name: string } | null>(null);
  const currentBranch = branchRows.find(branch => branch.id === currentBranchId) || branchRows[0];
  const handleBranchChange = (branchId: string) => {
    if (branchId === currentBranchId) return;
    const targetBranch = branchRows.find(b => b.id === branchId);
    if (!targetBranch) return;
    setPendingSwitchBranch({ id: branchId, name: targetBranch.name });
  };



  const handleSyncNow = async () => {
    try {
      const queued = JSON.parse(organizationStorage.getItem("hb_offline_queue") || "[]");
      if (Array.isArray(queued) && queued.length > 0) {
        const result = await api.pushSync(queued);
        organizationStorage.removeItem("hb_offline_queue");
        notify(`Online sync complete: ${result.accepted} changes uploaded`);
        return;
      }
      const status = await api.syncStatus();
      const pending = status.queue.find(row => row.status === "PENDING")?.count || 0;
      notify(pending ? `${pending} sync changes pending` : "Online sync is up to date");
    } catch {
      notify("Offline mode: changes will sync when internet is available");
    }
  };
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2400); };
  const openInvoiceDetail = async (inv: Invoice) => {
    setActiveInvoiceModal(inv);
    try {
      const fresh = await api.sale(inv.id);
      setActiveInvoiceModal(fresh);
    } catch {
      notify("Showing saved invoice from current list");
    }
  };
  const refreshActiveInvoiceAfterPayment = async (invoiceId: string | number) => {
    await refreshAppData();
    try {
      const fresh = await api.sale(invoiceId);
      setActiveInvoiceModal(fresh);
    } catch {
      setActiveInvoiceModal(null);
    }
  };

  // Global ERP Keyboard Shortcuts Listener
  useEffect(() => {
    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      // F2 Shortcut -> Create Sales Invoice
      if (e.key === "F2") {
        e.preventDefault();
        openSalesInvoice();
        notify("Shortcut F2: Opened Create Sales Invoice");
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === "s") {
          e.preventDefault();
          openSalesInvoice();
          notify("Shortcut Alt+S: Sales Invoice");
        } else if (key === "b") {
          e.preventDefault();
          go("pos");
          notify("Shortcut Alt+B: POS Billing");
        } else if (key === "p") {
          e.preventDefault();
          go("purchases");
          notify("Shortcut Alt+P: Purchases");
        } else if (key === "i") {
          e.preventDefault();
          go("sales");
          notify("Shortcut Alt+I: Payment In");
        } else if (key === "o") {
          e.preventDefault();
          notify("Shortcut Alt+O: Payment Out");
        } else if (key === "c") {
          e.preventDefault();
          go("sales");
          notify("Shortcut Alt+C: Sales Return");
        } else if (key === "r") {
          e.preventDefault();
          notify("Shortcut Alt+R: Purchase Return");
        } else if (key === "q") {
          e.preventDefault();
          go("sales");
          notify("Shortcut Alt+Q: Quotation / Estimate");
        } else if (key === "e") {
          e.preventDefault();
          notify("Shortcut Alt+E: Expense");
        } else if (key === "y") {
          e.preventDefault();
          go("parties");
          notify("Shortcut Alt+Y: Parties");
        } else if (key === "m") {
          e.preventDefault();
          go("items");
          notify("Shortcut Alt+M: Items & Inventory");
        } else if (key === "h") {
          e.preventDefault();
          window.open("https://wa.me/917708030903", "_blank");
          notify("Shortcut Alt+H: Opening Customer Support");
        }
      }
    };

    window.addEventListener("keydown", handleGlobalShortcuts);
    return () => window.removeEventListener("keydown", handleGlobalShortcuts);
  }, []);

  if (!authenticated) return <LoginScreen onLogin={() => { setDataLoading(true); setDataError(""); setCurrentBranchId(api.currentBranchId()); setAuthenticated(true); }}/>;
  if (dataLoading) return <div className="erp-startup" role="status" aria-live="polite" aria-busy="true">
    <div className="erp-startup-card"><span className="erp-startup-spinner" aria-hidden="true" /><h1>Happy Bonding ERP</h1><p>Loading your workspace…</p></div>
  </div>;
  if (dataError) return <div className="erp-startup"><div className="erp-startup-card"><h1>Unable to load your workspace</h1><p role="alert">{dataError}</p><div className="erp-startup-actions"><button className="primary" onClick={() => void refreshAppData()}>Retry</button><button className="secondary" onClick={handleLogout}>Sign out</button></div></div></div>;

  const isBondcraftOrganization = businessName().trim().toLowerCase().includes("bondcraft");
  return <div className={`app-shell${isBondcraftOrganization ? " bondcraft-org" : ""}`}>
    <aside className={`sidebar ${sidebar ? "open" : ""}`}>
      <div className="brand">
        <div className="brand-logo">{isHappyBonding() ? <img src={happyBondingLogo} alt="Company logo"/> : <Building2 />}</div>
        <div><strong>{businessName()}</strong><span>ERP</span></div>
        <button className="icon-button close-menu" onClick={() => setSidebar(false)}><X size={19}/></button>
      </div>
      <div className="new-sale-split-wrap" ref={createDropdownRef}>
        <button className="new-sale-main-btn" onClick={openSalesInvoice}>
          Create Sales Invoice
        </button>
        <button
          type="button"
          className={`new-sale-arrow-btn ${createDropdownOpen ? "active" : ""}`}
          onClick={(e) => { e.stopPropagation(); setCreateDropdownOpen(!createDropdownOpen); }}
          title="Quick Create Menu"
        >
          <ChevronDown size={17}/>
        </button>

        {createDropdownOpen && (
          <div className="create-tx-dropdown-menu" onClick={(e) => e.stopPropagation()}>
            <div className="create-tx-group">
              <div className="create-tx-header">GENERAL</div>
              <button type="button" className="create-tx-item" onClick={() => { go("parties"); notify("Navigated to Parties page"); }}>
                <div className="create-tx-icon-box"><UserRoundPlus size={15} /></div> Create Party
              </button>
              <button type="button" className="create-tx-item" onClick={() => { go("items"); notify("Navigated to Items & Inventory"); }}>
                <div className="create-tx-icon-box"><Boxes size={15} /></div> Create Item
              </button>
            </div>

            <div className="create-tx-group">
              <div className="create-tx-header">SALES TRANSACTIONS</div>
              <button type="button" className="create-tx-item" onClick={() => go("quotation")}>
                <div className="create-tx-icon-box"><FileSpreadsheet size={15} /></div> Quotation
              </button>
              <button type="button" className="create-tx-item" onClick={() => go("payment_in")}>
                <div className="create-tx-icon-box"><CreditCard size={15} /></div> Payment In
              </button>
              <button type="button" className="create-tx-item" onClick={() => go("sales_return")}>
                <div className="create-tx-icon-box"><ReceiptIndianRupee size={15} /></div> Sales Return
              </button>
              <button type="button" className="create-tx-item" onClick={() => go("credit_note")}>
                <div className="create-tx-icon-box"><ClipboardList size={15} /></div> Credit Note
              </button>
              <button type="button" className="create-tx-item" onClick={() => go("delivery_challan")}>
                <div className="create-tx-icon-box"><Boxes size={15} /></div> Delivery Challan
              </button>
              <button type="button" className="create-tx-item" onClick={() => go("proforma_invoice")}>
                <div className="create-tx-icon-box"><FileText size={15} /></div> Proforma Invoice
              </button>
            </div>

            <div className="create-tx-group">
              <div className="create-tx-header">PURCHASE TRANSACTIONS</div>
              <button type="button" className="create-tx-item" onClick={() => go("purchases")}>
                <div className="create-tx-icon-box"><ShoppingBag size={15} /></div> Purchase
              </button>
              <button type="button" className="create-tx-item" onClick={() => go("payment_out")}>
                <div className="create-tx-icon-box"><CreditCard size={15} /></div> Payment Out
              </button>
              <button type="button" className="create-tx-item" onClick={() => go("purchase_return")}>
                <div className="create-tx-icon-box"><ShoppingBag size={15} /></div> Purchase Return
              </button>
              <button type="button" className="create-tx-item" onClick={() => go("debit_note")}>
                <div className="create-tx-icon-box"><ClipboardList size={15} /></div> Debit Note
              </button>
              <button type="button" className="create-tx-item" onClick={() => go("purchase_orders")}>
                <div className="create-tx-icon-box"><Boxes size={15} /></div> Purchase Orders
              </button>
              <button type="button" className="create-tx-item" onClick={() => go("expenses")}>
                <div className="create-tx-icon-box"><WalletCards size={15} /></div> Create Expense
              </button>
            </div>
          </div>
        )}
      </div>

      <nav>{nav.map(group => <div className="nav-group" key={group.section}>
        <p>{group.section}</p>
        {group.items.filter(item => !item.id.startsWith('factory_') || businessName().trim().toLowerCase().includes('bondcraft')).map(item => (
          <div key={item.id}>
            <button
              className={page === item.id || (item.id === "parties" && page === "parties") || (item.id === "sales" && ["sales", "quotation", "payment_in", "sales_return", "credit_note", "delivery_challan", "proforma_invoice"].includes(page)) || (item.id === "purchases" && ["purchases", "payment_out", "purchase_return", "debit_note", "purchase_orders", "expenses"].includes(page)) ? "active" : ""}
              onClick={() => {
                if (item.id === "parties") {
                  setExpandedNav(expandedNav === "parties" ? null : "parties");
                  if (page !== "parties") {
                    go("parties");
                  }
                } else if (item.id === "sales") {
                  setExpandedNav(expandedNav === "sales" ? null : "sales");
                  if (!["sales", "quotation", "payment_in", "sales_return", "credit_note", "delivery_challan", "proforma_invoice"].includes(page)) {
                    go("sales");
                  }
                } else if (item.id === "purchases") {
                  setExpandedNav(expandedNav === "purchases" ? null : "purchases");
                  if (!["purchases", "payment_out", "purchase_return", "debit_note", "purchase_orders", "expenses"].includes(page)) {
                    go("purchases");
                  }
                } else {
                  go(item.id);
                }
              }}
            >
              <item.icon size={18}/><span>{item.label}</span>
              {(item.id === "parties" || item.id === "sales" || item.id === "purchases") && <ChevronDown size={14} style={{ marginLeft: "auto", transform: expandedNav === item.id ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s ease" }} />}
            </button>

            {item.id === "parties" && expandedNav === "parties" && (
              <div className="nav-sub-items">
                <button className={`nav-sub-item ${page === "parties" ? "active" : ""}`} onClick={() => go("parties")}>
                  All Parties
                </button>
                <button
                  className="nav-sub-item"
                  onClick={() => {
                    go("parties");
                    setAutoOpenShareLedger(true);
                  }}
                >
                  SharedLedger <span className="pill warning" style={{ marginLeft: "auto", fontSize: 8, padding: "2px 5px" }}>New</span>
                </button>
              </div>
            )}
            {item.id === "sales" && expandedNav === "sales" && (
              <div className="nav-sub-items">
                <button className={`nav-sub-item ${page === "sales" ? "active" : ""}`} onClick={() => go("sales")}>Sales Invoices</button>
                <button className={`nav-sub-item ${page === "quotation" ? "active" : ""}`} onClick={() => go("quotation")}>Quotation / Estimate</button>
                <button className={`nav-sub-item ${page === "payment_in" ? "active" : ""}`} onClick={() => go("payment_in")}>Payment In</button>
                <button className={`nav-sub-item ${page === "sales_return" ? "active" : ""}`} onClick={() => go("sales_return")}>Sales Return</button>
                <button className={`nav-sub-item ${page === "credit_note" ? "active" : ""}`} onClick={() => go("credit_note")}>Credit Note</button>
                <button className={`nav-sub-item ${page === "delivery_challan" ? "active" : ""}`} onClick={() => go("delivery_challan")}>Delivery Challan</button>
                <button className={`nav-sub-item ${page === "proforma_invoice" ? "active" : ""}`} onClick={() => go("proforma_invoice")}>Proforma Invoice</button>
              </div>
            )}
            {item.id === "purchases" && expandedNav === "purchases" && (
              <div className="nav-sub-items">
                <button className={`nav-sub-item ${page === "purchases" ? "active" : ""}`} onClick={() => go("purchases")}>Purchase Invoices</button>
                <button className={`nav-sub-item ${page === "payment_out" ? "active" : ""}`} onClick={() => go("payment_out")}>Payment Out</button>
                <button className={`nav-sub-item ${page === "purchase_return" ? "active" : ""}`} onClick={() => go("purchase_return")}>Purchase Return</button>
                <button className={`nav-sub-item ${page === "debit_note" ? "active" : ""}`} onClick={() => go("debit_note")}>Debit Note</button>
                <button className={`nav-sub-item ${page === "purchase_orders" ? "active" : ""}`} onClick={() => go("purchase_orders")}>Purchase Orders</button>
                <button className={`nav-sub-item ${page === "expenses" ? "active" : ""}`} onClick={() => go("expenses")}>Expenses</button>
              </div>
            )}
          </div>
        ))}
      </div>)}</nav>
      <OrganizationSwitcher />
    </aside>
    <main>
      <header className="topbar">
        <button aria-label="Open navigation" className="icon-button menu-button" onClick={() => setSidebar(true)}><Menu/></button>
        <div><strong>{businessName()} ERP</strong><span>{new Date().toLocaleDateString("en-IN",{day:"2-digit",month:"long",year:"numeric",weekday:"long"})} · {currentBranch?.name || "Branch"} Store</span></div>
        <div className="top-actions">
          <button className="icon-button" title="Sync Offline Changes" onClick={handleSyncNow}><CheckSquare size={19}/></button>
          <button className="icon-button" title="Search ERP"><Search size={19}/></button>
          <button className="secondary compact" style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "6px 10px", fontSize: 12, cursor: "pointer" }} onClick={() => setChangePasswordModalOpen(true)} title="Change Password">
            🔑 Change Password
          </button>
          <button className="secondary compact" style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "6px 10px", fontSize: 12, cursor: "pointer", background: "#fef2f2", color: "#dc2626", borderColor: "#fca5a5" }} onClick={handleLogout} title="Logout">
            🚪 Logout
          </button>
          <div className="user-profile-badge" title="Saravana Kumar (Store Admin) - Click to change password" onClick={() => setChangePasswordModalOpen(true)} style={{ cursor: "pointer" }}>
            <div className="avatar">SK</div>
            <div className="user-info-text">
              <strong>Saravana Kumar</strong>
              <small>Store Admin</small>
            </div>
          </div>
        </div>
      </header>
      <section className={page === "pos" ? "page pos-page" : "page"}>
        {page === "dashboard" && <DashboardLive onOpenGroupShirts={() => go("group_shirts")} products={productRows} parties={partyRows} invoices={invoiceRows} ownerSummary={ownerSummary} onNewSale={openSalesInvoice} onSelectInvoice={openInvoiceDetail} onSeeAllTransactions={() => go("sales")}/>}
        {page === "factory_fabric" && <FabricInwardPage notify={notify} />}
        {["factory_cutting", "factory_jobwork", "factory_button", "factory_qc", "factory_finished"].includes(page) && <FactoryTrackingPage page={page} notify={notify} onNavigate={go} bondcraftMode={businessName().trim().toLowerCase().includes("bondcraft")} onCreateInvoice={page === "factory_finished" && businessName().trim().toLowerCase().includes("bondcraft") ? () => void openFinishedGoodsInvoice() : undefined} />}
        {page === "parties" && <Parties onSelectInvoice={openInvoiceDetail} invoiceDetailOpen={!!activeInvoiceModal} rows={partyRows} setRows={setPartyRows} notify={notify} apiMode={apiMode} onNavigateReport={() => setPage("reports")} autoOpenShareLedger={autoOpenShareLedger} onClearAutoOpenShareLedger={() => setAutoOpenShareLedger(false)} />} 
        {page === "items" && (
          <Items key={currentBranchId} rows={productRows} invoices={invoiceRows} setRows={setProductRows} notify={notify} apiMode={apiMode} invoiceDetailOpen={!!activeInvoiceModal} bondcraftMode={businessName().trim().toLowerCase().includes("bondcraft")} onOpenInvoice={async id => { const invoice = await api.sale(id); setActiveInvoiceModal(invoice); }} />
        )}
        {page === "sales" && <Sales rows={invoiceRows} products={productRows} parties={partyRows} setting={invoiceSetting} setSetting={setInvoiceSetting} setRows={setInvoiceRows} setParties={setPartyRows} setProducts={setProductRows} notify={notify} key={salesView.key} initialCreate={salesView.create} onSelectInvoice={openInvoiceDetail} onNavigateReports={handleNavigateReportsFromSales} bondcraftMode={businessName().trim().toLowerCase().includes("bondcraft")}/>}
        {page === "quotation" && <GenericVoucherPage title="Quotation / Estimate" subtitle="Create and track estimates for customers before final sale." action="+ Create Quotation" icon={FileSpreadsheet} type="Quotation" parties={partyRows} products={productRows} invoices={invoiceRows} notify={notify} />}
        {page === "payment_in" && <PaymentInModule parties={partyRows} invoices={invoiceRows} notify={notify} onDataChanged={refreshAppData} currentBranchId={currentBranchId} />}
        {page === "sales_return" && <GenericVoucherPage title="Sales Return" subtitle="Track customer garment returns & credit balances." action="+ Create Sales Return" icon={ReceiptIndianRupee} type="Sales Return" parties={partyRows} products={productRows} invoices={invoiceRows} notify={notify} />}
        {page === "credit_note" && <GenericVoucherPage title="Credit Note" subtitle="Issue credit notes against returns & pricing adjustments." action="+ Create Credit Note" icon={ClipboardList} type="Credit Note" parties={partyRows} products={productRows} invoices={invoiceRows} notify={notify} />}
        {page === "delivery_challan" && <GenericVoucherPage title="Delivery Challan" subtitle="Track dispatch of goods, transport & delivery notes." action="+ Create Delivery Challan" icon={Boxes} type="Delivery Challan" parties={partyRows} products={productRows} invoices={invoiceRows} notify={notify} />}
        {page === "proforma_invoice" && <GenericVoucherPage title="Proforma Invoice" subtitle="Draft & send proforma invoices prior to supply." action="+ Create Proforma" icon={FileText} type="Proforma Invoice" parties={partyRows} products={productRows} invoices={invoiceRows} notify={notify} />}

        {page === "purchases" && <GenericVoucherPage title="Purchase Invoices" subtitle="Supplier purchases, stock entries & payable tracking." action="+ Create Purchase" icon={ShoppingBag} type="Purchase Invoice" parties={partyRows} products={productRows} invoices={invoiceRows} notify={notify} invoiceSetting={invoiceSetting} onProductsChanged={setProductRows} onPartyCreated={party => setPartyRows(rows => [...rows, party])} />}
        {page === "payment_out" && <GenericVoucherPage title="Payment Out" subtitle="Record payments made to suppliers & vendors." action="+ Record Payment Out" icon={CreditCard} type="Payment Out" parties={partyRows} products={productRows} invoices={invoiceRows} notify={notify} />}
        {page === "purchase_return" && <GenericVoucherPage title="Purchase Return" subtitle="Return damaged/excess goods to suppliers & debit balance." action="+ Create Purchase Return" icon={ShoppingBag} type="Purchase Return" parties={partyRows} products={productRows} invoices={invoiceRows} notify={notify} />}
        {page === "debit_note" && <GenericVoucherPage title="Debit Note" subtitle="Issue debit notes to suppliers for price differences or returns." action="+ Create Debit Note" icon={ClipboardList} type="Debit Note" parties={partyRows} products={productRows} invoices={invoiceRows} notify={notify} />}
        {page === "purchase_orders" && <GenericVoucherPage title="Purchase Orders" subtitle="Send POs to vendors & manage upcoming stock shipments." action="+ Create PO" icon={Boxes} type="Purchase Order" parties={partyRows} products={productRows} invoices={invoiceRows} notify={notify} />}
        {page === "expenses" && <ExpensesModule notify={notify} currentBranchId={currentBranchId} />}
        {page === "daily_summary" && <DailySummary key={currentBranchId} branchId={currentBranchId} onOpenInvoice={async id => { const invoice = await api.sale(id); setActiveInvoiceModal(invoice); }} />}
        {page === "hb_account_transactions" && <HBAccountTransactions key={currentBranchId} />}

        {page === "reminders" && <RemindersModule parties={partyRows} invoices={invoiceRows} notify={notify} />}
        {page === "group_shirts" && <GroupShirtWorkspace key={currentBranchId} onBack={() => go("dashboard")} />}

        {page === "reports" && <Reports onOpenInvoice={async id => { const invoice = await api.sale(id); setActiveInvoiceModal(invoice); }} key={currentBranchId} products={productRows} invoices={invoiceRows} notify={notify} initialReport={activeReportSubScreen} initialDateSelection={reportDateSelection}/>}
        {page === "cash" && <CashBank notify={notify}/>} 
        {page === "pos" && <Sales rows={invoiceRows} products={productRows} parties={partyRows} setting={invoiceSetting} setSetting={setInvoiceSetting} setRows={setInvoiceRows} setParties={setPartyRows} setProducts={setProductRows} notify={notify} key="pos" initialCreate={true} onSelectInvoice={openInvoiceDetail} onNavigateReports={handleNavigateReportsFromSales} bondcraftMode={businessName().trim().toLowerCase().includes("bondcraft")}/>}
        {page === "staff" && <Staff branches={branchRows} notify={notify} />}
        {page === "settings" && <SettingsPage notify={notify} branches={branchRows} currentBranchId={currentBranchId} onSwitchBranch={handleBranchChange} onRefreshData={refreshAppData} onStaff={() => setStaffModalOpen(true)} />}

      </section>
    </main>
    {sidebar && <div className="scrim" onClick={() => setSidebar(false)}/>} 
    {toast && <div className="toast">{toast}</div>}
    {activeInvoiceModal && <InvoiceDetailModal invoice={activeInvoiceModal} setting={invoiceSetting} notify={notify} onPaymentSaved={refreshActiveInvoiceAfterPayment} onClose={() => setActiveInvoiceModal(null)} />}
    {branchModalOpen && <BranchManagementModal branches={branchRows} onClose={() => setBranchModalOpen(false)} onSaved={async () => { await refreshAppData(); setBranchModalOpen(false); notify("Branch saved"); }} notify={notify} />}
    {staffModalOpen && <StaffManagementModal branches={branchRows} onClose={() => setStaffModalOpen(false)} notify={notify} />}
    {changePasswordModalOpen && <ChangePasswordModal onClose={() => setChangePasswordModalOpen(false)} notify={notify} />}
    {pendingSwitchBranch && <BranchSwitchAuthModal branch={pendingSwitchBranch} onClose={() => setPendingSwitchBranch(null)} onSuccess={(bId) => { api.setCurrentBranch(bId); setDataLoading(true); setCurrentBranchId(bId); }} notify={notify} />}
  </div>;

}

function ChangePasswordModal({ onClose, notify }: { onClose: () => void; notify: (msg: string) => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newPassword.length < 6) {
      notify("New password must be at least 6 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      notify("New passwords do not match!");
      return;
    }
    try {
      setSaving(true);
      await api.changePassword(currentPassword, newPassword);
      notify("✅ Password changed successfully!");
      onClose();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Password change failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="🔑 Change My Password" onClose={onClose}>
      <form className="form-grid" onSubmit={handleSubmit} style={{ gap: 12 }}>
        <label className="full">Current Password
          <div style={{ position: "relative", width: "100%" }}>
            <input type={showPass ? "text" : "password"} value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required placeholder="Enter current password" style={{ width: "100%", paddingRight: 40 }} />
            <button type="button" onClick={() => setShowPass(!showPass)} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", cursor: "pointer", color: "#64748b" }}>
              {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>
        <label className="full">New Password
          <input type={showPass ? "text" : "password"} value={newPassword} onChange={e => setNewPassword(e.target.value)} minLength={6} required placeholder="Enter new password (min 6 chars)" />
        </label>
        <label className="full">Confirm New Password
          <input type={showPass ? "text" : "password"} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} minLength={6} required placeholder="Re-enter new password" />
        </label>
        <div className="modal-actions full">
          <button type="button" className="secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="primary" disabled={saving}>{saving ? "Updating..." : "Update Password"}</button>
        </div>
      </form>
    </Modal>
  );
}

function BranchSwitchAuthModal({ branch, onClose, onSuccess, notify }: { branch: { id: string; name: string }; onClose: () => void; onSuccess: (branchId: string) => void; notify: (msg: string) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [verifying, setVerifying] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return notify("Please enter branch username and password");
    setVerifying(true);
    try {
      const res = await api.switchBranch(branch.id, email, password);
      if (res.ok) {
        notify(`Authenticated & switched to ${branch.name}`);
        onSuccess(branch.id);
        onClose();
      }
    } catch (err: any) {
      notify(err.message || "Invalid branch credentials");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <Modal title={`Branch Access Authentication - ${branch.name}`} onClose={onClose}>
      <p style={{ fontSize: 13, color: "#64748b", marginBottom: 16 }}>
        Please enter staff/branch credentials to access <strong>{branch.name}</strong> data.
      </p>
      <form className="form-grid" onSubmit={handleSubmit}>
        <label className="full">Branch Username / Email
          <input type="email" placeholder="branch@happybonding.in" value={email} onChange={e => setEmail(e.target.value)} required autoFocus />
        </label>
        <label className="full">Branch Password
          <input type="password" placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} required />
        </label>
        <div className="modal-actions full" style={{ marginTop: 12 }}>
          <button type="button" className="secondary" onClick={onClose} disabled={verifying}>Cancel</button>
          <button className="primary" disabled={verifying}>{verifying ? "Verifying..." : "Verify & Switch Branch"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function EditBranchModal({ branch, onClose, onSaved, notify }: { branch: Branch; onClose: () => void; onSaved: () => void; notify: (msg: string) => void }) {
  const [saving, setSaving] = useState(false);
  const [code, setCode] = useState(branch.code || "");
  const [name, setName] = useState(branch.name || "");
  const [phone, setPhone] = useState(branch.phone || "");
  const [address, setAddress] = useState(branch.address || "");
  const initialEmail = branch.memberships?.find(m => m.user?.email && m.user.email.toLowerCase() !== "admin@happybonding.in")?.user?.email || branch.memberships?.[0]?.user?.email || "";
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!code || !name) return notify("Branch code and name are required.");
    try {
      setSaving(true);
      await api.updateBranch(branch.id, {
        code,
        name,
        phone,
        address,
        email: email.trim(),
        password,
      });
      notify(`✅ Branch '${name}' details & credentials updated!`);
      onSaved();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Branch update failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`✏️ Edit Branch & Credentials - ${branch.name}`} onClose={onClose}>
      <form className="form-grid" onSubmit={handleSubmit}>
        <label>Branch Code
          <input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="PAV" required />
        </label>
        <label>Branch Name
          <input value={name} onChange={e => setName(e.target.value)} placeholder="Pavoorchatram Store" required />
        </label>
        <label>Phone Number
          <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="7708030903" />
        </label>
        <label>Branch Username / Email
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="branch@happybonding.in" />
        </label>
        <label className="full">
          Branch Password (for login & branch switch authentication)
          <div style={{ position: "relative", width: "100%" }}>
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Leave blank to keep existing password"
              minLength={6}
              style={{ width: "100%", paddingRight: 40 }}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", cursor: "pointer", color: "#64748b" }}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <small style={{ color: "#64748b", marginTop: 4, display: "block" }}>
            Enter new password (min 6 chars) to reset password for this branch login.
          </small>
        </label>
        <label className="full">Branch Address
          <textarea value={address} onChange={e => setAddress(e.target.value)} placeholder="Full store address" />
        </label>
        <div className="modal-actions full">
          <button type="button" className="secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="primary" disabled={saving}>{saving ? "Saving Changes..." : "Save Branch & Credentials"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function BranchManagementModal({ branches, onClose, onSaved, notify }: { branches: Branch[]; onClose: () => void; onSaved: () => void; notify: (msg: string) => void }) {

  const [saving, setSaving] = useState(false);
  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      setSaving(true);
      await api.createBranch({
        code: String(form.get("code") || ""),
        name: String(form.get("name") || ""),
        address: String(form.get("address") || ""),
        phone: String(form.get("phone") || ""),
        email: String(form.get("email") || "").trim(),
        password: String(form.get("password") || ""),
      });
      onSaved();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Branch save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Branch Management & Credentials" onClose={onClose} wide>
      <div className="table-scroll" style={{ maxHeight: 220, marginBottom: 16 }}>
        <table><thead><tr><th>Code</th><th>Branch</th><th>Branch Username/Email</th><th>Phone</th><th>Address</th></tr></thead><tbody>
          {branches.map(branch => {
            const staffEmail = branch.memberships?.find(m => m.user?.email && m.user.email.toLowerCase() !== "admin@happybonding.in")?.user?.email || branch.memberships?.[0]?.user?.email || "-";
            return (
              <tr key={branch.id}>
                <td>{branch.code}</td>
                <td><strong>{branch.name}</strong></td>
                <td><code style={{ fontSize: 11, background: "#f1f5f9", padding: "2px 6px", borderRadius: 4 }}>{staffEmail}</code></td>
                <td>{branch.phone || "-"}</td>
                <td>{branch.address || "-"}</td>
              </tr>
            );
          })}
        </tbody></table>
      </div>
      <form className="form-grid" onSubmit={handleSubmit}>
        <label>Branch Code<input name="code" placeholder="TEN" required /></label>
        <label>Branch Name<input name="name" placeholder="Tenkasi" required /></label>
        <label>Phone<input name="phone" placeholder="Branch phone" /></label>
        <label>Branch Username / Email<input name="email" type="email" placeholder="tenkasi@happybonding.in" /></label>
        <label className="full">Branch Password (for login & branch switch access)<input name="password" type="password" placeholder="Set password (min 6 characters)" minLength={6} /></label>
        <label className="full">Address<textarea name="address" placeholder="Branch address" /></label>
        <div className="modal-actions full"><button type="button" className="secondary" onClick={onClose} disabled={saving}>Cancel</button><button className="primary" disabled={saving}>{saving ? "Saving..." : "Save Branch"}</button></div>
      </form>
    </Modal>
  );
}



function LoginScreen({ onLogin }: { onLogin: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const emailVal = String(form.get("email")).trim();
    const passVal = String(form.get("password")).trim();

    try {
      if (isAndroidApp()) saveMobileServer(String(form.get("serverUrl") || ""));
      const loginRes = await api.login(emailVal, passVal);
      if (loginRes?.branchIds?.[0]) {
        api.setCurrentBranch(loginRes.branchIds[0]);
      }
      onLogin();
    } catch (err: any) {
      setError(err?.message || "Login failed. Check backend connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="brand-logo login-brand-logo">
          <img src={happyBondingLogo} alt="Happy Bonding logo" />
        </div>
        <div>
          <h1>Welcome back</h1>
          <p>Sign in to Happy Bonding ERP</p>
        </div>
        <form onSubmit={submit}>
          {isAndroidApp() && <details className="mobile-server-settings"><summary>Connection settings</summary><label>Store website address<input name="serverUrl" type="url" defaultValue={getMobileServer()} placeholder="https://billing.yourdomain.com" autoCapitalize="none" autoCorrect="off" required /><small>Use the secure website address provided by your store admin.</small></label></details>}
          <label>
            Email address
            <input name="email" type="text" autoComplete="username" placeholder="Username or email" required />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            Password
            <div style={{ position: "relative", width: "100%" }}>
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter password"
                required
                style={{ width: "100%", paddingRight: 40 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                title={showPassword ? "Hide password" : "Show password"}
                style={{
                  position: "absolute",
                  right: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                  color: "#64748b",
                  display: "grid",
                  placeItems: "center",
                  padding: 4,
                }}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          {error && <div className="login-error">{error}</div>}
          <button className="primary" disabled={busy}>
            {busy ? "Signing in..." : "Sign in"}
          </button>
        </form>
        <small>Secure access · Branch permissions · Audit enabled</small>
      </section>
      <aside>
        <div>
          <img className="hero-logo" src={happyBondingLogo} alt="Happy Bonding logo" />
          <span>HAPPY BONDING ERP</span>
          <h2>One system for every sale, stock movement and rupee.</h2>
          <p>GST billing, garment variants and branch-wise control designed for your store.</p>
        </div>
      </aside>
    </main>
  );
}

export function PageHeading({ title, subtitle, action, onAction }: { title: string; subtitle: string; action?: string; onAction?: () => void }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{subtitle}</p></div>{action && <button className="primary" onClick={onAction}><Plus size={17}/>{action}</button>}</div>;
}

export function Metric({ label, value, icon: Icon, tone = "amber", hint, onClick, selected }: { label: string; value: string; icon: typeof TrendingUp; tone?: string; hint?: string; onClick?: () => void; selected?: boolean }) {
  const content = <><div className="metric-icon"><Icon size={20}/></div><div><span>{label}</span><strong>{value}</strong>{hint && <small>{hint}</small>}</div></>;
  return onClick ? <button type="button" className={`metric ${tone} summary-action`} onClick={onClick} aria-pressed={selected}>{content}</button> : <article className={`metric ${tone}`}>{content}</article>;
}


export function EmptyState({icon:Icon,title,text}:{icon:typeof ReceiptIndianRupee;title:string;text:string}){return <div className="empty"><Icon/><h3>{title}</h3><p>{text}</p></div>;}

function SearchRow({ value, onChange, placeholder }: { value: string; onChange: (v:string)=>void; placeholder: string }) { return <div className="search-box"><Search size={17}/><input value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></div>; }





function InvoiceTable({rows}:{rows:Invoice[]}) { return <div className="table-scroll"><table><thead><tr><th>Date</th><th>Invoice</th><th>Party</th><th className="right">Amount</th><th>Status</th></tr></thead><tbody>{rows.map(i=><tr key={i.id}><td>{i.date}</td><td className="mono">{i.number}</td><td><strong>{i.party}</strong></td><td className="right"><strong>{money(i.amount)}</strong></td><td><span className={`pill ${i.status==="Paid"?"success":i.status==="Unpaid"?"danger":"warning"}`}>{i.status}</span></td></tr>)}</tbody></table></div>; }

const GST_TAX_OPTIONS = [
  { label: "None", value: 0 },
  { label: "Exempted", value: 0 },
  { label: "GST @ 0%", value: 0 },
  { label: "GST @ 0.1%", value: 0.1 },
  { label: "GST @ 0.25%", value: 0.25 },
  { label: "GST @ 1.5%", value: 1.5 },
  { label: "GST @ 5%", value: 5 },
  { label: "GST @ 12%", value: 12 },
  { label: "GST @ 18%", value: 18 },
  { label: "GST @ 28%", value: 28 },
];

function AddItemsToBillModal({
  products,
  onClose,
  onAddLines,
  onCreateNewItem,
}: {
  products: Product[];
  onClose: () => void;
  onAddLines: (items: Array<{ product: Product; qty: number; taxRate: number }>) => void;
  onCreateNewItem: () => void;
}) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [itemQtys, setItemQtys] = useState<Record<string | number, number>>({});

  const categories = useMemo(() => {
    const set = new Set(products.map(p => p.category).filter(Boolean));
    return ["All", ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchSearch = matchesItemSearch(search, [p.name, p.sku, p.hsnCode]);
      const matchCat = selectedCategory === "All" || p.category === selectedCategory;
      return matchSearch && matchCat;
    });
  }, [products, search, selectedCategory]);

  const setQty = (id: string | number, qty: number) => {
    setItemQtys(prev => ({ ...prev, [id]: Math.max(0, qty) }));
  };

  const selectedCount = Object.values(itemQtys).filter(q => q > 0).length;

  const handleAdd = () => {
    const toAdd = products
      .filter(p => (itemQtys[p.id] || 0) > 0)
      .map(p => ({ product: p, qty: itemQtys[p.id], taxRate: p.taxRate ?? 5 }));
    if (toAdd.length) {
      onAddLines(toAdd);
    }
    onClose();
  };

  return (
    <Modal title="Add Items to Bill" onClose={onClose} wide>
      <div className="add-items-modal-content">
        <div className="add-items-filter-bar">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by Item/ Serial no./ HSN code/ SKU/ Custom Field / Category"
            autoFocus
          />
          <select value={selectedCategory} onChange={e => setSelectedCategory(e.target.value)}>
            {categories.map(c => <option key={c} value={c}>{c === "All" ? "Select Category" : c}</option>)}
          </select>
          <button type="button" onClick={onCreateNewItem}>Create New Item</button>
        </div>
        <div className="add-items-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Item Name</th>
                <th>Item Code</th>
                <th>Stock</th>
                <th>MRP</th>
                <th>Sales Price</th>
                <th>Quantity</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map(p => {
                const qty = itemQtys[p.id] || 0;
                return (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong><small>{p.category}</small></td>
                    <td>{p.sku}</td>
                    <td>{p.stock ?? 0} PCS</td>
                    <td>{money(p.mrp)}</td>
                    <td>{money(p.sellingPrice)}</td>
                    <td>
                      {qty > 0 ? (
                        <div className="qty-counter">
                          <button type="button" onClick={() => setQty(p.id, qty - 1)}>-</button>
                          <span>{qty}</span>
                          <button type="button" className="plus" onClick={() => setQty(p.id, qty + 1)}>+</button>
                          <small>PCS</small>
                        </div>
                      ) : (
                        <button type="button" className="btn-add-item-row" onClick={() => setQty(p.id, 1)}>+ Add</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="add-items-footer-bar">
          <div className="shortcuts-hint">
            Keyboard Shortcuts : <kbd>Change Quantity</kbd> Enter | <kbd>Move between items</kbd> ↑ ↓
          </div>
          <div>
            <span style={{ marginRight: 14, fontSize: 12, color: "#2563eb", fontWeight: 700 }}>
              {selectedCount > 0 ? `Show ${selectedCount} Item(s) Selected` : ""}
            </span>
            <button type="button" className="secondary" onClick={onClose} style={{ marginRight: 8 }}>Cancel [ESC]</button>
            <button type="button" className="primary" onClick={handleAdd} disabled={selectedCount === 0}>Add to Bill [F7]</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function InvoiceDetailModal({
  invoice,
  setting,
  notify,
  onPaymentSaved,
  onClose,
}: {
  invoice: Invoice;
  setting: InvoiceSetting;
  notify: (message: string) => void;
  onPaymentSaved?: (invoiceId: string | number) => Promise<void> | void;
  onClose: () => void;
}) {
  const documentRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [pdfShareOpen, setPdfShareOpen] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const [profitOpen, setProfitOpen] = useState(false);

  const handlePrint = () => window.print();

  const handleDownloadPdf = async () => {
    if (!documentRef.current) return;
    try {
      setDownloading(true);
      await downloadInvoicePdf(documentRef.current, `Invoice_${invoice.number.replace(/[/\\?%*:|"<>]/g, "_")}`);
    } catch (err) {
      console.error(err);
      notify("Could not create the invoice PDF. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = () => setPdfShareOpen(true);

  const total = invoice.amount;
  const paid = invoice.paidAmount ?? 0;
  const balance = Math.max(0, total - paid);
  const profitLines = invoice.lines ?? [];
  const totalCost = profitLines.reduce((sum, line) => sum + (line.purchasePrice ?? 0) * line.quantity, 0);
  const taxPayable = (invoice.cgstTotal ?? 0) + (invoice.sgstTotal ?? 0) + (invoice.igstTotal ?? 0);
  const salesExcludingTaxAndCharges = Math.max(0, (invoice.taxableTotal ?? (total - taxPayable - (invoice.additionalCharges ?? 0))));
  const profitAmount = Math.round((salesExcludingTaxAndCharges - totalCost) * 100) / 100;
  const handleReceiveBalance = async () => {
    if (balance <= 0 || savingPayment) return;
    const input = window.prompt(`Balance amount ${money(balance)}. Received amount enter pannunga:`, String(balance));
    if (input === null) return;
    const amount = Number(input);
    if (!Number.isFinite(amount) || amount <= 0) {
      notify("Valid received amount enter pannunga");
      return;
    }
    const safeAmount = Math.min(amount, balance);
    try {
      setSavingPayment(true);
      const saved = await api.createPaymentIn({
        amount: safeAmount,
        mode: invoice.paymentMode === "UPI" ? "UPI" : "Cash",
        paidAt: new Date(),
        reference: `Balance payment for ${invoice.number}`,
        partyName: invoice.party,
        partyPhone: invoice.partyPhone || "",
        allocations: [{ salesInvoiceId: invoice.id, amount: safeAmount }],
      });
      if (!saved) {
        notify("Payment save failed. API/database check pannunga.");
        return;
      }
      await onPaymentSaved?.(invoice.id);
      notify(safeAmount >= balance ? "Invoice fully paid successfully" : "Partial payment saved successfully");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Payment save failed");
    } finally {
      setSavingPayment(false);
    }
  };

  return (
    <div className="modal-backdrop full-screen-modal-backdrop">
      <div className="full-invoice-view-container card">
        <div className="full-invoice-top-bar">
          <div className="title-left">
            <button type="button" className="icon-button" onClick={onClose} aria-label="Back to Sales Invoices" title="Back to Sales Invoices"><ArrowLeft size={18} /></button><span>Sales Invoice {invoice.number}</span>
            <span className={`pill ${invoice.status === "Paid" ? "success" : "danger"}`}>{invoice.status}</span>
          </div>
          <div className="actions-right">
            <button className="secondary" onClick={() => setProfitOpen(true)}>
              <TrendingUp size={15} /> Profit Details
            </button>
            <button className="secondary" onClick={handleDownloadPdf} disabled={downloading}>
              <Download size={15} /> {downloading ? "Downloading..." : "Download PDF"}
            </button>
            <button className="secondary" onClick={handlePrint}>
              <Printer size={15} /> Print PDF
            </button>
            <button className="whatsapp-btn" onClick={handleShare}>
              <MessageCircle size={15} /> Share PDF
            </button>
            {balance > 0 && (
              <button className="primary" onClick={handleReceiveBalance} disabled={savingPayment}>
                <CreditCard size={15} /> {savingPayment ? "Saving..." : `Receive ${money(balance)}`}
              </button>
            )}
            <button className="icon-button" onClick={onClose}>
              <X size={20} />
            </button>
          </div>
        </div>

        {pdfShareOpen && documentRef.current && <InvoicePdfShare invoice={invoice} businessName={setting.business?.name || "Happy Bonding"} element={documentRef.current} onClose={() => setPdfShareOpen(false)} />}
        <div className="full-invoice-content-grid">
          <div className="bill-document-preview-wrapper">
            <BillOfSupplyTemplate ref={documentRef} invoice={invoice} setting={setting} seasonalTheme />
          </div>

          <aside className="payment-history-drawer card">
            <div className="drawer-head">
              <h3>Payment History</h3>
            </div>
            <div className="history-list">
              <div className="history-item">
                <span>Invoice Amount</span>
                <strong>{money(total)}</strong>
              </div>
              {invoice.payments && invoice.payments.length > 0 ? (
                <>
                  <div className="history-item" style={{ borderBottom: "1px solid #e2e8f0", paddingBottom: 8, marginBottom: 8, marginTop: 12 }}>
                    <span style={{ fontWeight: 600, color: "#0f172a" }}>Payment Allocations</span>
                  </div>
                  {invoice.payments.map((p, i) => (
                    <div key={i} className="history-item" style={{ fontSize: "0.9em" }}>
                      <span>
                        {new Date(p.payment.paidAt).toLocaleDateString()} - {p.payment.mode}
                      </span>
                      <strong className="positive">{money(p.amount)}</strong>
                    </div>
                  ))}
                  <div className="history-item" style={{ borderTop: "1px solid #e2e8f0", paddingTop: 8, marginTop: 8 }}>
                    <span>Total Amount Received</span>
                    <strong className="positive">{money(paid)}</strong>
                  </div>
                </>
              ) : (
                <div className="history-item green">
                  <span>Total Amount Received</span>
                  <strong>{money(paid)}</strong>
                </div>
              )}
              <div className="history-item highlight">
                <span>Balance Amount</span>
                <strong className={balance > 0 ? "negative" : "positive"}>{money(balance)}</strong>
              </div>
            </div>
          </aside>
        </div>
        {profitOpen && (
          <Modal title="Profit Calculation" onClose={() => setProfitOpen(false)}>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Item Name</th>
                    <th className="right">Qty</th>
                    <th className="right">Purchase Price</th>
                    <th className="right">Total Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {profitLines.map((line, index) => (
                    <tr key={`${line.sku}-${index}`}>
                      <td><strong>{line.itemName}</strong><small className="line-subtext">{line.sku}</small></td>
                      <td className="right">{line.quantity} PCS</td>
                      <td className="right">{money(line.purchasePrice ?? 0)}</td>
                      <td className="right">{money((line.purchasePrice ?? 0) * line.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="bill-summary" style={{ marginTop: 14 }}>
              <p><span>Sales Amount (Excl. Addn. Charges)</span><strong>{money(salesExcludingTaxAndCharges)}</strong></p>
              <p><span>Total Cost</span><strong>{money(totalCost)}</strong></p>
              <p><span>Tax Payable</span><strong>{money(taxPayable)}</strong></p>
              <div><span>Profit</span><strong className={profitAmount >= 0 ? "positive" : "negative"}>{profitAmount >= 0 ? "+ " : "- "}{money(Math.abs(profitAmount))}</strong></div>
              <small style={{ color: "#64748b" }}>(Sales Amount - Total Cost)</small>
            </div>
          </Modal>
        )}
      </div>
    </div>
  );
}

export const REPORT_DATE_OPTIONS = [
  { label: "Today", sub: "" },
  { label: "Yesterday", sub: "" },
  { label: "This Week", sub: "" },
  { label: "Last Week", sub: "" },
  { label: "Last 7 Days", sub: "" },
  { label: "This Month", sub: "" },
  { label: "Previous Month", sub: "" },
  { label: "Last 30 Days", sub: "" },
  { label: "This Quarter", sub: "" },
  { label: "Previous Quarter", sub: "" },
  { label: "Current Fiscal Year", sub: "" },
  { label: "Previous Fiscal Year", sub: "" },
  { label: "Last 365 Days", sub: "" },
  { label: "All", sub: "" },
  { label: "Custom Range", sub: "" },
];

export function CustomDateRangePopover({
  range,
  onApply,
  onCancel,
  showTime = true,
}: {
  range: CustomDateRange;
  onApply: (range: CustomDateRange) => void;
  onCancel: () => void;
  showTime?: boolean;
}) {
  const [draft, setDraft] = useState<CustomDateRange>(range);
  const valid = isValidCustomDateRange(draft);
  return (
    <div style={{ position: "absolute", top: "calc(100% + 8px)", left: 0, width: 344, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, boxShadow: "0 12px 28px rgba(15,23,42,.16)", zIndex: 1000, padding: 14 }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 18px minmax(0, 1fr)", alignItems: "end", gap: 10, marginBottom: 14, color: "#64748b", fontSize: 14 }}>
        <label style={{ display: "grid", gap: 8 }}>
          <span>Select Start Date</span>
          <input
            type="date"
            value={draft.from}
            onChange={e => setDraft(prev => ({ ...prev, from: e.target.value }))}
            style={{ width: "100%", minWidth: 0, height: 36, border: "1px solid #dbe3ef", borderRadius: 6, padding: "0 8px", color: "#334155", boxSizing: "border-box" }}
          />
        </label>
        <span style={{ textAlign: "center", height: 36, lineHeight: "36px", color: "#94a3b8" }}>-</span>
        <label style={{ display: "grid", gap: 8 }}>
          <span>End Date</span>
          <input
            type="date"
            value={draft.to}
            min={draft.from || undefined}
            onChange={e => setDraft(prev => ({ ...prev, to: e.target.value }))}
            style={{ width: "100%", minWidth: 0, height: 36, border: "1px solid #dbe3ef", borderRadius: 6, padding: "0 8px", color: "#334155", boxSizing: "border-box" }}
          />
        </label>
      </div>
      {showTime && <><div style={{ display: "flex", gap: 16, marginBottom: 14 }}>
        <label>From Time<input type="time" value={draft.fromTime || ""} onChange={e => setDraft(prev => ({ ...prev, fromTime: e.target.value }))} /></label>
        <label>To Time<input type="time" value={draft.toTime || ""} onChange={e => setDraft(prev => ({ ...prev, toTime: e.target.value }))} /></label>
      </div>
      <p style={{ fontSize: 12, color: "#64748b" }}>Times are in IST, as shown on the invoice. Leave blank for the full day. Invoices without a recorded time are excluded when filtering by time.</p></>}
      {draft.from && draft.to && !valid && <p role="alert">End date and time must be on or after start date and time.</p>}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 14, fontSize: 12, fontWeight: 700 }}>
        <button type="button" onClick={onCancel} style={{ border: 0, background: "transparent", color: "#475569", padding: "8px 0" }}>CANCEL</button>
        <button
          type="button"
          onClick={() => { if (valid) onApply(draft); }}
          disabled={!valid}
          style={{ border: 0, background: "transparent", color: valid ? "#4f46e5" : "#a8b1c2", padding: "8px 0", fontWeight: 800 }}
        >
          OK
        </button>
      </div>
    </div>
  );
}

export function customRangeLabel(range: CustomDateRange) {
  if (!range.from || !range.to) return "Custom Date Range";
  const fmt = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  const timed = Boolean(range.fromTime || range.toTime);
  return `${fmt(range.from)}${timed ? ` ${range.fromTime || "00:00"}` : ""} - ${fmt(range.to)}${timed ? ` ${range.toTime || "23:59"} IST` : ""}`;
}

function SalesInvoicesListView({
  rows,
  onDeleted,
  onCreateNew,
  onSelectInvoice,
  onEditInvoice,
  onDuplicateInvoice,
  onShowEditHistory,
  onIssueCreditNote,
  onOpenReportView,
  onOpenQuickSettings,
  notify,
}: {
  rows: Invoice[];
  onDeleted: (ids: Set<string | number>) => Promise<void>;
  onCreateNew: () => void;
  onSelectInvoice: (inv: Invoice) => void;
  onEditInvoice: (inv: Invoice) => void;
  onDuplicateInvoice: (inv: Invoice) => void;
  onShowEditHistory?: (inv: Invoice) => void;
  onIssueCreditNote?: (inv: Invoice) => void;
  onOpenReportView: (reportName: string, selection?: DateRangeSelection) => void;
  onOpenQuickSettings: () => void;
  notify: (msg: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const deleteInvoices = async (targets: Invoice[]) => {
    if (deleting || !targets.length) return;
    if (!window.confirm(`Delete ${targets.length === 1 ? targets[0].number : `${targets.length} sales invoices`}? Stock will remain unchanged. Allocated receipts will be reversed. This cannot be undone.`)) return;
    setDeleting(true); setOpenMenuId(null);
    const deleted = new Set<string | number>();
    const failures: string[] = [];
    try {
      for (const invoice of targets) {
        try { await api.deleteSale(invoice.id); deleted.add(invoice.id); }
        catch (error) { failures.push(`${invoice.number}: ${error instanceof Error ? error.message : "Delete failed"}`); }
      }
      setSelectedIds(ids => new Set([...ids].filter(id => !deleted.has(id))));
      if (deleted.size) await onDeleted(deleted);
      notify(`${deleted.size} invoice(s) deleted.${failures.length ? ` ${failures.length} failed: ${failures.join("; ")}` : ""}`);
    } catch (error) { notify(`Deletion processed; refresh failed. Reload the page. ${error instanceof Error ? error.message : ""}`); }
    finally { setDeleting(false); }
  };
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "unpaid" | "cancelled">("all");
  const [dateFilter, setDateFilter] = useState("Last 365 Days");
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [customRangeOpen, setCustomRangeOpen] = useState(false);
  const [timeRangeDraft, setTimeRangeDraft] = useState<CustomDateRange>({ from: "", to: "" });
  const [customDateRange, setCustomDateRange] = useState<CustomDateRange>({ from: "", to: "" });
  const [reportsDropdownOpen, setReportsDropdownOpen] = useState(false);
  const reportsDropdownRef = useDismissibleDropdown(reportsDropdownOpen, () => setReportsDropdownOpen(false));
  const [selectedIds, setSelectedIds] = useState<Set<string | number>>(new Set());
  const [openMenuId, setOpenMenuId] = useState<string | number | null>(null);
  const openActionsMenuRef = useDismissibleDropdown(openMenuId !== null, () => setOpenMenuId(null));
  const datePickerRef = useDismissibleDropdown(datePickerOpen || customRangeOpen, () => {
    setDatePickerOpen(false);
    setCustomRangeOpen(false);
  });

  // 14 Date Options matching reports
  const dateOptions = REPORT_DATE_OPTIONS;

  // Strictly display rows fetched from backend PostgreSQL database
  const displayRows = useMemo(() => {
    return rows;
  }, [rows]);

  // Deep Date Range & Universal Invoice Number Search Filter
  const matchingRows = useMemo(() => {
    const q = query.trim().toLowerCase();

    const dateRows = displayRows.filter(r => isInvoiceInDateRange(r, dateFilter, customDateRange));

    // Search within the selected date range.
    if (q) {
      const qNum = parseInt(q, 10);
      const isNumeric = /^\d+$/.test(q);

      const matched = dateRows.filter(r => {
        const num = (r.number || "").toLowerCase();
        const party = (r.party || "").toLowerCase();
        const phone = (r.partyPhone || "").toLowerCase();
        const amt = String(r.amount);

        // Sequence number (e.g. "4" from "HB/SL/26-27/4")
        const seqStr = num.split("/").pop() || "";
        const seqNum = parseInt(seqStr, 10);

        if (matchesItemSearch(q, [num, party, phone, amt])) {
          return true;
        }

        if (isNumeric) {
          if (seqNum === qNum || seqStr === q || seqStr.endsWith(q)) {
            return true;
          }
        }
        return false;
      });

      // 2. Rank results so exact sequence number or exact invoice number matches come FIRST at top
      matched.sort((a, b) => {
        const aNum = (a.number || "").toLowerCase();
        const bNum = (b.number || "").toLowerCase();
        const aSeq = aNum.split("/").pop() || "";
        const bSeq = bNum.split("/").pop() || "";

        if (aSeq === q && bSeq !== q) return -1;
        if (bSeq === q && aSeq !== q) return 1;
        if (aNum === q && bNum !== q) return -1;
        if (bNum === q && aNum !== q) return 1;
        if (aSeq.endsWith(q) && !bSeq.endsWith(q)) return -1;
        if (bSeq.endsWith(q) && !aSeq.endsWith(q)) return 1;
        return 0;
      });

      return matched;
    }

    // 3. When no search query, apply Date Range filter
    return dateRows;
  }, [displayRows, query, dateFilter, customDateRange]);

  // Dynamic metrics calculation strictly from backend PostgreSQL filtered invoices
  const totalSalesVal = useMemo(() => {
    return matchingRows.filter(r => r.status !== "Cancelled").reduce((sum, r) => sum + r.amount, 0);
  }, [matchingRows]);

  const paidSalesVal = useMemo(() => {
    return matchingRows.filter(r => r.status !== "Cancelled" && (r.status === "Paid" || r.status === "Partially paid")).reduce((sum, r) => sum + (r.paidAmount ?? r.amount), 0);
  }, [matchingRows]);

  const unpaidSalesVal = useMemo(() => {
    return matchingRows.filter(r => r.status !== "Cancelled").reduce((sum, r) => sum + Math.max(0, r.amount - (r.paidAmount ?? (r.status === "Paid" ? r.amount : 0))), 0);
  }, [matchingRows]);
  const cancelledSalesVal = useMemo(() => matchingRows.filter(r => r.status === "Cancelled").reduce((sum, r) => sum + r.amount, 0), [matchingRows]);

  const filtered = useMemo(() => matchingRows.filter(r => {
    if (statusFilter === "all") return true;
    if (statusFilter === "cancelled") return r.status === "Cancelled";
    if (r.status === "Cancelled") return false;
    const balance = Math.max(0, r.amount - (r.paidAmount ?? (r.status === "Paid" ? r.amount : 0)));
    return statusFilter === "paid" ? balance === 0 : balance > 0;
  }), [matchingRows, statusFilter]);

  const selectStatus = (status: typeof statusFilter) => {
    setStatusFilter(status);
    setSelectedIds(new Set());
    setOpenMenuId(null);
  };

  const downloadFilteredSalesExcel = () => {
    if (!filtered.length) return;
    try {
      const data = filtered.map(invoice => {
        const received = invoice.paidAmount ?? (invoice.status === "Paid" ? invoice.amount : 0);
        return [invoiceExcelDate(invoice), invoice.number, invoice.party, invoice.amount, received, Math.max(0, invoice.amount - received), invoice.status];
      });
      const totals = filtered.reduce((sum, invoice) => {
        const received = invoice.paidAmount ?? (invoice.status === "Paid" ? invoice.amount : 0);
        return [sum[0] + invoice.amount, sum[1] + received, sum[2] + Math.max(0, invoice.amount - received)];
      }, [0, 0, 0]);
      const sheet = XLSX.utils.aoa_to_sheet([
        ["Date", "Invoice Number", "Party Name", "Invoice Total (INR)", "Received (INR)", "Balance Due (INR)", "Status"],
        ...data,
        ["", "", "TOTAL", ...totals, ""],
      ]);
      sheet["!cols"] = [28, 26, 48, 22, 22, 22, 20].map(wch => ({ wch }));
      sheet["!autofilter"] = { ref: `A1:G${data.length + 1}` };
      for (let row = 1; row <= data.length + 1; row++) {
        if (row <= data.length) sheet[XLSX.utils.encode_cell({ r: row, c: 0 })].z = "m/d/yyyy";
        for (const col of [3, 4, 5]) sheet[XLSX.utils.encode_cell({ r: row, c: col })].z = "#,##0.00";
      }
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, "Sales Invoices");
      XLSX.writeFile(workbook, `Sales_Invoices_${statusFilter}.xlsx`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Sales Excel download failed");
    }
  };

  const toggleSelectAll = () => {
    if (filtered.every(row => selectedIds.has(row.id))) setSelectedIds(new Set());
    else setSelectedIds(new Set(filtered.map(x => x.id)));
  };

  const toggleSelect = (id: string | number, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  return (
    <div className="sales-invoices-screen-wrap">
      {/* Top Header Bar matching reference image */}
      <div className="sales-page-top-header">
        <h1>Sales Invoices</h1>
        <div className="sales-header-tools">
          <button type="button" className="sales-reports-dropdown-btn" disabled={!filtered.length} onClick={downloadFilteredSalesExcel} title="Download invoices matching the selected status, date, time and search filters">
            <Download size={15} /> {statusFilter === "unpaid" ? "Download Unpaid Excel" : "Download Excel"}
          </button>
          {/* Reports Dropdown matching Image 1 */}
          <div ref={reportsDropdownRef} style={{ position: "relative" }}>
            <button
              type="button"
              className="sales-reports-dropdown-btn"
              onClick={() => setReportsDropdownOpen(!reportsDropdownOpen)}
            >
              <FileSpreadsheet size={15} color="#2563eb" />
              <span>Reports</span>
              <ChevronDown size={14} color="#64748b" />
            </button>

            {reportsDropdownOpen && (
              <div className="sales-context-menu-popover" style={{ top: "calc(100% + 4px)", left: 0, minWidth: 180, zIndex: 100 }}>
                <button
                  type="button"
                  onClick={() => {
                    setReportsDropdownOpen(false);
                    onOpenReportView("sales_summary", { filter: dateFilter, range: customDateRange });
                  }}
                >
                  <FileText size={14} /> Sales Summary
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setReportsDropdownOpen(false);
                    onOpenReportView("gstr1", { filter: dateFilter, range: customDateRange });
                  }}
                >
                  <FileSpreadsheet size={14} /> GSTR-1 (Sales)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setReportsDropdownOpen(false);
                    onOpenReportView("daybook", { filter: dateFilter, range: customDateRange });
                  }}
                >
                  <ClipboardList size={14} /> DayBook
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setReportsDropdownOpen(false);
                    onOpenReportView("bill_wise_profit", { filter: dateFilter, range: customDateRange });
                  }}
                >
                  <TrendingUp size={14} /> Bill Wise Profit
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            className="sales-icon-tool-btn"
            onClick={onOpenQuickSettings}
            title="Quick Invoice Settings"
          >
            <Settings size={17} />
          </button>

          <button
            type="button"
            className="sales-icon-tool-btn"
            onClick={() => notify("Shortcuts & Calculator Active")}
            title="Calculator & Keyboard Shortcuts"
          >
            <Keyboard size={17} />
          </button>
        </div>
      </div>

      {/* Top 4 Summary Cards Grid matching reference image */}
      <div className="sales-summary-cards-grid">
        {/* Card 1: Total Sales (Purple Active Card) */}
        <button type="button" aria-pressed={statusFilter === "all"} onClick={() => selectStatus("all")} className={`sales-summary-card${statusFilter === "all" ? " active-purple-card" : ""}`}>
          <div className="sales-summary-card-head purple-text">
            <Receipt size={16} color="#4f46e5" />
            <span>Total Sales</span>
          </div>
          <h2 className="sales-summary-card-val">
            ₹ {totalSalesVal.toLocaleString("en-IN")}
          </h2>
        </button>

        {/* Card 2: Paid */}
        <button type="button" aria-pressed={statusFilter === "paid"} onClick={() => selectStatus("paid")} className={`sales-summary-card${statusFilter === "paid" ? " active-purple-card" : ""}`}>
          <div className="sales-summary-card-head green-text">
            <CheckSquare size={16} color="#16a34a" />
            <span>Paid</span>
          </div>
          <h2 className="sales-summary-card-val">
            ₹ {paidSalesVal.toLocaleString("en-IN")}
          </h2>
        </button>

        {/* Card 3: Unpaid */}
        <button type="button" aria-pressed={statusFilter === "unpaid"} onClick={() => selectStatus("unpaid")} className={`sales-summary-card${statusFilter === "unpaid" ? " active-purple-card" : ""}`}>
          <div className="sales-summary-card-head red-text">
            <Calendar size={16} color="#dc2626" />
            <span>Unpaid</span>
          </div>
          <h2 className="sales-summary-card-val">
            ₹ {unpaidSalesVal.toLocaleString("en-IN")}
          </h2>
        </button>

        {/* Card 4: Cancelled */}
        <button type="button" aria-pressed={statusFilter === "cancelled"} onClick={() => selectStatus("cancelled")} className={`sales-summary-card${statusFilter === "cancelled" ? " active-purple-card" : ""}`}>
          <div className="sales-summary-card-head">
            <X size={16} color="#64748b" />
            <span>Cancelled</span>
          </div>
          <h2 className="sales-summary-card-val" style={{ color: "#64748b" }}>
            {cancelledSalesVal > 0 ? `₹ ${cancelledSalesVal.toLocaleString("en-IN")}` : "-"}
          </h2>
        </button>
      </div>

      {/* Toolbar Controls Row matching reference image */}
      <div className="sales-toolbar-controls">
        <div className="sales-toolbar-left-group">
          <div className="sales-search-field-wrap">
            <Search className="sales-search-icon-pos" size={16} />
            <input
              type="text"
              className="sales-search-input-field"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search by invoice number, party..."
            />
          </div>

          {/* Interactive Date Range Picker matching reference images 1 & 2 */}
          <div className="sales-date-picker-wrap" ref={datePickerRef} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="sales-date-range-btn"
              aria-label="Date filter"
              onClick={() => { setDatePickerOpen(!datePickerOpen); setCustomRangeOpen(false); }}
            >
              <Calendar size={15} color="#64748b" />
              <span>{dateFilter === "Custom Range" ? customRangeLabel(customDateRange) : dateFilter}</span>
              <Calendar size={15} color="#64748b" />
            </button>

            <button type="button" className="sales-date-range-btn" aria-label="Time filter"
              aria-expanded={customRangeOpen}
              onClick={() => {
                setTimeRangeDraft(timeFilterRange(dateFilter, customDateRange));
                setDatePickerOpen(false);
                setCustomRangeOpen(true);
              }}>Time Filter (IST)</button>

            {datePickerOpen && (
              <div className="sales-date-popover-menu">
                {dateOptions.map(opt => (
                  <button
                    key={opt.label}
                    type="button"
                    className={`sales-date-option-row ${dateFilter === opt.label ? "selected" : ""}`}
                    onClick={() => {
                      if (opt.label === "Custom Range") {
                        setTimeRangeDraft(timeFilterRange(dateFilter, customDateRange));
                        setDatePickerOpen(false);
                        setCustomRangeOpen(true);
                        return;
                      }
                      setDateFilter(opt.label);
                      setDatePickerOpen(false);
                      notify(`Date range changed to ${opt.label}`);
                    }}
                  >
                    <span>{opt.label}</span>
                    {opt.sub && <span className="sales-date-sub-range">{opt.sub}</span>}
                  </button>
                ))}
              </div>
            )}
            {customRangeOpen && (
              <CustomDateRangePopover
                range={timeRangeDraft}
                onApply={range => {
                  setCustomDateRange(range);
                  setDateFilter("Custom Range");
                  setCustomRangeOpen(false);
                }}
                onCancel={() => setCustomRangeOpen(false)}
              />
            )}
          </div>
        </div>

        <div className="sales-toolbar-right-group">
          <button
            type="button"
            className="sales-create-purple-btn"
            onClick={onCreateNew}
          >
            Create Sales Invoice
          </button>
        </div>
      </div>

      {/* Sales Invoices Main Table matching reference image */}
      <article className="card table-card">
        <div className="table-scroll">
          <table className="sales-invoices-main-table">
            <thead>
              <tr>
                <th style={{ width: 36, textAlign: "center" }}>
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && filtered.every(row => selectedIds.has(row.id))}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th>Date ⇅</th>
                <th>Invoice Number</th>
                <th>Party Name</th>
                <th>Due In</th>
                <th className="right">Invoice Total ⇅</th>
                <th className="right">Received</th>
                <th className="right">Balance Due</th>
                <th>Status</th>
                <th style={{ width: 44, textAlign: "center" }}></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(inv => (
                <tr
                  key={inv.id}
                  className="clickable-row"
                  onClick={() => onSelectInvoice(inv)}
                >
                  <td style={{ textAlign: "center" }} onClick={e => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(inv.id)}
                      onChange={e => toggleSelect(inv.id, e as unknown as React.MouseEvent)}
                    />
                  </td>
                  <td>{inv.date}</td>
                  <td className="mono" style={{ fontWeight: 600, color: "#1e293b", whiteSpace: "nowrap" }}>
                    {inv.number}
                  </td>
                  <td>
                    <strong>{inv.party}</strong>
                  </td>
                  <td style={{ color: "#64748b" }}>-</td>
                  <td className="right">
                    <strong>₹ {inv.amount.toLocaleString("en-IN")}</strong>
                  </td>
                  <td className="right">
                    {money(inv.paidAmount ?? (inv.status === "Paid" ? inv.amount : 0))}
                  </td>
                  <td className="right">
                    {inv.status === "Cancelled" ? "—" : money(Math.max(0, inv.amount - (inv.paidAmount ?? (inv.status === "Paid" ? inv.amount : 0))))}
                  </td>
                  <td>
                    <span className={inv.status === "Paid" ? "status-pill-green" : inv.status === "Partially paid" ? "status-pill-amber" : inv.status === "Cancelled" ? "status-pill-gray" : "status-pill-red"}>
                      {inv.status}
                    </span>
                  </td>
                  <td style={{ textAlign: "center" }} onClick={e => e.stopPropagation()}>
                    <div className="sales-actions-menu-wrap" ref={openMenuId === inv.id ? openActionsMenuRef : null}>
                      <button
                        type="button"
                        className="sales-dots-menu-btn"
                        aria-expanded={openMenuId === inv.id}
                        onClick={e => {
                          e.stopPropagation();
                          setOpenMenuId(openMenuId === inv.id ? null : inv.id);
                        }}
                        title="Actions Menu"
                      >
                        <MoreVertical size={16} />
                      </button>

                      {openMenuId === inv.id && (
                        <div className="sales-context-menu-popover">
                          <button type="button" disabled={deleting} style={{ color: "#dc2626" }} onClick={() => void deleteInvoices([inv])}><Trash2 size={14} /> Delete</button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onSelectInvoice(inv);
                            }}
                          >
                            <Eye size={14} /> View Invoice
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onEditInvoice(inv);
                            }}
                          >
                            <Pencil size={14} /> Edit
                          </button>

                          {onShowEditHistory && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                onShowEditHistory(inv);
                              }}
                            >
                              <History size={14} /> Edit History
                            </button>
                          )}

                          {onIssueCreditNote && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                onIssueCreditNote(inv);
                              }}
                            >
                              <Receipt size={14} /> Issue Credit Note
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onDuplicateInvoice(inv);
                            }}
                          >
                            <ClipboardList size={14} /> Duplicate
                          </button>

                          {inv.status !== "Paid" && inv.status !== "Cancelled" && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                onSelectInvoice(inv);
                              }}
                            >
                              <CreditCard size={14} /> Receive Payment
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onSelectInvoice(inv);
                              window.setTimeout(() => window.print(), 300);
                            }}
                          >
                            <Printer size={14} /> Print PDF
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              shareWhatsAppInvoice({
                                phone: inv.partyPhone,
                                partyName: inv.party,
                                number: inv.number,
                                amount: inv.amount,
                                paidAmount: inv.paidAmount,
                              });
                            }}
                          >
                            <MessageCircle size={14} /> Share WhatsApp
                          </button>

                          <p style={{ maxWidth: 240, padding: "8px 12px", margin: 0, fontSize: 12, color: "#64748b" }}>
                            Saved invoice protected: delete and cancel are disabled. Use Edit for corrections.
                          </p>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={10}>
                    <EmptyState
                      icon={ReceiptIndianRupee}
                      title="No sales invoices found"
                      text="Create a new sales invoice to populate this list."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}

function QuickInvoiceSettingsModal({
  setting,
  onClose,
  onSave,
  notify,
}: {
  setting: InvoiceSetting;
  onClose: () => void;
  onSave: (updated: Partial<InvoiceSetting>) => void;
  notify: (msg: string) => void;
}) {
  const [prefix, setPrefix] = useState(setting.invoicePrefix || "HB/SL/26-27/");
  const [seqNum, setSeqNum] = useState(setting.sequenceNumber || "2438");
  const [enablePrefix, setEnablePrefix] = useState(true);
  const [showPurchasePrice, setShowPurchasePrice] = useState(setting.showPurchasePrice || false);
  const [showItemImage, setShowItemImage] = useState(setting.showItemImage || false);
  const [priceHistory, setPriceHistory] = useState(setting.priceHistory || false);
  const [theme, setTheme] = useState(setting.theme || "Luxury");

  return (
    <div className="quick-settings-modal-backdrop" onClick={onClose}>
      <div className="quick-settings-modal-card" onClick={e => e.stopPropagation()}>
        <div className="quick-settings-modal-head">
          <h2>Quick Invoice Settings</h2>
          <button type="button" className="icon-button" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="quick-settings-modal-body">
          {/* Box 1: Prefix & Sequence */}
          <div className="quick-setting-card-box">
            <div className="quick-setting-box-head">
              <div>
                <strong className="quick-setting-title">Invoice Prefix & Sequence Number</strong>
                <span className="quick-setting-sub">Add your custom prefix & sequence for Invoice Numbering</span>
              </div>
              <label className="purple-switch-btn">
                <input
                  type="checkbox"
                  checked={enablePrefix}
                  onChange={e => setEnablePrefix(e.target.checked)}
                />
                <span className="purple-switch-slider"></span>
              </label>
            </div>

            {enablePrefix && (
              <div className="prefix-seq-inputs-grid">
                <div className="prefix-input-wrap">
                  <label>Prefix</label>
                  <input
                    type="text"
                    value={prefix}
                    onChange={e => setPrefix(e.target.value)}
                    placeholder="HB/SL/26-27/"
                  />
                </div>
                <div className="prefix-input-wrap">
                  <label>Sequence Number</label>
                  <input
                    type="text"
                    value={seqNum}
                    onChange={e => setSeqNum(e.target.value)}
                    placeholder="2438"
                  />
                </div>
              </div>
            )}

            <div className="invoice-preview-seq-text">
              Invoice Number: <strong>{prefix}{seqNum}</strong>
            </div>
          </div>

          {/* Box 2: Purchase Price */}
          <div className="quick-setting-card-box horizontal">
            <div>
              <strong className="quick-setting-title">Show Purchase Price while adding Items</strong>
              <span className="quick-setting-sub">Add purchase price while adding items</span>
            </div>
            <label className="purple-switch-btn">
              <input
                type="checkbox"
                checked={showPurchasePrice}
                onChange={e => setShowPurchasePrice(e.target.checked)}
              />
              <span className="purple-switch-slider"></span>
            </label>
          </div>

          {/* Box 3: Item Image */}
          <div className="quick-setting-card-box horizontal">
            <div>
              <strong className="quick-setting-title">Show Item Image on Invoice</strong>
              <span className="quick-setting-sub">This will apply to all vouchers except for Payment In and Payment Out</span>
            </div>
            <label className="purple-switch-btn">
              <input
                type="checkbox"
                checked={showItemImage}
                onChange={e => setShowItemImage(e.target.checked)}
              />
              <span className="purple-switch-slider"></span>
            </label>
          </div>

          {/* Box 4: Price History */}
          <div className="quick-setting-card-box horizontal">
            <div>
              <strong className="quick-setting-title">
                Price History <span className="blue-new-badge">New</span>
              </strong>
              <span className="quick-setting-sub">Show last 5 sales / purchase prices of the item for the selected party in invoice</span>
            </div>
            <label className="purple-switch-btn">
              <input
                type="checkbox"
                checked={priceHistory}
                onChange={e => setPriceHistory(e.target.checked)}
              />
              <span className="purple-switch-slider"></span>
            </label>
          </div>

          {/* Box 5: Choose Invoice Theme */}
          <div className="quick-setting-card-box horizontal">
            <strong className="quick-setting-title">Choose Invoice Theme</strong>
            <select
              value={theme}
              onChange={e => setTheme(e.target.value)}
              style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 13, background: "#ffffff" }}
            >
              <option value="Luxury">Luxury</option>
              <option value="Stylish">Stylish</option>
              <option value="Modern">Modern</option>
              <option value="Classic">Classic</option>
            </select>
          </div>

          {/* Banner Card */}
          <div className="customise-banner-card">
            <div>
              <h4>Now customise Invoice<br />with ease</h4>
              <button
                type="button"
                className="full-settings-btn"
                onClick={() => {
                  onSave({
                    invoicePrefix: prefix,
                    sequenceNumber: seqNum,
                    showPurchasePrice,
                    showItemImage,
                    priceHistory,
                    theme,
                  });
                  onClose();
                  notify("Quick Invoice Settings saved successfully!");
                }}
              >
                Full Invoice Settings ➔
              </button>
            </div>
            <div style={{ background: "#ffffff", padding: 10, borderRadius: 10, border: "1px solid #cbd5e1", boxShadow: "0 4px 12px rgba(0,0,0,0.06)" }}>
              <FileText size={36} color="#4f46e5" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

type InvoiceLineDraft={product:Product;qty:number;discount:number;taxRate:number};
function Sales({rows,products,parties,setting,setSetting,setRows,setParties,setProducts,notify,initialCreate,onSelectInvoice,onNavigateReports,bondcraftMode}:{rows:Invoice[];products:Product[];parties:Party[];setting:InvoiceSetting;setSetting:(x:InvoiceSetting)=>void;setRows:(x:Invoice[])=>void;setParties:(x:Party[])=>void;setProducts:(x:Product[])=>void;notify:(s:string)=>void;initialCreate:boolean;onSelectInvoice:(inv:Invoice)=>void;onNavigateReports?:(reportName: string, selection?: DateRangeSelection)=>void;bondcraftMode:boolean}) {
  const [activeReportView, setActiveReportView] = useState<string | null>(null);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [query,setQuery]=useState("");
  const [creating,setCreating]=useState(initialCreate);
  const [editingInvoice,setEditingInvoice]=useState<Invoice|null>(null);
  const [detailsInvoice, setDetailsInvoice] = useState<Invoice | null>(null);
  const [detailsDate, setDetailsDate] = useState("");
  const [detailsNotes, setDetailsNotes] = useState("");
  const [historyInvoice, setHistoryInvoice] = useState<Invoice | null>(null);
  const [creditNoteInvoice, setCreditNoteInvoice] = useState<Invoice | null>(null);
  const [auditEvents, setAuditEvents] = useState<any[]>([]);

  if (activeReportView === "sales_summary") {
    return (
      <SalesSummaryReportScreen
        invoices={rows}
        onBack={() => setActiveReportView(null)}
        notify={notify}
      />
    );
  }

  if (activeReportView === "daybook") {
    return (
      <DayBookReportScreen
        invoices={rows}
        onBack={() => setActiveReportView(null)}
        notify={notify}
      />
    );
  }

  if (activeReportView === "bill_wise_profit") {
    return (
      <BillWiseProfitReportScreen
        invoices={rows}
        onBack={() => setActiveReportView(null)}
        notify={notify}
      />
    );
  }
  const [partySearch,setPartySearch]=useState("");
  const [partyOpen,setPartyOpen]=useState(false);
  const partyDropdownRef = useDismissibleDropdown(partyOpen, () => setPartyOpen(false));
  const [selectedParty,setSelectedParty]=useState<Party|undefined>();
  const [newParty,setNewParty]=useState({name:"",phone:"",address:"",gstin:""});
  const [partyModal,setPartyModal]=useState(false);
  const [itemSearch,setItemSearch]=useState("");
  const [itemSuggestionsOpen, setItemSuggestionsOpen] = useState(false);
  const itemSuggestionsRef = useDismissibleDropdown(itemSuggestionsOpen, () => setItemSuggestionsOpen(false));
  const [lines,setLines]=useState<InvoiceLineDraft[]>([]);
  const [paid,setPaid]=useState(0);
  const [splitPayment,setSplitPayment]=useState(false);
  const [upiPaid,setUpiPaid]=useState(0);
  const [invoiceDate,setInvoiceDate]=useState(() => new Date().toISOString().slice(0,10));
  const [paymentTerms,setPaymentTerms]=useState(setting.paymentTermsDays);
  const [paymentMode,setPaymentMode]=useState<"Cash"|"UPI"|"Card"|"Bank">("Cash");
  const [notes,setNotes]=useState("");
  const [terms,setTerms]=useState(setting.terms);
  const [invoiceDiscount,setInvoiceDiscount]=useState(0);
  const [couponDiscount,setCouponDiscount]=useState(0);
  const [additionalCharges,setAdditionalCharges]=useState(0);

  const [showNotes,setShowNotes]=useState(false);
  const [showTerms,setShowTerms]=useState(false);
  const [showBank,setShowBank]=useState(false);
  const [showQr,setShowQr]=useState(false);
  const [markPaid,setMarkPaid]=useState(false);
  const [saving,setSaving]=useState(false);
  const invoiceSaveInFlight = useRef(false);
  const invoiceSaveKey = useRef<string | null>(null);
  const stockRefreshVersion = useRef(0);
  useEffect(() => () => { stockRefreshVersion.current += 1; }, []);
  const [nextNumber,setNextNumber]=useState("");
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [showAddItemsModal,setShowAddItemsModal]=useState(false);
  const [createItemModal,setCreateItemModal]=useState(false);
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [selectedBankId, setSelectedBankId] = useState<string>("default");
  const [addingNewBank, setAddingNewBank] = useState(false);
  const [customBankName, setCustomBankName] = useState("");
  const [customAccNo, setCustomAccNo] = useState("");
  const [customIfsc, setCustomIfsc] = useState("");

  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [selectedQrId, setSelectedQrId] = useState<string>("default");
  const [addingNewQr, setAddingNewQr] = useState(false);
  const [customUpiId, setCustomUpiId] = useState("");

  const [showShippingModal, setShowShippingModal] = useState(false);
  const [showShortcutsDrawer, setShowShortcutsDrawer] = useState(false);
  const [editingShippingAddress, setEditingShippingAddress] = useState("");
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [addingNewShipping, setAddingNewShipping] = useState(false);
  const [newShippingInput, setNewShippingInput] = useState("");

  const itemSearchInputRef = useRef<HTMLInputElement>(null);
  const partySearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isTextInput = ["INPUT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName);

      // Toggle shortcuts drawer on Alt key alone
      if (e.key === "Alt" && !e.repeat && !e.ctrlKey && !e.shiftKey) {
        e.preventDefault();
        setShowShortcutsDrawer(prev => !prev);
        return;
      }
      if (e.key === "Escape") {
        if (showShortcutsDrawer) {
          setShowShortcutsDrawer(false);
          return;
        }
        if (showShippingModal) {
          setShowShippingModal(false);
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (creating) {
          setCreating(false);
          notify("Exited Create Invoice");
          return;
        }
      }

      // Invoice Form Actions Keyboard Shortcuts (Shift + Y / M / B)
      if (e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
        const key = e.key.toLowerCase();
        const code = e.code;

        if (key === "y" || code === "KeyY") {
          if (!isTextInput) {
            e.preventDefault();
            setCreating(true);
            setSelectedParty(undefined);
            setPartyOpen(true);
            window.setTimeout(() => partySearchInputRef.current?.focus(), 80);
            notify("Shortcut Shift+Y: Add / Select Party focused");
          }
        } else if (key === "m" || code === "KeyM") {
          if (!isTextInput) {
            e.preventDefault();
            setCreating(true);
            window.setTimeout(() => itemSearchInputRef.current?.focus(), 80);
            notify("Shortcut Shift+M: Add Item search focused");
          }
        } else if (key === "b" || code === "KeyB") {
          if (!isTextInput) {
            e.preventDefault();
            setCreating(true);
            window.setTimeout(() => itemSearchInputRef.current?.focus(), 80);
            notify("Shortcut Shift+B: Scan Barcode Active");
          }
        } else if (e.key === "Enter" && creating) {
          const isTextarea = (e.target as HTMLElement)?.tagName === "TEXTAREA";
          if (!isTextarea) {
            e.preventDefault();
            saveInvoice(true);
          }
        }
      } else if (e.altKey && e.key === "Enter" && creating) {
        e.preventDefault();
        saveInvoice(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [creating, showShortcutsDrawer, showShippingModal, settingsOpen, lines]);

  const [quickPrefix, setQuickPrefix] = useState(setting.invoicePrefix || "HB/SL/26-27/");
  const [quickSeqNum, setQuickSeqNum] = useState(setting.sequenceNumber || "2400");
  const [enablePrefixSeq, setEnablePrefixSeq] = useState(true);
  const [showPurchasePrice, setShowPurchasePrice] = useState(setting.showPurchasePrice || false);
  const [showItemImage, setShowItemImage] = useState(setting.showItemImage || false);
  const [priceHistory, setPriceHistory] = useState(setting.priceHistory || false);
  const [invoiceTheme, setInvoiceTheme] = useState(setting.theme || "Luxury");

  useEffect(() => {
    setQuickPrefix(setting.invoicePrefix || "HB/SL/26-27/");
    setQuickSeqNum(setting.sequenceNumber || "2400");
    setShowPurchasePrice(setting.showPurchasePrice || false);
    setShowItemImage(setting.showItemImage || false);
    setPriceHistory(setting.priceHistory || false);
    setInvoiceTheme(setting.theme || "Luxury");
  }, [setting, settingsOpen]);

  // Dynamic Bank Accounts derived from Backend Settings & saved list
  const bankAccountsList = useMemo(() => {
    const list = [
      { id: "iob", name: setting.bankName || "IOB 31545", accountNo: setting.accountNumber || "31545010001234", ifsc: setting.ifsc || "IOBA0003154" },
      { id: "hdfc", name: "HDFC Bank", accountNo: "5010023456789", ifsc: "HDFC0001234" },
    ];
    if (setting.bankName && !list.some(b => b.name.toLowerCase() === setting.bankName?.toLowerCase())) {
      list.unshift({
        id: "setting-bank",
        name: setting.bankName,
        accountNo: setting.accountNumber || "N/A",
        ifsc: setting.ifsc || "N/A",
      });
    }
    return list;
  }, [setting]);

  // Dynamic Payment QR Codes derived from Backend Settings
  const qrAccountsList = useMemo(() => {
    const list = [
      { id: "iob", name: setting.bankName || "IOB 31545", upiId: setting.upiId || "happybonding@iob" },
      { id: "hdfc", name: "HDFC Bank", upiId: "happybonding@hdfc" },
    ];
    if (setting.upiId && !list.some(q => q.upiId.toLowerCase() === setting.upiId?.toLowerCase())) {
      list.unshift({
        id: "setting-qr",
        name: setting.bankName || "Primary UPI QR",
        upiId: setting.upiId,
      });
    }
    return list;
  }, [setting]);

  const list=rows.filter(x=>matchesItemSearch(query, [x.party, x.number]));
  const partyIndex = useMemo(() => indexParties(parties), [parties]);
  const partyMatches = searchParties(partyIndex, partySearch, false, 8).rows;
  const itemMatches=itemSearch.trim()?products.filter(p=>matchesItemSearch(itemSearch,[p.name,p.sku])).slice(0,5):[];
  const totalQuantity=lines.reduce((sum,line)=>sum+line.qty,0);
  const subtotal=lines.reduce((sum,line)=>sum+line.product.sellingPrice*line.qty,0);
  const discount=lines.reduce((sum,line)=>sum+line.discount,0);
  const roundInvoiceAmount=(value:number)=>Math.round((value+Number.EPSILON)*100)/100;
  const discountBase=Math.max(0,roundInvoiceAmount(subtotal-discount));
  useEffect(() => { setInvoiceDiscount(current => Math.min(Math.max(0, current), discountBase)); }, [discountBase]);
  const taxBaseBeforeInvoiceDiscount=lines.reduce((sum,line)=>sum+Math.max(0,line.product.sellingPrice*line.qty-line.discount),0);
  const calculatedInvoiceLines=lines.map(line=>{
    const baseTaxable=roundInvoiceAmount(Math.max(0,line.product.sellingPrice*line.qty-line.discount));
    const invoiceDiscountShare=taxBaseBeforeInvoiceDiscount>0?invoiceDiscount*(baseTaxable/taxBaseBeforeInvoiceDiscount):0;
    const lineTaxable=roundInvoiceAmount(Math.max(0,baseTaxable-invoiceDiscountShare));
    const lineTax=roundInvoiceAmount(lineTaxable*(line.taxRate??line.product.taxRate??0)/100);
    return { taxable: lineTaxable, tax: lineTax, total: roundInvoiceAmount(lineTaxable+lineTax) };
  });
  const taxable=roundInvoiceAmount(calculatedInvoiceLines.reduce((sum,line)=>sum+line.taxable,0));
  const tax=calculatedInvoiceLines.reduce((sum,line)=>sum+line.tax,0);
  const couponBase=Math.max(0,roundInvoiceAmount(calculatedInvoiceLines.reduce((sum,line)=>sum+line.total,0)+additionalCharges));
  useEffect(() => { setCouponDiscount(current => Math.min(current, couponBase)); }, [couponBase]);
  const total=Math.max(0,roundInvoiceAmount(calculatedInvoiceLines.reduce((sum,line)=>sum+line.total,0)+additionalCharges-couponDiscount));
  const invoiceCost=roundInvoiceAmount(lines.reduce((sum,line)=>sum+Math.max(0,line.product.purchasePrice||0)*line.qty,0));
  const missingCostItems=lines.filter(line=>!(line.product.purchasePrice>0)).length;
  const estimatedGrossProfit=roundInvoiceAmount(taxable-invoiceCost);
  const dueDate=new Date(invoiceDate); dueDate.setDate(dueDate.getDate()+Number(paymentTerms||0));

  useEffect(()=>{setPaymentTerms(setting.paymentTermsDays);},[setting.paymentTermsDays]);
  useEffect(()=>{setTerms(setting.terms);},[setting.terms]);
  useEffect(() => {
    if (editingInvoice) { setNextNumber(editingInvoice.number); return; }
    let alive = true;
    if (creating) api.nextSaleNumber(new Date(invoiceDate)).then(x => { if (alive) setNextNumber(x.invoiceNumber); }).catch(() => { if (alive) setNextNumber(""); });
    return () => { alive = false; };
  }, [creating, rows.length, invoiceDate, editingInvoice]);
  
  const addLine=(product:Product, taxRate?:number)=>{setLines(current=>{const found=current.find(x=>x.product.id===product.id);return found?current.map(x=>x.product.id===product.id?{...x,qty:x.qty+1}:x):[...current,{product,qty:1,discount:0,taxRate:taxRate??0}]});setItemSearch("");};
  const addBatchLines=(items: Array<{ product: Product; qty: number; taxRate: number }>) => {
    setLines(current => {
      let next = [...current];
      for (const item of items) {
        const found = next.find(x => x.product.id === item.product.id);
        if (found) {
          next = next.map(x => x.product.id === item.product.id ? { ...x, qty: x.qty + item.qty } : x);
        } else {
          next.push({ product: item.product, qty: item.qty, discount: 0, taxRate: item.taxRate });
        }
      }
      return next;
    });
  };

  const saveSettings=async(newFields?: Partial<InvoiceSetting>)=>{
    try{
      const payload = {
        ...setting,
        ...newFields,
        invoicePrefix: (newFields?.invoicePrefix ?? setting.invoicePrefix)?.trim() || "HB/SL/26-27/",
        sequenceNumber: (newFields?.sequenceNumber ?? setting.sequenceNumber)?.trim() || "2400",
        bankName: (newFields?.bankName ?? setting.bankName)?.trim() || undefined,
        accountName: (newFields?.accountName ?? setting.accountName)?.trim() || undefined,
        accountNumber: (newFields?.accountNumber ?? setting.accountNumber)?.trim() || undefined,
        ifsc: (newFields?.ifsc ?? setting.ifsc)?.trim() || undefined,
        upiId: (newFields?.upiId ?? setting.upiId)?.trim() || undefined,
        qrText: (newFields?.qrText ?? setting.qrText)?.trim() || undefined,
        signatureText: setting.signatureText?.trim() || undefined,
        signatureUrl: setting.signatureUrl || undefined,
        showPurchasePrice: newFields?.showPurchasePrice ?? setting.showPurchasePrice,
        showItemImage: newFields?.showItemImage ?? setting.showItemImage,
        priceHistory: newFields?.priceHistory ?? setting.priceHistory,
        theme: newFields?.theme ?? setting.theme,
      };
      const saved = await api.saveInvoiceSetting(payload);
      setSetting(saved);
      notify("Invoice & Bank Settings saved to backend");
    }catch(error){
      notify(error instanceof Error?error.message:"Settings save failed");
    }
  };
  const createPartyFromInvoice=async(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();try{setSaving(true);const saved=await api.createParty(partyPayloadFromForm(new FormData(e.currentTarget)));setParties([...parties,saved]);setSelectedParty(saved);setPartyOpen(false);setPartySearch(`${saved.name} ${saved.phone}`);setPartyModal(false);setNewParty({name:"",phone:"",address:"",gstin:""});notify("Party created and selected");}catch(error){notify(error instanceof Error?error.message:"Party save failed");}finally{setSaving(false);}};
  const resetInvoiceForm=()=>{invoiceSaveKey.current = null;setLines([]);setPartyOpen(false);setPaid(0);setSplitPayment(false);setUpiPaid(0);setNotes("");setInvoiceDiscount(0);setCouponDiscount(0);setAdditionalCharges(0);setShowNotes(false);setShowTerms(false);setShowBank(false);setShowQr(false);setNewParty({name:"",phone:"",address:"",gstin:""});setPartySearch("");setSelectedParty(undefined);setMarkPaid(false);setInvoiceDate(new Date().toISOString().slice(0,10));};
  const saveInvoice=async(keepOpen=false)=>{
    if (invoiceSaveInFlight.current) return;
    if(!lines.length)return notify("Add at least one item");
    invoiceSaveInFlight.current = true;
    const refreshVersion = ++stockRefreshVersion.current;
    try{
      setSaving(true);
      let partyId=selectedParty?.id ? String(selectedParty.id) : undefined;
      const received=markPaid?total:paid;
      if (received < 0 || received > total || (splitPayment && (upiPaid < 0 || upiPaid > received))) { notify('Cash + UPI must not exceed the bill total. Enter valid amounts.'); return; }
      const paymentBreakdown = splitPayment ? [{ mode: 'Cash' as const, amount: roundInvoiceAmount(received - upiPaid) }, { mode: 'UPI' as const, amount: roundInvoiceAmount(upiPaid) }] : editingInvoice && (paymentMode === 'Cash' || paymentMode === 'UPI') && Math.round((editingInvoice.paymentBreakdown || []).reduce((sum, part) => sum + part.amount, 0) * 100) === Math.round((editingInvoice.paidAmount || 0) * 100) ? [{ mode: paymentMode, amount: roundInvoiceAmount(received) }] : undefined;
      const payload={partyId,invoiceDate:new Date(invoiceDate),paidAmount:Math.min(received,total),markFullyPaid:markPaid,paymentMode,paymentBreakdown,notes:[notes,showTerms?terms:""].filter(Boolean).join("\n"),invoiceDiscount,couponDiscount,additionalCharges,lines:lines.map(x=>({variantId:String(x.product.id),quantity:x.qty,unitPrice:x.product.sellingPrice,mrp:x.product.mrp,discount:x.discount,taxRate:x.taxRate??x.product.taxRate??0}))};
      if (!editingInvoice) invoiceSaveKey.current ??= crypto.randomUUID();
      const saved=editingInvoice?await api.updateSale(editingInvoice.id,payload):await api.createSale({...payload,idempotencyKey:invoiceSaveKey.current!});
      setRows([saved, ...rows.filter(row => String(row.id) !== String(saved.id))].sort((a, b) => (b.dateISO ?? "").localeCompare(a.dateISO ?? "")));
      // Apply this bill's stock change immediately; reconcile other tills in the background.
      const stockChanges = new Map<string, number>();
      for (const line of editingInvoice?.lines ?? []) {
        if (line.variantId) stockChanges.set(line.variantId, (stockChanges.get(line.variantId) ?? 0) + line.quantity);
      }
      for (const line of saved.lines ?? []) {
        if (line.variantId) stockChanges.set(line.variantId, (stockChanges.get(line.variantId) ?? 0) - line.quantity);
      }
      setProducts(products.map(product => ({ ...product, stock: product.stock + (stockChanges.get(String(product.id)) ?? 0) })));
      setNextNumber(""); setEditingInvoice(null); resetInvoiceForm(); setCreating(keepOpen && !editingInvoice);
      notify(editingInvoice?`Sales invoice ${editingInvoice.number} updated`:keepOpen?"Sales invoice saved. Ready for next invoice.":"Sales invoice saved");
      // A failed refresh must never turn a committed bill into a "save failed" result.
      void api.products().then(updated => {
        if (stockRefreshVersion.current === refreshVersion) setProducts(updated);
      }).catch(() => {
        if (stockRefreshVersion.current === refreshVersion) notify("Invoice saved. Stock refresh failed; refresh the page to get the latest stock.");
      });
    }catch(error){notify(error instanceof Error?error.message:"Invoice save failed");}finally{invoiceSaveInFlight.current = false; setSaving(false);}
  };
  const showEditHistory = async (inv: Invoice) => {
    setHistoryInvoice(inv);
    try {
      const res = await fetch(`/api/sales/${inv.id}/history`).then(r => r.json());
      setAuditEvents(res);
    } catch (e) {
      notify("Failed to fetch edit history");
      setAuditEvents([]);
    }
  };

  const issueCreditNote = async (data: any) => {
    try {
      await api.createCreditNote(data);
      notify("Credit Note issued successfully. Stock returned and party balance reduced.");
      setCreditNoteInvoice(null);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Failed to issue credit note");
    }
  };

  const duplicateInvoice = (inv: Invoice) => {
    const copiedLines = (inv.lines ?? []).map(line => {
      const product = products.find(p => String(p.id) === String((line as InvoiceLineItem & { productId?: string }).productId) || p.sku === line.sku);
      return product ? { product: { ...product, name: line.itemName, hsnCode: line.hsnCode, sellingPrice: line.unitPrice, mrp: line.mrp ?? product.mrp }, qty: line.quantity, discount: line.discount, taxRate: line.taxRate } : null;
    }).filter(Boolean) as InvoiceLineDraft[];
    const party = findInvoiceParty(parties, inv);
    if ((inv.partyId || inv.partyPhone) && !party) {
      notify("The invoice customer could not be matched uniquely. Refresh the party list before continuing.");
      return;
    }
    setLines(copiedLines);
    setSelectedParty(party);
    setPartySearch(party ? `${party.name} ${party.phone}` : inv.party);
    setPaid(0);setSplitPayment(false);setUpiPaid(0);
    setInvoiceDiscount(inv.invoiceDiscount ?? 0);
    setCouponDiscount(inv.couponDiscount ?? 0);
    setAdditionalCharges(inv.additionalCharges ?? 0);
    setNotes(inv.notes ?? "");
    setCreating(true);
    notify(`Invoice ${inv.number} duplicated. Check and save as new invoice.`);
  };
  const editInvoice = async (selected: Invoice) => {
    let inv: Invoice;
    let currentProducts: Product[];
    try {
      [inv, currentProducts] = await Promise.all([api.sale(selected.id), api.products()]);
      setProducts(currentProducts);
    } catch (error) { notify(error instanceof Error ? error.message : "Could not load invoice"); return; }
    const editLines = (inv.lines ?? []).map(line => {
      // SKU is an editable snapshot; the variant ID is the invoice's stock identity.
      const product = currentProducts.find(p => line.variantId
        ? String(p.id) === String(line.variantId)
        : Boolean(line.sku) && p.sku === line.sku);
      return product ? { product: { ...product, name: line.itemName, hsnCode: line.hsnCode, sellingPrice: line.unitPrice, mrp: line.mrp ?? product.mrp }, qty: line.quantity, discount: line.discount, taxRate: line.taxRate } : null;
    }).filter(Boolean) as InvoiceLineDraft[];
    if (!editLines.length || editLines.length !== inv.lines?.length) {
      setDetailsInvoice(inv);
      setDetailsDate(inv.dateISO ?? "");
      setDetailsNotes(inv.notes ?? "");
      return;
    }
    const party = findInvoiceParty(parties, inv);
    if ((inv.partyId || inv.partyPhone) && !party) {
      notify("The invoice customer could not be matched uniquely. Refresh the party list before continuing.");
      return;
    }
    setEditingInvoice(inv);
    setLines(editLines);
    setSelectedParty(party);
    setPartySearch(party ? `${party.name} ${party.phone}` : inv.party);
    setPaid(inv.paidAmount ?? 0);
    const cashPart = (inv.paymentBreakdown || []).filter(p => p.mode === 'Cash').reduce((sum, p) => sum + p.amount, 0);
    const upiPart = (inv.paymentBreakdown || []).filter(p => p.mode === 'UPI').reduce((sum, p) => sum + p.amount, 0);
    setSplitPayment(cashPart > 0 && upiPart > 0);
    setUpiPaid(upiPart);
    setPaymentMode(inv.paymentMode === "UPI" ? "UPI" : inv.paymentMode === "Card" ? "Card" : inv.paymentMode === "Bank" ? "Bank" : "Cash");
    setInvoiceDiscount(inv.invoiceDiscount ?? 0);
    setCouponDiscount(inv.couponDiscount ?? 0);
    setAdditionalCharges(inv.additionalCharges ?? 0);
    setNotes(inv.notes ?? "");
    const date = new Date(inv.date);
    setInvoiceDate(inv.dateISO ?? `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`);
    setMarkPaid((inv.paidAmount ?? 0) >= inv.amount);
    setCreating(true);
    notify(`Editing ${inv.number}`);
  };
  if(!creating) return (
    <>
      <SalesInvoicesListView
        rows={rows}
        onDeleted={async ids => {
          setRows(rows.filter(row => !ids.has(row.id)));
          const [freshProducts, freshParties] = await Promise.all([api.products(), api.parties()]);
          setProducts(freshProducts); setParties(freshParties);
        }}
        onCreateNew={()=>setCreating(true)}
        onSelectInvoice={onSelectInvoice}
        onEditInvoice={editInvoice}
        onDuplicateInvoice={duplicateInvoice}
        onShowEditHistory={showEditHistory}
        onIssueCreditNote={(inv) => {
          if (!inv.partyId) {
            notify("Cannot issue credit note. This invoice is not linked to any party.");
            return;
          }
          setCreditNoteInvoice(inv);
        }}
        onOpenReportView={(reportName: string, selection?: DateRangeSelection) => {
          if (onNavigateReports) {
            onNavigateReports(reportName, selection);
          } else {
            setActiveReportView(reportName);
          }
        }}
        onOpenQuickSettings={() => setQuickSettingsOpen(true)}
        notify={notify}
      />
      {detailsInvoice && (
        <Modal title={`Edit Invoice ${detailsInvoice.number}`} onClose={() => { if (!saving) setDetailsInvoice(null); }}>
          <form onSubmit={async e => {
            e.preventDefault();
            if (saving) return;
            try {
              setSaving(true);
              const updated = await api.updateSaleDetails(detailsInvoice.id, { invoiceDate: detailsDate, notes: detailsNotes });
              setRows(rows.map(row => String(row.id) === String(updated.id) ? updated : row));
              setDetailsInvoice(null);
              notify(`Sales invoice ${updated.number} updated`);
            } catch (error) { notify(error instanceof Error ? error.message : "Invoice update failed"); }
            finally { setSaving(false); }
          }}>
            <p>You can update the date and notes. To change items or amounts, restore the original items in the product master.</p>
            <label>Sales Invoice Date<input type="date" required value={detailsDate} onChange={e => setDetailsDate(e.target.value)} /></label>
            <label>Notes<textarea value={detailsNotes} onChange={e => setDetailsNotes(e.target.value)} /></label>
            <button className="primary" type="submit" disabled={saving}>{saving ? "Saving..." : "Update Invoice"}</button>
          </form>
        </Modal>
      )}
      {quickSettingsOpen && (
        <QuickInvoiceSettingsModal
          setting={setting}
          onClose={() => setQuickSettingsOpen(false)}
          onSave={updated => {
            setSetting({ ...setting, ...updated });
            api.saveInvoiceSetting({ ...setting, ...updated }).then(setSetting).catch(error => notify(error.message));
          }}
          notify={notify}
        />
      )}
      {historyInvoice && (
        <Modal title={`Edit History - ${historyInvoice.number}`} onClose={() => setHistoryInvoice(null)}>
          <div className="table-scroll" style={{ maxHeight: "60vh", overflowY: "auto" }}>
            <table className="report-table">
              <thead>
                <tr>
                  <th>Date & Time</th>
                  <th>Action</th>
                  <th>Actor</th>
                </tr>
              </thead>
              <tbody>
                {auditEvents.length > 0 ? auditEvents.map((ev, i) => (
                  <tr key={i}>
                    <td>{new Date(ev.occurredAt).toLocaleString()}</td>
                    <td>{ev.action === "sales.updated" ? "Edited" : ev.action === "sales.created" ? "Created" : ev.action}</td>
                    <td>{ev.actor?.name || "System"}</td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan={3} style={{ textAlign: "center", padding: 20 }}>No history found for this invoice.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Modal>
      )}

      {creditNoteInvoice && (
        <IssueCreditNoteModal
          invoice={creditNoteInvoice}
          onClose={() => setCreditNoteInvoice(null)}
          onSave={issueCreditNote}
          notify={notify}
        />
      )}
    </>
  );
  return (
    <div className="full-screen-invoice-page">
      {partyModal && <Modal title="Create Party" onClose={() => { if (!saving) setPartyModal(false); }} wide>
        <PartyCreateForm onSubmit={createPartyFromInvoice} onCancel={() => setPartyModal(false)} saving={saving} defaults={{ ...newParty, type: "Customer" }} />
      </Modal>}
      <div className="ref-top-header-bar">
        <div className="top-title-left">
          <button type="button" className="icon-back-btn" onClick={() => { setCreating(false); setEditingInvoice(null); resetInvoiceForm(); }}>
            <ArrowLeft size={18} />
          </button>
          <h2>
            {editingInvoice ? `Edit Sales Invoice - ${editingInvoice.number}` : "Create Sales Invoice"}
            {editingInvoice && <span style={{ marginLeft: 10, fontSize: "0.55em", background: "#f59e0b", color: "#fff", padding: "2px 8px", borderRadius: 4, verticalAlign: "middle", fontWeight: "bold" }}>EDIT MODE</span>}
          </h2>
        </div>
        <div className="top-header-actions">
          {editingInvoice && <button type="button" className="secondary" onClick={() => { setCreating(false); setEditingInvoice(null); resetInvoiceForm(); }}>Cancel Edit</button>}
          <button type="button" className="icon-shortcut-btn" title="Keyboard Shortcuts (Alt)" onClick={() => setShowShortcutsDrawer(prev => !prev)}><Keyboard size={16} /></button>
          <button type="button" className="secondary" onClick={() => setSettingsOpen(!settingsOpen)}><Settings size={15} /> Settings</button>
          {!editingInvoice && <button type="button" className="secondary" onClick={() => saveInvoice(true)} disabled={saving || !lines.length}>{saving ? "Saving..." : "Save & New"}</button>}
          <button type="button" className="primary save-main-btn" onClick={() => saveInvoice(false)} disabled={saving || !lines.length}>{saving ? "Saving..." : (editingInvoice ? "Update Invoice" : "Save")}</button>
        </div>
      </div>

      <div className="invoice-builder-full-width">
        <div className="invoice-top-three-panel">
          <div className="bill-panel-col">
            <div className="panel-head-strip">
              <h3>Bill To</h3>
              <label className="cash-default-lbl"><input type="checkbox" defaultChecked /> Set Cash Sale as default</label>
              {selectedParty && (
                <button type="button" className="secondary compact" onClick={() => { setSelectedParty(undefined); setPartySearch(""); setPartyOpen(true); }}>
                  Change Party
                </button>
              )}
            </div>

            {!selectedParty && (
              <div ref={partyDropdownRef} className={`add-party-box ${partyOpen ? "has-party" : ""}`} onClick={() => setPartyOpen(true)}>
                {!partyOpen ? (
                  <button type="button" className="dashed-add-party-btn"><Plus size={16} /> Add Party</button>
                ) : (
                  <div className="party-search-inline">
                    <Search size={16} />
                    <input
                      ref={partySearchInputRef}
                      value={partySearch}
                      type="text"
                      inputMode="text"
                      autoFocus
                      onFocus={() => setPartyOpen(true)}
                      onChange={e => {
                        const value = e.target.value;
                        setPartySearch(value);
                        setPartyOpen(true);
                        setSelectedParty(undefined);
                        const phoneQuery = /^[+\d\s().-]+$/.test(value.trim());
                        setNewParty({ ...newParty, name: phoneQuery ? "" : value.trim(), phone: phoneQuery ? value.replace(/\D/g, "") : "" });
                      }}
                      placeholder="Search by name or mobile number..."
                    />
                    {partyOpen && (
                      <div className="search-results party-dropdown">
                        <div className="dropdown-head"><span>Party Name</span><span>Balance</span></div>
                        {partyMatches.map(p => (
                          <button key={p.id} onClick={() => { setSelectedParty(p); setPartyOpen(false); setPartySearch(`${p.name} ${p.phone}`); }}>
                            <div><strong>{p.name}</strong><small>{p.phone || "No mobile"}</small></div>
                            <span>{money(Math.abs(p.balance || 0))}</span>
                          </button>
                        ))}
                        {!partyMatches.length && <div className="dropdown-empty">No party found</div>}
                        <button type="button" className="create-result" onClick={() => setPartyModal(true)}>
                          <Plus size={15} />
                          <div><strong>Create Party</strong><small>{partySearch || "Add new customer"}</small></div>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {selectedParty && (
              <div className="party-details-card">
                <strong className="party-bold-name">{selectedParty.name}</strong>
                <p className="party-phone-line"><span>Phone Number:</span> {selectedParty.phone || "-"}</p>
                <div className="place-supply-row">
                  <span>Place of Supply</span>
                  <div className="supply-select-box">
                    <Search size={13} />
                    <select defaultValue="Tamil Nadu"><option>Tamil Nadu</option></select>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="ship-panel-col">
            <div className="panel-head-strip">
              <h3>Ship To</h3>
              {selectedParty && (
                <button
                  type="button"
                  className="secondary compact"
                  onClick={() => {
                    setEditingShippingAddress(selectedParty.address || selectedParty.shippingAddress || "");
                    setShowShippingModal(true);
                  }}
                >
                  Change Shipping Address
                </button>
              )}
            </div>
            {selectedParty ? (
              <div className="party-details-card">
                <strong className="party-bold-name">{selectedParty.name}</strong>
                <p className="party-phone-line"><span>Phone Number:</span> {selectedParty.phone || "-"}</p>
                {selectedParty.address && <p className="party-addr-line"><span>Address:</span> {selectedParty.address}</p>}
              </div>
            ) : (
              <div className="ship-placeholder-box">Select a party to show shipping details</div>
            )}
          </div>

          <div className="invoice-meta-box">
            <div className="meta-box-inner">
              <div className="meta-fields-grid">
                <label>Invoice Prefix<input value={(nextNumber || "HB/SL/26-27/").replace(/[^/]+$/, "")} readOnly /></label>
                <label>Invoice Number<input value={(nextNumber || "Auto").split("/").pop()} readOnly /></label>
                <label>Sales Invoice Date<input type="date" value={invoiceDate} onChange={e => setInvoiceDate(e.target.value)} /></label>
              </div>
              <div className="meta-terms-grid">
                <label>Payment Terms<div className="days-input"><input type="number" value={paymentTerms} onChange={e => setPaymentTerms(Number(e.target.value))} /><span>days</span></div></label>
                <label>Due Date<input value={dueDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })} readOnly /></label>
              </div>
            </div>
          </div>
        </div>

        <div className="items-table-container">
          <div className="invoice-line-scroll"><table className="invoice-items-table font-img3">
            <thead>
              <tr>
                <th style={{ width: 36 }}>NO</th>
                <th style={{ width: "32%" }}>ITEMS</th>
                <th style={{ width: "8%" }}>HSN</th>
                <th style={{ width: "10%" }}>MRP ⓘ</th>
                <th style={{ width: "10%" }}>QTY</th>
                <th style={{ width: "12%" }}>PRICE/ITEM (₹)</th>
                <th style={{ width: "10%" }}>DISCOUNT</th>
                <th style={{ width: "10%" }}>TAX</th>
                <th className="right" style={{ width: "12%" }}>AMOUNT (₹)</th>
                <th style={{ width: 36, textAlign: "center" }}><Plus size={16} /></th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => {
                const taxable = Math.max(0, line.product.sellingPrice * line.qty - line.discount);
                const currentTaxRate = line.taxRate ?? line.product.taxRate ?? 0;
                const lineTax = Math.round((taxable * currentTaxRate) / 100 * 100) / 100;
                return (
                  <tr key={line.product.id}>
                    <td className="center-cell">{index + 1}</td>
                    <td>
                      <div className="item-cell-wrap">
                        <strong className="item-title-name">{line.product.name}</strong>
                        <input type="text" className="item-desc-input" placeholder="Enter Description (optional)" />
                      </div>
                    </td>
                    <td className="center-cell">{line.product.hsnCode || "-"}</td>
                    <td>
                      <div className="mrp-cell-wrap">
                        <EditableInvoiceNumber label={`MRP for ${line.product.name}`} value={line.product.mrp} currency onChange={mrp => setLines(rows => rows.map(x => x.product.id === line.product.id ? { ...x, product: { ...x.product, mrp } } : x))} />
                        <small className="discount-badge-off">({line.product.mrp > 0 ? Math.max(0, Math.round(((line.product.mrp - line.product.sellingPrice) / line.product.mrp) * 100)) : 0}% OFF)</small>
                      </div>
                    </td>
                    <td>
                      <div className="qty-cell-wrap">
                        <EditableInvoiceNumber label={`Quantity for ${line.product.name}`} value={line.qty} min={1} integer onChange={qty => setLines(rows => rows.map(x => x.product.id === line.product.id ? { ...x, qty } : x))} />
                        <select className="unit-select"><option>PCS</option><option>BOX</option><option>KG</option></select>
                      </div>
                    </td>
                    <td>
                      <EditableInvoiceNumber label={`Price for ${line.product.name}`} value={line.product.sellingPrice} currency onChange={sellingPrice => setLines(rows => rows.map(x => x.product.id === line.product.id ? { ...x, product: { ...x.product, sellingPrice } } : x))} />
                    </td>
                    <td>
                      <div className="discount-cell-wrap">
                        <div className="disc-input-row"><span>%</span><DiscountInput label={`Discount percentage for ${line.product.name}`} max={100} value={Math.round((line.discount / (line.product.sellingPrice * line.qty)) * 10000) / 100 || 0} onChange={p => { const amt = Math.round(line.product.sellingPrice * line.qty * p) / 100; setLines(rows => rows.map(x => x.product.id === line.product.id ? { ...x, discount: amt } : x)); }} /></div>
                        <div className="disc-input-row"><span>₹</span><DiscountInput label={`Discount amount for ${line.product.name}`} max={Math.max(0, Math.round(line.product.sellingPrice * line.qty * 100) / 100)} value={line.discount} onChange={amount => setLines(rows => rows.map(x => x.product.id === line.product.id ? { ...x, discount: amount } : x))} /></div>
                      </div>
                    </td>
                    <td>
                      <div className="tax-cell-wrap">
                        <select className="tax-select" value={currentTaxRate} onChange={e => setLines(lines.map(x => x.product.id === line.product.id ? { ...x, taxRate: Number(e.target.value) } : x))}>
                          <option value={0}>None ▾</option>
                          {GST_TAX_OPTIONS.map(opt => <option key={opt.label} value={opt.value}>{opt.label}</option>)}
                        </select>
                        <small className="tax-sub-amt">({money(lineTax)})</small>
                      </div>
                    </td>
                    <td className="right-cell">
                      <div className="gray-amount-box">{money(taxable + lineTax)}</div>
                    </td>
                    <td className="center-cell">
                      <button type="button" className="trash-icon-btn" onClick={() => setLines(lines.filter(x => x.product.id !== line.product.id))}>
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          </div>
          <div className="item-add-row polished" style={{ display: "grid", gridTemplateColumns: "220px 1fr 200px", gap: 12 }}>
            <div ref={itemSuggestionsRef} className="party-picker item-search" style={{ margin: 0, width: "100%" }}>
              <Search size={14} color="#94a3b8" />
              <input
                ref={itemSearchInputRef}
                value={itemSearch}
                onFocus={() => setItemSuggestionsOpen(true)}
                onChange={e => { setItemSearch(e.target.value); setItemSuggestionsOpen(true); }}
                placeholder="+ Search SKU / Name"
                style={{ fontSize: 12, height: 38 }}
              />
              {itemSuggestionsOpen && itemMatches.length > 0 && (
                <div className="search-results">
                  {itemMatches.map(p => (
                    <button key={p.id} type="button" onClick={() => addLine(p)}>
                      <div><strong>{p.name}</strong><small>{p.sku} · Stock {p.stock} · GST {p.taxRate ?? 0}%</small></div>
                      <span>{money(p.sellingPrice)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              className="dashed-add-item-btn"
              style={{
                height: 44,
                width: "100%",
                border: "1.5px dashed #3b82f6",
                background: "#ffffff",
                color: "#2563eb",
                borderRadius: 8,
                font: "700 14px Manrope",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8
              }}
              onClick={() => setShowAddItemsModal(true)}
            >
              <Plus size={18} /> + Add Item
            </button>
            <div className="scan-barcode-card" onClick={() => notify("Barcode scanner active. Ready for item SKU or Barcode scanning.")}>
              <BarcodeIcon />
              <span>Scan Barcode</span>
            </div>
          </div>

          <div className="subtotal-strip">
            <span className="invoice-total-quantity" role="status">TOTAL QUANTITY: {totalQuantity.toLocaleString("en-IN")}</span>
            <span>SUBTOTAL</span>
            <span>{money(subtotal)}</span>
            <span>{money(discount)}</span>
            <span>{money(tax)}</span>
          </div>
          {!lines.length && <EmptyState icon={ShoppingCart} title="No items added" text="Click + Add Item to search and add products to build the invoice." />}
        </div>

        <div className="mybillbook-ref-bottom">
          <div className="ref-left-section">
            {/* Notes Block */}
            <div className="ref-left-block">
              <div className="ref-left-block-head">
                <span className="block-title">Notes</span>
                <button type="button" className="clear-row-btn" onClick={() => setNotes("")}>ⓧ</button>
              </div>
              <input
                type="text"
                className="ref-gray-full-input"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Enter your notes"
              />
            </div>

            {/* Terms and Conditions Block */}
            <div className="ref-left-block">
              <div className="ref-left-block-head">
                <span className="block-title">Terms and Conditions</span>
                <button type="button" className="clear-row-btn" onClick={() => setTerms("")}>ⓧ</button>
              </div>
              <input
                type="text"
                className="ref-gray-full-input"
                value={terms}
                onChange={e => setTerms(e.target.value)}
                placeholder="Enter your terms and conditions"
              />
            </div>

            {/* Links below */}
            <div className="ref-left-links-group">
              <button type="button" className="ref-link-btn" onClick={() => setBankModalOpen(true)}>+ Add Bank Account</button>
              {setting.bankName && (
                <div className="selected-bank-badge">
                  <Building2 size={15} color="#4f46e5" />
                  <span><strong>Selected Bank:</strong> {setting.bankName}</span>
                </div>
              )}
              <button type="button" className="ref-link-btn" onClick={() => setQrModalOpen(true)}>+ Add Payment QR</button>
              {setting.upiId && (
                <div className="selected-bank-badge">
                  <CircleIndianRupee size={15} color="#4f46e5" />
                  <span><strong>Selected Payment QR:</strong> {setting.upiId}</span>
                </div>
              )}
            </div>
          </div>

          <div className="ref-right-section">
            {/* Image 1 Additional Charges Box */}
            <div className="ref-calc-row add-charges-row-img5">
              <input type="text" className="charge-title-input" defaultValue="transport" placeholder="Enter charge (ex. Transport Charge)" />
              <div className="charge-val-group">
                <div className="charge-num-box"><span className="curr">₹</span><input type="number" value={additionalCharges} onChange={e => setAdditionalCharges(Number(e.target.value))} /></div>
                <select className="charge-tax-select"><option>No Tax Applicable ▾</option><option>5% GST</option><option>18% GST</option></select>
                <button type="button" className="clear-row-btn" onClick={() => setAdditionalCharges(0)}>ⓧ</button>
              </div>
            </div>
            <div className="add-another-charge-left-wrap">
              <button type="button" className="ref-link-btn" onClick={() => notify("Additional charge row added")}>+ Add Another Charge</button>
            </div>

            {/* Taxable Amount Row */}
            <div className="ref-calc-row">
              <span className="ref-lbl">Taxable Amount</span>
              <span className="ref-val">{money(taxable)}</span>
            </div>

            {/* Image 1 Invoice Discount Box */}
            <div className="ref-calc-row discount-row-img5">
              <select className="disc-type-select"><option>Discount After Tax ▾</option><option>Discount Before Tax ▾</option></select>
              <div className="disc-inputs-group">
                <div className="disc-input-box">
                  <span>%</span>
                  <DiscountInput label="Invoice discount percentage" max={100}
                    value={discountBase ? Math.round(invoiceDiscount / discountBase * 10000) / 100 : 0}
                    onChange={pct => setInvoiceDiscount(Math.round(discountBase * pct) / 100)} />
                </div>
                <span className="slash">/</span>
                <div className="disc-input-box">
                  <span>₹</span>
                  <DiscountInput label="Invoice discount amount" max={discountBase}
                    value={invoiceDiscount} onChange={setInvoiceDiscount} />
                </div>
                <button type="button" className="clear-row-btn" onClick={() => setInvoiceDiscount(0)}>ⓧ</button>
              </div>
            </div>

            <div className="ref-calc-row discount-row-img5">
              <span>Coupon Discount</span>
              <div className="disc-inputs-group">
                <div className="disc-input-box">
                  <span>&#8377;</span>
                  <DiscountInput label="Coupon discount amount" max={couponBase}
                    value={couponDiscount} onChange={setCouponDiscount} />
                </div>
                <button type="button" className="clear-row-btn" aria-label="Clear coupon discount" onClick={() => setCouponDiscount(0)}>Clear</button>
              </div>
            </div>
            <div className="ref-calc-row" style={{ justifyContent: "flex-end", gap: 8 }}>
              {[50, 75, 125, 200].map(amount => <button key={amount} type="button" className="ref-split-btn"
                disabled={amount > couponBase} aria-pressed={couponDiscount === amount}
                onClick={() => setCouponDiscount(amount)}>&#8377;{amount}</button>)}
            </div>

            {/* Auto Round Off */}
            <div className="ref-calc-row">
              <label className="ref-check-lbl">
                <input type="checkbox" defaultChecked /> Auto Round Off
              </label>
              <div className="ref-split-box">
                <button type="button" className="ref-split-btn">+ Add ▾</button>
                <span className="ref-curr">₹</span>
                <input type="number" className="ref-split-input" value="0" readOnly />
              </div>
            </div>

            {/* Total Amount Row */}
            <div className="ref-calc-row ref-total-row">
              <strong className="ref-total-lbl">Total Amount</strong>
              <strong className="total-amount-img5-val">{money(total)}</strong>
            </div>

            <div className="ref-fully-paid-row">
              <label className="ref-paid-lbl">
                Mark as fully paid <input type="checkbox" checked={markPaid} onChange={e => { setMarkPaid(e.target.checked); setPaid(e.target.checked ? total : 0); if (!e.target.checked) setUpiPaid(0); }} />
              </label>
            </div>

            <div className="ref-calc-row ref-amount-received-row">
              <span className="ref-lbl">{splitPayment ? "Cash Received" : "Amount Received"}</span>
              <div className="ref-gray-input-box">
                <span className="ref-curr">₹</span>
                <input
                  type="number"
                  className="ref-received-input"
                  aria-label={splitPayment ? "Cash received" : "Amount received"} min="0" step="0.01"
                  value={(splitPayment ? Math.round(((markPaid ? total : paid) - upiPaid) * 100) / 100 : (markPaid ? total : paid)) || 0}
                  onChange={e => { setPaid(Math.round((Number(e.target.value) + (splitPayment ? upiPaid : 0)) * 100) / 100); setMarkPaid(false); }}
                />
                <select disabled={splitPayment} aria-label="Payment mode" className="ref-mode-select" value={splitPayment ? "Cash" : paymentMode} onChange={e => setPaymentMode(e.target.value as typeof paymentMode)}>
                  <option value="Cash">Cash ▾</option>
                  <option value="UPI">UPI ▾</option>
                  {editingInvoice && (paymentMode === 'Card' || paymentMode === 'Bank') && <option value={paymentMode}>{paymentMode} (existing)</option>}
                </select>
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 0' }}>
              <input type="checkbox" checked={splitPayment} onChange={e => {
                setSplitPayment(e.target.checked);
                if (e.target.checked) { setUpiPaid(paymentMode === 'UPI' ? (markPaid ? total : paid) : 0); setPaymentMode('Cash'); }
                else { setUpiPaid(0); setPaymentMode('Cash'); }
              }} /> Receive in both Cash + UPI
            </label>
            {splitPayment && <>
              <div className="ref-calc-row ref-amount-received-row"><span className="ref-lbl">UPI Received</span><div className="ref-gray-input-box"><span className="ref-curr">&#8377;</span><input type="number" min="0" step="0.01" aria-label="UPI received" className="ref-received-input" value={upiPaid || 0} onChange={e => { const amount = Number(e.target.value); setPaid(Math.round(((markPaid ? total : paid) - upiPaid + amount) * 100) / 100); setUpiPaid(amount); setMarkPaid(false); }} /><span style={{ padding: '0 14px' }}>UPI</span></div></div>
              <div className="ref-calc-row"><span>Total Received (Cash + UPI)</span><strong>{money(markPaid ? total : paid)}</strong></div>
            </>}

            <div className="ref-calc-row ref-balance-row">
              <strong className="ref-green-lbl">Balance Amount</strong>
              <strong className="ref-green-val">{money(Math.max(0, total - (markPaid ? total : paid)))}</strong>
            </div>
            {bondcraftMode && lines.length > 0 && <div className="ref-calc-row ref-balance-row bondcraft-profit-preview" aria-live="polite">
              <strong>Estimated Gross Profit</strong>
              {missingCostItems > 0 ? <strong className="negative">Set cost for {missingCostItems} item{missingCostItems === 1 ? "" : "s"}</strong> : <strong className={estimatedGrossProfit >= 0 ? "positive" : "negative"}>{money(estimatedGrossProfit)}</strong>}
              {missingCostItems > 0 && <small>Enter Purchase Price in Items &amp; Inventory to calculate profit.</small>}
            </div>}

            <div className="ref-signature-area">
              <span className="ref-sig-title">{setting.signatureText || `Authorized signatory for ${businessName()}`}</span>
              <div className="ref-sig-img">
                {(setting.signatureUrl || isHappyBonding()) && <img src={setting.signatureUrl || ownerSignatureUrl} alt="Digital Signature" style={{ height: 48, objectFit: "contain" }} />}
              </div>
            </div>

            <div className="ref-actions-row">
              {!editingInvoice && <button type="button" className="secondary" onClick={() => saveInvoice(true)} disabled={saving || !lines.length}>Save & New</button>}
              <button type="button" className="whatsapp-btn" onClick={() => shareWhatsAppInvoice({ phone: selectedParty?.phone, partyName: selectedParty?.name, number: nextNumber || "HB-INV", amount: total, paidAmount: (markPaid ? total : paid), paymentMode: splitPayment ? `Cash ${money((markPaid ? total : paid) - upiPaid)} + UPI ${money(upiPaid)}` : paymentMode })} disabled={!lines.length}>
                <MessageCircle size={15} /> WhatsApp Share
              </button>
              <button type="button" className="primary" onClick={() => saveInvoice(false)} disabled={saving || !lines.length}>{saving ? "Saving..." : editingInvoice ? "Update Invoice" : "Save Invoice"}</button>
            </div>
          </div>
        </div>
      </div>

      {/* Select Bank Account Modal */}
      {bankModalOpen && (
        <div className="modal-backdrop bank-select-backdrop" onClick={() => setBankModalOpen(false)}>
          <div className="modal-card bank-select-card" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Select Bank Account</h3>
              <button type="button" className="icon-close-btn" onClick={() => setBankModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="bank-options-list">
              {bankAccountsList.map(bank => (
                <label
                  key={bank.id}
                  className={`bank-option-row ${selectedBankId === bank.id ? "selected" : ""}`}
                  onClick={() => setSelectedBankId(bank.id)}
                >
                  <div className="bank-info-left">
                    <div className="bank-icon-box">
                      <Building2 size={18} />
                    </div>
                    <span className="bank-name-text">{bank.name}</span>
                  </div>
                  <input
                    type="radio"
                    name="bankSelect"
                    checked={selectedBankId === bank.id}
                    onChange={() => setSelectedBankId(bank.id)}
                  />
                </label>
              ))}

              {!addingNewBank ? (
                <button type="button" className="ref-link-btn" style={{ marginTop: 8 }} onClick={() => setAddingNewBank(true)}>
                  + Add New Bank Account Details
                </button>
              ) : (
                <div className="inline-add-bank-form">
                  <h4>New Bank Account</h4>
                  <input placeholder="Bank Name (e.g. Canara Bank)" value={customBankName} onChange={e => setCustomBankName(e.target.value)} />
                  <input placeholder="Account Number" value={customAccNo} onChange={e => setCustomAccNo(e.target.value)} />
                  <input placeholder="IFSC Code" value={customIfsc} onChange={e => setCustomIfsc(e.target.value)} />
                  <div className="form-row-btns">
                    <button type="button" className="secondary compact" onClick={() => setAddingNewBank(false)}>Cancel</button>
                    <button type="button" className="primary compact" onClick={async () => {
                      if (!customBankName.trim()) return notify("Enter Bank Name");
                      await saveSettings({ bankName: customBankName, accountNumber: customAccNo, ifsc: customIfsc });
                      setAddingNewBank(false);
                      setCustomBankName(""); setCustomAccNo(""); setCustomIfsc("");
                    }}>Save Bank to Backend</button>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-shortcuts-bar">
              <span><strong>Keyboard Shortcuts:</strong> Select Bank Account <kbd>F7</kbd> Move between accounts <kbd>↑</kbd> <kbd>↓</kbd></span>
            </div>

            <div className="modal-foot">
              <button type="button" className="secondary" onClick={() => setBankModalOpen(false)}>
                Cancel [ESC]
              </button>
              <button
                type="button"
                className="primary save-bank-btn"
                onClick={async () => {
                  const b = bankAccountsList.find(x => x.id === selectedBankId) || bankAccountsList[0];
                  if (b) {
                    await saveSettings({ bankName: b.name, accountNumber: b.accountNo, ifsc: b.ifsc });
                  }
                  setBankModalOpen(false);
                  notify("Bank account saved to backend & linked to invoice");
                }}
              >
                Save [F7]
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Select Payment QR Code Modal */}
      {qrModalOpen && (
        <div className="modal-backdrop bank-select-backdrop" onClick={() => setQrModalOpen(false)}>
          <div className="modal-card bank-select-card" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Select Payment QR Code</h3>
              <button type="button" className="icon-close-btn" onClick={() => setQrModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="bank-options-list">
              {qrAccountsList.map(qr => (
                <label
                  key={qr.id}
                  className={`bank-option-row ${selectedQrId === qr.id ? "selected" : ""}`}
                  onClick={() => setSelectedQrId(qr.id)}
                >
                  <div className="bank-info-left">
                    <div className="bank-icon-box">
                      <Building2 size={18} />
                    </div>
                    <span className="bank-name-text">{qr.name}</span>
                  </div>
                  <input
                    type="radio"
                    name="qrSelect"
                    checked={selectedQrId === qr.id}
                    onChange={() => setSelectedQrId(qr.id)}
                  />
                </label>
              ))}

              {!addingNewQr ? (
                <button type="button" className="ref-link-btn" style={{ marginTop: 8 }} onClick={() => setAddingNewQr(true)}>
                  + Add New UPI QR Details
                </button>
              ) : (
                <div className="inline-add-bank-form">
                  <h4>New UPI QR Code</h4>
                  <input placeholder="UPI ID (e.g. 9842100000@paytm)" value={customUpiId} onChange={e => setCustomUpiId(e.target.value)} />
                  <div className="form-row-btns">
                    <button type="button" className="secondary compact" onClick={() => setAddingNewQr(false)}>Cancel</button>
                    <button type="button" className="primary compact" onClick={async () => {
                      if (!customUpiId.trim()) return notify("Enter UPI ID");
                      await saveSettings({ upiId: customUpiId, qrText: `upi://pay?pa=${customUpiId}` });
                      setAddingNewQr(false);
                      setCustomUpiId("");
                    }}>Save QR to Backend</button>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-shortcuts-bar">
              <span><strong>Keyboard Shortcuts:</strong> Select Payment QR Code <kbd>F7</kbd> Move between accounts <kbd>↑</kbd> <kbd>↓</kbd></span>
            </div>

            <div className="modal-foot">
              <button type="button" className="secondary" onClick={() => setQrModalOpen(false)}>
                Cancel [ESC]
              </button>
              <button
                type="button"
                className="primary save-bank-btn"
                onClick={async () => {
                  const q = qrAccountsList.find(x => x.id === selectedQrId) || qrAccountsList[0];
                  if (q) {
                    await saveSettings({ upiId: q.upiId, qrText: `upi://pay?pa=${q.upiId}` });
                  }
                  setQrModalOpen(false);
                  notify("Payment QR saved to backend & linked to invoice");
                }}
              >
                Save [F7]
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Shipping Address Modal */}
      {showShippingModal && selectedParty && (
        <div className="modal-backdrop bank-select-backdrop" onClick={() => setShowShippingModal(false)}>
          <div className="modal-card shipping-modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Change Shipping Address</h3>
              <button type="button" className="icon-close-btn" onClick={() => setShowShippingModal(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="shipping-modal-body">
              <table className="shipping-address-table">
                <thead>
                  <tr>
                    <th>Address</th>
                    <th style={{ width: 60, textAlign: "center" }}>Edit</th>
                    <th style={{ width: 60, textAlign: "center" }}>Select</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <strong>{selectedParty.name}</strong>
                      <p className="shipping-addr-text">
                        {selectedParty.address || selectedParty.shippingAddress || "No Address"}
                      </p>
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <button
                        type="button"
                        className="icon-pencil-btn"
                        title="Edit Customer Address in DB"
                        onClick={() => {
                          setEditingShippingAddress(selectedParty.address || selectedParty.shippingAddress || "");
                          setIsEditingAddress(true);
                        }}
                      >
                        <Pencil size={16} />
                      </button>
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <input type="radio" name="shippingAddressRadio" defaultChecked />
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Inline Edit Form when clicking Pencil button */}
              {isEditingAddress && (
                <div className="inline-add-bank-form" style={{ marginTop: 12 }}>
                  <h4>Edit Customer Shipping Address in DB</h4>
                  <textarea
                    rows={3}
                    className="shipping-edit-textarea"
                    value={editingShippingAddress}
                    onChange={e => setEditingShippingAddress(e.target.value)}
                    placeholder="Enter full shipping address..."
                  />
                  <div className="form-row-btns">
                    <button type="button" className="secondary compact" onClick={() => setIsEditingAddress(false)}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="primary compact"
                      onClick={async () => {
                        try {
                          const updated = await api.updateParty(selectedParty.id, {
                            ...selectedParty,
                            address: editingShippingAddress,
                            shippingAddress: editingShippingAddress,
                          });
                          setSelectedParty(updated);
                          setParties(parties.map(p => p.id === updated.id ? updated : p));
                          setIsEditingAddress(false);
                          notify("Shipping address updated in Customer Database");
                        } catch (err) {
                          notify(err instanceof Error ? err.message : "Failed to update customer address");
                        }
                      }}
                    >
                      Save to Customer DB
                    </button>
                  </div>
                </div>
              )}

              {!addingNewShipping && !isEditingAddress && (
                <button
                  type="button"
                  className="ref-link-btn"
                  style={{ marginTop: 12 }}
                  onClick={() => {
                    setNewShippingInput("");
                    setAddingNewShipping(true);
                  }}
                >
                  + Add New Shipping Address
                </button>
              )}

              {addingNewShipping && (
                <div className="inline-add-bank-form" style={{ marginTop: 12 }}>
                  <h4>Add New Shipping Address to Customer DB</h4>
                  <textarea
                    rows={3}
                    className="shipping-edit-textarea"
                    value={newShippingInput}
                    onChange={e => setNewShippingInput(e.target.value)}
                    placeholder="Enter new shipping address..."
                  />
                  <div className="form-row-btns">
                    <button type="button" className="secondary compact" onClick={() => setAddingNewShipping(false)}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="primary compact"
                      onClick={async () => {
                        if (!newShippingInput.trim()) return notify("Enter shipping address");
                        try {
                          const updated = await api.updateParty(selectedParty.id, {
                            ...selectedParty,
                            address: newShippingInput.trim(),
                            shippingAddress: newShippingInput.trim(),
                          });
                          setSelectedParty(updated);
                          setParties(parties.map(p => p.id === updated.id ? updated : p));
                          setAddingNewShipping(false);
                          setNewShippingInput("");
                          notify("New shipping address saved to Customer DB");
                        } catch (err) {
                          notify(err instanceof Error ? err.message : "Failed to save shipping address");
                        }
                      }}
                    >
                      Save & Link to Customer
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-foot">
              <button type="button" className="secondary" onClick={() => setShowShippingModal(false)}>
                Cancel
              </button>
              <button type="button" className="primary save-main-btn" onClick={() => setShowShippingModal(false)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Invoice Settings Modal */}
      {settingsOpen && (
        <div className="modal-backdrop bank-select-backdrop" onClick={() => setSettingsOpen(false)}>
          <div className="modal-card quick-settings-card" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Quick Invoice Settings</h3>
              <button type="button" className="icon-close-btn" onClick={() => setSettingsOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="quick-settings-body">
              {/* Box 1: Prefix & Sequence Number */}
              <div className="quick-setting-box">
                <div className="box-top-row">
                  <div>
                    <strong className="box-title">Invoice Prefix & Sequence Number</strong>
                    <p className="box-sub">Add your custom prefix & sequence for Invoice Numbering</p>
                  </div>
                  <label className="toggle-switch">
                    <input type="checkbox" checked={enablePrefixSeq} onChange={e => setEnablePrefixSeq(e.target.checked)} />
                    <span className="slider round"></span>
                  </label>
                </div>
                {enablePrefixSeq && (
                  <div className="prefix-inputs-row">
                    <div className="input-group-col">
                      <label>Prefix</label>
                      <input value={quickPrefix} onChange={e => setQuickPrefix(e.target.value)} placeholder="HB/SL/26-27/" />
                    </div>
                    <div className="input-group-col">
                      <label>Sequence Number</label>
                      <input value={quickSeqNum} onChange={e => setQuickSeqNum(e.target.value)} placeholder="2400" />
                    </div>
                  </div>
                )}
                <div className="invoice-num-preview">
                  <span>Invoice Number: <strong>{quickPrefix}{quickSeqNum}</strong></span>
                </div>
              </div>

              {/* Box 2: Purchase Price */}
              <div className="quick-setting-box horizontal">
                <div>
                  <strong className="box-title">Show Purchase Price while adding Items</strong>
                  <p className="box-sub">Add purchase price while adding items</p>
                </div>
                <label className="toggle-switch">
                  <input type="checkbox" checked={showPurchasePrice} onChange={e => setShowPurchasePrice(e.target.checked)} />
                  <span className="slider round"></span>
                </label>
              </div>

              {/* Box 3: Item Image */}
              <div className="quick-setting-box horizontal">
                <div>
                  <strong className="box-title">Show Item Image on Invoice</strong>
                  <p className="box-sub">This will apply to all vouchers except for Payment In and Payment Out</p>
                </div>
                <label className="toggle-switch">
                  <input type="checkbox" checked={showItemImage} onChange={e => setShowItemImage(e.target.checked)} />
                  <span className="slider round"></span>
                </label>
              </div>

              {/* Box 4: Price History */}
              <div className="quick-setting-box horizontal">
                <div>
                  <strong className="box-title">Price History <span className="blue-new-badge">New</span></strong>
                  <p className="box-sub">Show last 5 sales / purchase prices of the item for the selected party in invoice</p>
                </div>
                <label className="toggle-switch">
                  <input type="checkbox" checked={priceHistory} onChange={e => setPriceHistory(e.target.checked)} />
                  <span className="slider round"></span>
                </label>
              </div>

              {/* Box 5: Choose Invoice Theme */}
              <div className="quick-setting-box horizontal">
                <div>
                  <strong className="box-title">Choose Invoice Theme</strong>
                </div>
                <select className="theme-select-dropdown" value={invoiceTheme} onChange={e => setInvoiceTheme(e.target.value)}>
                  <option value="Luxury">Luxury</option>
                  <option value="Stylish">Stylish</option>
                  <option value="Modern">Modern</option>
                  <option value="Classic">Classic</option>
                </select>
              </div>

              {/* Banner Box */}
              <div className="customise-banner-card">
                <div>
                  <h4>Now customise Invoice<br />with ease</h4>
                  <button type="button" className="full-settings-btn" onClick={() => { setSettingsOpen(false); }}>
                    Full Invoice Settings ➔
                  </button>
                </div>
                <div className="banner-illus-box">
                  <FileText size={48} color="#6366f1" />
                </div>
              </div>
            </div>

            <div className="modal-foot">
              <button type="button" className="secondary" onClick={() => setSettingsOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="primary save-main-btn"
                onClick={async () => {
                  await saveSettings({
                    invoicePrefix: quickPrefix,
                    sequenceNumber: quickSeqNum,
                    showPurchasePrice,
                    showItemImage,
                    priceHistory,
                    theme: invoiceTheme,
                  });
                  setSettingsOpen(false);
                  notify("Quick Invoice Settings saved to backend");
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Side Drawer Panel */}
      {showShortcutsDrawer && (
        <>
          <div className="shortcuts-drawer-overlay" onClick={() => setShowShortcutsDrawer(false)} />
          <div className="shortcuts-drawer-panel">
            <div className="shortcuts-drawer-head">
              <div>
                <h3>Keyboard shortcuts</h3>
                <p className="shortcuts-sub-text">
                  Press <kbd>Alt</kbd> to open or close the shortcuts panel
                </p>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setShowShortcutsDrawer(false)}
                title="Close (Esc)"
              >
                <X size={18} />
              </button>
            </div>

            <div className="shortcuts-drawer-body">
              {/* Group 1: Invoice Form Actions */}
              <div className="shortcut-group">
                <h4>Invoice Form Actions</h4>
                <div className="shortcut-item"><span>Add / Select Party</span><div className="kbd-combo"><kbd>Shift</kbd><kbd>Y</kbd></div></div>
                <div className="shortcut-item"><span>Add Item Search</span><div className="kbd-combo"><kbd>Shift</kbd><kbd>M</kbd></div></div>
                <div className="shortcut-item"><span>Scan Barcode</span><div className="kbd-combo"><kbd>Shift</kbd><kbd>B</kbd></div></div>
                <div className="shortcut-item"><span>Save Invoice</span><div className="kbd-combo"><kbd>Alt</kbd><kbd>Enter</kbd></div></div>
                <div className="shortcut-item"><span>Save & New</span><div className="kbd-combo"><kbd>Shift</kbd><kbd>Enter</kbd></div></div>
                <div className="shortcut-item"><span>Cancel / Exit</span><div className="kbd-combo"><kbd>Escape</kbd></div></div>
                <div className="shortcut-item"><span>Toggle Shortcuts Panel</span><div className="kbd-combo"><kbd>Alt</kbd></div></div>
              </div>

              {/* Group 2: Create / Navigation */}
              <div className="shortcut-group">
                <h4>Create & Navigation</h4>
                <div className="shortcut-item"><span>Sales Invoice</span><div className="kbd-combo"><kbd>F2</kbd> <span>/</span> <kbd>Alt</kbd><kbd>S</kbd></div></div>
                <div className="shortcut-item"><span>POS Billing</span><div className="kbd-combo"><kbd>Alt</kbd><kbd>B</kbd></div></div>
                <div className="shortcut-item"><span>Purchase Invoice</span><div className="kbd-combo"><kbd>Alt</kbd><kbd>P</kbd></div></div>
                <div className="shortcut-item"><span>Parties Page</span><div className="kbd-combo"><kbd>Alt</kbd><kbd>Y</kbd></div></div>
                <div className="shortcut-item"><span>Items & Inventory</span><div className="kbd-combo"><kbd>Alt</kbd><kbd>M</kbd></div></div>
                <div className="shortcut-item"><span>Payment In</span><div className="kbd-combo"><kbd>Alt</kbd><kbd>I</kbd></div></div>
                <div className="shortcut-item"><span>Payment Out</span><div className="kbd-combo"><kbd>Alt</kbd><kbd>O</kbd></div></div>
                <div className="shortcut-item"><span>Sales Return</span><div className="kbd-combo"><kbd>Alt</kbd><kbd>C</kbd></div></div>
                <div className="shortcut-item"><span>Purchase Return</span><div className="kbd-combo"><kbd>Alt</kbd><kbd>R</kbd></div></div>
                <div className="shortcut-item"><span>Quotation / Estimate</span><div className="kbd-combo"><kbd>Alt</kbd><kbd>Q</kbd></div></div>
                <div className="shortcut-item"><span>Expense</span><div className="kbd-combo"><kbd>Alt</kbd><kbd>E</kbd></div></div>
              </div>

              {/* Group 3: Customer Support */}
              <div className="shortcut-group">
                <h4>Customer Support</h4>
                <div className="shortcut-item"><span>WhatsApp Chat Support</span><div className="kbd-combo"><kbd>Alt</kbd><kbd>H</kbd></div></div>
              </div>
            </div>
          </div>
        </>
      )}
      {/* Add Items to Bill Modal */}
      {showAddItemsModal && (
        <AddItemModal
          defaultTaxRate={0}
          products={products}
          bondcraftMode={bondcraftMode}
          onProductsChanged={setProducts}
          currentLines={lines.map(l => ({
            id: String(l.product.id),
            variantId: l.product.id,
            name: l.product.name,
            qty: l.qty,
            discount: l.discount,
            tax: l.taxRate,
            price: l.product.sellingPrice,
            mrp: l.product.mrp || l.product.sellingPrice,
            hsn: l.product.hsnCode || "6205"
          }))}
          onClose={() => setShowAddItemsModal(false)}
          onApplyItems={(updatedLines) => {
            const newLines: InvoiceLineDraft[] = [];
            updatedLines.forEach(ul => {
              const prod = products.find(p => String(p.id) === String(ul.variantId));
              if (prod) {
                newLines.push({
                  product: { ...prod, name: bondcraftMode ? ul.name : prod.name, mrp: ul.mrp, sellingPrice: ul.price },
                  qty: ul.qty,
                  discount: ul.discount || 0,
                  taxRate: ul.tax ?? 0
                });
              }
            });
            setLines(newLines);
          }}
          notify={notify}
        />
      )}
    </div>
  );
}

function InvoiceSettingsEditor({setting,setSetting,onSave}:{setting:InvoiceSetting;setSetting:(x:InvoiceSetting)=>void;onSave:()=>void}){
  const set=(key:keyof InvoiceSetting,value:string|number)=>setSetting({...setting,[key]:value});
  const handleSignatureUpload = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      if (typeof e.target?.result === "string") {
        setSetting({ ...setting, signatureUrl: e.target.result });
      }
    };
    reader.readAsDataURL(file);
  };
  return <div className="invoice-settings card">
    <label>Prefix<input value={setting.invoicePrefix} onChange={e=>set("invoicePrefix",e.target.value)}/></label>
    <label>Payment terms days<input type="number" value={setting.paymentTermsDays} onChange={e=>set("paymentTermsDays",Number(e.target.value))}/></label>
    <label>Bank name<input value={setting.bankName||""} onChange={e=>set("bankName",e.target.value)}/></label>
    <label>Account name<input value={setting.accountName||""} onChange={e=>set("accountName",e.target.value)}/></label>
    <label>Account number<input value={setting.accountNumber||""} onChange={e=>set("accountNumber",e.target.value)}/></label>
    <label>IFSC<input value={setting.ifsc||""} onChange={e=>set("ifsc",e.target.value)}/></label>
    <label>UPI ID<input value={setting.upiId||""} onChange={e=>set("upiId",e.target.value)}/></label>
    <label>QR text<input value={setting.qrText||""} onChange={e=>set("qrText",e.target.value)}/></label>
    <label className="full">Signature Footer Label<input value={setting.signatureText||""} onChange={e=>set("signatureText",e.target.value)} placeholder="Authorized signatory for Happy Bonding Men's Wear"/></label>
    <div className="signature-editor-box">
      <strong>Stored Digital Signature (Applied automatically to all invoices)</strong>
      <div className="signature-preview">
        <img src={setting.signatureUrl || defaultSignatureUrl} alt="Stored Digital Signature Preview" />
      </div>
      <label>Upload New Signature Image (PNG / JPEG / SVG):
        <input type="file" accept="image/*" onChange={e => handleSignatureUpload(e.target.files?.[0])} />
      </label>
      <button type="button" className="secondary" onClick={() => setSetting({ ...setting, signatureUrl: defaultSignatureUrl })}>Reset to Default Signature</button>
    </div>
    <label className="full">Terms<textarea value={setting.terms} onChange={e=>set("terms",e.target.value)}/></label>
    <button className="primary" onClick={onSave}>Save settings once</button>
  </div>;
}

function Purchases({notify}:{notify:(s:string)=>void}) { return <><PageHeading title="Purchase invoices" subtitle="Supplier purchases, returns and payment tracking." action="Create purchase" onAction={()=>notify("Purchase backend implementation pending")}/><div className="metrics-grid three"><Metric label="Total purchases" value={money(0)} icon={ShoppingBag}/><Metric label="Paid" value={money(0)} icon={CircleIndianRupee} tone="green"/><Metric label="Payable" value={money(0)} icon={CreditCard} tone="red"/></div><article className="card table-card"><EmptyState icon={ShoppingBag} title="No purchase invoices yet" text="Purchase module will show only saved database records here."/></article></> }



export function Modal({title,onClose,children,wide=false}:{title:string;onClose:()=>void;children:React.ReactNode;wide?:boolean}){return <div className="modal-backdrop"><div className={`modal ${wide?"wide":""}`}><div className="modal-head"><h2>{title}</h2><button data-native-back aria-label="Close dialog" className="icon-button" onClick={onClose}><X/></button></div>{children}</div></div>}



interface AddItemModalProps {
  defaultTaxRate?: number;
  products: Product[];
  priceMode?: "sales" | "purchase";
  onProductsChanged?: (rows: Product[]) => void;
  bondcraftMode?: boolean;
  currentLines: Array<{ id: string; variantId?: string | number; name: string; qty: number; price: number; mrp: number; hsn: string; discount?: number; tax?: number }>;
  onClose: () => void;
  onApplyItems: (updatedLines: Array<{ id: string; variantId: string | number; name: string; hsn: string; mrp: number; qty: number; price: number; discount: number; tax: number; amount: number }>) => void;
  notify: (msg: string) => void;
}

export function AddItemModal({ products: initialProducts, priceMode = "sales", defaultTaxRate, onProductsChanged, currentLines, onClose, onApplyItems, notify, bondcraftMode = false }: AddItemModalProps) {
  const itemPrice = (product: Product) => priceMode === "purchase" ? product.purchasePrice : product.sellingPrice;
  const [products, setProducts] = useState(initialProducts);
  const [creatingItem, setCreatingItem] = useState(false);
  const [savingItem, setSavingItem] = useState(false);
  const [itemError, setItemError] = useState("");
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productLoadError, setProductLoadError] = useState("");
  useEffect(() => setProducts(initialProducts), [initialProducts]);
  // Bring accepted factory QC stock into this branch's regular item/variant ledger
  // before loading the invoice picker, then use the same balances as inventory.
  useEffect(() => {
    let active = true;
    if (!bondcraftMode) {
      setProducts(initialProducts);
      setLoadingProducts(false);
      return () => { active = false; };
    }
    setLoadingProducts(true);
    setProductLoadError("");
    const syncFinishedStock = priceMode === "sales" ? api.syncFinishedGoodsStock() : Promise.resolve({ ok: true, changedVariants: 0, stockVariants: 0 });
    void syncFinishedStock.catch(error => {
      if (active) setProductLoadError(error instanceof Error ? `Finished stock sync: ${error.message}` : "Finished stock could not be synced.");
    }).then(() => api.products()).then(rows => {
      if (!active) return;
      setProducts(rows);
      onProductsChanged?.(rows);
    }).catch(error => {
      if (active) setProductLoadError(error instanceof Error ? error.message : "Inventory items could not be loaded.");
    }).finally(() => { if (active) setLoadingProducts(false); });
    return () => { active = false; };
  }, [bondcraftMode, onProductsChanged, priceMode]);
  const saveItem = async (input: ItemFormState, reset: boolean): Promise<"reset" | void> => {
    if (!input.name.trim()) { setItemError("Item name is required"); return; }
    setSavingItem(true); setItemError("");
    try {
      const rows = await api.createProduct({
        name: input.name.trim(),
        sku: input.code.trim() || input.name.trim().replace(/\s+/g, "-").toUpperCase(),
        category: input.category || "General", size: input.size || input.unit,
        openingStock: Number(input.openingStock || 0), purchasePrice: Number(input.purchasePrice || 0),
        sellingPrice: Number(input.salesPrice || 0), mrp: Number(input.mrp || input.salesPrice || 0),
        hsnCode: input.hsn || "6205", taxRate: Number(input.taxRate || 0),
      });
      setProducts(rows); onProductsChanged?.(rows);
      setSearchQuery(""); setSelectedCategory("All"); setShowOnlySelected(false);
      notify("Item created successfully. Select it to add to the bill.");
      if (reset) return "reset";
      setCreatingItem(false);
    } catch (error) { setItemError(error instanceof Error ? error.message : "Item save failed"); }
    finally { setSavingItem(false); }
  };
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [showOnlySelected, setShowOnlySelected] = useState(false);

  const [qtyMap, setQtyMap] = useState<{ [id: string]: number }>(() => {
    const map: { [id: string]: number } = {};
    currentLines.forEach(line => {
      const prod = products.find(p => String(p.id) === String(line.variantId ?? line.id));
      if (prod) map[String(prod.id)] = (map[String(prod.id)] || 0) + line.qty;
    });
    return map;
  });

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach(p => { if (p.category) set.add(p.category); });
    return ["All", ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      if (selectedCategory !== "All" && p.category !== selectedCategory) return false;
      if (showOnlySelected && !(qtyMap[String(p.id)] > 0)) return false;
      if (searchQuery.trim()) {
        return matchesItemSearch(searchQuery, bondcraftMode ? [p.name, p.color, p.size, p.sku, p.hsnCode, p.category] : [p.name, p.sku, p.hsnCode, p.category]);
      }
      return true;
    });
  }, [products, selectedCategory, showOnlySelected, searchQuery, qtyMap]);

  const setQty = (productId: string | number, qty: number) => {
    const key = String(productId);
    setQtyMap(prev => {
      const next = { ...prev };
      if (qty <= 0) delete next[key];
      else next[key] = qty;
      return next;
    });
  };

  const selectedCount = Object.keys(qtyMap).length;
  const totalSelectedQty = Object.values(qtyMap).reduce((sum, q) => sum + q, 0);
  const totalSelectedAmount = Object.entries(qtyMap).reduce((sum, [id, qty]) => {
    const prod = products.find(p => String(p.id) === id);
    const current = currentLines.find(line => String(line.variantId ?? line.id) === id);
    return sum + (prod ? (current?.price ?? itemPrice(prod)) * qty : 0);
  }, 0);

  const handleAddItemsToBill = () => {
    const newLines: Array<{ id: string; variantId: string | number; name: string; hsn: string; mrp: number; qty: number; price: number; discount: number; tax: number; amount: number }> = [];
    Object.entries(qtyMap).forEach(([id, qty]) => {
      if (qty <= 0) return;
      const prod = products.find(p => String(p.id) === id);
      if (prod) {
        const current = currentLines.find(line => String(line.variantId ?? line.id) === id);
        const price = current?.price ?? itemPrice(prod);
        const productLabel = `${prod.name}${prod.color ? ` · ${prod.color}` : ""}${prod.size && prod.size !== "-" ? ` · ${prod.size}` : ""}`;
        newLines.push({
          id: "L-" + id,
          variantId: prod.id,
          name: bondcraftMode ? productLabel : prod.name,
          hsn: current?.hsn ?? prod.hsnCode ?? "6205",
          mrp: current?.mrp ?? prod.mrp,
          qty,
          price,
          discount: current?.discount ?? 0,
          tax: current?.tax ?? defaultTaxRate ?? prod.taxRate ?? 0,
          amount: Math.max(0, price * qty - (current?.discount ?? 0)),
        });
      }
    });
    onApplyItems(newLines);
    notify(`Added ${selectedCount} item(s) to bill`);
    onClose();
  };

  if (creatingItem) return <div style={{ position: "relative", zIndex: 100000 }}>
    {itemError && <div role="alert" style={{ position: "fixed", top: 10, left: "25%", right: "25%", zIndex: 100001, background: "#fff0f0", color: "#bd3636", padding: 12 }}>{itemError}</div>}
    <ItemModal saving={savingItem} onClose={() => { if (!savingItem) { setCreatingItem(false); setItemError(""); } }} onSave={saveItem}/>
  </div>;

  return (
    <div className="modal-backdrop bank-select-backdrop" onClick={onClose} style={{ zIndex: 99999 }}>
      <div className="modal-card add-items-bill-modal" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="add-items-modal-head">
          <h2>Add Items to Bill</h2>
          <button type="button" data-native-back aria-label="Close dialog" className="icon-close-btn" onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}>
            <X size={20} />
          </button>
        </div>

        {/* Search & Category Filter Strip */}
        <div className="add-items-filter-strip">
          <div className="add-items-search-box">
            <Search size={18} color="#6366f1" />
            <input
              autoFocus
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by Item/ Serial no./ HSN code/ SKU/ Custom Field / Category"
            />
          </div>
          <select className="add-items-category-select" value={selectedCategory} onChange={e => setSelectedCategory(e.target.value)}>
            <option value="All">Select Category ▾</option>
            {categories.filter(c => c !== "All").map(cat => <option key={cat} value={cat}>{cat}</option>)}
          </select>
          <button type="button" className="add-items-create-btn" onClick={() => { setItemError(""); setCreatingItem(true); }}>
            <Plus size={16} /> Create New Item
          </button>
        </div>

        {/* Table View */}
        <div className="add-items-table-wrap">
          <table className="add-items-table">
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>Item Name</th>
                <th style={{ textAlign: "left" }}>Item Code</th>
                <th style={{ textAlign: "left" }}>Stock</th>
                <th style={{ textAlign: "right" }}>MRP</th>
                <th style={{ textAlign: "right" }}>{priceMode === "purchase" ? "Purchase Price" : "Sales Price"}</th>
                <th style={{ textAlign: "center", width: 160 }}>Quantity</th>
              </tr>
            </thead>
            <tbody>
              {loadingProducts && <tr><td colSpan={6} className="add-items-empty-state">Loading branch inventory and syncing QC accepted stock…</td></tr>}
              {!loadingProducts && productLoadError && !filteredProducts.length && <tr><td colSpan={6} className="add-items-empty-state">{productLoadError}</td></tr>}
              {filteredProducts.map(prod => {
                const qty = qtyMap[String(prod.id)] || 0;
                const isOutOfStock = priceMode !== "purchase" && prod.stock <= 0;
                return (
                  <tr key={prod.id}>
                    <td>
                      <strong style={{ display: "block", color: "#0f172a" }}>{prod.name}</strong>
                      {bondcraftMode && (prod.color || (prod.size && prod.size !== "-")) && <small style={{ display: "block", color: "#64748b" }}>{[prod.color, prod.size !== "-" ? prod.size : ""].filter(Boolean).join(" · ")}</small>}
                      {isOutOfStock && <span className="insufficient-stock-badge">Insufficient stock</span>}
                    </td>
                    <td style={{ color: "#64748b" }}>{prod.sku}</td>
                    <td><span className="add-items-unit-tag">{prod.stock} {prod.unit || "PCS"}</span></td>
                    <td style={{ textAlign: "right", color: "#64748b" }}>₹ {prod.mrp || prod.sellingPrice}</td>
                    <td style={{ textAlign: "right", fontWeight: 700, color: "#0f172a" }}>₹ {itemPrice(prod)}</td>
                    <td style={{ textAlign: "center" }}>
                      {qty === 0 ? (
                        <button type="button" className="add-items-qty-add-btn" onClick={() => setQty(prod.id, 1)}>
                          + Add
                        </button>
                      ) : (
                        <div className="add-items-stepper">
                          <button type="button" className="add-items-stepper-btn" onClick={() => setQty(prod.id, qty - 1)}>-</button>
                          <NumberInput
                            aria-label={`Selected quantity for ${prod.name}`}
                            className="add-items-stepper-input"
                            value={qty}
                            onValueChange={quantity => setQty(prod.id, quantity)}
                          />
                          <button type="button" className="add-items-stepper-btn" onClick={() => setQty(prod.id, qty + 1)}>+</button>
                          <span className="add-items-unit-tag">{prod.unit || "PCS"}</span>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!filteredProducts.length && (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: 32, color: "#64748b" }}>
                    No items found matching "{searchQuery}".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Selected Items Summary Strip */}
        <div className="add-items-summary-strip">
          <button type="button" className="add-items-selected-link" onClick={() => setShowOnlySelected(!showOnlySelected)}>
            {showOnlySelected ? "Show All Items" : `Show ${selectedCount} Item(s) Selected`}
          </button>
          <div style={{ color: "#334155" }}>
            <span style={{ fontSize: 13, color: "#64748b", marginRight: 14 }}>Total: <strong style={{ color: "#0f172a" }}>₹ {totalSelectedAmount.toLocaleString("en-IN")}</strong></span>
            <span style={{ fontSize: 13, color: "#64748b" }}>Selected Qty: <strong style={{ color: "#0f172a" }}>{totalSelectedQty}</strong></span>
          </div>
        </div>

        {/* Bottom Bar with Shortcuts & Actions */}
        <div className="add-items-footer-bar">
          <div className="add-items-shortcuts">
            <span>Keyboard Shortcuts :</span>
            <span>Change Quantity <kbd>Enter</kbd></span>
            <span>Move between items <kbd>↑</kbd> <kbd>↓</kbd></span>
          </div>
          <div className="add-items-footer-actions">
            <button type="button" className="secondary" onClick={onClose}>Cancel [ESC]</button>
            <button type="button" className="add-items-btn-primary" onClick={handleAddItemsToBill}>Add to Bill [F7]</button>
          </div>
        </div>
      </div>
    </div>
  );
}





function IssueCreditNoteModal({ invoice, onClose, onSave, notify }: { invoice: Invoice; onClose: () => void; onSave: (data: any) => Promise<void>; notify: (m: string) => void }) {
  const [lines, setLines] = useState(invoice.lines?.map((l: any) => ({ ...l, returnQty: 0 })) || []);
  const [notes, setNotes] = useState("Sales Return for Invoice " + invoice.number);
  const [saving, setSaving] = useState(false);

  const totalReturnAmount = lines.reduce((acc, l) => {
    const amount = Number(l.unitPrice || (l as any).product?.sellingPrice || 0) * Number(l.returnQty);
    const tax = amount * (Number(l.taxRate || (l as any).product?.taxRate || 0) / 100);
    return acc + amount + tax;
  }, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const returnLines = lines.filter(l => l.returnQty > 0);
    if (returnLines.length === 0) return notify("Please select at least one item to return.");
    if (!invoice.partyId) return notify("Invoice does not have a linked party.");
    
    setSaving(true);
    try {
      const payload = {
        partyId: String(invoice.partyId),
        salesInvoiceId: String(invoice.id),
        date: new Date(),
        amount: totalReturnAmount,
        notes,
        lines: returnLines.map(l => {
           const unitPrice = Number(l.unitPrice || (l as any).product?.sellingPrice || 0);
           const amount = unitPrice * Number(l.returnQty);
           const taxRate = Number(l.taxRate || (l as any).product?.taxRate || 0);
           const tax = amount * (taxRate / 100);
           return {
             variantId: String((l as any).variantId || (l as any).product?.id || ""),
             itemName: String(l.itemName || (l as any).product?.name || "Item"),
             quantity: Number(l.returnQty),
             unitPrice,
             taxRate,
             total: amount + tax
           };
        })
      };
      await onSave(payload);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Failed to issue credit note");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Issue Credit Note - ${invoice.number}`} onClose={onClose}>
      <form onSubmit={handleSubmit} style={{ padding: 20 }}>
        <p style={{ marginBottom: 16 }}>Select quantities to return from this invoice. Stock will be restored and party outstanding will be reduced.</p>
        <div className="table-scroll" style={{ marginBottom: 20 }}>
          <table className="report-table">
            <thead>
              <tr>
                <th>Item</th>
                <th className="right">Invoiced Qty</th>
                <th className="right">Return Qty</th>
                <th className="right">Unit Price (₹)</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l: any, i) => (
                <tr key={i}>
                  <td><strong>{l.itemName || l.product?.name || "Item"}</strong></td>
                  <td className="right">{l.quantity || l.qty}</td>
                  <td className="right">
                    <input
                      type="number"
                      min={0}
                      max={Number(l.quantity || l.qty)}
                      value={l.returnQty}
                      onChange={e => {
                        const newLines = [...lines];
                        newLines[i].returnQty = Number(e.target.value);
                        setLines(newLines);
                      }}
                      style={{ width: 80, padding: 4, textAlign: "right" }}
                    />
                  </td>
                  <td className="right">{Number(l.unitPrice || l.product?.sellingPrice || 0).toLocaleString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 20 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span>Notes / Reason</span>
            <input type="text" value={notes} onChange={e => setNotes(e.target.value)} style={{ padding: 8, borderRadius: 4, border: "1px solid #cbd5e1" }} />
          </label>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #e2e8f0", paddingTop: 16 }}>
          <span style={{ fontSize: 18, fontWeight: 600 }}>Total Credit: ₹ {totalReturnAmount.toLocaleString("en-IN")}</span>
          <div style={{ display: "flex", gap: 12 }}>
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving || totalReturnAmount <= 0}>
              {saving ? "Processing..." : "Issue Credit Note"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
