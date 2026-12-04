type Row = Record<string, string | number>;
export function summarizeDaily(sales: Row[], payments: Row[], expenses: Row[], collections: Row[] = []) {
  const modes = ['Cash', 'UPI', 'Card', 'Bank'];
  for (const row of [...payments, ...expenses]) if (!modes.includes(String(row.Mode))) modes.push(String(row.Mode));
  const sum = (rows: Row[], key: string) => Math.round(rows.reduce((total, row) => total + Number(row[key] || 0), 0) * 100) / 100;
  // Expenses also create OUT payments. Use the expense records once, including edits/deletions.
  const otherPayments = payments.filter(row => !String(row.Reference || '').startsWith('Expense: '));
  const breakdown = modes.map(mode => {
    const receipts = otherPayments.filter(row => row.Mode === mode);
    const received = sum(receipts, 'Received');
    const paid = sum(receipts, 'Paid');
    const expense = sum(expenses.filter(row => row.Mode === mode), 'Amount');
    return { mode, received, paid, expense, balance: Math.round((received - paid - expense) * 100) / 100 };
  });
  // The Total Received card follows invoice collections, so unallocated receipts
  // do not inflate paid sales. Cash and account balances still use all receipts.
  return { sales: sum(sales, 'Amount'), expenses: sum(expenses, 'Amount'), breakdown,
    received: sum(collections, 'Received'), paid: sum(breakdown, 'paid'), balance: sum(breakdown, 'balance'),
    cash: breakdown.find(row => row.mode === 'Cash')!.balance,
    account: sum(breakdown.filter(row => ['UPI', 'Card', 'Bank'].includes(row.mode)), 'balance') };
}
