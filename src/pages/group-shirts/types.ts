export const adultSizes = ["S", "M", "L", "XL", "XXL", "3XL", "4XL", "5XL", "6XL", "7XL"] as const;
export const shirtSizes = ["6M", "20", "22", "24", "26", "28", "30", "32", "34", ...adultSizes] as const;
export type ShirtLine = { size: string; quantity: number; halfSleeveQuantity?: number; fullSleeveQuantity?: number; rate: number; photo: string };
export type GroupShirtInput = {
  fabricSupplier?: string; fabricMetres?: number; fabricPrice?: number; transportCost?: number;
  stitchingQuantity?: number; stitchingPrice?: number; vestiPurchaseQuantity: number; vestiPurchaseRate: number;
  groupName: string; customerName: string; phone: string; orderDate?: string; deliveryDate: string;
  fabric: string; colour: string; sleeve: string; printing: string; notes: string;
  shirtRate: number | null; discount: number; vestiQuantity: number; vestiRate: number;
  otherAccessoriesQuantity: number; otherAccessoriesRate: number;
  photo: string; advance: number; advanceCash?: number; advanceUpi?: number; advancePaymentDate?: string; advancePaymentAt?: string; advanceReference?: string; additionalAdvanceAmount?: number; additionalAdvanceMethod?: "CASH" | "UPI"; additionalAdvanceDate?: string; additionalAdvanceAt?: string; additionalAdvanceReference?: string; lines: ShirtLine[];
  fabricPaymentStatus?: ProductionPaymentStatus; vestiPaymentStatus?: ProductionPaymentStatus; stitchingPaymentStatus?: StitchingPaymentStatus;
  productionCosts?: GroupShirtProductionCost[]; productionPayments?: GroupShirtProductionPayment[];
};
export type GroupShirtCostType = "FABRIC" | "VESTI" | "STITCHING" | "OTHER";
export type GroupShirtPaymentMethod = "CASH" | "UPI" | "UNKNOWN";
export type GroupShirtProductionCost = { id: string; orderId: string; type: GroupShirtCostType; supplier: string; description: string; quantity: number; unit: string; amount: number; purchaseAt: string; invoiceReference: string; notes: string; legacyKey?: string | null; voidedAt?: string | null; payments?: GroupShirtProductionPayment[] };
export type GroupShirtProductionPayment = { id: string; orderId: string; costId?: string | null; amount: number; method: GroupShirtPaymentMethod; paidAt: string; reference?: string | null; voidedAt?: string | null; idempotencyKey?: string | null };
export type GroupShirtOrderStatusEvent = { id: string; orderId: string; fromStatus?: string | null; toStatus: string; changedAt: string; actorName?: string };
export type GroupShirtAuditRecord = { id: string; entityType: string; entityId: string; action: string; before?: unknown; after?: unknown; reason?: string; occurredAt: string; actorName?: string };
export type GroupShirtOrder = GroupShirtInput & { id: string; orderNumber: string; orderDate: string; createdAt: string; status: string; readyToDeliverAt?: string | null; deliveredAt?: string | null; payments?: GroupShirtPayment[]; productionCosts?: GroupShirtProductionCost[]; productionPayments?: GroupShirtProductionPayment[]; statusHistory?: GroupShirtOrderStatusEvent[]; auditRecords?: GroupShirtAuditRecord[] };
export type GroupShirtPayment = { id: string; orderId: string; amount: number; method: GroupShirtPaymentMethod; kind: "ADVANCE" | "COLLECTION"; payerName: string; date: string; paymentAt?: string | null; reference?: string | null; idempotencyKey?: string | null; voidedAt?: string | null; createdAt: string; order?: { id: string; orderNumber?: string; groupName: string; customerName: string; phone: string; status: string } };
export type GroupShirtPaymentInput = { amount: number; method: "CASH" | "UPI"; payerName: string; date: string; paymentAt?: string; reference?: string; idempotencyKey?: string };
export type GroupShirtAccountType = "PROFIT" | "PURCHASED";
export type GroupShirtAccountEntry = { id: string; type: GroupShirtAccountType; amount: number; recipient: string; date: string; note: string; createdAt: string; source?: "MANUAL" | "ORDER"; direction?: "CREDIT" | "DEBIT"; orderId?: string | null; customerName?: string | null; idempotencyKey?: string | null };
export type GroupShirtAccountEntryInput = Omit<GroupShirtAccountEntry, "id" | "createdAt">;
export const orderDateTime = (value?: string | null) => value ? new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }) : "Not recorded";
export const productionPaymentStatuses = ["PENDING", "PURCHASED", "PAID"] as const;
export type ProductionPaymentStatus = typeof productionPaymentStatuses[number];
export const stitchingPaymentStatuses = ["PENDING", "PAID"] as const;
export type StitchingPaymentStatus = typeof stitchingPaymentStatuses[number];
export const productionPaymentStatusLabel = (status?: string) => ({ PENDING: "Not purchased", PURCHASED: "Purchased — not paid", PAID: "Paid" })[status || "PENDING"];
export const stitchingPaymentStatusLabel = (status?: string) => ({ PENDING: "Not paid", PAID: "Paid" })[status || "PENDING"];
export type GroupShirtAmountTransaction = {
  id: string; orderNumber: string; createdAt: string; groupName: string; customerName: string; status: string;
  fabricPurchase: number; vestiPurchase: number; stitching: number;
  otherProduction: number; productionCost: number; orderSubtotal: number; discount: number; netSales: number; shirtProfit: number;
  profitStatus: "ESTIMATED" | "FINAL";
};
export const groupShirtExpenseCategories = ["Home", "Savings", "Shop expenses", "Food", "Petrol", "Borrow return", "Salary", "Ads", "Zendly", "Bondcraft", "EMI", "Group shirt profit", "Group shirt advance", "Other"] as const;
export type GroupShirtExpenseCategory = typeof groupShirtExpenseCategories[number];
export type GroupShirtCashInput = { type: "INWARD" | "EXPENSE"; category?: GroupShirtExpenseCategory; amount: number; date: string; description: string };
export type GroupShirtCashEntry = GroupShirtCashInput & { id: string; createdAt: string; source?: "MANUAL" | "ORDER"; orderId?: string; orderNumber?: string; customerName?: string; method?: GroupShirtPaymentMethod; sourceReference?: string };
export type GroupShirtAmountSummary = {
  amountInward: number; otherExpenses: number; cashEntries: GroupShirtCashEntry[];
  manualInward: number; customerCollections: number; customerCash: number; customerUpi: number; manualExpenses: number; paidProductionExpenses: number;
  openingAmount: number; availableAmount: number; fabricPurchase: number; vestiPurchase: number;
  stitching: number; otherProduction: number; productionCost: number; shirtProfit: number;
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
  const otherAccessories = round((order.otherAccessoriesQuantity || 0) * (order.otherAccessoriesRate || 0));
  const subtotal = round(shirts + vesti + otherAccessories);
  const total = round(subtotal - (order.discount || 0));
  return { quantity, shirts, vesti, otherAccessories, subtotal, total, balance: round(total - order.advance) };
}
export function productionAmounts(order: GroupShirtInput) {
  const round = (n: number) => Math.round((n + Number.EPSILON * Math.max(1, Math.abs(n))) * 100) / 100;
  if (order.productionCosts?.length) {
    const costs = order.productionCosts.filter(cost => !cost.voidedAt).reduce((sum, cost) => ({
      fabricPurchase: sum.fabricPurchase + (cost.type === "FABRIC" ? cost.amount : 0),
      vestiPurchase: sum.vestiPurchase + (cost.type === "VESTI" ? cost.amount : 0),
      stitching: sum.stitching + (cost.type === "STITCHING" ? cost.amount : 0),
      otherProduction: sum.otherProduction + (cost.type === "OTHER" ? cost.amount : 0),
    }), { fabricPurchase: 0, vestiPurchase: 0, stitching: 0, otherProduction: 0 });
    const production = round(costs.fabricPurchase + costs.vestiPurchase + costs.stitching + costs.otherProduction);
    return { fabricTotal: costs.fabricPurchase, gst: 0, ...costs, production, profit: round(orderAmounts(order).total - production) };
  }
  const fabricTotal = round((order.fabricMetres || 0) * (order.fabricPrice || 0));
  const gst = round(fabricTotal * 0.05);
  const fabricPurchase = round(fabricTotal + gst + (order.transportCost || 0));
  const stitching = round((order.stitchingQuantity || 0) * (order.stitchingPrice || 0));
  const vestiPurchase = round((order.vestiPurchaseQuantity || 0) * (order.vestiPurchaseRate || 0));
  const production = round(fabricPurchase + stitching + vestiPurchase);
  return { fabricTotal, gst, fabricPurchase, stitching, vestiPurchase, otherProduction: 0, production, profit: round(orderAmounts(order).total - production) };
}

/** Only paid production costs reduce the Group Shirt available amount. */
export function paidProductionAmounts(order: GroupShirtInput, payments?: GroupShirtProductionPayment[]) {
  const raw = productionAmounts(order);
  if (order.productionCosts?.length) {
    const active = (payments ?? order.productionPayments ?? order.productionCosts.flatMap(cost => cost.payments ?? [])).filter(payment => !payment.voidedAt);
    return {
      fabricPurchase: active.filter(payment => order.productionCosts?.some(cost => cost.id === payment.costId && cost.type === "FABRIC" && !cost.voidedAt)).reduce((sum, payment) => sum + payment.amount, 0),
      vestiPurchase: active.filter(payment => order.productionCosts?.some(cost => cost.id === payment.costId && cost.type === "VESTI" && !cost.voidedAt)).reduce((sum, payment) => sum + payment.amount, 0),
      stitching: active.filter(payment => order.productionCosts?.some(cost => cost.id === payment.costId && cost.type === "STITCHING" && !cost.voidedAt)).reduce((sum, payment) => sum + payment.amount, 0),
      otherProduction: active.filter(payment => order.productionCosts?.some(cost => cost.id === payment.costId && cost.type === "OTHER" && !cost.voidedAt)).reduce((sum, payment) => sum + payment.amount, 0),
      production: active.reduce((sum, payment) => sum + payment.amount, 0),
    };
  }
  const fabricPurchase = order.fabricPaymentStatus === "PAID" ? raw.fabricPurchase : 0;
  const vestiPurchase = order.vestiPaymentStatus === "PAID" ? raw.vestiPurchase : 0;
  const stitching = order.stitchingPaymentStatus === "PAID" ? raw.stitching : 0;
  const production = fabricPurchase + vestiPurchase + stitching;
  return { fabricPurchase, vestiPurchase, stitching, otherProduction: 0, production };
}

/** Branch-level totals for the Group Shirt Amount Transactions screen. */
export function groupShirtAmountTotals(orders: GroupShirtInput[], openingAmount: number, entries: GroupShirtCashInput[] = [], customerPayments: GroupShirtPayment[] = [], productionPayments?: GroupShirtProductionPayment[]): Omit<GroupShirtAmountSummary, "transactions" | "cashEntries"> {
  const round = (n: number) => Math.round((n + Number.EPSILON * Math.max(1, Math.abs(n))) * 100) / 100;
  const totals = orders.reduce((result, order) => {
    const costs = paidProductionAmounts(order, order.productionPayments ?? productionPayments);
    return {
      fabricPurchase: result.fabricPurchase + costs.fabricPurchase,
      vestiPurchase: result.vestiPurchase + costs.vestiPurchase,
      stitching: result.stitching + costs.stitching,
      otherProduction: result.otherProduction + costs.otherProduction,
      productionCost: result.productionCost + costs.production,
      shirtProfit: result.shirtProfit + productionAmounts(order).profit,
    };
  }, { fabricPurchase: 0, vestiPurchase: 0, stitching: 0, otherProduction: 0, productionCost: 0, shirtProfit: 0 });
  const amountInward = round(entries.filter(entry => entry.type === "INWARD").reduce((sum, entry) => sum + entry.amount, 0));
  const otherExpenses = round(entries.filter(entry => entry.type === "EXPENSE").reduce((sum, entry) => sum + entry.amount, 0));
  const activeCustomerPayments = customerPayments.filter(payment => !payment.voidedAt);
  const customerCash = round(activeCustomerPayments.filter(payment => payment.method === "CASH").reduce((sum, payment) => sum + payment.amount, 0));
  const customerUpi = round(activeCustomerPayments.filter(payment => payment.method === "UPI").reduce((sum, payment) => sum + payment.amount, 0));
  const customerCollections = round(activeCustomerPayments.reduce((sum, payment) => sum + payment.amount, 0));
  const paidProductionExpenses = round(totals.productionCost);
  const productionCosts = orders.reduce((sum, order) => {
    const amounts = productionAmounts(order);
    return { fabricPurchase: sum.fabricPurchase + amounts.fabricPurchase, vestiPurchase: sum.vestiPurchase + amounts.vestiPurchase, stitching: sum.stitching + amounts.stitching, otherProduction: sum.otherProduction + amounts.otherProduction, productionCost: sum.productionCost + amounts.production };
  }, { fabricPurchase: 0, vestiPurchase: 0, stitching: 0, otherProduction: 0, productionCost: 0 });
  const manualExpenses = otherExpenses;
  const totalInward = amountInward;
  const totalExpenses = round(manualExpenses + paidProductionExpenses);
  return {
    amountInward, otherExpenses: manualExpenses,
    manualInward: amountInward, customerCollections, customerCash, customerUpi, manualExpenses, paidProductionExpenses,
    fabricPurchase: round(productionCosts.fabricPurchase),
    vestiPurchase: round(productionCosts.vestiPurchase),
    stitching: round(productionCosts.stitching),
    otherProduction: round(productionCosts.otherProduction),
    productionCost: round(productionCosts.productionCost),
    shirtProfit: round(totals.shirtProfit),
    openingAmount: round(openingAmount),
    availableAmount: round(openingAmount + totalInward - totalExpenses),
  };
}

export const orderStatuses = ["PROCESSING", "COMPLETED", "DELIVERED"] as const;
export type GroupShirtStatus = typeof orderStatuses[number];
export const normalizedStatus = (status: string): GroupShirtStatus => status === "COMPLETED" || status === "DELIVERED" ? status : "PROCESSING";
export const statusLabel = (status: string) => ({ PROCESSING: "Processing", COMPLETED: "Ready for Delivery", DELIVERED: "Delivered" })[normalizedStatus(status)];

/** Outstanding commitments across all orders, independent of list filters. */
export function outstandingProductionAmounts(orders: GroupShirtInput[]) {
  const totals = { fabricPurchased: 0, fabricPaid: 0, vestiPurchased: 0, vestiPaid: 0, stitchingPaid: 0, fabricToPurchase: 0, fabricToPay: 0, vestiToPurchase: 0, vestiToPay: 0, stitchingToPay: 0 };
  for (const order of orders) {
    const cost = productionAmounts(order);
    const legacyCost = order.productionCosts?.length ? productionAmounts({ ...order, productionCosts: undefined }) : cost;
    const purchaseRows = (order.productionCosts || []).filter(row => !row.voidedAt);
    const addPurchased = (type: "FABRIC" | "VESTI" | "STITCHING", amount: number, paid: number) => {
      if (type === "FABRIC") { totals.fabricPurchased += amount; totals.fabricPaid += paid; totals.fabricToPay += Math.max(0, amount - paid); }
      if (type === "VESTI") { totals.vestiPurchased += amount; totals.vestiPaid += paid; totals.vestiToPay += Math.max(0, amount - paid); }
      if (type === "STITCHING") { totals.stitchingPaid += paid; totals.stitchingToPay += Math.max(0, amount - paid); }
    };
    const addLegacy = (type: "FABRIC" | "VESTI" | "STITCHING", amount: number, status?: string) => {
      if (amount <= 0) return;
      if (type === "FABRIC") {
        if (status === "PURCHASED" || status === "PAID") totals.fabricPurchased += amount;
        if (status === "PAID") totals.fabricPaid += amount;
        if (!status || status === "PENDING") totals.fabricToPurchase += amount;
        if (status === "PURCHASED") totals.fabricToPay += amount;
      } else if (type === "VESTI") {
        if (status === "PURCHASED" || status === "PAID") totals.vestiPurchased += amount;
        if (status === "PAID") totals.vestiPaid += amount;
        if (!status || status === "PENDING") totals.vestiToPurchase += amount;
        if (status === "PURCHASED") totals.vestiToPay += amount;
      } else if (status === "PAID") totals.stitchingPaid += amount;
      else totals.stitchingToPay += amount;
    };
    for (const type of ["FABRIC", "VESTI", "STITCHING"] as const) {
      const rows = purchaseRows.filter(row => row.type === type);
      const legacyRows = rows.filter(row => row.legacyKey);
      const actualRows = rows.filter(row => !row.legacyKey);
      const actualTotal = actualRows.reduce((sum, row) => sum + row.amount, 0);
      const actualPaid = actualRows.reduce((sum, row) => sum + (row.payments || []).filter(payment => !payment.voidedAt).reduce((n, payment) => n + payment.amount, 0), 0);
      addPurchased(type, actualTotal, actualPaid);
      const status = type === "FABRIC" ? order.fabricPaymentStatus : type === "VESTI" ? order.vestiPaymentStatus : order.stitchingPaymentStatus;
      const legacyAmount = legacyRows.length ? legacyRows.reduce((sum, row) => sum + row.amount, 0) : actualRows.length ? 0 : type === "FABRIC" ? legacyCost.fabricPurchase : type === "VESTI" ? legacyCost.vestiPurchase : legacyCost.stitching;
      addLegacy(type, legacyAmount, status);
    }
  }
  return Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, Math.round((value + Number.EPSILON) * 100) / 100])) as typeof totals;
}
