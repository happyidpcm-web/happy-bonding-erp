export const adultSizes = ["S", "M", "L", "XL", "XXL", "3XL", "4XL", "5XL", "6XL", "7XL"] as const;
export const shirtSizes = ["6M", "20", "22", "24", "26", "28", "30", "32", "34", ...adultSizes] as const;
export type ShirtLine = { size: string; quantity: number; halfSleeveQuantity?: number; fullSleeveQuantity?: number; rate: number; photo: string };
export type GroupShirtInput = {
  fabricSupplier?: string; fabricMetres?: number; fabricPrice?: number; transportCost?: number;
  stitchingQuantity?: number; stitchingPrice?: number; vestiPurchaseQuantity: number; vestiPurchaseRate: number;
  groupName: string; customerName: string; phone: string; deliveryDate: string;
  fabric: string; colour: string; sleeve: string; printing: string; notes: string;
  shirtRate: number | null; discount: number; vestiQuantity: number; vestiRate: number;
  photo: string; advance: number; lines: ShirtLine[];
  fabricPaymentStatus?: ProductionPaymentStatus; vestiPaymentStatus?: ProductionPaymentStatus; stitchingPaymentStatus?: StitchingPaymentStatus;
};
export type GroupShirtOrder = GroupShirtInput & { id: string; createdAt: string; status: string; fabricPaidAt?: string | null; vestiPurchasedAt?: string | null; stitchingPaidAt?: string | null; readyToDeliverAt?: string | null; deliveredAt?: string | null; payments?: GroupShirtPayment[] };
export type GroupShirtPayment = { id: string; orderId: string; amount: number; method: "CASH" | "UPI"; kind: "ADVANCE" | "COLLECTION"; payerName: string; date: string; createdAt: string; order?: { id: string; groupName: string; customerName: string; phone: string; status: string } };
export type GroupShirtPaymentInput = Omit<GroupShirtPayment, "id" | "orderId" | "createdAt" | "kind" | "order">;
export type GroupShirtAccountType = "PROFIT" | "PURCHASED";
export type GroupShirtAccountEntry = { id: string; type: GroupShirtAccountType; amount: number; recipient: string; date: string; note: string; createdAt: string };
export type GroupShirtAccountEntryInput = Omit<GroupShirtAccountEntry, "id" | "createdAt">;
export const orderDateTime = (value?: string | null) => value ? new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }) : "Not recorded";
export const productionPaymentStatuses = ["PENDING", "PURCHASED", "PAID"] as const;
export type ProductionPaymentStatus = typeof productionPaymentStatuses[number];
export const stitchingPaymentStatuses = ["PENDING", "PAID"] as const;
export type StitchingPaymentStatus = typeof stitchingPaymentStatuses[number];
export const productionPaymentStatusLabel = (status?: string) => ({ PENDING: "Not purchased", PURCHASED: "Purchased — not paid", PAID: "Paid" })[status || "PENDING"];
export const stitchingPaymentStatusLabel = (status?: string) => ({ PENDING: "Not paid", PAID: "Paid" })[status || "PENDING"];
export type GroupShirtAmountTransaction = {
  id: string; createdAt: string; groupName: string; customerName: string;
  fabricPurchase: number; vestiPurchase: number; stitching: number;
  productionCost: number; orderSubtotal: number; shirtProfit: number;
};
export type GroupShirtCashInput = { type: "INWARD" | "EXPENSE"; amount: number; date: string; description: string };
export type GroupShirtCashEntry = GroupShirtCashInput & { id: string; createdAt: string };
export type GroupShirtAmountSummary = {
  amountInward: number; otherExpenses: number; cashEntries: GroupShirtCashEntry[];
  openingAmount: number; availableAmount: number; fabricPurchase: number; vestiPurchase: number;
  stitching: number; productionCost: number; shirtProfit: number;
  transactions: GroupShirtAmountTransaction[];
};
export const sizeLabel = (size: string) => size === "6M" ? "6 month baby" : ["20", "22", "24", "26", "28", "30"].includes(size) ? `${(Number(size) - 18) / 2} year / ${size}` : size;
export function sleeveQuantities(lines: ShirtLine[]) {
  return lines.reduce((totals, line) => {
    // Orders created before sleeve-wise entry are treated as half sleeve orders.
    const half = line.halfSleeveQuantity ?? (line.fullSleeveQuantity == null ? line.quantity : 0);
    const full = line.fullSleeveQuantity ?? 0;
    return { half: totals.half + half, full: totals.full + full };
  }, { half: 0, full: 0 });
}
export function orderAmounts(order: GroupShirtInput) {
  const round = (n: number) => Math.round((n + Number.EPSILON * Math.max(1, Math.abs(n))) * 100) / 100;
  const quantity = order.lines.reduce((sum, line) => sum + line.quantity, 0);
  const shirts = round(order.shirtRate == null ? order.lines.reduce((sum, line) => sum + line.quantity * line.rate, 0) : quantity * order.shirtRate);
  const vesti = round((order.vestiQuantity || 0) * (order.vestiRate || 0));
  const subtotal = round(shirts + vesti);
  const total = round(subtotal - (order.discount || 0));
  return { quantity, shirts, vesti, subtotal, total, balance: round(total - order.advance) };
}
export function productionAmounts(order: GroupShirtInput) {
  const round = (n: number) => Math.round((n + Number.EPSILON * Math.max(1, Math.abs(n))) * 100) / 100;
  const fabricTotal = round((order.fabricMetres || 0) * (order.fabricPrice || 0));
  const gst = round(fabricTotal * 0.05);
  const fabricPurchase = round(fabricTotal + gst + (order.transportCost || 0));
  const stitching = round((order.stitchingQuantity || 0) * (order.stitchingPrice || 0));
  const vestiPurchase = round((order.vestiPurchaseQuantity || 0) * (order.vestiPurchaseRate || 0));
  const production = round(fabricPurchase + stitching + vestiPurchase);
  return { fabricTotal, gst, fabricPurchase, stitching, vestiPurchase, production, profit: round(orderAmounts(order).subtotal - production) };
}

/** Only paid production costs reduce the Group Shirt available amount. */
export function paidProductionAmounts(order: GroupShirtInput) {
  const raw = productionAmounts(order);
  const fabricPurchase = order.fabricPaymentStatus === "PAID" ? raw.fabricPurchase : 0;
  const vestiPurchase = order.vestiPaymentStatus === "PAID" ? raw.vestiPurchase : 0;
  const stitching = order.stitchingPaymentStatus === "PAID" ? raw.stitching : 0;
  const production = fabricPurchase + vestiPurchase + stitching;
  return { fabricPurchase, vestiPurchase, stitching, production };
}

/** Branch-level totals for the Group Shirt Amount Transactions screen. */
export function groupShirtAmountTotals(orders: GroupShirtInput[], openingAmount: number, entries: GroupShirtCashInput[] = []): Omit<GroupShirtAmountSummary, "transactions" | "cashEntries"> {
  const round = (n: number) => Math.round((n + Number.EPSILON * Math.max(1, Math.abs(n))) * 100) / 100;
  const totals = orders.reduce((result, order) => {
    const costs = paidProductionAmounts(order);
    return {
      fabricPurchase: result.fabricPurchase + costs.fabricPurchase,
      vestiPurchase: result.vestiPurchase + costs.vestiPurchase,
      stitching: result.stitching + costs.stitching,
      productionCost: result.productionCost + costs.production,
      shirtProfit: result.shirtProfit + productionAmounts(order).profit,
    };
  }, { fabricPurchase: 0, vestiPurchase: 0, stitching: 0, productionCost: 0, shirtProfit: 0 });
  const amountInward = round(openingAmount + entries.filter(entry => entry.type === "INWARD").reduce((sum, entry) => sum + entry.amount, 0));
  const otherExpenses = round(entries.filter(entry => entry.type === "EXPENSE").reduce((sum, entry) => sum + entry.amount, 0));
  return {
    amountInward, otherExpenses,
    fabricPurchase: round(totals.fabricPurchase),
    vestiPurchase: round(totals.vestiPurchase),
    stitching: round(totals.stitching),
    productionCost: round(totals.productionCost),
    shirtProfit: round(totals.shirtProfit),
    openingAmount: round(openingAmount),
    availableAmount: round(amountInward - totals.productionCost - otherExpenses),
  };
}

export const orderStatuses = ["PROCESSING", "COMPLETED", "DELIVERED"] as const;
export type GroupShirtStatus = typeof orderStatuses[number];
export const normalizedStatus = (status: string): GroupShirtStatus => status === "COMPLETED" || status === "DELIVERED" ? status : "PROCESSING";
export const statusLabel = (status: string) => ({ PROCESSING: "Processing", COMPLETED: "Ready to Delivered", DELIVERED: "Delivered" })[normalizedStatus(status)];

/** Outstanding commitments across all orders, independent of list filters. */
export function outstandingProductionAmounts(orders: GroupShirtInput[]) {
  const totals = { fabricPurchased: 0, fabricPaid: 0, vestiPurchased: 0, vestiPaid: 0, stitchingPaid: 0, fabricToPurchase: 0, fabricToPay: 0, vestiToPurchase: 0, vestiToPay: 0, stitchingToPay: 0 };
  for (const order of orders) {
    const cost = productionAmounts(order);
    if (order.fabricPaymentStatus === 'PURCHASED' || order.fabricPaymentStatus === 'PAID') totals.fabricPurchased += cost.fabricPurchase;
    if (order.fabricPaymentStatus === 'PAID') totals.fabricPaid += cost.fabricPurchase;
    if (order.vestiPaymentStatus === 'PURCHASED' || order.vestiPaymentStatus === 'PAID') totals.vestiPurchased += cost.vestiPurchase;
    if (order.vestiPaymentStatus === 'PAID') totals.vestiPaid += cost.vestiPurchase;
    if (order.stitchingPaymentStatus === 'PAID') totals.stitchingPaid += cost.stitching;
    if (!order.fabricPaymentStatus || order.fabricPaymentStatus === 'PENDING') totals.fabricToPurchase += cost.fabricPurchase;
    if (order.fabricPaymentStatus === 'PURCHASED') totals.fabricToPay += cost.fabricPurchase;
    if (!order.vestiPaymentStatus || order.vestiPaymentStatus === 'PENDING') totals.vestiToPurchase += cost.vestiPurchase;
    if (order.vestiPaymentStatus === 'PURCHASED') totals.vestiToPay += cost.vestiPurchase;
    if (order.stitchingPaymentStatus !== 'PAID') totals.stitchingToPay += cost.stitching;
  }
  return Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, Math.round((value + Number.EPSILON) * 100) / 100])) as typeof totals;
}
