import { useEffect, useState } from "react";
import { ArrowLeft, IndianRupee, Landmark, MoreVertical, Pencil, ReceiptText, Scissors, Shirt, Trash2, WalletCards } from "lucide-react";
import { useDismissibleDropdown } from "../../hooks/useDismissibleDropdown";
import { api } from "../../api";
import { money } from "../../data";
import type { GroupShirtAmountSummary, GroupShirtCashEntry } from "./types";
import "./group-shirts.css";

const emptySummary: GroupShirtAmountSummary = {
  amountInward: 0, otherExpenses: 0, cashEntries: [],
  openingAmount: 0, availableAmount: 0, fabricPurchase: 0, vestiPurchase: 0,
  stitching: 0, productionCost: 0, shirtProfit: 0, transactions: [],
};

function CashEntryActions({ entry, busy, onEdit, onDelete }: { entry: GroupShirtCashEntry; busy: boolean; onEdit: (entry: GroupShirtCashEntry) => void; onDelete: (entry: GroupShirtCashEntry) => void }) {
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

export function GroupShirtAmountTransactions({ onBack, onViewOrder }: { onBack: () => void; onViewOrder: (id: string) => void }) {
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
  const [savingEntry, setSavingEntry] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [activeSummaryCard, setActiveSummaryCard] = useState<string | null>(null);

  async function saveEntry(event: React.FormEvent) {
    event.preventDefault();
    if (savingEntry) return;
    const amount = Number(entryAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000 || !description.trim() || !entryDate) {
      setError("Enter a valid positive amount, date and description."); return;
    }
    setSavingEntry(true); setError(""); setMessage("");
    try {
      const payload = { type: entryType, amount, date: entryDate, description: description.trim() };
      setSummary(editingEntryId ? await api.updateGroupShirtCashEntry(editingEntryId, payload) : await api.addGroupShirtCashEntry(payload));
      setEntryAmount(""); setDescription(""); setEditingEntryId(null);
      setMessage(editingEntryId ? "Transaction updated and totals recalculated." : entryType === "INWARD" ? "Amount inward saved and added to available amount." : "Other expense saved and deducted from available amount.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save entry."); }
    finally { setSavingEntry(false); }
  }

  function editEntry(entry: GroupShirtCashEntry) {
    setEditingEntryId(entry.id); setEntryType(entry.type); setEntryAmount(String(entry.amount)); setEntryDate(entry.date); setDescription(entry.description); setError(""); setMessage("");
    document.querySelector(".gs-cash-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function deleteEntry(entry: GroupShirtCashEntry) {
    if (!window.confirm(`Delete this ${entry.type === "INWARD" ? "inward amount" : "other expense"} transaction (${money(entry.amount)} — ${entry.description})? This will permanently remove it and recalculate the totals.`)) return;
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
      const next = await api.groupShirtAmountTransactions();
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
  const cashCard = activeSummaryCard === "Available amount" || activeSummaryCard === "Amount inward" || activeSummaryCard === "Other expenses";
  const visibleCashEntries = summary.cashEntries.filter(entry => !activeSummaryCard || activeSummaryCard === "Available amount" || activeSummaryCard === (entry.type === "INWARD" ? "Amount inward" : "Other expenses"));
  const showOpeningEntry = summary.openingAmount > 0 && (!activeSummaryCard || activeSummaryCard === "Available amount" || activeSummaryCard === "Amount inward");
  const visibleCashCount = visibleCashEntries.length + (showOpeningEntry ? 1 : 0);
  const visibleOrderTransactions = summary.transactions.filter(row => !activeSummaryCard || activeSummaryCard === "Available amount" || activeSummaryCard === "Fabric purchase" && row.fabricPurchase > 0 || activeSummaryCard === "Vesti purchase" && row.vestiPurchase > 0 || activeSummaryCard === "Stitching" && row.stitching > 0 || activeSummaryCard === "Shirt profit" && row.shirtProfit !== 0);
  function openCardDetails(label: string) {
    setActiveSummaryCard(label);
    window.requestAnimationFrame(() => document.getElementById(label === "Available amount" || label === "Amount inward" || label === "Other expenses" ? "gs-cash-details" : "gs-order-details")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  function clearCardDetails() { setActiveSummaryCard(null); }

  return <section className="group-shirts gs-amount-page">
    <button type="button" className="gs-dashboard-back" onClick={onBack}><ArrowLeft size={16} /> Back to Group Shirts</button>
    <header className="gs-header"><div className="gs-heading-content"><span className="gs-heading-icon"><Landmark size={23} /></span><div><h1>Group Shirt Amount Transactions</h1><p>Opening amount, order production costs and profit for this branch.</p></div></div></header>
    {error && <div className="gs-error" role="alert">{error}</div>}
    {message && <div className="gs-success" role="status">{message}</div>}

    <section className="gs-opening-card" aria-label="Opening amount">
      <div><span>Opening amount</span><small>Add the cash available for Group Shirts before order expenses.</small></div>
      <label><span className="sr-only">Opening amount</span><input type="number" min="0" step="0.01" value={openingAmount} disabled={loading || saving || savingEntry} onChange={event => setOpeningAmount(event.target.value)} /></label>
      <button type="button" className="primary" disabled={loading || saving || savingEntry} onClick={() => void saveOpeningAmount()}>{saving ? "Saving…" : "Save opening amount"}</button>
    </section>

    <section className="gs-amount-summary" aria-label="Amount summary">
      {cards.map(([label, amount, Icon, tone]) => <button type="button" key={label} className={`gs-amount-card gs-amount-${tone}`} aria-pressed={activeSummaryCard === label} onClick={() => openCardDetails(label)} title={`Show ${label.toLowerCase()} transactions`}><Icon size={19} /><span>{label}</span><strong>{money(amount)}</strong></button>)}
    </section>
    <p className="gs-amount-note">Amount inward includes the opening amount and inward entries. Available amount = amount inward − paid fabric, vesti and stitching costs − other expenses. Shirt profit is sales subtotal minus production cost.</p>

    <section className="gs-cash-section" id="gs-cash-details" aria-label="Amount inward and other expenses">
      <div className="gs-list-toolbar"><div><h2>{cashCard && activeSummaryCard ? `${activeSummaryCard} transactions` : "Amount inward & other expenses"}</h2>{activeSummaryCard && cashCard && <span>{visibleCashCount} matching {visibleCashCount === 1 ? "entry" : "entries"}</span>}</div>{activeSummaryCard && cashCard && <button type="button" onClick={clearCardDetails}>Show all entries</button>}</div>
      <form className="gs-cash-form" onSubmit={event => void saveEntry(event)}>
        <fieldset disabled={loading || saving || savingEntry}>
          <div className="gs-cash-kind" role="group" aria-label="Entry type">
            <button type="button" aria-pressed={entryType === "INWARD"} onClick={() => setEntryType("INWARD")}>+ Amount inward</button>
            <button type="button" aria-pressed={entryType === "EXPENSE"} onClick={() => setEntryType("EXPENSE")}>− Other expense</button>
          </div>
          <div className="gs-cash-fields">
            <label>Date<input type="date" required value={entryDate} onChange={event => setEntryDate(event.target.value)} /></label>
            <label>Amount (₹)<input type="number" required min="0.01" max="100000000" step="0.01" placeholder="0.00" value={entryAmount} onChange={event => setEntryAmount(event.target.value)} /></label>
            <label>Description<input required maxLength={500} placeholder={entryType === "INWARD" ? "e.g. Additional funds from owner" : "e.g. Packing, travel or other expenses"} value={description} onChange={event => setDescription(event.target.value)} /></label>
            <button className="primary" type="submit">{savingEntry ? "Saving…" : editingEntryId ? "Update transaction" : entryType === "INWARD" ? "Save inward" : "Save expense"}</button>
            {editingEntryId && <button type="button" disabled={savingEntry} onClick={() => { setEditingEntryId(null); setEntryAmount(""); setDescription(""); }}>Cancel edit</button>}
          </div>
          <p className="gs-cash-help">{entryType === "INWARD" ? "This amount will be added to the available amount." : "This amount will be deducted from the available amount. Enter only expenses not already included in production costs."}</p>
        </fieldset>
      </form>
      <div className="gs-table-wrap"><table className="gs-table gs-cash-table"><thead><tr><th>Date</th><th>Type</th><th>Description</th><th className="gs-number">Amount</th><th aria-label="Actions"></th></tr></thead>
        <tbody>{loading ? <tr><td colSpan={5} className="gs-empty-row">Loading entries…</td></tr> : visibleCashCount === 0 ? <tr><td colSpan={5} className="gs-empty-row">{activeSummaryCard ? `No ${activeSummaryCard.toLowerCase()} transactions yet.` : "No inward or other expense entries yet."}</td></tr> : <>{showOpeningEntry && <tr><td>—</td><td>Opening amount</td><td>Initial Group Shirt balance</td><td className="gs-number gs-profit-text">+{money(summary.openingAmount)}</td><td>—</td></tr>}{visibleCashEntries.map(entry => <tr key={entry.id}><td>{new Date(`${entry.date}T00:00:00`).toLocaleDateString("en-IN")}</td><td>{entry.type === "INWARD" ? "Amount inward" : "Other expense"}</td><td>{entry.description}</td><td className={`gs-number ${entry.type === "INWARD" ? "gs-profit-text" : "gs-loss-text"}`}>{entry.type === "INWARD" ? "+" : "−"}{money(entry.amount)}</td><td><CashEntryActions entry={entry} busy={savingEntry} onEdit={editEntry} onDelete={entry => void deleteEntry(entry)} /></td></tr>)}</>}</tbody>
      </table></div>
    </section>

    <section className="gs-transaction-section" id="gs-order-details"><div className="gs-list-toolbar"><div><h2>{activeSummaryCard && !cashCard ? `${activeSummaryCard} transactions` : "Transactions"}</h2><span>{activeSummaryCard && !cashCard ? `${visibleOrderTransactions.length} matching ${visibleOrderTransactions.length === 1 ? "order" : "orders"}` : `${summary.transactions.length} ${summary.transactions.length === 1 ? "order" : "orders"}`}</span></div><div>{activeSummaryCard && !cashCard && <button type="button" onClick={clearCardDetails}>Show all transactions</button>}<strong>Total production cost: {money(summary.productionCost)}</strong></div></div>
      <div className="gs-table-wrap"><table className="gs-table gs-transaction-table"><thead><tr><th>Date</th><th>Event / customer</th><th>Fabric</th><th>Vesti</th><th>Stitching</th><th>Production cost</th><th>Profit</th></tr></thead>
        <tbody>{loading ? <tr><td colSpan={7} className="gs-empty-row">Loading transactions…</td></tr> : visibleOrderTransactions.length === 0 ? <tr><td colSpan={7} className="gs-empty-row">{activeSummaryCard ? `No ${activeSummaryCard.toLowerCase()} transactions yet.` : "No Group Shirt order costs yet."}</td></tr> : visibleOrderTransactions.map(row => <tr key={row.id} className="gs-view-row" tabIndex={0} role="button" aria-label={`View ${row.groupName} order`} onClick={() => onViewOrder(row.id)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onViewOrder(row.id); } }}><td>{new Date(row.createdAt).toLocaleDateString("en-IN")}</td><td><strong>{row.groupName}</strong><small>{row.customerName}</small></td><td className="gs-number">{money(row.fabricPurchase)}</td><td className="gs-number">{money(row.vestiPurchase)}</td><td className="gs-number">{money(row.stitching)}</td><td className="gs-number gs-due">{money(row.productionCost)}</td><td className={`gs-number ${row.shirtProfit < 0 ? "gs-loss-text" : "gs-profit-text"}`}>{money(row.shirtProfit)}</td></tr>)}</tbody>
      </table></div>
    </section>
  </section>;
}
