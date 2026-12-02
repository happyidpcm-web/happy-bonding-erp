import { useEffect, useState } from 'react';
import { api } from '../../api';
import { money } from '../../data';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import type { CustomDateRange } from '../../utils/invoiceDateRange';
import { summarizeDaily } from './dailySummaryTotals';
import './daily-summary.css';

type Report = Awaited<ReturnType<typeof api.reportTable>>;
export function DailySummary({ branchId }: { branchId: string }) {
  const [filter, setFilter] = useState('Yesterday');
  const [range, setRange] = useState<CustomDateRange>({ from: '', to: '' });
  const [data, setData] = useState<{ sales: Report; payments: Report; expenses: Report } | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setData(null); setError('');
    Promise.all(['sales-summary', 'cash-bank', 'expense-transactions'].map(kind => api.reportTable(kind, filter, range)))
      .then(([sales, payments, expenses]) => { if (active) setData({ sales, payments, expenses }); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Unable to load summary'); });
    return () => { active = false; };
  }, [filter, range, branchId, refresh]);
  const totals = data && summarizeDaily(data.sales.rows, data.payments.rows, data.expenses.rows);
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
      ].map(([label, amount, hint]) => <article className="card daily-summary-stat" key={String(label)}><span>{label}</span><strong>{money(Number(amount))}</strong><small>{hint}</small></article>)}</div>
      <article className="card daily-summary-net"><span>Net Remaining</span><strong>{money(totals.balance)}</strong><p>{money(totals.received)} received − {money(totals.expenses)} expenses − {money(totals.paid)} other payments</p><small>Selected-period movement only; opening cash and bank balances are not included. A/C includes UPI, so it is counted only once.</small></article>
      <article className="card daily-summary-table"><div className="card-title"><h2>Payment-wise Breakdown</h2></div><div className="daily-summary-scroll"><table><thead><tr><th>Payment Mode</th><th>Received</th><th>Expenses</th><th>Other Paid</th><th>Remaining</th></tr></thead><tbody>{totals.breakdown.filter(row => row.mode === 'Cash' || row.mode === 'UPI').map(row => <tr key={row.mode}><td>{row.mode}</td><td>{money(row.received)}</td><td>{money(row.expense)}</td><td>{money(row.paid)}</td><td><strong>{money(row.balance)}</strong></td></tr>)}</tbody></table></div></article>
      <article className="card daily-summary-table"><div className="card-title"><h2>Expenses · {data.expenses.rows.length}</h2></div>{!data.expenses.rows.length ? <p className="daily-summary-empty">No expenses in this period.</p> : <div className="daily-summary-scroll"><table><thead><tr>{['Date', 'Category', 'Paid To', 'Mode', 'Notes', 'Amount'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{data.expenses.rows.map((row, index) => <tr key={index}>{['Date', 'Category', 'Paid To', 'Mode', 'Notes', 'Amount'].map(key => <td key={key}>{key === 'Amount' ? money(Number(row[key])) : row[key] || '—'}</td>)}</tr>)}</tbody></table></div>}</article>
    </>}
  </div>;
}
