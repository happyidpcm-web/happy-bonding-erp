import { useEffect, useState } from "react";
import { Shirt, ArrowRight } from "lucide-react";
import { api } from "../../api";
import { money } from "../../data";
import * as XLSX from "xlsx";
import { normalizedStatus, statusLabel, orderDateTime, orderAmounts, productionAmounts, type GroupShirtOrder } from "./types";
import "./group-shirt-report.css";

export function GroupShirtReport({ compact = false, onBack, onOpenOrders }: { compact?: boolean; onBack?: () => void; onOpenOrders?: () => void }) {
  const [orders, setOrders] = useState<GroupShirtOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [status, setStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const branchId = api.currentBranchId();
  useEffect(() => {
    let active = true;
    setOrders([]); setLoading(true); setError("");
    const load = async () => {
      try { const rows = await api.groupShirtOrders(); if (active) { setOrders(rows); setError(""); } }
      catch (err) { if (active) setError(err instanceof Error ? err.message : "Unable to load group shirt orders"); }
      finally { if (active) setLoading(false); }
    };
    void load();
    const refresh = () => { void load(); };
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [branchId, reload]);
  if (compact) {
    const count = (value: string) => orders.filter(order => normalizedStatus(order.status) === value).length;
    return <button type="button" className="gsr-dashboard-card" onClick={onOpenOrders}>
      <span className="gsr-dashboard-icon"><Shirt size={23} /></span>
      <span className="gsr-dashboard-copy"><span>Group Shirt Orders</span><strong>{loading ? "Loading..." : error ? "Open orders" : `${orders.length.toLocaleString("en-IN")} orders`}</strong><small>{error ? "Open orders to retry" : "Create, track and manage delivery status"}</small></span>
      <span className="gsr-dashboard-counts" aria-label="Group shirt order status summary"><span><small>Processing</small><b>{loading ? "-" : count("PROCESSING")}</b></span><span><small>Ready for Delivery</small><b>{loading ? "-" : count("COMPLETED")}</b></span><span><small>Delivered</small><b>{loading ? "-" : count("DELIVERED")}</b></span></span>
      <span className="gsr-dashboard-open">Open orders <ArrowRight size={18} aria-hidden="true" /></span>
    </button>;
  }
  const orderDate = (date: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(date));
  const invalidRange = !!(from && to && from > to);
  const periodOrders = orders.filter(order => {
    const date = orderDate(order.orderDate || order.createdAt);
    return !invalidRange && (!from || date >= from) && (!to || date <= to) && (order.orderNumber + " " + order.groupName + " " + order.customerName + " " + order.phone).toLowerCase().includes(search.toLowerCase());
  });
  const filtered = periodOrders.filter(order => status === "ALL" || normalizedStatus(order.status) === status);
  const rows = filtered.map(order => ({ order, amounts: orderAmounts(order), costs: productionAmounts(order) }));
  const totals = rows.reduce((sum, row) => ({ total: sum.total + row.amounts.total, advance: sum.advance + row.order.advance, balance: sum.balance + row.amounts.balance, production: sum.production + row.costs.production, profit: sum.profit + row.costs.profit }), { total: 0, advance: 0, balance: 0, production: 0, profit: 0 });
  function download() {
    const data = rows.map(({ order, amounts, costs }) => ({ "Order ID": order.orderNumber, "Order date": orderDate(order.orderDate || order.createdAt), "Created at (IST)": orderDateTime(order.createdAt), "Ready for Delivery at (IST)": orderDateTime(order.readyToDeliverAt), "Delivered at (IST)": orderDateTime(order.deliveredAt), Event: order.groupName, Customer: order.customerName, Phone: order.phone, "Delivery date": order.deliveryDate, Status: statusLabel(order.status), "Shirt quantity": amounts.quantity, "Vesti quantity sold": order.vestiQuantity, "Vesti sales amount": amounts.vesti, "Other accessories quantity": order.otherAccessoriesQuantity || 0, "Other accessories rate": order.otherAccessoriesRate || 0, "Other accessories amount": amounts.otherAccessories, "Vesti purchase quantity": order.vestiPurchaseQuantity, "Vesti purchase cost": costs.vestiPurchase, Subtotal: amounts.subtotal, Discount: order.discount, "Net sales amount": amounts.total, Advance: order.advance, Balance: amounts.balance, "Fabric purchase": costs.fabricPurchase, "Stitching cost": costs.stitching, "Other production cost": costs.otherProduction, "Production cost": costs.production, "Profit after discount": costs.profit }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(data), "Group Shirts");
    XLSX.writeFile(workbook, "group-shirts-report.xlsx");
  }
  return <section className="card gsr">
    <header className="gsr-heading"><div>{onBack && <button type="button" className="secondary" onClick={onBack}>Back to reports</button>}<h2>{compact ? "Group Shirt Orders" : "Group Shirts Report"}</h2><p>{compact ? "Current branch ? All dates ? Latest orders" : "Current branch ? Filter by order creation date"}</p></div>
      {compact ? <button type="button" className="secondary" onClick={onOpenOrders}>View all orders</button> : <button type="button" className="secondary" disabled={loading || !!error || !rows.length} onClick={download}>Download Excel</button>}
    </header>
    {!compact && <div className="gsr-filters"><label>From date<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label>To date<input type="date" min={from || undefined} value={to} onChange={e => setTo(e.target.value)} /></label><label>Search orders<input placeholder="Event, customer or phone" value={search} onChange={e => setSearch(e.target.value)} /></label><button type="button" className="secondary" onClick={() => { setFrom(""); setTo(""); setSearch(""); setStatus("ALL"); }}>Reset filters</button></div>}
    {invalidRange && <p role="alert">To date must be on or after From date.</p>}
    {loading ? <p role="status">Loading group shirt orders...</p> : error ? <p role="alert">{error} <button type="button" onClick={() => setReload(value => value + 1)}>Retry</button></p> : <>
      <div className="gsr-counts">{[{ value: "ALL", label: "Total orders" }, { value: "PROCESSING", label: "Pending" }, { value: "COMPLETED", label: "Ready for Delivery" }, { value: "DELIVERED", label: "Delivered" }].map(item => <button type="button" key={item.value} aria-pressed={status === item.value} onClick={() => setStatus(item.value)}><span>{item.label}</span><strong>{periodOrders.filter(order => item.value === "ALL" || normalizedStatus(order.status) === item.value).length}</strong></button>)}</div>
      <div className="gsr-totals">{[["Order amount", totals.total], ["Advance", totals.advance], ["Remaining amount", totals.balance], ...(!compact ? [["Production cost", totals.production], ["Profit after discount", totals.profit]] : [])].map(([label, amount]) => <div key={label}><span>{label}</span><strong>{money(Number(amount))}</strong></div>)}</div>
      <div className="table-scroll"><table><thead><tr><th>Event / Order ID</th><th>Customer</th><th>Delivery date</th><th className="right">Total shirts</th><th className="right">Vesti qty</th><th>Status</th><th className="right">Total</th><th className="right">Advance</th><th className="right">Balance</th>{!compact && <><th className="right">Production cost</th><th className="right">Profit after discount</th></>}</tr></thead><tbody>{(compact ? rows.slice(0, 5) : rows).map(({ order, amounts, costs }) => <tr key={order.id}><td><strong>{order.groupName}</strong><small className="gs-order-time">{order.orderNumber}</small>{!compact && <small className="gs-order-time">Ordered: {orderDateTime(order.orderDate || order.createdAt)} IST</small>}</td><td>{order.customerName}</td><td>{order.deliveryDate}</td><td className="right">{amounts.quantity}</td><td className="right">{order.vestiQuantity || 0}</td><td>{statusLabel(order.status)}{!compact && <><small className="gs-order-time">Ready: {orderDateTime(order.readyToDeliverAt)}</small><small className="gs-order-time">Delivered: {orderDateTime(order.deliveredAt)}</small></>}</td><td className="right">{money(amounts.total)}</td><td className="right">{money(order.advance)}</td><td className="right">{money(amounts.balance)}</td>{!compact && <><td className="right">{money(costs.production)}</td><td className="right">{money(costs.profit)}</td></>}</tr>)}{!rows.length && <tr><td colSpan={compact ? 9 : 11}>No group shirt orders match these filters.</td></tr>}</tbody></table></div>
      <p className="gsr-note">{compact ? "Showing " + Math.min(rows.length, 5) + " of " + rows.length + " matching orders. " : "Profit after discount = net sales minus production cost. "}Group orders are tracked separately from sales invoices.</p>
    </>}
  </section>;
}
