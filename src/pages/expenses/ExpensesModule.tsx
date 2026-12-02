import React, { useEffect, useState } from "react";
import { MoreVertical, Pencil, Trash2 } from "lucide-react";
import { useDismissibleDropdown } from "../../hooks/useDismissibleDropdown";
import { api } from "../../api";
import type { Expense } from "../../types";
import { Modal } from "../../App";
import { expenseDateRange, expensePeriods, filterExpenses, type ExpensePeriod } from "./expenseFilters";

function ExpenseActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const ref = useDismissibleDropdown(!!position, () => setPosition(null));
  useEffect(() => {
    if (!position) return;
    const close = () => setPosition(null);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [position]);
  const run = (action: () => void) => { setPosition(null); action(); };
  return <div ref={ref}>
    <button type="button" className="icon-button" aria-label="Expense actions" aria-haspopup="menu" aria-expanded={!!position} onClick={event => {
      const rect = event.currentTarget.getBoundingClientRect();
      setPosition(position ? null : { top: rect.bottom + 112 > window.innerHeight ? Math.max(8, rect.top - 108) : rect.bottom + 4, left: Math.max(8, rect.right - 180) });
    }}><MoreVertical size={18} /></button>
    {position && <div className="item-row-menu" style={position} role="menu" aria-label="Expense actions">
      <button type="button" role="menuitem" onClick={() => run(onEdit)}><Pencil size={16} />Edit</button>
      <button type="button" role="menuitem" style={{ color: "#ef4444" }} onClick={() => run(onDelete)}><Trash2 size={16} />Delete</button>
    </div>}
  </div>;
}

export function ExpensesModule({ notify, currentBranchId, upiOnly = false }: { notify: (msg: string) => void; currentBranchId?: string; upiOnly?: boolean }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [period, setPeriod] = useState<ExpensePeriod>("all");
  const [paidToFilter, setPaidToFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [category, setCategory] = useState("Shop Rent");
  const [amount, setAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState("Cash");
  const [paidTo, setPaidTo] = useState("");
  const [notes, setNotes] = useState("");
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split("T")[0]);
  const [saving, setSaving] = useState(false);

  const fetchExpenses = async () => {
    try {
      const res = await api.getExpenses();
      setExpenses(res || []);
    } catch {
      const local = localStorage.getItem("hb_expenses");
      if (local) setExpenses(JSON.parse(local));
    }
  };

  useEffect(() => { fetchExpenses(); }, [currentBranchId]);

  const openForm = (expense?: Expense) => {
    setEditingId(expense?.id ?? null);
    setCategory(expense?.category ?? "Shop Rent");
    setAmount(expense ? String(expense.amount) : "");
    setPaymentMode(upiOnly ? "UPI" : expense?.paymentMode ?? "Cash");
    setPaidTo(expense?.paidTo ?? "");
    setNotes(expense?.notes ?? "");
    setExpenseDate((expense?.expenseDate ?? new Date().toISOString()).split("T")[0]);
    setModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (saving) return;
    if (!Number.isFinite(amt) || amt <= 0) return notify("Please enter a valid expense amount.");
    setSaving(true);
    try {
      const data = {
        category,
        amount: amt,
        paymentMode,
        paidTo,
        notes,
        expenseDate: new Date(expenseDate).toISOString(),
      };
      if (editingId) await api.updateExpense(editingId, data);
      else await api.createExpense(data);
      notify(editingId ? "Expense updated successfully!" : "Expense recorded successfully!");
      setModalOpen(false);
      setAmount("");
      setNotes("");
      setPaidTo("");
      fetchExpenses();
    } catch (err: any) {
      notify(err.message || "Failed to record expense");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this expense entry?")) return;
    try {
      await api.deleteExpense(id);
      notify("Expense deleted");
      fetchExpenses();
    } catch {
      notify("Failed to delete expense");
    }
  };

  const categories = ["Shop Rent", "Electricity", "Tea/Refreshments", "Staff Advance", "Freight", "Shop Maintenance", "Printing & Stationery", "Other"];
  const range = expenseDateRange(period, fromDate, toDate);
  const invalidRange = !!(range.from && range.to && range.from > range.to);
  const filtered = filterExpenses(expenses, categoryFilter, paidToFilter, range).filter(expense => !upiOnly || expense.paymentMode === "UPI");
  const filteredTotal = filtered.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  const recipientNames = [...new Set(expenses.map(expense => expense.paidTo?.trim()).filter((name): name is string => !!name))].sort();

  const summaryCards = [
    { category: "All", label: "Total Expenses" },
    ...categories.map(category => ({ category, label: category === "Tea/Refreshments" ? "Tea / Refreshments" : category === "Freight" ? "Freight & Transport" : category })),
  ];

  return (
    <div style={{ padding: "0 4px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: "#0f172a" }}>{upiOnly ? "UPI Expenses" : "Store Expenses"}</h1>
          <small style={{ color: "#64748b" }}>{upiOnly ? "Record what you spend from money received through UPI." : "Track daily shop expenditures (Rent, Electricity, Tea, Staff Advance, Freight)"}</small>
        </div>
        <button className="primary-purple-btn" style={{ background: "#4f46e5", color: "#fff", border: "none", borderRadius: 8, padding: "10px 20px", font: "600 13px Manrope", cursor: "pointer" }} onClick={() => openForm()}>
          {upiOnly ? "+ Add UPI Expense" : "+ Add Store Expense"}
        </button>
      </div>

      <div className="expense-summary-row">
        {summaryCards.map(card => (
          <button key={card.category} type="button" className="summary-action expense-summary"
            aria-pressed={categoryFilter === card.category} onClick={() => setCategoryFilter(card.category)}>
            <span>{card.label}</span>
            <strong>{"₹"}{filtered.filter(x => card.category === "All" || x.category === card.category).reduce((sum, x) => sum + Number(x.amount || 0), 0).toLocaleString("en-IN")}</strong>
          </button>
        ))}
      </div>

      <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: "12px 16px", marginBottom: 16, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "#64748b" }}>Category Filter:</span>
        <select aria-label="Expense category filter" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} style={{ padding: "6px 12px", border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 13 }}>
          <option value="All">All Categories</option>
          {categories.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>Period
          <select value={period} onChange={e => setPeriod(e.target.value as ExpensePeriod)} style={{ padding: "6px 12px", border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 13 }}>
            {Object.entries(expensePeriods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {period === "custom" && <>
          <label>From <input type="date" value={fromDate} max={toDate || undefined} onChange={e => setFromDate(e.target.value)} /></label>
          <label>To <input type="date" value={toDate} min={fromDate || undefined} onChange={e => setToDate(e.target.value)} /></label>
        </>}
        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>Paid To
          <input type="search" list="expense-recipient-names" placeholder="Search recipient name" value={paidToFilter} onChange={e => setPaidToFilter(e.target.value)} style={{ padding: "6px 12px", border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 13, maxWidth: "100%" }} />
          <datalist id="expense-recipient-names">{recipientNames.map(name => <option key={name} value={name} />)}</datalist>
        </label>
        <button type="button" className="btn-secondary" onClick={() => { setCategoryFilter("All"); setPeriod("all"); setPaidToFilter(""); setFromDate(""); setToDate(""); }}>Clear Filters</button>
        <div style={{ flexBasis: "100%", color: "#64748b", fontSize: 13 }} aria-live="polite">
          {invalidRange ? <span role="alert" style={{ color: "#dc2626" }}>From date must be on or before To date.</span> : <>
            {expensePeriods[period]}{range.from || range.to ? ` · ${range.from || "Beginning"} to ${range.to || "Latest"}` : ""}
            {" · "}{categoryFilter === "All" ? "All Categories" : categoryFilter}{paidToFilter.trim() ? ` · Paid To contains: ${paidToFilter.trim()}` : ""}
            {" · "}{filtered.length} entries · <strong style={{ color: "#0f172a" }}>Filtered Total: ₹{filteredTotal.toLocaleString("en-IN")}</strong>
            <div style={{ marginTop: 4 }}>Summary cards and entries reflect the selected filters.</div>
          </>}
        </div>
      </div>

      <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textTransform: "uppercase", fontSize: 11, fontWeight: 700, color: "#64748b" }}>
              <th style={{ padding: "12px 16px", textAlign: "left" }}>Date</th>
              <th style={{ padding: "12px 16px", textAlign: "left" }}>Category</th>
              <th style={{ padding: "12px 16px", textAlign: "left" }}>Paid To</th>
              <th style={{ padding: "12px 16px", textAlign: "left" }}>Payment Mode</th>
              <th style={{ padding: "12px 16px", textAlign: "left" }}>Notes</th>
              <th style={{ padding: "12px 16px", textAlign: "right" }}>Amount (₹)</th>
              <th style={{ padding: "12px 16px", width: 50 }}></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={7} style={{ padding: 32, textAlign: "center", color: "#64748b" }}>No expense entries found.</td></tr>
            ) : (
              filtered.map(x => (
                <tr key={x.id} style={{ borderBottom: "1px solid #f1f5f9", fontSize: 13 }}>
                  <td style={{ padding: "14px 16px", color: "#64748b" }}>{new Date(x.expenseDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</td>
                  <td style={{ padding: "14px 16px" }}><span style={{ background: "#eef2ff", color: "#4f46e5", padding: "3px 8px", borderRadius: 6, fontWeight: 600, fontSize: 12 }}>{x.category}</span></td>
                  <td style={{ padding: "14px 16px" }}>{x.paidTo || "-"}</td>
                  <td style={{ padding: "14px 16px" }}>{x.paymentMode}</td>
                  <td style={{ padding: "14px 16px", color: "#64748b" }}>{x.notes || "-"}</td>
                  <td style={{ padding: "14px 16px", textAlign: "right", fontWeight: 700, color: "#ef4444" }}>₹{Number(x.amount).toLocaleString("en-IN")}</td>
                  <td style={{ padding: "14px 16px", textAlign: "center" }}>
                    <ExpenseActions onEdit={() => openForm(x)} onDelete={() => handleDelete(x.id)} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <Modal title={editingId ? `Edit ${upiOnly ? "UPI" : "Store"} Expense` : `Record ${upiOnly ? "UPI" : "Store"} Expense`} onClose={() => { if (!saving) setModalOpen(false); }}>
          <form onSubmit={handleCreate} style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label>Expense Category
                <select value={category} onChange={e => setCategory(e.target.value)} style={{ width: "100%", padding: 8, borderRadius: 6, border: "1px solid #cbd5e1", marginTop: 4 }}>
                  {categories.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label>Amount (₹)
                <input type="number" required min={1} value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" style={{ width: "100%", padding: 8, borderRadius: 6, border: "1px solid #cbd5e1", marginTop: 4 }} />
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label>Payment Mode
                <select value={paymentMode} disabled={upiOnly} onChange={e => setPaymentMode(e.target.value)} style={{ width: "100%", padding: 8, borderRadius: 6, border: "1px solid #cbd5e1", marginTop: 4 }}>
                  {upiOnly ? <option value="UPI">UPI</option> : <><option value="Cash">Cash</option><option value="Bank Account">Bank Account</option><option value="UPI">UPI</option></>}
                </select>
              </label>
              <label>Expense Date
                <input type="date" value={expenseDate} onChange={e => setExpenseDate(e.target.value)} style={{ width: "100%", padding: 8, borderRadius: 6, border: "1px solid #cbd5e1", marginTop: 4 }} />
              </label>
            </div>

            <label>Paid To (Recipient / Vendor Name)
              <input type="text" value={paidTo} onChange={e => setPaidTo(e.target.value)} placeholder="e.g. Building Landlord, Electricity Board, Staff Name" style={{ width: "100%", padding: 8, borderRadius: 6, border: "1px solid #cbd5e1", marginTop: 4 }} />
            </label>

            <label>Notes / Particulars
              <input type="text" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Additional expense notes" style={{ width: "100%", padding: 8, borderRadius: 6, border: "1px solid #cbd5e1", marginTop: 4 }} />
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 12 }}>
              <button type="button" className="btn-secondary" disabled={saving} onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-purple-btn" style={{ background: "#4f46e5", color: "#fff", border: "none", borderRadius: 8, padding: "10px 20px" }} disabled={saving}>
                {saving ? "Saving..." : editingId ? "Update Expense" : "Save Expense"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
