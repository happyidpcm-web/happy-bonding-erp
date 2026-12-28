import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, FileDown, Landmark, MoreVertical, Package, Pencil, PieChart, ReceiptText, TrendingUp, Trash2, WalletCards, X } from "lucide-react";
import { useDismissibleDropdown } from "../../hooks/useDismissibleDropdown";
import { api } from "../../api";
import { money } from "../../data";
import { hbExpenseCategories, type HBAccountEntry, type HBAccountSummary } from "./types";
import { downloadPdfFile } from "../../utils/pdf";
import "./hb-account.css";

const emptySummary: HBAccountSummary = { openingAmount: 0, inwardAmount: 0, expenses: 0, availableAmount: 0, entries: [] };
type DateFilter = "ALL" | "TODAY" | "YESTERDAY" | "THIS_WEEK" | "THIS_MONTH" | "LAST_MONTH" | "CUSTOM";
type AccountSection = "account" | "sales";
const indiaDateKey = (daysAgo = 0) => {
  const [year, month, day] = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - daysAgo)).toISOString().slice(0, 10);
};
const dateFilterOptions: [DateFilter, string][] = [["ALL", "All"], ["TODAY", "Today"], ["YESTERDAY", "Yesterday"], ["THIS_WEEK", "This week"], ["THIS_MONTH", "This month"], ["LAST_MONTH", "Last month"], ["CUSTOM", "Date range"]];

function AccountDateFilters({ value, onChange, from, to, onFromChange, onToChange, label }: {
  value: DateFilter; onChange: (value: DateFilter) => void; from: string; to: string;
  onFromChange: (value: string) => void; onToChange: (value: string) => void; label: string;
}) {
  return <div className="hb-account-date-filter" aria-label={label}>
    <div className="hb-account-date-presets" role="group" aria-label={label}>{dateFilterOptions.map(([filter, title]) => <button key={filter} type="button" aria-pressed={value === filter} onClick={() => onChange(filter)}>{title}</button>)}</div>
    {value === "CUSTOM" && <div className="hb-account-custom-dates"><label>From<input type="date" value={from} max={to || undefined} onChange={event => onFromChange(event.target.value)} /></label><label>To<input type="date" value={to} min={from || undefined} onChange={event => onToChange(event.target.value)} /></label></div>}
  </div>;
}

function EntryActions({ entry, busy, onEdit, onDelete }: { entry: HBAccountEntry; busy: boolean; onEdit: (entry: HBAccountEntry) => void; onDelete: (entry: HBAccountEntry) => void }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true); window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open]);
  const ref = useDismissibleDropdown(open, () => setOpen(false));
  return <div className="gs-actions" ref={ref}>
    <button type="button" disabled={busy} aria-label={`Actions for ${entry.description}`} aria-expanded={open} onClick={event => {
      const rect = event.currentTarget.getBoundingClientRect(); const height = 110;
      setPosition({ left: Math.max(8, Math.min(rect.right - 160, window.innerWidth - 168)), top: Math.max(8, rect.bottom + height + 8 <= window.innerHeight ? rect.bottom + 4 : rect.top - height - 4) }); setOpen(!open);
    }}><MoreVertical size={20} /></button>
    {open && <div className="gs-action-menu" style={{ position: "fixed", top: position.top, left: position.left, right: "auto", width: 160, boxSizing: "border-box", zIndex: 1000 }}>
      <button type="button" onClick={() => { setOpen(false); onEdit(entry); }}><Pencil size={16} /> Edit</button>
      <button type="button" style={{ color: "#c31332" }} onClick={() => { setOpen(false); onDelete(entry); }}><Trash2 size={16} /> Delete</button>
    </div>}
  </div>;
}

export function HBAccountTransactions() {
  const [summary, setSummary] = useState(emptySummary);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingEntry, setSavingEntry] = useState(false);
  const [openingAmount, setOpeningAmount] = useState("0");
  const [entryType, setEntryType] = useState<"INWARD" | "EXPENSE">("INWARD");
  const [entryAmount, setEntryAmount] = useState("");
  const [entryDate, setEntryDate] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<(typeof hbExpenseCategories)[number]>("Other");
  const [showExpenseChart, setShowExpenseChart] = useState(false);
  const [selectedExpenseCategory, setSelectedExpenseCategory] = useState<string | null>(null);
  const [downloadingExpenseReport, setDownloadingExpenseReport] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [activeCard, setActiveCard] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<AccountSection | null>(null);
  const [historyDateFilter, setHistoryDateFilter] = useState<DateFilter>("ALL");
  const [historyFrom, setHistoryFrom] = useState("");
  const [historyTo, setHistoryTo] = useState("");
  const [historyTypeFilter, setHistoryTypeFilter] = useState<"ALL" | "INWARD" | "EXPENSE">("ALL");
  const [salesDateFilter, setSalesDateFilter] = useState<DateFilter>("ALL");
  const [salesFrom, setSalesFrom] = useState("");
  const [salesTo, setSalesTo] = useState("");
  const [entryFormOpen, setEntryFormOpen] = useState(true);
  const [billProfitTotals, setBillProfitTotals] = useState<{ profit: number; purchaseCost: number; invoiceCount: number; costInvoiceCount: number } | null>(null);
  const [billProfitLoading, setBillProfitLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true); setError("");
    try { const result = await api.hbAccountSummary(); setSummary(result); setOpeningAmount(String(result.openingAmount)); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to load HB account transactions."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  const reportFilter = ({ ALL: "All", TODAY: "Today", YESTERDAY: "Yesterday", THIS_WEEK: "This Week", THIS_MONTH: "This Month", LAST_MONTH: "Previous Month", CUSTOM: "Custom Range" } as const)[salesDateFilter];
  useEffect(() => {
    let active = true;
    if (salesDateFilter === "CUSTOM" && (!salesFrom || !salesTo)) {
      setBillProfitTotals(null); setBillProfitLoading(false);
      return () => { active = false; };
    }
    setBillProfitLoading(true);
    api.reportTable("bill-profit", reportFilter, { from: salesFrom, to: salesTo }).then(result => {
      if (!active) return;
      const profitRows = result.rows.filter(row => typeof row["Gross Profit"] === "number");
      const costRows = result.rows.filter(row => typeof row["Recorded Cost"] === "number");
      setBillProfitTotals({
        profit: profitRows.reduce((total, row) => total + Number(row["Gross Profit"]), 0),
        purchaseCost: costRows.reduce((total, row) => total + Number(row["Recorded Cost"]), 0),
        invoiceCount: profitRows.length,
        costInvoiceCount: costRows.length,
      });
    }).catch(() => { if (active) setBillProfitTotals(null); })
      .finally(() => { if (active) setBillProfitLoading(false); });
    return () => { active = false; };
  }, [reportFilter, salesDateFilter, salesFrom, salesTo]);

  async function saveOpening() {
    const amount = Number(openingAmount);
    if (!Number.isFinite(amount) || amount < 0 || amount > 100000000) { setError("Enter a valid opening amount between 0 and 10 crore."); return; }
    setSaving(true); setError(""); setMessage("");
    try { const result = await api.setHBAccountOpeningAmount(amount); setSummary(result); setOpeningAmount(String(result.openingAmount)); setMessage("Opening amount saved and available amount recalculated."); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to save opening amount."); }
    finally { setSaving(false); }
  }

  async function saveEntry(event: React.FormEvent) {
    event.preventDefault();
    if (savingEntry) return;
    const amount = Number(entryAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000 || !entryDate || !description.trim()) { setError("Enter a valid positive amount, date and description."); return; }
    setSavingEntry(true); setError(""); setMessage("");
    try {
      const input = { type: entryType, category: entryType === "EXPENSE" ? category : undefined, amount, date: entryDate, description: description.trim() };
      const result = editingId ? await api.updateHBAccountEntry(editingId, input) : await api.addHBAccountEntry(input);
      setSummary(result); setEditingId(null); setEntryAmount(""); setDescription("");
      setMessage(editingId ? "Transaction updated and totals recalculated." : entryType === "INWARD" ? "Amount inward saved and added to available amount." : "Expense saved and deducted from available amount.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save transaction."); }
    finally { setSavingEntry(false); }
  }

  function editEntry(entry: HBAccountEntry) {
    setEntryFormOpen(true);
    setEditingId(entry.id); setEntryType(entry.type); setCategory(entry.category || "Other"); setEntryAmount(String(entry.amount)); setEntryDate(entry.date); setDescription(entry.description); setError(""); setMessage("");
    document.querySelector(".hb-account-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function deleteEntry(entry: HBAccountEntry) {
    if (!window.confirm(`Delete this ${entry.type === "INWARD" ? "inward" : "expense"} transaction (${money(entry.amount)} — ${entry.description}) permanently? Available amount will be recalculated.`)) return;
    setSavingEntry(true); setError(""); setMessage("");
    try {
      setSummary(await api.deleteHBAccountEntry(entry.id));
      if (editingId === entry.id) { setEditingId(null); setEntryAmount(""); setDescription(""); }
      setMessage("Transaction deleted and totals recalculated.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to delete transaction."); }
    finally { setSavingEntry(false); }
  }

  const cards = [
    ["Opening amount", summary.openingAmount, Landmark, "expense"],
    ["Amount inward", summary.inwardAmount, ArrowDownLeft, "profit"],
    ["Expenses", summary.expenses, ArrowUpRight, "expense"],
    ["Available amount", summary.availableAmount, WalletCards, summary.availableAmount < 0 ? "loss" : "available"],
  ] as const;
  const chartColors = ["#c31332", "#e87528", "#d5a12b", "#318260", "#3986a6", "#7651a6", "#df5b80", "#52677d", "#9b6a45", "#5caa9b", "#ac8f3a", "#5963b2", "#8b596a", "#a4a09a"];
  const today = indiaDateKey();
  const yesterday = indiaDateKey(1);
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const weekStart = indiaDateKey(weekday);
  const weekEnd = indiaDateKey(weekday - 6);
  const monthStart = `${today.slice(0, 7)}-01`;
  const [, currentMonth] = today.split("-").map(Number);
  const monthEnd = new Date(Date.UTC(Number(today.slice(0, 4)), currentMonth, 0)).toISOString().slice(0, 10);
  const lastMonthStart = new Date(Date.UTC(Number(today.slice(0, 4)), currentMonth - 2, 1)).toISOString().slice(0, 10);
  const lastMonthEnd = new Date(Date.UTC(Number(today.slice(0, 4)), currentMonth - 1, 0)).toISOString().slice(0, 10);
  const matchesDateFilter = (date: string) => {
    if (historyDateFilter === "TODAY") return date === today;
    if (historyDateFilter === "YESTERDAY") return date === yesterday;
    if (historyDateFilter === "THIS_WEEK") return date >= weekStart && date <= weekEnd;
    if (historyDateFilter === "THIS_MONTH") return date >= monthStart && date <= monthEnd;
    if (historyDateFilter === "LAST_MONTH") return date >= lastMonthStart && date <= lastMonthEnd;
    if (historyDateFilter === "CUSTOM") return (!historyFrom || date >= historyFrom) && (!historyTo || date <= historyTo);
    return true;
  };
  const expenseTotals = hbExpenseCategories.map(name => ({ name, amount: summary.entries.filter(entry => entry.type === "EXPENSE" && (entry.category || "Other") === name && matchesDateFilter(entry.date)).reduce((total, entry) => total + entry.amount, 0) })).filter(item => item.amount > 0);
  const expenseTotal = expenseTotals.reduce((total, item) => total + item.amount, 0);
  const chartEntries = summary.entries.filter(entry => entry.type === "EXPENSE" && matchesDateFilter(entry.date) && (!selectedExpenseCategory || (entry.category || "Other") === selectedExpenseCategory));
  const chartPeriodLabel = historyDateFilter === "CUSTOM" ? `${historyFrom || "Start"} to ${historyTo || "Today"}` : ({ ALL: "All dates", TODAY: "Today", YESTERDAY: "Yesterday", THIS_WEEK: "This week", THIS_MONTH: "This month", LAST_MONTH: "Last month", CUSTOM: "Date range" } as const)[historyDateFilter];
  function chooseExpenseCategory(nextCategory: string | null) {
    setSelectedExpenseCategory(nextCategory);
    setHistoryTypeFilter("EXPENSE");
    setActiveCard(null);
  }
  async function downloadExpenseReport() {
    if (chartEntries.length === 0 || downloadingExpenseReport) return;
    setDownloadingExpenseReport(true);
    try {
      const categoryName = selectedExpenseCategory || "All categories";
      const safeCategory = categoryName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const safePeriod = chartPeriodLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ unit: "pt", format: "a4" });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 40;
      const tableWidth = pageWidth - margin * 2;
      const dateX = margin + 8;
      const categoryX = margin + 82;
      const descriptionX = margin + 178;
      const amountX = pageWidth - margin - 8;
      const amountText = (amount: number) => `INR ${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const total = chartEntries.reduce((sum, entry) => sum + entry.amount, 0);
      let y = 46;
      const drawTableHeader = () => {
        pdf.setFillColor(255, 246, 225);
        pdf.setDrawColor(226, 211, 184);
        pdf.rect(margin, y, tableWidth, 28, "FD");
        pdf.setFont("helvetica", "bold"); pdf.setFontSize(9); pdf.setTextColor(75, 57, 35);
        pdf.text("DATE", dateX, y + 18);
        pdf.text("CATEGORY", categoryX, y + 18);
        pdf.text("DESCRIPTION", descriptionX, y + 18);
        pdf.text("AMOUNT", amountX, y + 18, { align: "right" });
        y += 28;
      };
      const drawPageHeading = (continuation = false) => {
        pdf.setFont("helvetica", "bold"); pdf.setFontSize(continuation ? 13 : 20); pdf.setTextColor(48, 39, 29);
        pdf.text(continuation ? "HB Account Expense Report (continued)" : "HB Account Expense Report", margin, y);
        y += continuation ? 24 : 30;
        if (!continuation) {
          pdf.setFont("helvetica", "normal"); pdf.setFontSize(10); pdf.setTextColor(105, 91, 71);
          pdf.text(`Category: ${categoryName}    |    Period: ${chartPeriodLabel}`, margin, y);
          y += 20;
          pdf.setFillColor(248, 250, 252); pdf.setDrawColor(224, 217, 205);
          pdf.roundedRect(margin, y, tableWidth, 48, 6, 6, "FD");
          pdf.setFont("helvetica", "bold"); pdf.setFontSize(9); pdf.setTextColor(105, 91, 71);
          pdf.text("TOTAL EXPENSES", margin + 12, y + 18);
          pdf.text("TRANSACTIONS", margin + 270, y + 18);
          pdf.setFontSize(13); pdf.setTextColor(52, 42, 30);
          pdf.text(amountText(total), margin + 12, y + 37);
          pdf.text(String(chartEntries.length), margin + 270, y + 37);
          y += 62;
        }
        drawTableHeader();
      };
      drawPageHeading();
      for (const entry of chartEntries) {
        const category = entry.category || "Other";
        const categoryLines = pdf.splitTextToSize(category, 84) as string[];
        const descriptionLines = pdf.splitTextToSize(entry.description || "-", 240) as string[];
        const rowHeight = Math.max(30, Math.max(categoryLines.length, descriptionLines.length) * 12 + 12);
        if (y + rowHeight > pageHeight - 44) { pdf.addPage(); y = 46; drawPageHeading(true); }
        pdf.setDrawColor(232, 225, 214); pdf.line(margin, y + rowHeight, margin + tableWidth, y + rowHeight);
        pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(64, 57, 47);
        pdf.text(new Date(`${entry.date}T00:00:00`).toLocaleDateString("en-IN"), dateX, y + 18);
        pdf.text(categoryLines, categoryX, y + 18);
        pdf.text(descriptionLines, descriptionX, y + 18);
        pdf.setFont("helvetica", "bold"); pdf.text(amountText(entry.amount), amountX, y + 18, { align: "right" });
        y += rowHeight;
      }
      for (let page = 1; page <= pdf.getNumberOfPages(); page++) {
        pdf.setPage(page); pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.setTextColor(125, 116, 101);
        pdf.text(`Page ${page} of ${pdf.getNumberOfPages()}`, pageWidth - margin, pageHeight - 20, { align: "right" });
      }
      const blob = pdf.output("blob");
      await downloadPdfFile(new File([blob], `hb-expenses-${safeCategory}-${safePeriod}.pdf`, { type: "application/pdf" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to download the expense report.");
    } finally {
      setDownloadingExpenseReport(false);
    }
  }
  const selectExpenseSlice = (event: React.MouseEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    const angle = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
    const amountAtAngle = angle / 360 * expenseTotal;
    let accumulated = 0;
    const selected = expenseTotals.find(item => { accumulated += item.amount; return amountAtAngle < accumulated; });
    if (selected) chooseExpenseCategory(selectedExpenseCategory === selected.name ? null : selected.name);
  };
  const visibleEntries = summary.entries.filter(entry => (!activeCard || activeCard === "Available amount" || activeCard === (entry.type === "INWARD" ? "Amount inward" : "Expenses")) && (historyTypeFilter === "ALL" || entry.type === historyTypeFilter) && matchesDateFilter(entry.date) && (!selectedExpenseCategory || (entry.type === "EXPENSE" && (entry.category || "Other") === selectedExpenseCategory)));
  const showOpening = !selectedExpenseCategory && historyDateFilter === "ALL" && historyTypeFilter !== "EXPENSE" && summary.openingAmount > 0 && (!activeCard || activeCard === "Opening amount" || activeCard === "Available amount");
  const visibleCount = visibleEntries.length + (showOpening ? 1 : 0);
  const periodInward = visibleEntries.filter(entry => entry.type === "INWARD").reduce((total, entry) => total + entry.amount, 0);
  const periodExpenses = visibleEntries.filter(entry => entry.type === "EXPENSE").reduce((total, entry) => total + entry.amount, 0);
  const periodNet = periodInward - periodExpenses;
  const activePeriodLabel = ({ ALL: "All dates", TODAY: "Today", YESTERDAY: "Yesterday", THIS_WEEK: "This week", THIS_MONTH: "This month", LAST_MONTH: "Last month", CUSTOM: historyFrom && historyTo ? `${historyFrom} to ${historyTo}` : "Selected date range" } as const)[historyDateFilter];

  return <section className="group-shirts gs-amount-page hb-account-page">
    <header className="gs-header"><div className="gs-heading-content"><span className="gs-heading-icon"><Landmark size={23} /></span><div><h1>HB Account Transactions</h1><p>Manage opening balance, money received and expenses for this branch.</p></div></div></header>
    {error && <div className="gs-error" role="alert">{error}</div>}{message && <div className="gs-success" role="status">{message}</div>}
    {activeSection === null && <nav className="hb-account-section-grid" aria-label="HB account sections">
      <button type="button" className="hb-account-section-card" onClick={() => setActiveSection("account")}><span className="hb-account-section-icon"><Landmark size={20} /></span><span className="hb-account-section-copy"><strong>HB account</strong><small>View balance, add inward or expenses, and review transaction history.</small></span><ArrowRight size={17} /></button>
      <button type="button" className="hb-account-section-card" onClick={() => setActiveSection("sales")}><span className="hb-account-section-icon hb-account-section-profit"><TrendingUp size={20} /></span><span className="hb-account-section-copy"><strong>Sales invoice performance</strong><small>Filter bill-wise profit and recorded sales cost by date.</small></span><ArrowRight size={17} /></button>
    </nav>}
    {activeSection !== null && <button type="button" className="gs-dashboard-back hb-account-back" onClick={() => setActiveSection(null)}><ArrowLeft size={15} /> Back to account sections</button>}
    {activeSection === "account" && <>
    <div className="hb-section-heading"><div><h2>HB account balance</h2><span>Overall branch balance</span></div></div>
    <div className="hb-account-chart-link"><h2>HB Account Balance</h2><button type="button" aria-expanded={showExpenseChart} onClick={() => setShowExpenseChart(value => !value)}><PieChart size={17} />{showExpenseChart ? "Close chart" : "Chart"}</button></div>
    {showExpenseChart && <section className="hb-expense-chart" aria-label="Category-wise expense chart"><header className="hb-expense-chart-header"><div><h2>Category-wise expenses</h2><p>Report category: {selectedExpenseCategory || "All categories"} · Period: {chartPeriodLabel}</p></div><div className="hb-chart-header-actions"><button type="button" className="hb-chart-all-categories" aria-pressed={!selectedExpenseCategory} onClick={() => chooseExpenseCategory(null)}>All categories</button><button type="button" className="hb-chart-download" disabled={!chartEntries.length || downloadingExpenseReport} onClick={() => void downloadExpenseReport()}><FileDown size={16} />{downloadingExpenseReport ? "Preparing PDF…" : "Download PDF"}</button><button type="button" aria-label="Close chart" onClick={() => setShowExpenseChart(false)}><X size={18} /></button></div></header><AccountDateFilters value={historyDateFilter} onChange={filter => { setHistoryDateFilter(filter); setSelectedExpenseCategory(null); }} from={historyFrom} to={historyTo} onFromChange={setHistoryFrom} onToChange={setHistoryTo} label="Filter chart and transactions by date" />{expenseTotal > 0 ? <div className="hb-chart-content"><div className="hb-pie-3d-wrap"><div className="hb-pie-3d" role="button" tabIndex={0} aria-label="Select an expense category from the pie chart" onClick={selectExpenseSlice} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); const index = expenseTotals.findIndex(item => item.name === selectedExpenseCategory); chooseExpenseCategory(expenseTotals[(index + 1) % expenseTotals.length]?.name || null); } }} style={{ background: `conic-gradient(${expenseTotals.map((item, index) => { const start = expenseTotals.slice(0, index).reduce((sum, previous) => sum + previous.amount, 0) / expenseTotal * 100; const end = start + item.amount / expenseTotal * 100; return `${chartColors[index % chartColors.length]} ${start}% ${end}%`; }).join(", ")}` }} /><strong>{selectedExpenseCategory ? money(expenseTotals.find(item => item.name === selectedExpenseCategory)?.amount || 0) : money(expenseTotal)}</strong><span>{selectedExpenseCategory || "Total expenses"}</span></div><div className="hb-chart-legend">{expenseTotals.map((item, index) => <button type="button" key={item.name} aria-pressed={selectedExpenseCategory === item.name} onClick={() => chooseExpenseCategory(selectedExpenseCategory === item.name ? null : item.name)}><span className="hb-chart-swatch" style={{ background: chartColors[index % chartColors.length] }} /><span>{item.name}</span><strong>{money(item.amount)}</strong><small>{(item.amount / expenseTotal * 100).toFixed(1)}%</small></button>)}</div></div> : <p className="hb-chart-empty">No expenses recorded in this date range.</p>}</section>}
    <section className="gs-opening-card" aria-label="Opening amount"><div><span>Opening amount</span><small>Starting HB account balance for this branch.</small></div><label><span className="sr-only">Opening amount</span><input type="number" min="0" max="100000000" step="0.01" value={openingAmount} disabled={loading || saving || savingEntry} onChange={event => setOpeningAmount(event.target.value)} /></label><button type="button" className="primary" disabled={loading || saving || savingEntry} onClick={() => void saveOpening()}>{saving ? "Saving…" : "Save opening amount"}</button></section>
    <section className="gs-amount-summary" aria-label="HB account summary">{cards.map(([label, amount, Icon, tone]) => <button type="button" key={label} className={`gs-amount-card gs-amount-${tone}`} aria-pressed={activeCard === label} onClick={() => { setActiveCard(label); window.requestAnimationFrame(() => document.getElementById("hb-account-details")?.scrollIntoView({ behavior: "smooth", block: "start" })); }}><Icon size={19} /><span>{label}</span><strong>{money(amount)}</strong></button>)}</section>
    <p className="gs-amount-note">Available amount = opening amount + inward transactions − expenses. Each amount is counted once.</p>
    </>}
    {activeSection === "sales" && <>
    <section className="hb-sales-performance" aria-label="Sales invoice performance">
      <header className="hb-sales-performance-heading">
        <div><h2>Sales invoice performance</h2><span>Bill-wise profit and recorded cost by invoice date</span></div>
        <AccountDateFilters value={salesDateFilter} onChange={setSalesDateFilter} from={salesFrom} to={salesTo} onFromChange={setSalesFrom} onToChange={setSalesTo} label="Filter sales invoices by date" />
      </header>
      <div className="hb-sales-profit-summary">
        <article><div><TrendingUp size={18} /><span>Bill-wise profit</span></div><strong>{billProfitLoading ? "Loading..." : billProfitTotals ? money(billProfitTotals.profit) : salesDateFilter === "CUSTOM" && (!salesFrom || !salesTo) ? "Select dates" : "Unavailable"}</strong><small>{billProfitTotals ? "Across " + billProfitTotals.invoiceCount + " invoices with recorded costs" : "Gross profit on invoices in the selected period"}</small></article>
        <article><div><Package size={18} /><span>Sales cost (recorded purchase cost)</span></div><strong>{billProfitLoading ? "Loading..." : billProfitTotals ? money(billProfitTotals.purchaseCost) : salesDateFilter === "CUSTOM" && (!salesFrom || !salesTo) ? "Select dates" : "Unavailable"}</strong><small>{billProfitTotals ? "Cost recorded across " + billProfitTotals.costInvoiceCount + " invoices" : "Cost recorded on sales invoices in the selected period"}</small></article>
      </div>
    </section>
    </>}
    {activeSection === "account" && <>
    <section className="gs-cash-section" id="hb-account-details" aria-label="HB account transactions">
      <div className="gs-list-toolbar"><div><h2>{selectedExpenseCategory ? `${selectedExpenseCategory} expense transactions` : activeCard ? activeCard + " details" : historyTypeFilter === "EXPENSE" ? "Expense transactions" : "HB account transactions"}</h2><span>{visibleCount} {visibleCount === 1 ? "entry" : "entries"} · {activePeriodLabel}</span></div><div className="hb-account-toolbar-actions"><AccountDateFilters value={historyDateFilter} onChange={filter => { setHistoryDateFilter(filter); setHistoryTypeFilter(selectedExpenseCategory ? "EXPENSE" : "ALL"); }} from={historyFrom} to={historyTo} onFromChange={setHistoryFrom} onToChange={setHistoryTo} label="Filter HB transactions by date" />{activeCard && <button type="button" onClick={() => setActiveCard(null)}>Show all transactions</button>}<button type="button" className="hb-entry-form-toggle" aria-expanded={entryFormOpen} onClick={() => setEntryFormOpen(!entryFormOpen)}>{entryFormOpen ? "Hide entry form" : "Add transaction"}</button></div></div>
      <div className="hb-account-type-filter" role="group" aria-label="Choose transaction type"><span>Show:</span>{([{ value: "ALL", label: "All transactions" }, { value: "INWARD", label: "Amount inward" }, { value: "EXPENSE", label: "Expenses" }] as const).map(option => <button type="button" key={option.value} aria-pressed={historyTypeFilter === option.value} onClick={() => { setHistoryTypeFilter(option.value); if (option.value === "INWARD") setActiveCard("Amount inward"); else if (option.value === "EXPENSE") setActiveCard("Expenses"); else setActiveCard(null); }}>{option.label}</button>)}</div>
      <div className="hb-period-summary" aria-label={`${activePeriodLabel} transaction totals`}><span className="hb-period-summary-title">{activePeriodLabel} totals</span>{historyTypeFilter !== "EXPENSE" && <article><span>Amount inward</span><strong className="gs-profit-text">+{money(periodInward)}</strong></article>}{historyTypeFilter !== "INWARD" && <article><span>Expenses</span><strong className="gs-loss-text">−{money(periodExpenses)}</strong></article>}<article><span>{historyTypeFilter === "INWARD" ? "Net inward" : historyTypeFilter === "EXPENSE" ? "Total expenses" : "Net amount"}</span><strong className={periodNet < 0 ? "gs-loss-text" : "gs-profit-text"}>{money(historyTypeFilter === "EXPENSE" ? periodExpenses : periodNet)}</strong></article></div>
      {entryFormOpen && <form className="gs-cash-form hb-account-form" onSubmit={event => void saveEntry(event)}><fieldset disabled={loading || saving || savingEntry}><div className="gs-cash-kind" role="group" aria-label="Transaction type"><button type="button" aria-pressed={entryType === "INWARD"} onClick={() => setEntryType("INWARD")}>+ Amount inward</button><button type="button" aria-pressed={entryType === "EXPENSE"} onClick={() => setEntryType("EXPENSE")}>- Expense</button></div><div className={`gs-cash-fields hb-account-fields${entryType === "EXPENSE" ? " hb-has-category" : ""}`}><label>Date<input type="date" required value={entryDate} onChange={event => setEntryDate(event.target.value)} /></label><label>Amount (INR)<input type="number" required min="0.01" max="100000000" step="0.01" placeholder="0.00" value={entryAmount} onChange={event => setEntryAmount(event.target.value)} /></label>{entryType === "EXPENSE" && <label>Expense category<select required value={category} onChange={event => setCategory(event.target.value as typeof category)}>{hbExpenseCategories.map(option => <option key={option} value={option}>{option}</option>)}</select></label>}<label>Description<input required maxLength={500} placeholder={entryType === "INWARD" ? "e.g. Cash received, owner funds" : "e.g. Rent, transport or other expense"} value={description} onChange={event => setDescription(event.target.value)} /></label><button className="primary" type="submit">{savingEntry ? "Saving..." : editingId ? "Update transaction" : entryType === "INWARD" ? "Save inward" : "Save expense"}</button></div><p className="gs-cash-help">{entryType === "INWARD" ? "This receipt will be added to the available amount." : "This expense will be deducted from the available amount."}</p></fieldset></form>}
      <div className="gs-table-wrap"><table className="gs-table gs-cash-table"><thead><tr><th>Date</th><th>Type</th><th>Description</th><th className="gs-number">Amount</th><th aria-label="Actions"></th></tr></thead><tbody>
        {loading ? <tr><td colSpan={5} className="gs-empty-row">Loading transactions…</td></tr> : visibleCount === 0 ? <tr><td colSpan={5} className="gs-empty-row">{selectedExpenseCategory ? `No ${selectedExpenseCategory} expenses for ${activePeriodLabel.toLowerCase()}.` : activeCard ? `No ${activeCard.toLowerCase()} transactions yet.` : historyTypeFilter === "EXPENSE" ? `No expenses for ${activePeriodLabel.toLowerCase()}.` : "No HB account transactions yet."}</td></tr> : <>{showOpening && <tr><td>—</td><td>Opening amount</td><td>Starting HB account balance</td><td className="gs-number gs-profit-text">+{money(summary.openingAmount)}</td><td>—</td></tr>}{visibleEntries.map(entry => <tr key={entry.id}><td>{new Date(`${entry.date}T00:00:00`).toLocaleDateString("en-IN")}</td><td>{entry.type === "INWARD" ? "Amount inward" : "Expense"}{entry.type === "EXPENSE" && <small>{entry.category || "Other"}</small>}</td><td>{entry.description}</td><td className={`gs-number ${entry.type === "INWARD" ? "gs-profit-text" : "gs-loss-text"}`}>{entry.type === "INWARD" ? "+" : "−"}{money(entry.amount)}</td><td><EntryActions entry={entry} busy={savingEntry} onEdit={editEntry} onDelete={item => void deleteEntry(item)} /></td></tr>)}</>}
      </tbody></table></div>
    </section>
    </>}
  </section>;
}
