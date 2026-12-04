type Row = Record<string, string | number>;
export const summaryViews = ['Sales Invoices', 'Received Sales Invoices', 'Store Expenses', 'Other Payments Out', 'Cash Sales Invoices', 'A/C Sales Invoices', 'UPI Expenses'] as const;
export function dailySummaryTransactions(view: number, sales: Row[], payments: Row[], expenses: Row[], collections: Row[] = []) {
  const sum = (rows: Row[], key: string) => Math.round(rows.reduce((n, r) => n + Number(r[key] || 0), 0) * 100) / 100;
  if (view === 0) return { rows: sales, columns: ['Date', 'Invoice', 'Party', 'Paid', 'Balance', 'Amount'], moneyColumns: ['Amount', 'Paid', 'Balance'], total: sum(sales, 'Amount'), note: 'Sales invoices dated within the selected period.' };
  if ([1, 4, 5].includes(view)) {
    const periodInvoiceIds = new Set(sales.map(r => String(r['Invoice ID'] || '')));
    const selected = collections.filter(r => periodInvoiceIds.has(String(r['Invoice ID'] || '')) && (view === 4 ? r.Mode === 'Cash' : view === 5 ? ['UPI', 'Card', 'Bank'].includes(String(r.Mode)) : true));
    const grouped = new Map<string, Row>();
    for (const row of selected) { const id = String(row['Invoice ID']); const previous = grouped.get(id); if (!previous) grouped.set(id, { ...row }); else { previous.Received = Math.round((Number(previous.Received) + Number(row.Received)) * 100) / 100; previous.Mode = [...new Set([...String(previous.Mode).split(' + '), String(row.Mode)])].join(' + '); } }
    const rows = [...grouped.values()].sort((a, b) => String(b.Date).localeCompare(String(a.Date)));
    return { rows, columns: ['Date', 'Invoice', 'Party', 'Amount', 'Mode', 'Received'], moneyColumns: ['Amount', 'Received'], total: sum(rows, 'Received'), note: 'Payments allocated to invoices dated in this period; payment dates may differ.' };
  }
  if (view === 2) return { rows: expenses, columns: ['Date', 'Category', 'Paid To', 'Mode', 'Notes', 'Amount'], moneyColumns: ['Amount'], total: sum(expenses, 'Amount'), note: 'Store expenses dated within the selected period.' };
  if (view === 6) { const rows = expenses.filter(r => r.Mode === 'UPI'); return { rows, columns: ['Date', 'Category', 'Paid To', 'Mode', 'Notes', 'Amount'], moneyColumns: ['Amount'], total: sum(rows, 'Amount'), note: 'UPI expenses in the selected period.' }; }
  const receipts = payments.filter(r => !String(r.Reference || '').startsWith('Expense: '));
  const outgoing: Row[] = receipts.filter(r => Number(r.Paid) > 0).map(r => ({ Date: r.Date, Type: 'Other payment', Reference: r.Reference || 'Payment out', Mode: r.Mode, Amount: Number(r.Paid) }));
  if (view === 3) return { rows: outgoing, columns: ['Date', 'Type', 'Reference', 'Mode', 'Amount'], moneyColumns: ['Amount'], total: sum(outgoing, 'Amount'), note: 'Payments out excluding store expenses.' };
  const incoming = receipts.filter(r => Number(r.Received) > 0).map(r => ({ Date: r.Date, Type: 'Collection', Reference: r.Reference || 'Payment receipt', Mode: r.Mode, Amount: Number(r.Received) }));
  const costs = expenses.map(r => ({ Date: r.Date, Type: 'Expense', Reference: [r.Category, r['Paid To'], r.Notes].filter(Boolean).join(' / '), Mode: r.Mode, Amount: -Number(r.Amount) }));
  const rows: Row[] = [...incoming, ...outgoing.map(r => ({ ...r, Amount: -Number(r.Amount) })), ...costs]; rows.sort((a, b) => String(b.Date).localeCompare(String(a.Date)));
  return { rows, columns: ['Date', 'Type', 'Reference', 'Mode', 'Amount'], moneyColumns: ['Amount'], total: sum(rows, 'Amount'), note: 'Positive amounts are collections; negative amounts are expenses and payments out.' };
}
