import { useEffect, useRef, useState } from "react";
import { Plus, Shirt, ArrowLeft, MoreVertical, Eye, Pencil, Archive, Trash2, Search, ChevronDown, X } from "lucide-react";
import { useDismissibleDropdown } from "../../hooks/useDismissibleDropdown";
import { api } from "../../api";
import { money } from "../../data";
import { orderStatuses, normalizedStatus, statusLabel, orderDateTime, productionPaymentStatuses, productionPaymentStatusLabel, stitchingPaymentStatuses, stitchingPaymentStatusLabel, type GroupShirtStatus, type ProductionPaymentStatus, type StitchingPaymentStatus, type GroupShirtCostType, outstandingProductionAmounts, adultSizes, shirtSizes, sizeLabel, sleeveQuantities, orderAmounts, productionAmounts, type GroupShirtInput, type GroupShirtOrder, type GroupShirtPaymentInput } from "./types";
import "./group-shirts.css";

const localDate = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const localDateTime = (date = new Date()) => `${date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}T${new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date)}`;
const emptyOrder = (): GroupShirtInput => ({ groupName: "", customerName: "", phone: "", orderDate: localDate(), deliveryDate: "", fabric: "", colour: "", sleeve: "Half sleeve", printing: "", notes: "", photo: "", shirtRate: 0, discount: 0, vestiQuantity: 0, vestiRate: 0, otherAccessoriesQuantity: 0, otherAccessoriesRate: 0, vestiPurchaseQuantity: 0, vestiPurchaseRate: 0, fabricPaymentStatus: "PENDING", vestiPaymentStatus: "PENDING", stitchingPaymentStatus: "PENDING", advance: 0, advanceCash: 0, advanceUpi: 0, advancePaymentDate: localDate(), advancePaymentAt: localDateTime(), advanceReference: "", lines: shirtSizes.map(size => ({ size, quantity: 0, halfSleeveQuantity: 0, fullSleeveQuantity: 0, rate: 0, photo: "" })) });
const emptyCost = () => ({ type: "FABRIC" as GroupShirtCostType, supplier: "", description: "", quantity: 0, unit: "metres", amount: 0, purchaseAt: localDateTime(), invoiceReference: "", notes: "", paidAmount: 0, method: "CASH" as "CASH" | "UPI", paidAt: localDateTime(), reference: "" });

async function readPhoto(file: File): Promise<string> {
  if (file.size > 10 * 1024 * 1024) throw new Error("Choose a photo under 10 MB.");
  const isHeic = /\.(heic|heif)$/i.test(file.name) || ["image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence"].includes(file.type.toLowerCase());
  const isSupported = ["image/jpeg", "image/png", "image/webp"].includes(file.type.toLowerCase());
  if (!isHeic && !isSupported) throw new Error("Choose a JPG, PNG, WebP or HEIC photo under 10 MB.");
  let source: Blob = file;
  if (isHeic) {
    try {
      const { default: convertHeic } = await import("heic2any");
      const converted = await convertHeic({ blob: file, toType: "image/jpeg", quality: 0.9 });
      source = Array.isArray(converted) ? converted[0] : converted;
    } catch {
      throw new Error("This HEIC photo could not be converted. Please choose another photo or save it as JPG.");
    }
  }
  const url = URL.createObjectURL(source);
  try {
    const image = new Image(); image.src = url;
    try { await image.decode(); } catch { throw new Error("This photo could not be read. Please choose a JPG, PNG or WebP image."); }
    const scale = Math.min(1, 1000 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas"); canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
    const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("Unable to process photo.");
    ctx.fillStyle = "white"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL("image/jpeg", 0.75);
    if (result.length > 700000) throw new Error("Photo is too detailed. Please choose a smaller photo.");
    return result;
  } finally { URL.revokeObjectURL(url); }
}
function StatusPicker({ label, value, options, disabled, onChange }: { label: string; value: string; options: { value: string; label: string }[]; disabled?: boolean; onChange: (value: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <div className="gs-status-picker"><span>{label}</span><button type="button" disabled={disabled} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}><span>{options.find(option => option.value === value)?.label}</span><ChevronDown size={14} aria-hidden="true" /></button>
    <dialog ref={dialog} className="gs-status-dialog" aria-label={label + " status"} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <header><h2>{label} status</h2><button type="button" aria-label="Close status choices" onClick={() => dialog.current?.close()}><X size={16} /></button></header>
      <div className="gs-status-options">{options.map(option => <button type="button" key={option.value} aria-pressed={value === option.value} onClick={() => { dialog.current?.close(); onChange(option.value); }}><span>{option.label}</span><span className="gs-choice-dot" aria-hidden="true" /></button>)}</div>
    </dialog>
  </div>;
}

function Photo({ value, onChange, label }: { value: string; onChange?: (value: string) => void; label: string }) {
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  return <div className="gs-photo">
    {value && <a href={value} target="_blank" rel="noreferrer"><img src={value} alt={label} /></a>}
    {onChange && <><span className="gs-photo-title">{busy ? "Processing photo..." : label}</span><div className="gs-photo-options">{([['Gallery', false], ['Camera', true]] as const).map(([source, capture]) => <label key={source} className="gs-photo-source">{source}<input aria-label={source + ': ' + label} type="file" accept={capture ? "image/*" : "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"} capture={capture ? "environment" : undefined} disabled={busy} onChange={async e => {
      const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
      setBusy(true); setError(""); try { onChange(await readPhoto(file)); } catch (err) { setError(err instanceof Error ? err.message : "Photo upload failed"); } finally { setBusy(false); }
    }} /></label>)}</div>{value && <button type="button" onClick={() => onChange("")}>Remove photo</button>}</>}
    {error && <small role="alert">{error}</small>}
  </div>;
}

function OrderActions({ order, onOpen, onDelete, onPermanentlyDelete, busy }: { order: GroupShirtOrder; onDelete: (order: GroupShirtOrder) => void; onPermanentlyDelete: (order: GroupShirtOrder) => void; busy: boolean; onOpen: (order: GroupShirtOrder, mode: "view" | "edit") => void }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open]);
  const ref = useDismissibleDropdown(open, () => setOpen(false));
  return <div className="gs-actions" ref={ref}>
    <button type="button" disabled={busy} aria-label={`Actions for ${order.groupName}`} aria-expanded={open} onClick={event => { const rect = event.currentTarget.getBoundingClientRect(); const height = 190; setPosition({ left: Math.max(8, Math.min(rect.right - 180, window.innerWidth - 188)), top: Math.max(8, rect.bottom + height + 8 <= window.innerHeight ? rect.bottom + 4 : rect.top - height - 4) }); setOpen(!open); }}><MoreVertical size={20} /></button>
    {open && <div className="gs-action-menu" style={{ position: "fixed", top: position.top, left: position.left, right: "auto", width: 180, boxSizing: "border-box", zIndex: 1000 }}><button type="button" onClick={() => { setOpen(false); onOpen(order, "view"); }}><Eye size={16} /> View</button><button type="button" onClick={() => { setOpen(false); onOpen(order, "edit"); }}><Pencil size={16} /> Edit</button><button type="button" style={{ color: "#c31332" }} onClick={() => { setOpen(false); onDelete(order); }}><Archive size={16} /> Archive</button><button type="button" style={{ color: "#c31332" }} onClick={() => { setOpen(false); onPermanentlyDelete(order); }}><Trash2 size={16} /> Delete permanently</button></div>}
  </div>;
}

export function GroupShirts({ onBack, onExitOrder, openOrderId, onInitialOrderOpened, openPaymentOrderId, onInitialPaymentOrderOpened, onPaymentUpdated }: { onBack: () => void; onExitOrder?: () => void; openOrderId?: string; onInitialOrderOpened?: () => void; openPaymentOrderId?: string; onInitialPaymentOrderOpened?: () => void; onPaymentUpdated?: () => void }) {
  const [orders, setOrders] = useState<GroupShirtOrder[]>([]); const [loading, setLoading] = useState(true);
  const [error, setError] = useState(""); const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<"list" | "create" | "view" | "edit">("list");
  const [editingId, setEditingId] = useState("");
  const [draft, setDraft] = useState<GroupShirtInput>(emptyOrder); const [search, setSearch] = useState("");
  const [orderDateFrom, setOrderDateFrom] = useState(""); const [orderDateTo, setOrderDateTo] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | GroupShirtStatus>("ALL");
  const [deliveryOrder, setDeliveryOrder] = useState<GroupShirtOrder | null>(null);
  const [deliveryAmounts, setDeliveryAmounts] = useState({ cash: 0, upi: 0, date: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) });
  const [confirmPendingBalance, setConfirmPendingBalance] = useState(false);
  const deliveryRequestKey = useRef("");
  const [costDraft, setCostDraft] = useState(emptyCost);
  const [paymentCostId, setPaymentCostId] = useState("");
  const [productionPayment, setProductionPayment] = useState({ amount: "", method: "CASH" as "CASH" | "UPI", paidAt: localDateTime(), reference: "" });
  const [returnToPaymentHistory, setReturnToPaymentHistory] = useState(false);
  const summaryOrders = statusFilter === "ALL" ? orders : orders.filter(order => normalizedStatus(order.status) === statusFilter);
  const outstanding = outstandingProductionAmounts(summaryOrders);
  const activeOrder = orders.find(order => order.id === editingId);
  const costStatusSource = activeOrder ?? draft;
  const currentStatus = normalizedStatus(activeOrder?.status || "PROCESSING");
  const visibleOrders = orders.filter(order => {
    const date = (order.orderDate || order.createdAt).slice(0, 10);
    return (statusFilter === "ALL" || normalizedStatus(order.status) === statusFilter)
      && (!orderDateFrom || date >= orderDateFrom) && (!orderDateTo || date <= orderDateTo)
      && (order.orderNumber + " " + order.groupName + " " + order.customerName + " " + order.phone).toLowerCase().includes(search.toLowerCase());
  });
  async function changeStatus(status: GroupShirtStatus) {
    if (saving || mode !== "edit") return;
    if (status === "DELIVERED") {
      if (!activeOrder) return;
      const collections = activeOrder.payments?.filter(payment => payment.kind === "COLLECTION" && !payment.voidedAt) || [];
      const legacy = activeOrder.payments?.filter(payment => payment.kind !== "ADVANCE") || [];
      const recorded = collections.length ? collections : legacy;
      setDeliveryOrder(activeOrder);
      deliveryRequestKey.current = crypto.randomUUID(); setConfirmPendingBalance(false);
      setDeliveryAmounts({ cash: recorded.filter(payment => payment.method === "CASH").reduce((sum, payment) => sum + payment.amount, 0), upi: recorded.filter(payment => payment.method === "UPI").reduce((sum, payment) => sum + payment.amount, 0), date: recorded.at(-1)?.date || new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) });
      return;
    }
    setSaving(true); setError(""); setMessage("");
    try {
      const updated = await api.updateGroupShirtStatus(editingId, status);
      setOrders(rows => rows.map(row => row.id === updated.id ? updated : row));
      setMessage("Order status updated to " + statusLabel(updated.status) + ".");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to update status"); }
    finally { setSaving(false); }
  }
  async function confirmDelivery() {
    if (!deliveryOrder || saving) return;
    const payments: GroupShirtPaymentInput[] = [ ...(deliveryAmounts.cash > 0 ? [{ amount: deliveryAmounts.cash, method: "CASH" as const, payerName: deliveryOrder.customerName, date: deliveryAmounts.date, idempotencyKey: `${deliveryRequestKey.current}:CASH` }] : []), ...(deliveryAmounts.upi > 0 ? [{ amount: deliveryAmounts.upi, method: "UPI" as const, payerName: deliveryOrder.customerName, date: deliveryAmounts.date, idempotencyKey: `${deliveryRequestKey.current}:UPI` }] : []) ];
    const recordedAdvance = deliveryOrder.payments?.filter(payment => payment.kind === "ADVANCE" && !payment.voidedAt).reduce((sum, payment) => sum + payment.amount, 0) ?? deliveryOrder.advance;
    if (deliveryAmounts.cash + deliveryAmounts.upi + recordedAdvance > orderAmounts(deliveryOrder).total + 0.005) { setError("Advance + Cash + UPI cannot exceed the order total."); return; }
    if (deliveryOrder.status !== "DELIVERED" && orderAmounts(deliveryOrder).total - recordedAdvance - deliveryAmounts.cash - deliveryAmounts.upi > 0.005 && !confirmPendingBalance) { setError("Confirm that you are delivering this order with a pending customer balance."); return; }
    setSaving(true); setError(""); setMessage("");
    try {
      const hasCurrentCollections = deliveryOrder.payments?.some(payment => payment.kind === "COLLECTION" && !payment.voidedAt) || false;
      const updated = deliveryOrder.status === "DELIVERED" || hasCurrentCollections
        ? await api.replaceGroupShirtCollections(deliveryOrder.id, payments)
        : await api.deliverGroupShirtOrder(deliveryOrder.id, payments);
      setOrders(rows => rows.map(row => row.id === updated.id ? updated : row));
      setDeliveryOrder(null);
      deliveryRequestKey.current = "";
      setMessage("Payment details saved and order delivered.");
      if (returnToPaymentHistory) onPaymentUpdated?.();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to deliver order"); }
    finally { setSaving(false); }
  }
  async function changeCostStatus(field: "fabricPaymentStatus" | "vestiPaymentStatus" | "stitchingPaymentStatus", value: ProductionPaymentStatus | StitchingPaymentStatus) {
    if (saving || mode === "view") return;
    if (mode === "create") { setDraft(row => ({ ...row, [field]: value })); return; }
    if (!activeOrder) return;
    const next = {
      fabricPaymentStatus: activeOrder.fabricPaymentStatus || "PENDING",
      vestiPaymentStatus: activeOrder.vestiPaymentStatus || "PENDING",
      stitchingPaymentStatus: activeOrder.stitchingPaymentStatus || "PENDING",
      [field]: value,
    };
    setSaving(true); setError(""); setMessage("");
    try {
      const updated = await api.updateGroupShirtCostStatus(editingId, next);
      setOrders(rows => rows.map(row => row.id === updated.id ? updated : row));
      setDraft(row => ({ ...row, ...next }));
      setMessage("Production payment status updated.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to update production payment status"); }
    finally { setSaving(false); }
  }
  async function deleteOrder(order: GroupShirtOrder) {
    if (saving || !window.confirm('Archive order "' + order.groupName + '" for ' + order.customerName + '? Its order, customer and payment history will be retained.')) return;
    setSaving(true); setError(""); setMessage("");
    try {
      await api.deleteGroupShirtOrder(order.id);
      setOrders(rows => rows.filter(row => row.id !== order.id));
      setMessage("Group shirt order archived. Its financial history was retained.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to delete order"); }
    finally { setSaving(false); }
  }
  async function permanentlyDeleteOrder(order: GroupShirtOrder) {
    if (saving || !window.confirm(`Permanently delete order "${order.orderNumber}" for ${order.customerName}? Its advances, collections, production costs/payments, and linked ledger history will also be deleted. This cannot be undone.`)) return;
    setSaving(true); setError(""); setMessage("");
    try {
      await api.permanentlyDeleteGroupShirtOrder(order.id);
      setOrders(rows => rows.filter(row => row.id !== order.id));
      setMessage("Group shirt order and its linked financial history were permanently deleted.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to permanently delete order"); }
    finally { setSaving(false); }
  }
  const [message, setMessage] = useState("");
  async function load() { setLoading(true); setError(""); try { setOrders(await api.groupShirtOrders()); } catch (err) { setError(err instanceof Error ? err.message : "Unable to load orders"); } finally { setLoading(false); } }
  async function refreshOrders() { const rows = await api.groupShirtOrders(); setOrders(rows); }
  async function addProductionCost(event: React.FormEvent) {
    event.preventDefault(); if (!activeOrder || saving) return;
    if (!costDraft.amount || costDraft.amount <= 0 || costDraft.paidAmount < 0 || costDraft.paidAmount > costDraft.amount) { setError("Enter a valid production cost and paid amount that does not exceed it."); return; }
    setSaving(true); setError("");
    try {
      await api.addGroupShirtProductionCost(activeOrder.id, {
        type: costDraft.type, supplier: costDraft.supplier, description: costDraft.description,
        quantity: costDraft.quantity, unit: costDraft.unit, amount: costDraft.amount,
        purchaseAt: new Date(costDraft.purchaseAt).toISOString(), invoiceReference: costDraft.invoiceReference, notes: costDraft.notes,
        ...(costDraft.paidAmount > 0 ? { initialPayment: { amount: costDraft.paidAmount, method: costDraft.method, paidAt: new Date(costDraft.paidAt).toISOString(), reference: costDraft.reference, idempotencyKey: crypto.randomUUID() } } : {}),
      });
      await refreshOrders(); setCostDraft(emptyCost()); setMessage("Production purchase and its actual payment were saved.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save production cost."); }
    finally { setSaving(false); }
  }
  async function addProductionPayment(event: React.FormEvent) {
    event.preventDefault(); if (!activeOrder || !paymentCostId || saving) return;
    const amount = Number(productionPayment.amount);
    if (!Number.isFinite(amount) || amount <= 0) { setError("Enter a positive payment amount."); return; }
    setSaving(true); setError("");
    try {
      await api.addGroupShirtProductionPayment(activeOrder.id, paymentCostId, { amount, method: productionPayment.method, paidAt: new Date(productionPayment.paidAt).toISOString(), reference: productionPayment.reference, idempotencyKey: crypto.randomUUID() });
      await refreshOrders(); setPaymentCostId(""); setProductionPayment({ amount: "", method: "CASH", paidAt: localDateTime(), reference: "" }); setMessage("Production payment recorded and added to cash expenses.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save production payment."); }
    finally { setSaving(false); }
  }
  async function editProductionCost(costId: string, amount: number) {
    const value = window.prompt("Updated production cost amount", String(amount)); if (value == null) return;
    const supplier = window.prompt("Supplier / payee", activeOrder?.productionCosts?.find(cost => cost.id === costId)?.supplier || ""); if (supplier == null) return;
    const currentPurchaseAt = activeOrder?.productionCosts?.find(cost => cost.id === costId)?.purchaseAt;
    const purchaseAt = window.prompt("Purchase date and time (YYYY-MM-DDTHH:mm)", currentPurchaseAt ? new Date(currentPurchaseAt).toISOString().slice(0, 16) : localDateTime()); if (purchaseAt == null) return;
    const invoiceReference = window.prompt("Invoice reference", activeOrder?.productionCosts?.find(cost => cost.id === costId)?.invoiceReference || ""); if (invoiceReference == null) return;
    const reason = window.prompt("Reason for this cost edit"); if (!reason?.trim()) return;
    const nextAmount = Number(value); if (!Number.isFinite(nextAmount) || nextAmount <= 0) { setError("Enter a valid positive cost amount."); return; }
    setSaving(true); setError(""); try { await api.editGroupShirtProductionCost(editingId, costId, { amount: nextAmount, supplier, purchaseAt: new Date(purchaseAt).toISOString(), invoiceReference, reason: reason.trim() }); await refreshOrders(); setMessage("Production cost updated with an audit record."); } catch (err) { setError(err instanceof Error ? err.message : "Unable to edit production cost."); } finally { setSaving(false); }
  }
  async function voidProductionCost(costId: string) {
    const reason = window.prompt("Reason for voiding this production cost"); if (!reason?.trim()) return;
    setSaving(true); setError(""); try { await api.editGroupShirtProductionCost(editingId, costId, { void: true, reason: reason.trim() }); await refreshOrders(); setMessage("Cost and its linked payments were voided with history retained."); } catch (err) { setError(err instanceof Error ? err.message : "Unable to void production cost."); } finally { setSaving(false); }
  }
  async function editProductionPayment(paymentId: string, amount: number) {
    const value = window.prompt("Updated payment amount", String(amount)); if (value == null) return;
    const currentPayment = activeOrder?.productionPayments?.find(row => row.id === paymentId);
    const methodInput = window.prompt("Payment method: CASH or UPI", currentPayment?.method === "UPI" ? "UPI" : "CASH"); if (methodInput == null) return;
    const method = methodInput.trim().toUpperCase(); if (method !== "CASH" && method !== "UPI") { setError("Payment method must be CASH or UPI."); return; }
    const currentPaidAt = currentPayment?.paidAt ? new Date(currentPayment.paidAt).toISOString().slice(0, 16) : localDateTime();
    const paidAtInput = window.prompt("Payment date and time (YYYY-MM-DDTHH:mm)", currentPaidAt); if (paidAtInput == null) return;
    const reference = window.prompt("Payment reference", currentPayment?.reference || ""); if (reference == null) return;
    const reason = window.prompt("Reason for this payment edit"); if (!reason?.trim()) return;
    const nextAmount = Number(value); if (!Number.isFinite(nextAmount) || nextAmount <= 0) { setError("Enter a valid positive payment amount."); return; }
    setSaving(true); setError(""); try { await api.editGroupShirtProductionPayment(editingId, paymentId, { amount: nextAmount, method, paymentAt: new Date(paidAtInput).toISOString(), reference, reason: reason.trim() }); await refreshOrders(); setMessage("Production payment updated with an audit record."); } catch (err) { setError(err instanceof Error ? err.message : "Unable to edit production payment."); } finally { setSaving(false); }
  }
  async function voidProductionPayment(paymentId: string) {
    const reason = window.prompt("Reason for voiding this production payment"); if (!reason?.trim()) return;
    setSaving(true); setError(""); try { await api.editGroupShirtProductionPayment(editingId, paymentId, { void: true, reason: reason.trim() }); await refreshOrders(); setMessage("Production payment voided with history retained."); } catch (err) { setError(err instanceof Error ? err.message : "Unable to void production payment."); } finally { setSaving(false); }
  }
  useEffect(() => { void load(); }, []);
  const { total, quantity, subtotal, shirts, vesti, otherAccessories, balance } = orderAmounts(draft);
  const displayedAdvance = draft.advance + (mode === "edit" ? draft.additionalAdvanceAmount || 0 : 0);
  const displayedBalance = Math.max(0, total - displayedAdvance);
  const sleeveTotals = sleeveQuantities(draft.lines);
  const costs = productionAmounts(draft);
  const [includeVesti, setIncludeVesti] = useState(false);
  function setSleeveQuantity(size: string, sleeve: "halfSleeveQuantity" | "fullSleeveQuantity", value: number) {
    setDraft(d => ({ ...d, lines: d.lines.map(line => {
      if (line.size !== size) return line;
      const half = line.halfSleeveQuantity ?? (line.fullSleeveQuantity == null ? line.quantity : 0);
      const full = line.fullSleeveQuantity ?? 0;
      const next = Math.max(0, Math.min(10000, value));
      const nextHalf = sleeve === "halfSleeveQuantity" ? next : half;
      const nextFull = sleeve === "fullSleeveQuantity" ? next : full;
      return { ...line, halfSleeveQuantity: nextHalf, fullSleeveQuantity: nextFull, quantity: nextHalf + nextFull };
    }) }));
  }
  const readonly = mode === "view";
  function openOrder(order: GroupShirtOrder, nextMode: "view" | "edit") {
    const advanceRows = order.payments?.filter(payment => payment.kind === "ADVANCE" && !payment.voidedAt) || [];
    const advanceUpi = advanceRows.filter(payment => payment.method === "UPI").reduce((sum, payment) => sum + payment.amount, 0);
    const advanceCash = advanceRows.length ? advanceRows.filter(payment => payment.method === "CASH" || payment.method === "UNKNOWN").reduce((sum, payment) => sum + payment.amount, 0) : order.advance;
    setDraft({ ...order, orderDate: (order.orderDate || order.createdAt).slice(0, 10), advanceCash, advanceUpi, advancePaymentAt: localDateTime(new Date(advanceRows.at(-1)?.paymentAt || order.createdAt)), lines: shirtSizes.map(size => {
      const line = order.lines.find(item => item.size === size);
      if (!line) return { size, quantity: 0, halfSleeveQuantity: 0, fullSleeveQuantity: 0, rate: 0, photo: "" };
      return { ...line, halfSleeveQuantity: line.halfSleeveQuantity ?? (line.fullSleeveQuantity == null ? line.quantity : 0), fullSleeveQuantity: line.fullSleeveQuantity ?? 0 };
    }) });
    setEditingId(order.id); setIncludeVesti(order.vestiQuantity > 0); setMode(nextMode); setError(""); setMessage("");
  }
  const openedInitialOrder = useRef(false);
  useEffect(() => {
    if (!openOrderId || openedInitialOrder.current) return;
    const order = orders.find(row => row.id === openOrderId);
    if (!order) return;
    openedInitialOrder.current = true;
    openOrder(order, "view");
    onInitialOrderOpened?.();
  }, [openOrderId, orders, onInitialOrderOpened]);
  const openedInitialPaymentOrder = useRef(false);
  useEffect(() => {
    if (!openPaymentOrderId || openedInitialPaymentOrder.current) return;
    const order = orders.find(row => row.id === openPaymentOrderId);
    if (!order) return;
    openedInitialPaymentOrder.current = true;
    setReturnToPaymentHistory(true);
    openOrder(order, "edit");
    const collections = order.payments?.filter(payment => payment.kind === "COLLECTION" && !payment.voidedAt) || [];
    const recorded = collections.length ? collections : order.payments?.filter(payment => payment.kind !== "ADVANCE") || [];
    setDeliveryAmounts({ cash: recorded.filter(payment => payment.method === "CASH").reduce((sum, payment) => sum + payment.amount, 0), upi: recorded.filter(payment => payment.method === "UPI").reduce((sum, payment) => sum + payment.amount, 0), date: recorded.at(-1)?.date || new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) });
    setDeliveryOrder(order);
    deliveryRequestKey.current = crypto.randomUUID(); setConfirmPendingBalance(false);
    onInitialPaymentOrderOpened?.();
  }, [openPaymentOrderId, orders, onInitialPaymentOrderOpened]);
  function field(key: keyof GroupShirtInput, value: string | number) { setDraft(d => ({ ...d, [key]: value })); }
  return <section className={`group-shirts ${mode === "list" ? "gs-list-page" : "gs-editor-page"}`}>
    {mode === "list" && <button type="button" className="gs-dashboard-back" onClick={onBack}><ArrowLeft size={16} /> Back to Dashboard</button>}
    <header className="gs-header"><div className="gs-heading-content"><span className="gs-heading-icon"><Shirt size={23} aria-hidden="true" /></span><div><h1>Group Shirt Orders</h1><p>Manage orders, sizes and delivery status.</p></div></div>
      {mode === "list" && <button className="primary" onClick={() => { setDraft(emptyOrder()); setIncludeVesti(false); setMode("create"); setError(""); setMessage(""); }}><Plus size={16} /> Create Order</button>}
    </header>
    {mode !== "list" && <div className="gs-order-toolbar">
      <button type="button" disabled={saving} onClick={() => { setError(""); setMessage(""); if (onExitOrder) onExitOrder(); else setMode("list"); }}><ArrowLeft size={16} /> {onExitOrder ? "Back to transactions" : "Back to orders"}</button>
      <div className="gs-status-controls">
        <div className="gs-cost-statuses" aria-label="Production payment status">
          {([['fabricPaymentStatus', 'Fabric'], ['vestiPaymentStatus', 'Vesti']] as const).map(([key, label]) => <StatusPicker key={key} label={label} value={costStatusSource[key] || 'PENDING'} disabled={saving || readonly} options={productionPaymentStatuses.map(value => ({value, label: productionPaymentStatusLabel(value) || value}))} onChange={value => void changeCostStatus(key, value as ProductionPaymentStatus)} />)}
          <StatusPicker label="Stitching" value={costStatusSource.stitchingPaymentStatus || 'PENDING'} disabled={saving || readonly} options={stitchingPaymentStatuses.map(value => ({value, label: stitchingPaymentStatusLabel(value) || value}))} onChange={value => void changeCostStatus('stitchingPaymentStatus', value as StitchingPaymentStatus)} />
        </div>
        <div className={`gs-status-control gs-status-control-${currentStatus.toLowerCase()}`}><StatusPicker label="Order status" value={currentStatus} disabled={saving || readonly || mode === 'create'} options={orderStatuses.map(value => ({value, label: statusLabel(value)}))} onChange={value => void changeStatus(value as GroupShirtStatus)} /></div>
      </div>
    </div>}
    {mode !== "list" && activeOrder && <section className="gs-order-times" aria-label="Order status and dates (IST)">{[["Order created", activeOrder.createdAt], ["Ready for Delivery", activeOrder.readyToDeliverAt], ["Delivered", activeOrder.deliveredAt]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{orderDateTime(value)}</strong><small>IST</small></div>)}</section>}
    {error && <div className="gs-error" role="alert">{error}{mode === "list" && <button onClick={() => void load()}>Retry</button>}</div>}
    {message && <p role="status">{message}</p>}
    {deliveryOrder && (() => {
      const net = orderAmounts(deliveryOrder).total;
      const advanceRows = deliveryOrder.payments?.filter(payment => payment.kind === "ADVANCE" && !payment.voidedAt) ?? [];
      const activeAdvances = advanceRows.length ? advanceRows.reduce((sum, payment) => sum + payment.amount, 0) : deliveryOrder.advance;
      const activeCollections = deliveryOrder.payments?.filter(payment => payment.kind === "COLLECTION" && !payment.voidedAt).reduce((sum, payment) => sum + payment.amount, 0) ?? 0;
      const pending = Math.max(0, net - activeAdvances - deliveryAmounts.cash - deliveryAmounts.upi);
      const productionCost = productionAmounts(deliveryOrder).production;
      return <div className="gs-delivery-overlay"><section className="gs-delivery-dialog" role="dialog" aria-modal="true" aria-labelledby="gs-delivery-title"><h2 id="gs-delivery-title">Confirm order delivery</h2><p>{deliveryOrder.groupName} / {deliveryOrder.customerName} / {deliveryOrder.orderNumber}</p>
        <dl className="gs-delivery-breakdown"><div><dt>Total order amount</dt><dd>{money(orderAmounts(deliveryOrder).subtotal)}</dd></div><div><dt>Discount</dt><dd>{deliveryOrder.discount > 0 ? "-" : ""}{money(deliveryOrder.discount)}</dd></div><div><dt>Net sales value</dt><dd>{money(net)}</dd></div><div><dt>Production cost</dt><dd>{money(productionCost)}</dd></div><div><dt>Advance already received</dt><dd>{money(activeAdvances)}</dd></div><div><dt>Previous collections</dt><dd>{money(activeCollections)}</dd></div><div><dt>Remaining after payment</dt><dd>{money(pending)}</dd></div></dl>
        <div className="gs-delivery-split"><label>Final Cash (INR)<input type="number" min="0" step="0.01" value={deliveryAmounts.cash} onChange={event => setDeliveryAmounts(value => ({ ...value, cash: Number(event.target.value) }))} /></label><label>Final UPI (INR)<input type="number" min="0" step="0.01" value={deliveryAmounts.upi} onChange={event => setDeliveryAmounts(value => ({ ...value, upi: Number(event.target.value) }))} /></label><label>Payment date<input type="date" value={deliveryAmounts.date} onChange={event => setDeliveryAmounts(value => ({ ...value, date: event.target.value }))} /></label></div>
        <p className="gs-delivery-total">Current collection {money(deliveryAmounts.cash + deliveryAmounts.upi)} / Total received {money(activeAdvances + deliveryAmounts.cash + deliveryAmounts.upi)} / Pending {money(pending)}</p>
        {pending > 0.005 && deliveryOrder.status !== "DELIVERED" && <label className="gs-checkbox"><input type="checkbox" checked={confirmPendingBalance} onChange={event => setConfirmPendingBalance(event.target.checked)} /> Deliver with this pending customer balance</label>}
        <div className="gs-delivery-actions"><button type="button" disabled={saving} onClick={() => { setDeliveryOrder(null); setConfirmPendingBalance(false); setError(""); if (returnToPaymentHistory) onPaymentUpdated?.(); }}>Cancel</button><button type="button" className="primary" disabled={saving || (pending > 0.005 && deliveryOrder.status !== "DELIVERED" && !confirmPendingBalance)} onClick={() => void confirmDelivery()}>{saving ? "Saving..." : deliveryOrder.status === "DELIVERED" ? "Update payment" : "Confirm & deliver"}</button></div></section></div>;
    })()}
    {mode === "list" ? <>
      <div className="gs-summary" aria-label="Filter orders by status">
        {([{ value: "ALL", label: "Total orders" }, { value: "PROCESSING", label: "Pending" }, { value: "COMPLETED", label: "Ready for Delivery" }, { value: "DELIVERED", label: "Delivered" }] as const).map(item => <button type="button" key={item.value} aria-pressed={statusFilter === item.value} className={statusFilter === item.value ? "gs-summary-active" : ""} onClick={() => { setStatusFilter(item.value); setSearch(""); }}><span>{item.label}</span><strong>{loading ? "..." : orders.filter(order => item.value === "ALL" || normalizedStatus(order.status) === item.value).length}</strong></button>)}
      </div>
      <section className="gs-outstanding" aria-label="Outstanding production amounts">
        <header><strong>Purchase & payment summary</strong><small>{statusFilter === "ALL" ? "Across all orders" : `For ${statusFilter === "PROCESSING" ? "pending" : statusFilter === "COMPLETED" ? "ready for delivery" : "delivered"} orders`}</small></header>
        <div className="gs-outstanding-grid">
          <article><h3>Fabric</h3><span>To purchase<strong>{loading ? '...' : money(outstanding.fabricToPurchase)}</strong></span><span>Purchased<strong>{loading ? '...' : money(outstanding.fabricPurchased)}</strong></span></article>
          <article><h3>Vesti</h3><span>To purchase<strong>{loading ? '...' : money(outstanding.vestiToPurchase)}</strong></span><span>Purchased<strong>{loading ? '...' : money(outstanding.vestiPurchased)}</strong></span></article>
          <article><h3>Stitching</h3><span>Paid<strong className="gs-paid-total">{loading ? '...' : money(outstanding.stitchingPaid)}</strong></span><span>Unpaid<strong>{loading ? '...' : money(outstanding.stitchingToPay)}</strong></span></article>
        </div>
      </section>
      <div className="gs-list-toolbar"><div><h2>{statusFilter === "ALL" ? "All orders" : statusFilter === "PROCESSING" ? "Pending orders" : statusLabel(statusFilter) + " orders"}</h2><span>{loading ? "Loading orders..." : `${visibleOrders.length} ${visibleOrders.length === 1 ? "order" : "orders"}`}</span></div><div className="gs-search-control"><Search size={17} aria-hidden="true" /><input className="gs-search" aria-label="Search group orders" placeholder="Search order ID, event, customer or phone" value={search} onChange={e => setSearch(e.target.value)} /><label className="gs-order-date-filter">From<input aria-label="Orders from date" type="date" value={orderDateFrom} onChange={e => setOrderDateFrom(e.target.value)} /></label><label className="gs-order-date-filter">To<input aria-label="Orders to date" type="date" min={orderDateFrom || undefined} value={orderDateTo} onChange={e => setOrderDateTo(e.target.value)} /></label>{(orderDateFrom || orderDateTo) && <button type="button" className="secondary" onClick={() => { setOrderDateFrom(""); setOrderDateTo(""); }}>Clear dates</button>}</div></div>
      {loading ? <p>Loading orders...</p> : <div className="gs-table-wrap"><table className="gs-table gs-orders-table">
        <colgroup><col className="gs-col-event" /><col className="gs-col-customer" /><col className="gs-col-phone" /><col className="gs-col-shirts" /><col className="gs-col-vesti" /><col className="gs-col-total" /><col className="gs-col-advance" /><col className="gs-col-balance" /><col className="gs-col-status" /><col className="gs-col-actions" /></colgroup>
        <thead><tr><th>Event</th><th><span className="gs-desktop-column-label">Customer name</span><span className="gs-mobile-column-label">Customer</span></th><th>Mobile number</th><th className="gs-number">Total shirts</th><th className="gs-number">Vesti qty</th><th className="gs-number">Total amount</th><th className="gs-number">Advance amount</th><th className="gs-number"><span className="gs-desktop-column-label">Remaining amount</span><span className="gs-mobile-column-label">Balance</span></th><th>Status</th><th aria-label="Actions"><span className="gs-desktop-column-label">Actions</span></th></tr></thead>
        <tbody>{visibleOrders.map(order => {
          const amounts = orderAmounts(order);
          return <tr key={order.id} className="gs-view-row" tabIndex={0} role="button" aria-label={`View ${order.orderNumber} ${order.groupName} order`} onClick={() => openOrder(order, "view")} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openOrder(order, "view"); } }}><td><span className="gs-order-link">{order.groupName}</span><small className="gs-order-time">{order.orderNumber}</small></td><td>{order.customerName}</td><td>{order.phone}</td><td className="gs-number">{amounts.quantity}</td><td className="gs-number">{order.vestiQuantity || 0}</td><td className="gs-number">{money(amounts.total)}</td><td className="gs-number">{money(order.advance)}</td><td className="gs-number gs-due">{money(amounts.balance)}</td><td><span className={`gs-status-badge gs-status-${normalizedStatus(order.status).toLowerCase()}`}>{statusLabel(order.status)}</span></td><td onClick={event => event.stopPropagation()}><OrderActions order={order} onOpen={openOrder} onDelete={order => void deleteOrder(order)} onPermanentlyDelete={order => void permanentlyDeleteOrder(order)} busy={saving} /></td></tr>;
        })}
        {!visibleOrders.length && <tr><td colSpan={10} className="gs-empty-row">{search || statusFilter !== "ALL" ? "No orders match this filter." : "No group shirt orders yet. Create your first order to get started."}</td></tr>}
        </tbody></table></div>}
    </> : <form onFocusCapture={event => {
      const input = event.target;
      if (input instanceof HTMLInputElement && input.type === "number" && Number(input.value) === 0) input.select();
    }} onSubmit={async e => {
      e.preventDefault(); if (saving || readonly) return;
      if (e.currentTarget.querySelector('input[type="file"]:disabled')) { setError("Please wait until the photo finishes processing."); return; }
      if (!quantity) { setError("Enter quantity for at least one size."); return; }
      if (draft.discount > subtotal) { setError("Discount cannot exceed subtotal."); return; }
      if (draft.advance > total) { setError("Advance cannot exceed order total."); return; }
      setSaving(true); setError("");
      const sleeve = sleeveTotals.half && sleeveTotals.full ? "Mixed sleeve" : sleeveTotals.full ? "Full sleeve" : "Half sleeve";
      const payload: GroupShirtInput = { ...draft, sleeve, advancePaymentAt: draft.advancePaymentAt ? new Date(draft.advancePaymentAt).toISOString() : undefined };
      try {
        if (mode === "edit" && (draft.additionalAdvanceAmount || 0) > 0) {
          const additionalAdvance = draft.additionalAdvanceAmount || 0;
          if (draft.advance + additionalAdvance > total) { setError("Advance cannot exceed order total."); setSaving(false); return; }
          const updated = await api.addGroupShirtAdvance(editingId, { amount: additionalAdvance, method: draft.additionalAdvanceMethod || "CASH", date: draft.additionalAdvanceDate || localDate(), paymentAt: draft.additionalAdvanceAt ? new Date(draft.additionalAdvanceAt).toISOString() : new Date().toISOString(), reference: draft.additionalAdvanceReference || "", idempotencyKey: crypto.randomUUID() });
          setOrders(rows => rows.map(row => row.id === updated.id ? updated : row));
          payload.advance += additionalAdvance;
          if (draft.additionalAdvanceMethod === "UPI") payload.advanceUpi = (payload.advanceUpi || 0) + additionalAdvance;
          else payload.advanceCash = (payload.advanceCash || 0) + additionalAdvance;
        }
        const order = mode === "edit" ? await api.updateGroupShirtOrder(editingId, payload) : await api.createGroupShirtOrder(payload);
        setOrders(rows => mode === "edit" ? rows.map(row => row.id === order.id ? order : row) : [order, ...rows]); setMode("list"); setMessage(mode === "edit" ? "Group shirt order updated successfully." : "Group shirt order created successfully.");
      } catch (err) { setError(err instanceof Error ? err.message : "Unable to save order"); } finally { setSaving(false); }
    }}>
      <fieldset disabled={readonly || saving} className="gs-card"><legend>{readonly ? "Order details" : mode === "edit" ? "Edit Group Shirt Order" : "Create Group Shirt Order"}</legend><div className="gs-fields">
        {([ ["groupName", "Group / event name"], ["customerName", "Customer / contact name"], ["phone", "Phone number"], ["orderDate", "Order date"], ["deliveryDate", "Delivery date"], ["fabric", "Fabric"], ["colour", "Shirt colour"] ] as const).map(([key, label]) => <label key={key}>{label}<input required={["groupName", "customerName", "phone", "deliveryDate", "orderDate"].includes(key)} maxLength={key === "phone" ? 20 : 150} type={key === "deliveryDate" || key === "orderDate" ? "date" : key === "phone" ? "tel" : "text"} value={draft[key] || ""} onChange={e => field(key, e.target.value)} /></label>)}
        <label>Sleeve mix<input readOnly value={sleeveTotals.half && sleeveTotals.full ? "Half & full sleeve" : sleeveTotals.full ? "Full sleeve" : "Half sleeve"} /></label>
        <label>Printing / embroidery details<input maxLength={1000} placeholder="Logo, names, placement, print colour" value={draft.printing} onChange={e => field("printing", e.target.value)} /></label>
      </div><Photo value={draft.photo} label="Upload main shirt photo" onChange={readonly ? undefined : value => field("photo", value)} />
      <p>JPG, PNG, WebP or HEIC, up to 10 MB. Photos are resized before saving.</p>
      </fieldset>

      {["Kids sizes", "Adult sizes"].map((title, group) => <fieldset disabled={readonly || saving} className="gs-card" key={title}><legend>{title}</legend><div className="gs-sizes gs-compact">
        {draft.lines.filter(line => group === 0 ? !(adultSizes as readonly string[]).includes(line.size) : (adultSizes as readonly string[]).includes(line.size)).map(line => <div className="gs-size" key={line.size}>
          <h3>{sizeLabel(line.size)}</h3>{([ ["halfSleeveQuantity", "Half sleeve"], ["fullSleeveQuantity", "Full sleeve"] ] as const).map(([key, label]) => <div className="gs-sleeve-stepper" key={key}><span>{label}</span><div className="gs-stepper">
            <button type="button" aria-label={"Decrease " + sizeLabel(line.size) + " " + label} disabled={(line[key] || 0) <= 0} onClick={() => setSleeveQuantity(line.size, key, (line[key] || 0) - 1)}>-</button>
            <input aria-label={sizeLabel(line.size) + " " + label} type="number" min={0} max={10000} step={1} required value={line[key] || 0} onChange={e => setSleeveQuantity(line.size, key, Number(e.target.value))} />
            <button type="button" aria-label={"Increase " + sizeLabel(line.size) + " " + label} disabled={(line[key] || 0) >= 10000} onClick={() => setSleeveQuantity(line.size, key, (line[key] || 0) + 1)}>+</button>
          </div></div>)}
        </div>)}
      </div></fieldset>)}
      <fieldset disabled={readonly || saving} className="gs-card"><legend>Vesti (optional)</legend>
        <label className="gs-checkbox"><input type="checkbox" checked={includeVesti} onChange={e => { setIncludeVesti(e.target.checked); if (!e.target.checked) setDraft(d => ({ ...d, vestiQuantity: 0, vestiRate: 0 })); }} /> Add vesti to this order</label>
        {includeVesti && <div className="gs-fields"><label>Vesti quantity<input type="number" min={1} max={10000} step={1} required value={draft.vestiQuantity} onChange={e => field("vestiQuantity", Number(e.target.value))} /></label><label>Selling price per vesti (INR)<input type="number" min={0} max={100000} step="0.01" required value={draft.vestiRate} onChange={e => field("vestiRate", Number(e.target.value))} /></label><p>Vesti sales total<strong>{money(vesti)}</strong></p></div>}
      </fieldset>
      <fieldset disabled={readonly || saving} className="gs-card"><legend>Other Accessories (optional)</legend>
        <div className="gs-fields"><label>Other accessories quantity<input type="number" min={0} max={10000} step={1} value={draft.otherAccessoriesQuantity || 0} onChange={e => field("otherAccessoriesQuantity", Number(e.target.value))} /></label><label>Amount per accessory (INR)<input type="number" min={0} max={100000} step="0.01" value={draft.otherAccessoriesRate || 0} onChange={e => field("otherAccessoriesRate", Number(e.target.value))} /></label><p>Other accessories total<strong>{money(otherAccessories)}</strong></p></div>
      </fieldset>
      <fieldset disabled={readonly || saving} className="gs-card gs-payment-card"><legend>Amount & payment</legend><div className="gs-fields">
        <label>Half sleeve quantity<input readOnly value={sleeveTotals.half} /></label>
        <label>Full sleeve quantity<input readOnly value={sleeveTotals.full} /></label>
        <label>Total shirt quantity<input readOnly value={quantity} /></label>
        {draft.shirtRate != null ? <label>Shirt rate (INR)<input type="number" min={0} max={100000} step="0.01" required value={draft.shirtRate} onChange={e => field("shirtRate", Number(e.target.value))} /></label> : <p>Previous order: original size-wise pricing retained.</p>}
        <label>Discount amount (INR)<input type="number" min={0} max={subtotal} step="0.01" required value={draft.discount || 0} onChange={e => field("discount", Number(e.target.value))} /></label>
        {mode === "create" && <><label>Cash advance (INR)<input type="number" min={0} max={Math.max(0, total)} step="0.01" value={draft.advanceCash ?? draft.advance} onChange={e => setDraft(row => { const cash = Number(e.target.value); return { ...row, advanceCash: cash, advance: cash + (row.advanceUpi || 0) }; })} /></label>
        <label>UPI advance (INR)<input type="number" min={0} max={Math.max(0, total)} step="0.01" value={draft.advanceUpi ?? 0} onChange={e => setDraft(row => { const upi = Number(e.target.value); return { ...row, advanceUpi: upi, advance: (row.advanceCash || 0) + upi }; })} /></label>
        <label>Advance date<input type="date" value={draft.advancePaymentDate || localDate()} onChange={e => field("advancePaymentDate", e.target.value)} /></label>
        <label>Advance time<input type="datetime-local" value={draft.advancePaymentAt?.slice(0,16) || localDateTime()} onChange={e => field("advancePaymentAt", e.target.value)} /></label>
        <label>UPI reference<input maxLength={150} value={draft.advanceReference || ""} onChange={e => field("advanceReference", e.target.value)} /></label></>}
        {mode === "edit" && <><label>Cash advance (INR)<input type="number" min={0} max={Math.max(0, total)} step="0.01" value={draft.advanceCash ?? 0} onChange={e => setDraft(row => { const cash = Number(e.target.value); const advance = cash + (row.advanceUpi || 0); return { ...row, advanceCash: cash, advance, advanceCashEdited: true } as GroupShirtInput; })} /></label>
        <label>UPI advance (INR)<input type="number" min={0} max={Math.max(0, total)} step="0.01" value={draft.advanceUpi ?? 0} onChange={e => setDraft(row => { const upi = Number(e.target.value); const advance = (row.advanceCash || 0) + upi; return { ...row, advanceUpi: upi, advance, advanceCashEdited: true } as GroupShirtInput; })} /></label>
        <p>Recorded advance: <strong>{money(draft.advance)}</strong></p>
        <label>Additional advance amount (INR)<input type="number" min={0} max={Math.max(0, total - draft.advance)} step="0.01" value={draft.additionalAdvanceAmount || 0} onChange={e => field("additionalAdvanceAmount", Number(e.target.value))} /></label>
        {(draft.additionalAdvanceAmount || 0) > 0 && <><label>Additional advance method<select value={draft.additionalAdvanceMethod || "CASH"} onChange={e => field("additionalAdvanceMethod", e.target.value)}><option value="CASH">Cash</option><option value="UPI">UPI</option></select></label><label>Additional advance date<input type="date" value={draft.additionalAdvanceDate || localDate()} onChange={e => field("additionalAdvanceDate", e.target.value)} /></label><label>Additional advance reference<input maxLength={150} value={draft.additionalAdvanceReference || ""} onChange={e => field("additionalAdvanceReference", e.target.value)} /></label></>}</>}
        <label>Special instructions<textarea maxLength={2000} value={draft.notes} onChange={e => field("notes", e.target.value)} /></label></div>
        <div className="gs-totals"><p>Shirts ({quantity}) <strong>{money(shirts)}</strong></p>{includeVesti && <p>Vesti ({draft.vestiQuantity}) <strong>{money(vesti)}</strong></p>}{(draft.otherAccessoriesQuantity || 0) > 0 && <p>Other Accessories ({draft.otherAccessoriesQuantity}) <strong>{money(otherAccessories)}</strong></p>}<p>Subtotal <strong>{money(subtotal)}</strong></p><p>Discount <strong>- {money(draft.discount || 0)}</strong></p><p>Total amount <strong>{money(total)}</strong></p><p>Advance <strong>{money(displayedAdvance)}</strong></p><p className="gs-balance">Remaining amount <strong>{money(mode === "edit" ? displayedBalance : balance)}</strong></p></div>
        <small>Order tracking only. Create a sales invoice / payment entry separately for billing and collections.</small>
      </fieldset>
      {(mode === "create" || !activeOrder?.productionCosts?.length) && <>
      <fieldset disabled={readonly || saving} className="gs-card gs-production"><legend>Fabric purchase</legend>
        <div className="gs-fabric-row">
          <label>Fabric supplier name<input maxLength={150} value={draft.fabricSupplier || ""} onChange={e => field("fabricSupplier", e.target.value)} /></label>
          <label>Fabric metres<input type="number" min={0} max={1000000} step="0.01" value={draft.fabricMetres || 0} onChange={e => field("fabricMetres", Number(e.target.value))} /></label>
          <label>Price per metre (INR)<input type="number" min={0} max={1000000} step="0.01" value={draft.fabricPrice || 0} onChange={e => field("fabricPrice", Number(e.target.value))} /></label>
          <div className="gs-inline-total"><span>Fabric total</span><strong>{money(costs.fabricTotal)}</strong></div>
        </div>
        <div className="gs-fabric-extras"><p>GST (5%) <strong>{money(costs.gst)}</strong></p>
          <label>Transport cost (INR)<input type="number" min={0} max={100000000} step="0.01" value={draft.transportCost || 0} onChange={e => field("transportCost", Number(e.target.value))} /></label>
          <p className="gs-cost-total">Fabric purchase total<strong>{money(costs.fabricPurchase)}</strong></p>
        </div>
      </fieldset>
      <fieldset disabled={readonly || saving} className="gs-card gs-stitching"><legend>Stitching cost</legend>
        <div className="gs-stitching-row"><label>Stitching quantity<input type="number" min={0} max={1000000} step={1} value={draft.stitchingQuantity || 0} onChange={e => field("stitchingQuantity", Number(e.target.value))} /></label>
          <label>Stitching price per piece (INR)<input type="number" min={0} max={1000000} step="0.01" value={draft.stitchingPrice || 0} onChange={e => field("stitchingPrice", Number(e.target.value))} /></label>
          <div className="gs-inline-total"><span>Stitching total</span><strong>{money(costs.stitching)}</strong></div>
        </div>
      </fieldset>
      <fieldset disabled={readonly || saving} className="gs-card gs-stitching"><legend>Vesti details</legend>
        <div className="gs-stitching-row"><label>Vesti purchase quantity<input type="number" min={0} max={10000} step={1} value={draft.vestiPurchaseQuantity} onChange={e => field("vestiPurchaseQuantity", Number(e.target.value))} /></label>
          <label>Purchase price per vesti (INR)<input type="number" min={0} max={100000} step="0.01" value={draft.vestiPurchaseRate} onChange={e => field("vestiPurchaseRate", Number(e.target.value))} /></label>
          <div className="gs-inline-total"><span>Vesti purchase total</span><strong>{money(costs.vestiPurchase)}</strong></div>
        </div>
      </fieldset>
      </>}
      {activeOrder && <section className="gs-card gs-production-ledger"><h2>Order-linked production purchases &amp; payments</h2><p>Each purchase is recorded once. Only amounts marked as paid affect available cash.</p>
        {mode === "edit" && <form className="gs-cost-entry-form" onSubmit={event => void addProductionCost(event)}><div className="gs-fields">
          <label>Cost type<select value={costDraft.type} onChange={event => setCostDraft(value => ({ ...value, type: event.target.value as GroupShirtCostType, unit: event.target.value === "FABRIC" ? "metres" : "pieces" }))}><option value="FABRIC">Fabric</option><option value="VESTI">Vesti</option><option value="STITCHING">Stitching</option><option value="OTHER">Other production expense</option></select></label>
          <label>Supplier / payee<input maxLength={150} value={costDraft.supplier} onChange={event => setCostDraft(value => ({ ...value, supplier: event.target.value }))} /></label>
          <label>Description<input required maxLength={500} value={costDraft.description} onChange={event => setCostDraft(value => ({ ...value, description: event.target.value }))} /></label>
          <label>Quantity<input type="number" min="0" step="0.01" value={costDraft.quantity} onChange={event => setCostDraft(value => ({ ...value, quantity: Number(event.target.value) }))} /></label>
          <label>Unit<input maxLength={40} value={costDraft.unit} onChange={event => setCostDraft(value => ({ ...value, unit: event.target.value }))} /></label>
          <label>Purchase amount (INR)<input type="number" min="0.01" step="0.01" required value={costDraft.amount || ""} onChange={event => setCostDraft(value => ({ ...value, amount: Number(event.target.value) }))} /></label>
          <label>Purchase date &amp; time<input type="datetime-local" required value={costDraft.purchaseAt} onChange={event => setCostDraft(value => ({ ...value, purchaseAt: event.target.value }))} /></label>
          <label>Invoice reference<input maxLength={150} value={costDraft.invoiceReference} onChange={event => setCostDraft(value => ({ ...value, invoiceReference: event.target.value }))} /></label>
          <label>Amount paid now (INR)<input type="number" min="0" step="0.01" max={costDraft.amount} value={costDraft.paidAmount || ""} onChange={event => setCostDraft(value => ({ ...value, paidAmount: Number(event.target.value) }))} /><small>Enter 0 for pending purchase.</small></label>
          {costDraft.paidAmount > 0 && <><label>Payment method<select value={costDraft.method} onChange={event => setCostDraft(value => ({ ...value, method: event.target.value as "CASH" | "UPI" }))}><option value="CASH">Cash</option><option value="UPI">UPI</option></select></label><label>Paid at<input type="datetime-local" value={costDraft.paidAt} onChange={event => setCostDraft(value => ({ ...value, paidAt: event.target.value }))} /></label><label>Payment reference<input maxLength={150} value={costDraft.reference} onChange={event => setCostDraft(value => ({ ...value, reference: event.target.value }))} /></label></>}
        </div><button type="submit" className="primary" disabled={saving}>{saving ? "Saving..." : "Add purchase"}</button></form>}
        <div className="gs-table-wrap"><table className="gs-table"><thead><tr><th>Purchase</th><th>Supplier / reference</th><th className="gs-number">Cost</th><th className="gs-number">Paid</th><th className="gs-number">Balance</th><th>Status / actions</th></tr></thead><tbody>{!(activeOrder.productionCosts || []).length ? <tr><td colSpan={6} className="gs-empty-row">No separate purchase entries recorded yet. Legacy costs are shown in the summary above.</td></tr> : activeOrder.productionCosts!.map(cost => { const activePayments = (cost.payments || []).filter(payment => !payment.voidedAt); const paid = activePayments.reduce((sum, payment) => sum + payment.amount, 0); const remaining = Math.max(0, cost.amount - paid); return <tr key={cost.id} className={cost.voidedAt ? "gs-voided-row" : ""}><td><strong>{cost.type}</strong><small>{cost.description}</small><small>{orderDateTime(cost.purchaseAt)}</small></td><td>{cost.supplier || "Not provided"}<small>{cost.invoiceReference || ""}</small></td><td className="gs-number">{money(cost.amount)}</td><td className="gs-number">{money(paid)}</td><td className="gs-number">{money(remaining)}</td><td>{cost.voidedAt ? "Voided - retained" : <>{remaining <= 0.005 ? "Paid" : paid > 0 ? "Partial" : "Pending"}{mode === "edit" && <div className="gs-row-actions"><button type="button" disabled={saving} onClick={() => void editProductionCost(cost.id, cost.amount)}>Edit cost</button><button type="button" disabled={saving} onClick={() => { setPaymentCostId(cost.id); setProductionPayment(value => ({ ...value, amount: String(remaining) })); }}>Record payment</button><button type="button" disabled={saving} onClick={() => void voidProductionCost(cost.id)}>Void</button></div>}{activePayments.map(payment => <div key={payment.id} className="gs-payment-history-item">{orderDateTime(payment.paidAt)} | {payment.method} | {money(payment.amount)}{mode === "edit" && <><button type="button" disabled={saving} onClick={() => void editProductionPayment(payment.id, payment.amount)}>Edit</button><button type="button" disabled={saving} onClick={() => void voidProductionPayment(payment.id)}>Void</button></>}</div>)}</>}</td></tr>; })}</tbody></table></div>
        {paymentCostId && <form className="gs-cost-payment-form" onSubmit={event => void addProductionPayment(event)}><h3>Record partial production payment</h3><label>Amount<input type="number" min="0.01" step="0.01" required value={productionPayment.amount} onChange={event => setProductionPayment(value => ({ ...value, amount: event.target.value }))} /></label><label>Method<select value={productionPayment.method} onChange={event => setProductionPayment(value => ({ ...value, method: event.target.value as "CASH" | "UPI" }))}><option value="CASH">Cash</option><option value="UPI">UPI</option></select></label><label>Paid at<input type="datetime-local" required value={productionPayment.paidAt} onChange={event => setProductionPayment(value => ({ ...value, paidAt: event.target.value }))} /></label><label>Reference<input maxLength={150} value={productionPayment.reference} onChange={event => setProductionPayment(value => ({ ...value, reference: event.target.value }))} /></label><button type="submit" className="primary" disabled={saving}>Save payment</button><button type="button" onClick={() => setPaymentCostId("")}>Cancel</button></form>}
      </section>}
      <div className="gs-card gs-profit-card"><h2>Production cost & profit</h2><div className="gs-profit-row">
        <p>Fabric purchase total<strong>{money(costs.fabricPurchase)}</strong></p><p>Stitching total<strong>{money(costs.stitching)}</strong></p><p>Vesti purchase total<strong>{money(costs.vestiPurchase)}</strong></p>
        <p className="gs-cost-total">Production cost<strong>{money(costs.production)}</strong></p>
        <p>Order subtotal<strong>{money(subtotal)}</strong></p><p className={`gs-profit ${costs.profit < 0 ? "gs-loss" : ""}`}>Shirt profit amount<strong>{money(costs.profit)}</strong></p>
      </div><small>Profit = order subtotal (including vesti sales) - fabric, stitching and vesti purchase costs. Advance does not change profit.</small></div>
      {!readonly && <div className="gs-save-actions"><button className="primary" type="submit" disabled={saving}>{saving ? "Saving..." : "Save"}</button></div>}
    </form>}
  </section>;
}

