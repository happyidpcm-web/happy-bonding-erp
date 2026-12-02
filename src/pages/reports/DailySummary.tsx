import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { money } from '../../data';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import type { CustomDateRange } from '../../utils/invoiceDateRange';
import { summarizeDaily } from './dailySummaryTotals';
import './daily-summary.css';
import { dailySummaryTransactions, summaryViews } from './dailySummaryTransactions';

type Report = Awaited<ReturnType<typeof api.reportTable>>;
export function DailySummary({ branchId, onOpenInvoice }: { branchId: string; onOpenInvoice: (id: string) => Promise<void> }) {
  const [selectedView, setSelectedView] = useState<number | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [filter, setFilter] = useState('Yesterday');
  const [range, setRange] = useState<CustomDateRange>({ from: '', to: '' });
  const [data, setData] = useState<{ sales: Report; payments: Report; expenses: Report; collections: Report } | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (selectedView === null || !panelRef.current) return;
    const id = window.setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
    return () => window.clearTimeout(id);
  }, [selectedView, data]);
  useEffect(() => {
    let active = true;
    setData(null); setError('');
    Promise.all(['sales-summary', 'cash-bank', 'expense-transactions', 'invoice-collections'].map(kind => api.reportTable(kind, filter, range)))
      .then(([sales, payments, expenses, collections]) => { if (active) setData({ sales, payments, expenses, collections }); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Unable to load summary'); });
    return () => { active = false; };
  }, [filter, range, branchId, refresh]);
  const totals = data && summarizeDaily(data.sales.rows, data.payments.rows, data.expenses.rows);
  const transactions = data && selectedView !== null ? dailySummaryTransactions(selectedView, data.sales.rows, data.payments.rows, data.expenses.rows, data.collections.rows) : null;
  return <div className="daily-summary">
    <div className="page-heading"><div><h1>Daily Summary</h1><p>Sales, collections, expenses and money remaining for your selected period.</p></div></div>
    <div className="daily-summary-filters"><DateRangeFilter value={filter} range={range} onChange={setFilter} onRangeChange={setRange} showTime={false} /><button className="secondary" onClick={() => setRefresh(n => n + 1)}>Refresh</button></div>
    {error ? <p role="alert">{error} <button className="secondary" onClick={() => setRefresh(n => n + 1)}>Retry</button></p> : !data || !totals ? <p role="status">Loading summary...</p> : <>
      <p className="daily-summary-period">{filter === 'All' ? 'All recorded dates' : `${data.sales.from} to ${data.sales.to}`} · {data.sales.rows.length} bills</p>
      <div className="daily-summary-cards">{[
        ['Total Sales', totals.sales, 'Posted bills in this period'],
        ['Total Received', totals.received, 'Actual collections, including older bill payments'],
        ['Total Expenses', totals.expenses, 'Saved store expenses'],
        ['Other Payments Out', totals.paid, 'Payments excluding store expenses'],
        ['Cash in Hand (Period)', totals.cash, 'Cash received − cash expenses − other cash payments'],
        ['A/C Remaining (Period)', totals.account, 'UPI + Bank + Card, after their expenses and payments'],
        ['UPI Expenses', totals.breakdown.find(row => row.mode === 'UPI')?.expense ?? 0, 'Included in total expenses'],
      ].map(([label, amount, hint], index) => <button type="button" className={`card daily-summary-stat${selectedView === index ? ' selected' : ''}`} key={String(label)} aria-pressed={selectedView === index} onClick={() => setSelectedView(index)}><span>{label}</span><strong>{money(Number(amount))}</strong><small>{hint}</small></button>)}</div>
      <article className="card daily-summary-net"><span>Net Remaining</span><strong>{money(totals.balance)}</strong><p>{money(totals.received)} received − {money(totals.expenses)} expenses − {money(totals.paid)} other payments</p><small>Selected-period movement only; opening cash and bank balances are not included. A/C includes UPI, so it is counted only once.</small></article>
      {transactions && selectedView !== null && <section ref={panelRef} className="card daily-summary-table daily-summary-transactions"><div className="card-title"><div><h2>{summaryViews[selectedView]}</h2><p>{transactions.note}</p></div><button type="button" className="secondary" onClick={() => setSelectedView(null)}>Close</button></div>{!transactions.rows.length ? <p className="daily-summary-empty">No transactions for this selection.</p> : <div className="daily-summary-scroll"><table><thead><tr>{transactions.columns.map(c => <th key={c}>{c}</th>)}</tr></thead><tbody>{transactions.rows.map((row, i) => <tr key={i}>{transactions.columns.map(c => <td key={c}>{c === 'Invoice' && row['Invoice ID'] ? <button type="button" className="text-button" disabled={!!openingId} onClick={async () => { setOpeningId(String(row['Invoice ID'])); try { await onOpenInvoice(String(row['Invoice ID'])); } finally { setOpeningId(null); } }}>{openingId === row['Invoice ID'] ? 'Opening...' : row.Invoice}</button> : transactions.moneyColumns.includes(c) ? money(Number(row[c])) : row[c] || '—'}</td>)}</tr>)}</tbody></table></div>}</section>}
      {selectedView === null && <><article className="card daily-summary-table"><div className="card-title"><h2>Payment-wise Breakdown</h2></div><div className="daily-summary-scroll"><table><thead><tr><th>Payment Mode</th><th>Received</th><th>Expenses</th><th>Other Paid</th><th>Remaining</th></tr></thead><tbody>{totals.breakdown.filter(row => row.mode === 'Cash' || row.mode === 'UPI').map(row => <tr key={row.mode}><td>{row.mode}</td><td>{money(row.received)}</td><td>{money(row.expense)}</td><td>{money(row.paid)}</td><td><strong>{money(row.balance)}</strong></td></tr>)}</tbody></table></div></article>
      <article className="card daily-summary-table"><div className="card-title"><h2>Expenses · {data.expenses.rows.length}</h2></div>{!data.expenses.rows.length ? <p className="daily-summary-empty">No expenses in this period.</p> : <div className="daily-summary-scroll"><table><thead><tr>{['Date', 'Category', 'Paid To', 'Mode', 'Notes', 'Amount'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{data.expenses.rows.map((row, index) => <tr key={index}>{['Date', 'Category', 'Paid To', 'Mode', 'Notes', 'Amount'].map(key => <td key={key}>{key === 'Amount' ? money(Number(row[key])) : row[key] || '—'}</td>)}</tr>)}</tbody></table></div>}</article>
      </>}
    </>}
  </div>;
}
