import { useEffect, useState } from "react";
import { ArrowLeft, IndianRupee, Landmark, Pencil, ReceiptText, Scissors, Shirt, Trash2, WalletCards } from "lucide-react";
import { api } from "../../api";
import { money } from "../../data";
import { normalizedStatus, statusLabel, type GroupShirtOrder, type GroupShirtAmountSummary, type GroupShirtPayment, type GroupShirtAccountEntry, type GroupShirtAccountType } from "./types";
import "./group-shirts.css";

const emptySummary: GroupShirtAmountSummary = {
  amountInward: 0, otherExpenses: 0, cashEntries: [],
  openingAmount: 0, availableAmount: 0, fabricPurchase: 0, vestiPurchase: 0,
  stitching: 0, productionCost: 0, shirtProfit: 0, transactions: [],
};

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
  const [savingEntry, setSavingEntry] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [payments, setPayments] = useState<GroupShirtPayment[]>([]);
  const [accountEntries, setAccountEntries] = useState<GroupShirtAccountEntry[]>([]);
  const [accountFormType, setAccountFormType] = useState<GroupShirtAccountType | null>(null);
  const [accountAmount, setAccountAmount] = useState("");
  const [accountRecipient, setAccountRecipient] = useState("");
  const [accountDate, setAccountDate] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  const [accountNote, setAccountNote] = useState("");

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

  function editEntry(entry: GroupShirtAmountSummary["cashEntries"][number]) {
    setEditingEntryId(entry.id); setEntryType(entry.type); setEntryAmount(String(entry.amount)); setEntryDate(entry.date); setDescription(entry.description); setError(""); setMessage("");
    document.querySelector(".gs-cash-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function deleteEntry(entry: GroupShirtAmountSummary["cashEntries"][number]) {
    if (!window.confirm(`Delete this transaction (${money(entry.amount)} — ${entry.description})?`)) return;
    setSavingEntry(true); setError(""); setMessage("");
    try { setSummary(await api.deleteGroupShirtCashEntry(entry.id)); if (editingEntryId === entry.id) { setEditingEntryId(null); setEntryAmount(""); setDescription(""); } setMessage("Transaction deleted and totals recalculated."); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to delete transaction."); }
    finally { setSavingEntry(false); }
  }

  async function saveAccountEntry(event: React.FormEvent) {
    event.preventDefault();
    if (!accountFormType || savingEntry) return;
    const amount = Number(accountAmount);
    if (!Number.isFinite(amount) || amount <= 0 || !accountRecipient.trim() || !accountDate) { setError("Enter a valid amount, recipient and date."); return; }
    setSavingEntry(true); setError(""); setMessage("");
    try {
      const row = await api.addGroupShirtAccountEntry({ type: accountFormType, amount, recipient: accountRecipient.trim(), date: accountDate, note: accountNote.trim() });
      setAccountEntries(entries => [row, ...entries]);
      setAccountAmount(""); setAccountRecipient(""); setAccountNote(""); setAccountFormType(null);
      setMessage("Account transaction saved.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save account transaction."); }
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
  const paymentTotals = payments.reduce((totals, payment) => ({ ...totals, [payment.method]: totals[payment.method] + payment.amount }), { CASH: 0, UPI: 0 });
  const accountTotals = accountEntries.reduce((totals, entry) => ({ ...totals, [entry.type]: totals[entry.type] + entry.amount }), { PROFIT: 0, PURCHASED: 0 });
  const orderCollections = Array.from(payments.reduce((map, payment) => {
    const row = map.get(payment.orderId) || { orderId: payment.orderId, date: payment.date, order: payment.order, cash: 0, upi: 0 };
    row[payment.method === "CASH" ? "cash" : "upi"] += payment.amount;
    if (payment.date > row.date) row.date = payment.date;
    if (!row.order && payment.order) row.order = payment.order;
    map.set(payment.orderId, row); return map;
  }, new Map<string, { orderId: string; date: string; order?: GroupShirtPayment["order"]; cash: number; upi: number }>()).values());

  return <section className="group-shirts gs-amount-page">
    <button type="button" className="gs-dashboard-back" onClick={onBack}><ArrowLeft size={16} /> Back to Group Shirts</button>
    <header className="gs-header"><div className="gs-heading-content"><span className="gs-heading-icon"><Landmark size={23} /></span><div><h1>Amount transactions</h1><p>Opening amount, order production costs and profit for this branch.</p></div></div></header>
    {error && <div className="gs-error" role="alert">{error}</div>}
    {message && <div className="gs-success" role="status">{message}</div>}

    {activeSection !== null && <button type="button" className="gs-dashboard-back gs-amount-section-back" onClick={() => onSectionChange(null)}><ArrowLeft size={16} /> Back to transaction types</button>}
    {activeSection === "cash" && <>
    <section className="gs-opening-card" aria-label="Opening amount">
      <div><span>Opening amount</span><small>Add the cash available for Group Shirts before order expenses.</small></div>
      <label><span className="sr-only">Opening amount</span><input type="number" min="0" step="0.01" value={openingAmount} disabled={loading || saving || savingEntry} onChange={event => setOpeningAmount(event.target.value)} /></label>
      <button type="button" className="primary" disabled={loading || saving || savingEntry} onClick={() => void saveOpeningAmount()}>{saving ? "Saving…" : "Save opening amount"}</button>
    </section>

    <section className="gs-amount-summary" aria-label="Amount summary">
      {cards.map(([label, amount, Icon, tone]) => <article key={label} className={`gs-amount-card gs-amount-${tone}`}><Icon size={19} /><span>{label}</span><strong>{money(amount)}</strong></article>)}
    </section>
    <p className="gs-amount-note">Available amount = opening amount + amount inward − paid fabric, vesti and stitching costs − other expenses. Shirt profit is sales subtotal minus production cost.</p>

    </>}
    {activeSection === null && <nav className="gs-amount-nav" aria-label="Choose amount transaction type">
      {([
        { id: "cash", title: "Amount Inward & Expenses", description: "Add or review inward amounts and other expenses.", icon: IndianRupee },
        { id: "production", title: "Production Transactions", description: "Review fabric, vesti, stitching costs and profit by order.", icon: Shirt },
        { id: "delivered", title: "Delivered Order Collections", description: "Review and edit delivered order Cash and UPI payments.", icon: ReceiptText },
      ] as const).map(({ id, title, description, icon: Icon }) => <button type="button" key={id} aria-pressed={activeSection === id} className={`gs-amount-nav-card ${activeSection === id ? "gs-amount-nav-active" : ""}`} onClick={() => onSectionChange(id)}><Icon size={20} /><span><strong>{title}</strong><small>{description}</small></span><span className="gs-amount-nav-open">{activeSection === id ? "Showing" : "Open"}</span></button>)}
    </nav>}

    {activeSection === "cash" && <section className="gs-cash-section" aria-label="Amount inward and other expenses">
      <div className="gs-list-toolbar"><div><h2>Amount inward &amp; other expenses</h2></div></div>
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
      <div className="gs-table-wrap"><table className="gs-table gs-cash-table"><thead><tr><th>Date</th><th>Type</th><th>Description</th><th className="gs-number">Amount</th><th>Actions</th></tr></thead>
        <tbody>{loading ? <tr><td colSpan={5} className="gs-empty-row">Loading entries…</td></tr> : summary.cashEntries.length === 0 ? <tr><td colSpan={5} className="gs-empty-row">No inward or other expense entries yet.</td></tr> : summary.cashEntries.map(entry => <tr key={entry.id}><td>{new Date(`${entry.date}T00:00:00`).toLocaleDateString("en-IN")}</td><td>{entry.type === "INWARD" ? "Amount inward" : "Other expense"}</td><td>{entry.description}</td><td className={`gs-number ${entry.type === "INWARD" ? "gs-profit-text" : "gs-loss-text"}`}>{entry.type === "INWARD" ? "+" : "−"}{money(entry.amount)}</td><td><button type="button" aria-label="Edit transaction" onClick={() => editEntry(entry)}><Pencil size={15} /></button> <button type="button" aria-label="Delete transaction" disabled={savingEntry} onClick={() => void deleteEntry(entry)}><Trash2 size={15} /></button></td></tr>)}</tbody>
      </table></div>
    </section>}

    {activeSection === "production" && <section className="gs-transaction-section"><div className="gs-list-toolbar"><div><h2>Production Transactions</h2><span>{summary.transactions.length} {summary.transactions.length === 1 ? "order" : "orders"}</span></div><strong>Total production cost: {money(summary.productionCost)}</strong></div>
      <div className="gs-table-wrap"><table className="gs-table gs-transaction-table"><thead><tr><th>Date</th><th>Order</th><th>Fabric</th><th>Vesti</th><th>Stitching</th><th>Cost</th><th>Profit</th><th>Status</th></tr></thead>
        <tbody>{loading ? <tr><td colSpan={8} className="gs-empty-row">Loading transactions…</td></tr> : summary.transactions.length === 0 ? <tr><td colSpan={8} className="gs-empty-row">No Group Shirt order costs yet.</td></tr> : summary.transactions.map(row => <tr key={row.id} className="gs-view-row" tabIndex={0} role="button" aria-label={`View ${row.groupName} order`} onClick={() => onViewOrder(row.id)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onViewOrder(row.id); } }}><td>{new Date(row.createdAt).toLocaleDateString("en-IN")}</td><td><strong>{row.groupName}</strong><small>{row.customerName}</small><small className="gs-transaction-mobile-date">{new Date(row.createdAt).toLocaleDateString("en-IN")}</small></td><td className="gs-number">{money(row.fabricPurchase)}</td><td className="gs-number">{money(row.vestiPurchase)}</td><td className="gs-number">{money(row.stitching)}</td><td className="gs-number gs-due">{money(row.productionCost)}</td><td className={`gs-number ${row.shirtProfit < 0 ? "gs-loss-text" : "gs-profit-text"}`}>{money(row.shirtProfit)}</td><td className="gs-transaction-status">{(() => { const status = orders.find(order => order.id === row.id)?.status; return status ? <span className={`gs-status-badge gs-status-${normalizedStatus(status).toLowerCase()}`}>{statusLabel(status)}</span> : <span>Unavailable</span>; })()}</td></tr>)}</tbody>
      </table></div>
    </section>}
    {activeSection === "delivered" && <section className="gs-delivered-ledger">
      <div className="gs-list-toolbar"><div><h2>Profit &amp; purchased amount accounts</h2><span>Record who each amount was paid to.</span></div></div>
      <div className="gs-account-cards">
        <article><span>Profit Amount Account</span><strong>{money(accountTotals.PROFIT)}</strong><button type="button" onClick={() => { setAccountFormType("PROFIT"); setError(""); }}>+ Add transaction</button></article>
        <article><span>Purchased Amount Account</span><strong>{money(accountTotals.PURCHASED)}</strong><button type="button" onClick={() => { setAccountFormType("PURCHASED"); setError(""); }}>+ Add transaction</button></article>
      </div>
      {accountFormType && <form className="gs-account-form" onSubmit={event => void saveAccountEntry(event)}><h3>{accountFormType === "PROFIT" ? "Profit Amount Account" : "Purchased Amount Account"}</h3><fieldset disabled={savingEntry}><label>Date<input type="date" required value={accountDate} onChange={event => setAccountDate(event.target.value)} /></label><label>Amount (₹)<input type="number" required min="0.01" step="0.01" value={accountAmount} onChange={event => setAccountAmount(event.target.value)} /></label><label>Paid to<input required maxLength={150} placeholder="Person or account name" value={accountRecipient} onChange={event => setAccountRecipient(event.target.value)} /></label><label>Details (optional)<input maxLength={500} placeholder="Payment purpose or reference" value={accountNote} onChange={event => setAccountNote(event.target.value)} /></label><div><button type="button" onClick={() => setAccountFormType(null)}>Cancel</button><button className="primary" type="submit">{savingEntry ? "Saving..." : "Save transaction"}</button></div></fieldset></form>}
      <div className="gs-list-toolbar"><div><h2>Account transaction history</h2><span>{accountEntries.length} {accountEntries.length === 1 ? "entry" : "entries"}</span></div></div>
      <div className="gs-table-wrap"><table className="gs-table"><thead><tr><th>Date</th><th>Account</th><th>Paid to</th><th>Details</th><th className="gs-number">Amount</th></tr></thead><tbody>{accountEntries.length === 0 ? <tr><td colSpan={5} className="gs-empty-row">No account transactions yet.</td></tr> : accountEntries.map(entry => <tr key={entry.id}><td>{new Date(`${entry.date}T00:00:00`).toLocaleDateString("en-IN")}</td><td>{entry.type === "PROFIT" ? "Profit Amount Account" : "Purchased Amount Account"}</td><td>{entry.recipient}</td><td>{entry.note || "—"}</td><td className="gs-number">{money(entry.amount)}</td></tr>)}</tbody></table></div>
      <div className="gs-list-toolbar"><div><h2>Delivered order collections</h2><span>{orderCollections.length} {orderCollections.length === 1 ? "order" : "orders"}</span></div></div><div className="gs-delivery-summary"><article><span>Cash collected</span><strong>{money(paymentTotals.CASH)}</strong></article><article><span>UPI collected</span><strong>{money(paymentTotals.UPI)}</strong></article><article><span>Total collections</span><strong>{money(paymentTotals.CASH + paymentTotals.UPI)}</strong></article></div><div className="gs-table-wrap"><table className="gs-table"><thead><tr><th>Date</th><th>Order / event</th><th>Customer</th><th className="gs-number">Cash</th><th className="gs-number">UPI</th><th className="gs-number">Total received</th><th>Action</th></tr></thead><tbody>{orderCollections.length === 0 ? <tr><td colSpan={7} className="gs-empty-row">Delivered orders with recorded payments will appear here.</td></tr> : orderCollections.map(row => <tr key={row.orderId} className="gs-view-row" onClick={() => onViewOrder(row.orderId)}><td>{new Date(`${row.date}T00:00:00`).toLocaleDateString("en-IN")}</td><td><strong>{row.order?.groupName}</strong></td><td>{row.order?.customerName}</td><td className="gs-number">{money(row.cash)}</td><td className="gs-number">{money(row.upi)}</td><td className="gs-number gs-profit-text">{money(row.cash + row.upi)}</td><td onClick={event => event.stopPropagation()}><button type="button" className="gs-edit-payment-button" onClick={() => onEditPayment(row.orderId)}><Pencil size={14} /> Edit payment</button></td></tr>)}</tbody></table></div>
    </section>}
  </section>;
}
