type Row = Record<string, string | number>;
export function summarizeDaily(sales: Row[], payments: Row[], expenses: Row[], collections: Row[] = []) {
  const modes = ['Cash', 'UPI', 'Card', 'Bank'];
  for (const row of [...payments, ...expenses]) if (!modes.includes(String(row.Mode))) modes.push(String(row.Mode));
  const sum = (rows: Row[], key: string) => Math.round(rows.reduce((total, row) => total + Number(row[key] || 0), 0) * 100) / 100;
  // Expenses also create OUT payments. Use the expense records once, including edits/deletions.
  const otherPayments = payments.filter(row => !String(row.Reference || '').startsWith('Expense: '));
  const periodInvoiceIds = new Set(sales.map(row => String(row['Invoice ID'] || '')));
  const periodCollections = collections.filter(row => periodInvoiceIds.has(String(row['Invoice ID'] || '')));
  const breakdown = modes.map(mode => {
    const receipts = otherPayments.filter(row => row.Mode === mode);
    const received = sum(periodCollections.filter(row => row.Mode === mode), 'Received');
    const paid = sum(receipts, 'Paid');
    const expense = sum(expenses.filter(row => row.Mode === mode), 'Amount');
    return { mode, received, paid, expense, balance: Math.round((received - paid - expense) * 100) / 100 };
  });
  const salesTotal = sum(sales, 'Amount');
  const invoiceReceived = sum(periodCollections, 'Received');
  // Count collections only when both the collection and invoice dates are in
  // this period, keeping each receipt in its recorded payment mode.
  return { sales: salesTotal, expenses: sum(expenses, 'Amount'), breakdown,
    received: invoiceReceived, paid: sum(breakdown, 'paid'), balance: Math.round((salesTotal - invoiceReceived) * 100) / 100,
    cash: breakdown.find(row => row.mode === 'Cash')!.balance,
    account: sum(breakdown.filter(row => ['UPI', 'Card', 'Bank'].includes(row.mode)), 'balance') };
}
