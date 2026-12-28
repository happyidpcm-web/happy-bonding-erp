import { useEffect, useRef, useState } from "react";
import { ArrowLeft, FileDown, IndianRupee, Landmark, MoreVertical, Pencil, PieChart, ReceiptText, Scissors, Shirt, Trash2, WalletCards, X } from "lucide-react";
import { useDismissibleDropdown } from "../../hooks/useDismissibleDropdown";
import { DateRangeFilter } from "../../components/DateRangeFilter";
import { api } from "../../api";
import { money } from "../../data";
import { isInvoiceInDateRange, type CustomDateRange } from "../../utils/invoiceDateRange";
import { downloadInvoicePdf } from "../../utils/pdf";
import { groupShirtExpenseCategories, normalizedStatus, orderAmounts, statusLabel, type GroupShirtOrder, type GroupShirtAmountSummary, type GroupShirtPayment, type GroupShirtAccountEntry, type GroupShirtCashEntry } from "./types";
import "./group-shirts.css";

const emptySummary: GroupShirtAmountSummary = {
  amountInward: 0, otherExpenses: 0, cashEntries: [],
  manualInward: 0, customerCollections: 0, customerCash: 0, customerUpi: 0, manualExpenses: 0, paidProductionExpenses: 0,
  openingAmount: 0, availableAmount: 0, fabricPurchase: 0, vestiPurchase: 0,
  stitching: 0, otherProduction: 0, productionCost: 0, shirtProfit: 0, transactions: [],
};

type AmountLedgerRow = { id: string; date: string; type: string; source: string; description: string; amount: number; negative?: boolean; method?: string; category?: string };

function CashEntryActions({ entry, busy, onEdit, onDelete }: { entry: GroupShirtCashEntry; busy: boolean; onEdit: (entry: GroupShirtCashEntry) => void; onDelete: (entry: GroupShirtCashEntry) => void }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const ref = useDismissibleDropdown(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true); window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open]);
  return <div className="gs-actions" ref={ref}>
    <button type="button" disabled={busy} aria-label={`Actions for ${entry.description}`} aria-expanded={open} onClick={event => {
      const rect = event.currentTarget.getBoundingClientRect(); const height = 104;
      const top = rect.bottom + height + 8 <= window.innerHeight ? rect.bottom + 4 : rect.top - height - 4;
      setPosition({ top: Math.max(8, top), left: Math.max(8, Math.min(rect.right - 160, window.innerWidth - 168)) });
      setOpen(current => !current);
    }}><MoreVertical size={20} /></button>
    {open && <div className="gs-action-menu" role="menu" style={{ position: "fixed", top: position.top, left: position.left, right: "auto", width: 160, boxSizing: "border-box", zIndex: 1000 }}><button type="button" role="menuitem" onClick={() => { setOpen(false); onEdit(entry); }}><Pencil size={16} /> Edit</button><button type="button" role="menuitem" style={{ color: "#c31332" }} onClick={() => { setOpen(false); onDelete(entry); }}><Trash2 size={16} /> Delete</button></div>}
  </div>;
}

export function GroupShirtAmountTransactions({ onBack, onViewOrder, onEditPayment, activeSection, onSectionChange }: { onBack: () => void; onViewOrder: (id: string) => void; onEditPayment: (id: string) => void; activeSection: "cash" | "production" | "delivered" | null; onSectionChange: (section: "cash" | "production" | "delivered" | null) => void }) {
  const [orders, setOrders] = useState<GroupShirtOrder[]>([]);
  const [summary, setSummary] = useState<GroupShirtAmountSummary>(emptySummary);
  const [openingAmount, setOpeningAmount] = useState("0");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [entryType, setEntryType] = useState<"INWARD" | "EXPENSE">("EXPENSE");
  const [entryAmount, setEntryAmount] = useState("");
  const [entryDate, setEntryDate] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<(typeof groupShirtExpenseCategories)[number]>("Other");
  const [showExpenseChart, setShowExpenseChart] = useState(false);
  const [savingEntry, setSavingEntry] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [cashDateFilter, setCashDateFilter] = useState("All");
  const [cashDateRange, setCashDateRange] = useState<CustomDateRange>({ from: "", to: "" });
  const [selectedAmountCard, setSelectedAmountCard] = useState("Available amount");
  const [selectedExpenseCategory, setSelectedExpenseCategory] = useState<string | null>(null);
  const [downloadingExpenseReport, setDownloadingExpenseReport] = useState(false);
  const expenseReportRef = useRef<HTMLDivElement>(null);
  const [payments, setPayments] = useState<GroupShirtPayment[]>([]);
  const [accountEntries, setAccountEntries] = useState<GroupShirtAccountEntry[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<"PROFIT" | "PURCHASED">("PROFIT");
  const [productionView, setProductionView] = useState<"PROFIT" | "COST">("PROFIT");
  const [productionDateFilter, setProductionDateFilter] = useState("All");
  const [productionDateRange, setProductionDateRange] = useState<CustomDateRange>({ from: "", to: "" });
  const [collectionSearch, setCollectionSearch] = useState("");
  const [collectionFrom, setCollectionFrom] = useState("");
  const [collectionTo, setCollectionTo] = useState("");
  const [collectionMethod, setCollectionMethod] = useState("ALL");

  async function saveEntry(event: React.FormEvent) {
    event.preventDefault();
    if (savingEntry) return;
    const amount = Number(entryAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000 || !description.trim() || !entryDate) {
      setError("Enter a valid positive amount, date and description."); return;
    }
    setSavingEntry(true); setError(""); setMessage("");
    try {
      const input = { type: entryType, category: entryType === "EXPENSE" ? category : undefined, amount, date: entryDate, description: description.trim() };
      setSummary(editingEntryId ? await api.updateGroupShirtCashEntry(editingEntryId, input) : await api.addGroupShirtCashEntry(input));
      const wasEditing = editingEntryId !== null;
      setEditingEntryId(null);
      setEntryAmount(""); setDescription("");
      setMessage(wasEditing ? "Transaction updated and totals recalculated." : entryType === "INWARD" ? "Amount inward saved and added to available amount." : "Other expense saved and deducted from available amount.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save entry."); }
    finally { setSavingEntry(false); }
  }

  function editCashEntry(entry: GroupShirtCashEntry) {
    setEditingEntryId(entry.id); setEntryType(entry.type); setCategory(entry.category || "Other"); setEntryAmount(String(entry.amount)); setEntryDate(entry.date.slice(0, 10)); setDescription(entry.description); setError(""); setMessage("");
    document.querySelector(".gs-cash-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function deleteCashEntry(entry: GroupShirtCashEntry) {
    if (!window.confirm(`Delete this ${entry.type === "INWARD" ? "inward" : "expense"} transaction (${money(entry.amount)} — ${entry.description}) permanently? Available amount will be recalculated.`)) return;
    setSavingEntry(true); setError(""); setMessage("");
    try {
      setSummary(await api.deleteGroupShirtCashEntry(entry.id));
      if (editingEntryId === entry.id) { setEditingEntryId(null); setEntryAmount(""); setDescription(""); }
      setMessage("Transaction deleted and totals recalculated.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to delete transaction."); }
    finally { setSavingEntry(false); }
  }

  async function load() {
    setLoading(true); setError("");
    try {
      const [next, nextOrders, nextPayments, nextAccountEntries] = await Promise.all([api.groupShirtAmountTransactions(), api.groupShirtOrders(), api.groupShirtPayments(), api.groupShirtAccountEntries()]);
      setOrders(nextOrders);
      setPayments(nextPayments);
      setAccountEntries(nextAccountEntries);
      setSummary(next); setOpeningAmount(String(next.openingAmount));
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load group shirt transactions."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function saveOpeningAmount() {
    const amount = Number(openingAmount);
    if (!Number.isFinite(amount) || amount < 0) { setError("Enter a valid opening amount."); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      const next = await api.setGroupShirtOpeningAmount(amount);
      setSummary(next); setOpeningAmount(String(next.openingAmount)); setMessage("Opening amount saved.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save opening amount."); }
    finally { setSaving(false); }
  }

  const cards = [
    ["Available amount", summary.availableAmount, WalletCards, "available"],
    ["Amount inward", summary.amountInward, IndianRupee, "profit"],
    ["Other expenses", summary.otherExpenses, ReceiptText, "expense"],
    ["Fabric purchase", summary.fabricPurchase, Shirt, "expense"],
    ["Vesti purchase", summary.vestiPurchase, ReceiptText, "expense"],
    ["Stitching", summary.stitching, Scissors, "expense"],
    ["Shirt profit", summary.shirtProfit, IndianRupee, summary.shirtProfit < 0 ? "loss" : "profit"],
  ] as const;
  const matchesCashDate = (date: string) => {
    if (!date) return cashDateFilter === "All";
    const dateOnly = date.includes("T") ? new Date(date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : date.slice(0, 10);
    return isInvoiceInDateRange({ date: dateOnly }, cashDateFilter, cashDateRange);
  };
  const expenseTotals = groupShirtExpenseCategories.map(name => ({ name, amount: summary.cashEntries.filter(entry => entry.type === "EXPENSE" && (entry.category || "Other") === name && matchesCashDate(entry.date)).reduce((total, entry) => total + entry.amount, 0) })).filter(item => item.amount > 0);
  const expenseTotal = expenseTotals.reduce((total, item) => total + item.amount, 0);
  const chartExpenseEntries = summary.cashEntries.filter(entry => entry.type === "EXPENSE" && matchesCashDate(entry.date) && (!selectedExpenseCategory || (entry.category || "Other") === selectedExpenseCategory));
  const chartReportCategoryTotals = groupShirtExpenseCategories.map(name => ({ name, amount: chartExpenseEntries.filter(entry => (entry.category || "Other") === name).reduce((total, entry) => total + entry.amount, 0) })).filter(item => item.amount > 0);
  const chartReportTotal = chartExpenseEntries.reduce((total, entry) => total + entry.amount, 0);
  const chartPeriodLabel = cashDateFilter === "Custom Range" ? `${cashDateRange.from || "Start"} to ${cashDateRange.to || "Today"}` : cashDateFilter === "All" ? "All dates" : cashDateFilter;
  const chartColors = ["#c31332", "#e87528", "#d5a12b", "#318260", "#3986a6", "#7651a6", "#df5b80", "#52677d", "#9b6a45", "#5caa9b", "#ac8f3a", "#5963b2", "#8b596a", "#a4a09a"];
  async function downloadExpenseReport() {
    const reportElement = expenseReportRef.current;
    if (!reportElement || !chartExpenseEntries.length || downloadingExpenseReport) return;
    setDownloadingExpenseReport(true); setError(""); setMessage("");
    const safePeriod = chartPeriodLabel.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
    const safeCategory = (selectedExpenseCategory || "All-categories").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
    try {
      await downloadInvoicePdf(reportElement, `HB-Account-Expense-Report-${safePeriod}-${safeCategory}.pdf`);
      setMessage("Expense report PDF downloaded.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to download the expense report PDF."); }
    finally { setDownloadingExpenseReport(false); }
  }
  const selectExpenseSlice = (event: React.MouseEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    const angle = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
    const amountAtAngle = angle / 360 * expenseTotal;
    let accumulated = 0;
    const selected = expenseTotals.find(item => {
      accumulated += item.amount;
      return amountAtAngle < accumulated;
    });
    if (selected) setSelectedExpenseCategory(current => current === selected.name ? null : selected.name);
  };
  const paymentTotals = payments.filter(payment => !payment.voidedAt).reduce((totals, payment) => { if (payment.method === "CASH" || payment.method === "UPI" || payment.method === "UNKNOWN") totals[payment.method] += payment.amount; return totals; }, { CASH: 0, UPI: 0, UNKNOWN: 0 });
  const matchesProductionDate = (date: string) => {
    const dateOnly = date.includes("T") ? new Date(date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : date.slice(0, 10);
    return isInvoiceInDateRange({ date: dateOnly }, productionDateFilter, productionDateRange);
  };
  const periodCashEntries = summary.cashEntries.filter(entry => matchesCashDate(entry.date));
  const periodInwardTotal = periodCashEntries.filter(entry => entry.type === "INWARD").reduce((total, entry) => total + entry.amount, 0);
  const periodExpenseTotal = periodCashEntries.filter(entry => entry.type === "EXPENSE").reduce((total, entry) => total + entry.amount, 0);
  const filteredCashRows: AmountLedgerRow[] = periodCashEntries
    .filter(entry => selectedAmountCard === "Available amount"
      || selectedAmountCard === "Amount inward" && entry.type === "INWARD"
      || selectedAmountCard === "Other expenses" && entry.type === "EXPENSE")
    .map(entry => ({ id: entry.id, date: entry.date, type: entry.type === "INWARD" ? "Amount inward" : "Other expense", source: entry.source === "ORDER" ? entry.orderNumber || "Group Shirt order" : "Manual entry", description: entry.description, amount: entry.amount, negative: entry.type === "EXPENSE", method: entry.method, category: entry.type === "EXPENSE" ? entry.category || "Other" : undefined }));
  const productionAmountRows: AmountLedgerRow[] = summary.transactions.flatMap(row => {
    const amount = selectedAmountCard === "Fabric purchase" ? row.fabricPurchase
      : selectedAmountCard === "Vesti purchase" ? row.vestiPurchase
      : selectedAmountCard === "Stitching" ? row.stitching
      : selectedAmountCard === "Shirt profit" ? Math.abs(row.shirtProfit)
      : 0;
    if (amount <= 0 || !matchesCashDate(row.createdAt)) return [];
    return [{ id: `${selectedAmountCard}-${row.id}`, date: row.createdAt, type: selectedAmountCard, source: row.orderNumber, description: `${row.groupName} - ${row.customerName}${selectedAmountCard === "Shirt profit" ? ` (${row.profitStatus === "FINAL" ? "Final" : "Estimated"})` : ""}`, amount, negative: selectedAmountCard === "Shirt profit" && row.shirtProfit < 0 }];
  });
  const selectedLedgerRows: AmountLedgerRow[] = selectedAmountCard === "Available amount"
    ? [...(cashDateFilter === "All" && summary.openingAmount > 0 ? [{ id: "opening-amount", date: "", type: "Opening amount", source: "Opening balance", description: "Starting amount for this branch", amount: summary.openingAmount }] : []), ...filteredCashRows]
    : selectedAmountCard === "Amount inward" || selectedAmountCard === "Other expenses" ? filteredCashRows : productionAmountRows;
  const deliveredAccountEntries = accountEntries.filter(entry => matchesProductionDate(entry.date));
  const accountTotals = deliveredAccountEntries.reduce((totals, entry) => ({ ...totals, [entry.type]: totals[entry.type] + (entry.direction === "DEBIT" ? -entry.amount : entry.amount) }), { PROFIT: 0, PURCHASED: 0 });
  const selectedAccountEntries = deliveredAccountEntries.filter(entry => entry.type === selectedAccount);
  const deliveredProductionRows = summary.transactions.filter(row => normalizedStatus(row.status) === "DELIVERED" && matchesProductionDate(row.createdAt));
  const deliveredProfitTotal = deliveredProductionRows.reduce((total, row) => total + row.shirtProfit, 0);
  const deliveredCostTotal = deliveredProductionRows.reduce((total, row) => total + row.productionCost, 0);
  const matchingPayments = payments.filter(payment => {
    if (payment.voidedAt) return false;
    const order = payment.order || orders.find(item => item.id === payment.orderId);
    const searchText = `${order?.orderNumber || ""} ${order?.groupName || ""} ${order?.customerName || ""} ${order?.phone || ""}`.toLowerCase();
    const date = payment.date.slice(0, 10);
    return (!collectionSearch || searchText.includes(collectionSearch.toLowerCase()))
      && (!collectionFrom || date >= collectionFrom) && (!collectionTo || date <= collectionTo);
  });
  const visiblePayments = matchingPayments.filter(payment => collectionMethod === "ALL" || payment.method === collectionMethod);
  const visiblePaymentTotals = matchingPayments.reduce((totals, payment) => {
    if (payment.method === "CASH" || payment.method === "UPI" || payment.method === "UNKNOWN") totals[payment.method] += payment.amount;
    return totals;
  }, { CASH: 0, UPI: 0, UNKNOWN: 0 });

  return <section className="group-shirts gs-amount-page">
    <button type="button" className="gs-dashboard-back" onClick={onBack}><ArrowLeft size={16} /> Back to Group Shirts</button>
    <header className="gs-header"><div className="gs-heading-content"><span className="gs-heading-icon"><Landmark size={23} /></span><div><h1>Amount transactions</h1><p>Manual account entries, production reports and customer payment transactions for this branch.</p></div></div></header>
    {error && <div className="gs-error" role="alert">{error}</div>}
    {message && <div className="gs-success" role="status">{message}</div>}

    {activeSection !== null && <button type="button" className="gs-dashboard-back gs-amount-section-back" onClick={() => onSectionChange(null)}><ArrowLeft size={16} /> Back to transaction types</button>}
    {activeSection === "cash" && <div className="gs-account-chart-link"><h2>HB Account Balance</h2><button type="button" aria-expanded={showExpenseChart} onClick={() => setShowExpenseChart(value => !value)}><PieChart size={17} /> {showExpenseChart ? "Close chart" : "Chart"}</button></div>}
    {activeSection === "cash" && showExpenseChart && <section className="gs-expense-chart" aria-label="Category-wise expense chart">
      <header className="gs-expense-chart-header"><div><h2>Category-wise expenses</h2><p>{selectedExpenseCategory ? `Report category: ${selectedExpenseCategory}` : "Report category: All categories"} · Period: {chartPeriodLabel}</p></div><div className="gs-chart-header-actions"><button type="button" className="gs-chart-all-categories" aria-pressed={!selectedExpenseCategory} onClick={() => setSelectedExpenseCategory(null)}>All categories</button><button type="button" className="gs-chart-download" disabled={!chartExpenseEntries.length || downloadingExpenseReport} onClick={() => void downloadExpenseReport()}><FileDown size={16} />{downloadingExpenseReport ? "Preparing PDF…" : "Download PDF"}</button><button type="button" aria-label="Close chart" onClick={() => setShowExpenseChart(false)}><X size={18} /></button></div></header>
      <div className="gs-chart-toolbar" role="group" aria-label="Filter chart by date">{([{ label: "All", value: "All" }, { label: "Today", value: "Today" }, { label: "Yesterday", value: "Yesterday" }, { label: "This week", value: "This Week" }, { label: "Last week", value: "Last Week" }, { label: "This month", value: "This Month" }, { label: "Last month", value: "Previous Month" }, { label: "Custom", value: "Custom Range" }] as const).map(option => <button type="button" key={option.value} aria-pressed={cashDateFilter === option.value} onClick={() => { setCashDateFilter(option.value); setSelectedExpenseCategory(null); }}>{option.label}</button>)}{cashDateFilter === "Custom Range" && <><label>From<input type="date" value={cashDateRange.from} onChange={event => setCashDateRange(range => ({ ...range, from: event.target.value }))} /></label><label>To<input type="date" min={cashDateRange.from || undefined} value={cashDateRange.to} onChange={event => setCashDateRange(range => ({ ...range, to: event.target.value }))} /></label></>}</div>
      {expenseTotal > 0 ? <div className="gs-chart-content"><div className="gs-pie-3d-wrap"><div className="gs-pie-3d" role="button" tabIndex={0} aria-label="Select an expense category from the pie chart" onClick={selectExpenseSlice} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedExpenseCategory(current => { const currentIndex = expenseTotals.findIndex(item => item.name === current); return expenseTotals[(currentIndex + 1) % expenseTotals.length]?.name || null; }); } }} style={{ background: `conic-gradient(${expenseTotals.map((item, index) => { const start = expenseTotals.slice(0, index).reduce((sum, previous) => sum + previous.amount, 0) / expenseTotal * 100; const end = start + item.amount / expenseTotal * 100; return `${chartColors[index % chartColors.length]} ${start}% ${end}%`; }).join(", ")}` }} /><strong>{selectedExpenseCategory ? money(expenseTotals.find(item => item.name === selectedExpenseCategory)?.amount || 0) : money(expenseTotal)}</strong><span>{selectedExpenseCategory || "Total expenses"}</span></div><div className="gs-chart-legend">{expenseTotals.map((item, index) => <button type="button" key={item.name} aria-pressed={selectedExpenseCategory === item.name} onClick={() => setSelectedExpenseCategory(selectedExpenseCategory === item.name ? null : item.name)}><span className="gs-chart-swatch" style={{ background: chartColors[index % chartColors.length] }} /><span>{item.name}</span><strong>{money(item.amount)}</strong><small>{(item.amount / expenseTotal * 100).toFixed(1)}%</small></button>)}</div></div> : <p className="gs-chart-empty">No expenses are recorded in this date range.</p>}
      <div ref={expenseReportRef} className="gs-expense-pdf-report" aria-hidden="true"><header><span className="gs-expense-pdf-brand">HAPPY BONDING ERP</span><h1>HB Account Expense Report</h1><p>Category-wise expense transactions for the selected period.</p></header><section className="gs-expense-pdf-meta"><div><span>Period</span><strong>{chartPeriodLabel}</strong></div><div><span>Category</span><strong>{selectedExpenseCategory || "All categories"}</strong></div><div><span>Transactions</span><strong>{chartExpenseEntries.length.toLocaleString("en-IN")}</strong></div><div><span>Total expenses</span><strong>{money(chartReportTotal)}</strong></div></section><h2>Category summary</h2><table><thead><tr><th>Category</th><th>Transactions</th><th>Total amount</th></tr></thead><tbody>{chartReportCategoryTotals.map(item => <tr key={item.name}><td>{item.name}</td><td>{chartExpenseEntries.filter(entry => (entry.category || "Other") === item.name).length}</td><td>{money(item.amount)}</td></tr>)}</tbody><tfoot><tr><th>Total</th><th>{chartExpenseEntries.length}</th><th>{money(chartReportTotal)}</th></tr></tfoot></table><h2>Expense transactions</h2><table><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Amount</th></tr></thead><tbody>{chartExpenseEntries.map(entry => <tr key={entry.id}><td>{new Date(`${entry.date.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN")}</td><td>{entry.category || "Other"}</td><td>{entry.description}</td><td>{money(entry.amount)}</td></tr>)}</tbody><tfoot><tr><th colSpan={3}>Total expenses</th><th>{money(chartReportTotal)}</th></tr></tfoot></table><footer>Generated {new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} · Happy Bonding ERP</footer></div>
    </section>}
    {activeSection === "cash" && <>
    <section className="gs-opening-card" aria-label="Opening amount">
      <div><span>Opening amount</span><small>Add the cash available for Group Shirts before order expenses.</small></div>
      <label><span className="sr-only">Opening amount</span><input type="number" min="0" step="0.01" value={openingAmount} disabled={loading || saving || savingEntry} onChange={event => setOpeningAmount(event.target.value)} /></label>
      <button type="button" className="primary" disabled={loading || saving || savingEntry} onClick={() => void saveOpeningAmount()}>{saving ? "Saving…" : "Save opening amount"}</button>
    </section>

    <section className="gs-amount-summary" aria-label="Amount summary">
      {cards.map(([label, amount, Icon, tone]) => <button type="button" key={label} aria-pressed={selectedAmountCard === label} onClick={() => { setSelectedAmountCard(label); if (label === "Amount inward") setEntryType("INWARD"); else if (label === "Other expenses") setEntryType("EXPENSE"); }} className={`gs-amount-card gs-amount-${tone}${selectedAmountCard === label ? " gs-amount-card-active" : ""}`}><Icon size={19} aria-hidden="true" /><span>{label}</span><strong>{money(amount)}</strong></button>)}
    </section>
    <p className="gs-amount-note">Available amount = opening amount + manual inward - manual other expenses. Production costs and customer payments remain in their order sections.</p>

    </>}
    {activeSection === null && <nav className="gs-amount-nav" aria-label="Choose amount transaction type">
      {([
        { id: "cash", title: "Amount Inward & Expenses", description: "Add or review inward amounts and other expenses.", icon: IndianRupee },
        { id: "production", title: "Production Cost & Profit", description: "Review production costs and manually entered account transactions.", icon: Shirt },
        { id: "delivered", title: "Customer Collections & Advances", description: "Review order advances and Cash / UPI collections.", icon: ReceiptText },
      ] as const).map(({ id, title, description, icon: Icon }) => <button type="button" key={id} aria-pressed={activeSection === id} className={`gs-amount-nav-card ${activeSection === id ? "gs-amount-nav-active" : ""}`} onClick={() => onSectionChange(id)}><Icon size={20} /><span><strong>{title}</strong><small>{description}</small></span><span className="gs-amount-nav-open">{activeSection === id ? "Showing" : "Open"}</span></button>)}
    </nav>}

    {activeSection === "cash" && <section className="gs-cash-section" aria-label="Amount inward and other expenses">
      <div className="gs-list-toolbar"><div><h2>{selectedAmountCard} transactions</h2><span>{selectedLedgerRows.length} entries</span></div><DateRangeFilter value={cashDateFilter} range={cashDateRange} onChange={setCashDateFilter} onRangeChange={setCashDateRange} showTime={false} /></div>
      <div className="gs-period-totals" aria-label={`${cashDateFilter} inward and expense totals`}>
        <article><span>Amount inward · {cashDateFilter}</span><strong className="gs-profit-text">+{money(periodInwardTotal)}</strong></article>
        <article><span>Expenses · {cashDateFilter}</span><strong className="gs-loss-text">−{money(periodExpenseTotal)}</strong></article>
      </div>
      <form className="gs-cash-form" onSubmit={event => void saveEntry(event)}>
        <fieldset disabled={loading || saving || savingEntry}>
          <div className="gs-cash-kind" role="group" aria-label="Entry type">
            <button type="button" aria-pressed={entryType === "INWARD"} onClick={() => setEntryType("INWARD")}>+ Amount inward</button>
            <button type="button" aria-pressed={entryType === "EXPENSE"} onClick={() => setEntryType("EXPENSE")}>− Other expense</button>
          </div>
          <div className={`gs-cash-fields ${entryType === "EXPENSE" ? "gs-cash-expense-fields" : ""}`}>
            <label>Date<input type="date" required value={entryDate} onChange={event => setEntryDate(event.target.value)} /></label>
            <label>Amount (₹)<input type="number" required min="0.01" max="100000000" step="0.01" placeholder="0.00" value={entryAmount} onChange={event => setEntryAmount(event.target.value)} /></label>
            {entryType === "EXPENSE" && <label>Expense category<select required value={category} onChange={event => setCategory(event.target.value as typeof category)}>{groupShirtExpenseCategories.map(option => <option key={option} value={option}>{option}</option>)}</select></label>}
            <label>Description<input required maxLength={500} placeholder={entryType === "INWARD" ? "e.g. Additional funds from owner" : "e.g. Packing, travel or other expenses"} value={description} onChange={event => setDescription(event.target.value)} /></label>
            <div className="gs-cash-form-actions">
              <button className="primary" type="submit">{savingEntry ? (editingEntryId ? "Updating…" : "Saving…") : editingEntryId ? `Update ${entryType === "INWARD" ? "inward" : "expense"}` : entryType === "INWARD" ? "Save inward" : "Save expense"}</button>
              {editingEntryId && <button type="button" className="gs-cash-cancel" disabled={savingEntry} onClick={() => { setEditingEntryId(null); setEntryAmount(""); setDescription(""); setError(""); }}>Cancel edit</button>}
            </div>
          </div>
          <p className="gs-cash-help">{entryType === "INWARD" ? "This amount will be added to the available amount." : "This amount will be deducted from the available amount. Enter only expenses not already included in production costs."}</p>
        </fieldset>
      </form>
      <div className="gs-table-wrap"><table className="gs-table gs-cash-table"><thead><tr><th>Date</th><th>Type</th><th>Source / order</th><th>Description</th><th className="gs-number">Amount</th><th aria-label="Actions"></th></tr></thead>
        <tbody>{loading ? <tr><td colSpan={6} className="gs-empty-row">Loading entries…</td></tr> : selectedLedgerRows.length === 0 ? <tr><td colSpan={6} className="gs-empty-row">No {selectedAmountCard.toLowerCase()} transactions match this date range.</td></tr> : selectedLedgerRows.map(row => { const entry = summary.cashEntries.find(item => item.id === row.id && item.source !== "ORDER"); return <tr key={row.id}><td>{row.date ? new Date(row.date.length === 10 ? `${row.date}T00:00:00` : row.date).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : "—"}</td><td>{row.type}{row.category && <small>{row.category}</small>}{row.method && <small>{row.method}</small>}</td><td>{row.source}</td><td>{row.description}</td><td className={`gs-number ${row.negative ? "gs-loss-text" : "gs-profit-text"}`}>{row.negative ? "−" : "+"}{money(row.amount)}</td><td>{entry && <CashEntryActions entry={entry} busy={savingEntry} onEdit={editCashEntry} onDelete={item => void deleteCashEntry(item)} />}</td></tr>; })}</tbody>
      </table></div>
    </section>}

    {activeSection === "production" && <section className="gs-transaction-section gs-account-production-layout"><div className="gs-list-toolbar gs-account-tabs-heading"><div><h2>Profit Amount &amp; Production Cost</h2><span>{loading ? "Loading delivered orders..." : "Choose an account to view manually entered account transactions."}</span></div><DateRangeFilter value={productionDateFilter} range={productionDateRange} onChange={setProductionDateFilter} onRangeChange={setProductionDateRange} showTime={false} /></div>
      <div className="gs-list-toolbar gs-production-overview-heading"><div><h2>Production Cost &amp; Profit by Order</h2><span>{loading ? "Loading delivered orders..." : `${deliveredProductionRows.length} delivered orders`}</span></div><strong>Total production cost: {money(deliveredCostTotal)}</strong></div>
      <div className="gs-table-wrap gs-delivered-cost-overview"><table className="gs-table gs-transaction-table"><thead><tr><th>Date</th><th>Order / customer</th>{productionView === "COST" ? <><th>Fabric</th><th>Vesti</th><th>Stitching</th><th>Other</th><th>Total cost</th></> : <><th>Order subtotal</th><th>Discount</th><th>Production cost</th><th>Net profit</th></>}<th>Status</th></tr></thead>
        <tbody>{loading ? <tr><td colSpan={productionView === "COST" ? 8 : 7} className="gs-empty-row">Loading transactions...</td></tr> : deliveredProductionRows.length === 0 ? <tr><td colSpan={productionView === "COST" ? 8 : 7} className="gs-empty-row">No delivered Group Shirt orders yet.</td></tr> : deliveredProductionRows.map(row => <tr key={row.id} className="gs-view-row" tabIndex={0} role="button" aria-label={`View ${row.groupName} order`} onClick={() => onViewOrder(row.id)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onViewOrder(row.id); } }}><td>{new Date(row.createdAt).toLocaleDateString("en-IN")}</td><td><strong>{row.orderNumber}</strong><small>{row.groupName} · {row.customerName}</small></td>{productionView === "COST" ? <><td className="gs-number">{money(row.fabricPurchase)}</td><td className="gs-number">{money(row.vestiPurchase)}</td><td className="gs-number">{money(row.stitching)}</td><td className="gs-number">{money(row.otherProduction)}</td><td className="gs-number gs-due">{money(row.productionCost)}</td></> : <><td className="gs-number">{money(row.orderSubtotal)}</td><td className="gs-number">{money(row.discount)}</td><td className="gs-number">{money(row.productionCost)}</td><td className={`gs-number ${row.shirtProfit < 0 ? "gs-loss-text" : "gs-profit-text"}`}>{money(row.shirtProfit)}</td></>}<td><span className="gs-status-badge gs-status-delivered">Delivered</span></td></tr>)}</tbody>
      </table></div>
      <div className="gs-account-cards gs-delivered-account-tabs">
        <button type="button" aria-pressed={selectedAccount === "PROFIT"} className={`gs-account-card ${selectedAccount === "PROFIT" ? "gs-account-card-active" : ""}`} onClick={() => setSelectedAccount("PROFIT")}><span>Profit Amount</span><strong>{money(accountTotals.PROFIT)}</strong><small>{deliveredAccountEntries.filter(entry => entry.type === "PROFIT").length} transactions</small>{selectedAccount === "PROFIT" && <em>Selected</em>}</button>
        <button type="button" aria-pressed={selectedAccount === "PURCHASED"} className={`gs-account-card ${selectedAccount === "PURCHASED" ? "gs-account-card-active" : ""}`} onClick={() => setSelectedAccount("PURCHASED")}><span>Production Cost</span><strong>{money(accountTotals.PURCHASED)}</strong><small>{deliveredAccountEntries.filter(entry => entry.type === "PURCHASED").length} transactions</small>{selectedAccount === "PURCHASED" && <em>Selected</em>}</button>
      </div>
      <div className="gs-list-toolbar gs-account-history-heading"><div><h2>{selectedAccount === "PROFIT" ? "Profit Amount" : "Production Cost"} transactions</h2><span>{selectedAccountEntries.length} {selectedAccountEntries.length === 1 ? "entry" : "entries"}</span></div></div>
      <div className="gs-table-wrap gs-account-history-list"><table className="gs-table"><thead><tr><th>Date</th><th>Account</th><th>Paid to</th><th>Details</th><th className="gs-number">Amount</th></tr></thead><tbody>{selectedAccountEntries.length === 0 ? <tr><td colSpan={5} className="gs-empty-row">No transactions in this account yet.</td></tr> : selectedAccountEntries.map(entry => <tr key={entry.id}><td>{new Date(`${entry.date}T00:00:00`).toLocaleDateString("en-IN")}</td><td>{entry.type === "PROFIT" ? "Profit Amount Account" : "Production Cost"}<small>{entry.source === "ORDER" ? "Group Shirt order" : "Manual entry"}</small></td><td>{entry.recipient}</td><td>{entry.orderId ? `${entry.customerName || "Customer"} · ${entry.note || "Order adjustment"}` : entry.note || "—"}</td><td className={`gs-number ${entry.direction === "DEBIT" ? "gs-loss-text" : ""}`}>{entry.direction === "DEBIT" ? "−" : ""}{money(entry.amount)}</td></tr>)}</tbody></table></div>
    </section>}
    {activeSection === "delivered" && <section className="gs-delivered-ledger">
      <div className="gs-list-toolbar"><div><h2>Customer Collections &amp; Advances</h2><span>Payment register for every Group Shirt order. Select an order to edit its Cash / UPI collections.</span></div></div>
      <div className="gs-list-toolbar"><div><h2>Customer payment register</h2><span>{visiblePayments.length} of {matchingPayments.length} payments shown</span></div></div><div className="gs-collection-filters"><input aria-label="Search customer or order" placeholder="Search customer, phone or order ID" value={collectionSearch} onChange={event => setCollectionSearch(event.target.value)} /><label>From<input type="date" value={collectionFrom} onChange={event => setCollectionFrom(event.target.value)} /></label><label>To<input type="date" min={collectionFrom || undefined} value={collectionTo} onChange={event => setCollectionTo(event.target.value)} /></label><label>Payment mode<select value={collectionMethod} onChange={event => setCollectionMethod(event.target.value)}><option value="ALL">All modes</option><option value="CASH">Cash</option><option value="UPI">UPI</option><option value="UNKNOWN">Other</option></select></label></div>      <div className="gs-delivery-summary" role="group" aria-label="Filter customer payment transactions">
        {([
          { method: "CASH", label: "Cash received", amount: visiblePaymentTotals.CASH },
          { method: "UPI", label: "UPI received", amount: visiblePaymentTotals.UPI },
          { method: "UNKNOWN", label: "Other received", amount: visiblePaymentTotals.UNKNOWN },
        ] as const).map(({ method, label, amount }) => {
          const active = collectionMethod === method;
          const count = matchingPayments.filter(payment => payment.method === method).length;
          return <button key={method} type="button" aria-pressed={active} className={active ? "gs-payment-card-active" : ""} onClick={() => setCollectionMethod(active ? "ALL" : method)}>
            <span>{label}</span><strong>{money(amount)}</strong><small>{count} {count === 1 ? "payment" : "payments"}</small>
          </button>;
        })}
      </div>
      <div className="gs-list-toolbar gs-payment-register-heading"><div><h2>{collectionMethod === "ALL" ? "Payment transactions" : `${collectionMethod === "UNKNOWN" ? "Other" : collectionMethod} transactions`}</h2><span>{visiblePayments.length} {visiblePayments.length === 1 ? "transaction" : "transactions"} Â· Advance and collection payments</span></div></div>
      <div className="gs-table-wrap gs-collection-table-wrap gs-payment-register"><table className="gs-table"><thead><tr><th>Date</th><th>Order / event</th><th>Customer</th><th>Type</th><th>Method</th><th>Reference</th><th className="gs-number">Amount</th><th>Action</th></tr></thead><tbody>
        {visiblePayments.length === 0 ? <tr><td colSpan={8} className="gs-empty-row">No payment transactions match these filters.</td></tr> : visiblePayments.map(payment => {
          const order = payment.order || orders.find(item => item.id === payment.orderId);
          return <tr key={payment.id}>
            <td>{new Date(`${payment.date.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN")}</td>
            <td><strong>{order?.orderNumber || "â€”"}</strong><small>{order?.groupName || "Group Shirt order"}</small></td>
            <td>{payment.payerName || order?.customerName || "â€”"}</td>
            <td><span className={`gs-payment-kind gs-payment-kind-${payment.kind.toLowerCase()}`}>{payment.kind === "ADVANCE" ? "Advance" : "Collection"}</span></td>
            <td>{payment.method === "UNKNOWN" ? "Other" : payment.method}</td>
            <td>{payment.reference || "â€”"}</td>
            <td className="gs-number gs-profit-text">{money(payment.amount)}</td>
            <td><button type="button" className="gs-edit-payment-button" onClick={() => onEditPayment(payment.orderId)}><Pencil size={14} /> Edit</button></td>
          </tr>;
        })}
      </tbody></table></div></section>}
  </section>;
}
