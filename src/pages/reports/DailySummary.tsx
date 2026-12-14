import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../api';
import { money } from '../../data';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import type { CustomDateRange } from '../../utils/invoiceDateRange';
import { summarizeDaily } from './dailySummaryTotals';
import './daily-summary.css';
import { dailySummaryTransactions, summaryViews } from './dailySummaryTransactions';

type Report = Awaited<ReturnType<typeof api.reportTable>>;
type CashCounts = { note500: number; note200: number; note100: number; note50: number; note20: number; note10: number; note5: number };
const cashDenominations: Array<{ key: keyof CashCounts; value: number }> = [{ key: 'note500', value: 500 }, { key: 'note200', value: 200 }, { key: 'note100', value: 100 }, { key: 'note50', value: 50 }, { key: 'note20', value: 20 }, { key: 'note10', value: 10 }, { key: 'note5', value: 5 }];
const localDate = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
export function DailySummary({ branchId, onOpenInvoice }: { branchId: string; onOpenInvoice: (id: string) => Promise<void> }) {
  const [selectedView, setSelectedView] = useState<number | null>(null);
  const [cashCountDate, setCashCountDate] = useState(localDate);
  const [cashCounts, setCashCounts] = useState<CashCounts>({ note500: 0, note200: 0, note100: 0, note50: 0, note20: 0, note10: 0, note5: 0 });
  const [cashCountLoading, setCashCountLoading] = useState(false);
  const [cashCountSaving, setCashCountSaving] = useState(false);
  const [cashCountMessage, setCashCountMessage] = useState('');
  const [cashCountError, setCashCountError] = useState('');
  const panelRef = useRef<HTMLElement>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [filter, setFilter] = useState('Today');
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
  const totals = data && summarizeDaily(data.sales.rows, data.payments.rows, data.expenses.rows, data.collections.rows);
  useEffect(() => {
    if (selectedView !== 4) return;
    let active = true;
    setCashCountLoading(true); setCashCountError(''); setCashCountMessage('');
    api.dailyCashDenominationCount(cashCountDate).then(value => { if (active) setCashCounts({ note500: value.note500, note200: value.note200, note100: value.note100, note50: value.note50, note20: value.note20, note10: value.note10, note5: value.note5 }); }).catch(e => { if (active) setCashCountError(e instanceof Error ? e.message : 'Unable to load cash count'); }).finally(() => { if (active) setCashCountLoading(false); });
    return () => { active = false; };
  }, [selectedView, cashCountDate, branchId]);
  useEffect(() => {
    if (selectedView !== 4 || filter === 'All' || !data) return;
    if (cashCountDate < data.collections.from || cashCountDate > data.collections.to) setCashCountDate(data.collections.to);
  }, [selectedView, filter, data, cashCountDate]);
  const countedCash = useMemo(() => cashDenominations.reduce((sum, denomination) => sum + denomination.value * cashCounts[denomination.key], 0), [cashCounts]);
  const countedPieces = useMemo(() => cashDenominations.reduce((sum, denomination) => sum + cashCounts[denomination.key], 0), [cashCounts]);
  const expectedCash = data ? data.collections.rows.filter(row => row.Mode === 'Cash' && String(row.Date) === cashCountDate).reduce((sum, row) => sum + Number(row.Received || 0), 0) : 0;
  const saveCashCount = async () => {
    setCashCountSaving(true); setCashCountMessage(''); setCashCountError('');
    try { const counts = { note500: cashCounts.note500, note200: cashCounts.note200, note100: cashCounts.note100, note50: cashCounts.note50, note20: cashCounts.note20, note10: cashCounts.note10, note5: cashCounts.note5 }; const saved = await api.saveDailyCashDenominationCount(cashCountDate, counts); setCashCounts({ note500: saved.note500, note200: saved.note200, note100: saved.note100, note50: saved.note50, note20: saved.note20, note10: saved.note10, note5: saved.note5 }); setCashCountMessage('Cash count saved for this date.'); }
    catch (e) { setCashCountError(e instanceof Error ? e.message : 'Unable to save cash count'); }
    finally { setCashCountSaving(false); }
  };
  const transactions = data && selectedView !== null ? dailySummaryTransactions(selectedView, data.sales.rows, data.payments.rows, data.expenses.rows, data.collections.rows) : null;
  return <div className="daily-summary">
    <div className="page-heading"><div><h1>Daily Summary</h1><p>Sales, collections, expenses and money remaining for your selected period.</p></div></div>
    <div className="daily-summary-filters"><DateRangeFilter value={filter} range={range} onChange={setFilter} onRangeChange={setRange} showTime={false} /><button className="secondary" onClick={() => setRefresh(n => n + 1)}>Refresh</button></div>
    {error ? <p role="alert">{error} <button className="secondary" onClick={() => setRefresh(n => n + 1)}>Retry</button></p> : !data || !totals ? <p role="status">Loading summary...</p> : <>
      <p className="daily-summary-period">{filter === 'All' ? 'All recorded dates' : `${data.sales.from} to ${data.sales.to}`} · {data.sales.rows.length} bills</p>
      <div className="daily-summary-cards">{[
        ['Total Sales', totals.sales, 'Posted bills in this period'],
        ['Total Received', totals.received, 'Paid amounts for invoices dated in this period'],
        ['Total Expenses', totals.expenses, 'Saved store expenses'],
        ['Other Payments Out', totals.paid, 'Payments excluding store expenses'],
        ['Cash in Hand (Period)', totals.cash, 'Cash received − cash expenses − other cash payments'],
        ['A/C Remaining (Period)', totals.account, 'UPI + Bank + Card, after their expenses and payments'],
      ].map(([label, amount], index) => <button type="button" className={`card daily-summary-stat${selectedView === index ? ' selected' : ''}`} key={String(label)} aria-pressed={selectedView === index} onClick={() => setSelectedView(index)}><span>{label}</span><strong>{money(Number(amount))}</strong></button>)}</div>
      <article className="card daily-summary-net"><span>Net Remaining</span><strong>{money(totals.balance)}</strong><small>Total Sales − Total Received for the selected period.</small></article>
      {transactions && selectedView !== null && <section ref={panelRef} className="card daily-summary-table daily-summary-transactions"><div className="card-title"><div><h2>{summaryViews[selectedView]}</h2><p>{transactions.note}</p></div><button type="button" className="secondary" onClick={() => setSelectedView(null)}>Close</button></div>{selectedView === 4 && <div className="daily-cash-count">
          <div className="daily-cash-count-heading"><div><h3>Cash denomination count</h3><p>Count the cash for a date and compare it with cash received. For this report, the date follows the invoice date. Saving this count does not change transactions.</p></div><label>Count date<input aria-label="Cash count date" type="date" min={filter === 'All' ? undefined : data!.collections.from} max={filter === 'All' ? undefined : data!.collections.to} value={cashCountDate} onChange={event => setCashCountDate(event.target.value)} /></label></div>
          <div className="daily-cash-count-grid">{cashDenominations.map(({ key, value }) => <label key={key}><span>{String.fromCharCode(8377)}{value}</span><input type="number" min="0" step="1" inputMode="numeric" aria-label={`\u20b9${value} notes or coins`} value={cashCounts[key]} disabled={cashCountLoading} onChange={event => { const count = Math.max(0, Math.floor(Number(event.target.value) || 0)); setCashCounts(current => ({ ...current, [key]: count })); setCashCountMessage(''); }} /></label>)}</div>
          <div className="daily-cash-count-summary"><span>{countedPieces} pieces</span><strong>Physical cash: {money(countedCash)}</strong><span>Cash received: {money(expectedCash)}</span><strong className={countedCash === expectedCash ? 'is-balanced' : 'is-different'}>{countedCash === expectedCash ? 'Balanced' : countedCash > expectedCash ? 'Over' : 'Short'}: {money(Math.abs(countedCash - expectedCash))}</strong><button type="button" className="primary" disabled={cashCountLoading || cashCountSaving} onClick={() => void saveCashCount()}>{cashCountSaving ? 'Saving...' : 'Save cash count'}</button></div>
          {cashCountLoading && <p role="status" className="daily-cash-count-feedback">Loading saved count...</p>}{cashCountError && <p role="alert" className="daily-cash-count-feedback error">{cashCountError}</p>}{cashCountMessage && <p role="status" className="daily-cash-count-feedback">{cashCountMessage}</p>}
        </div>}{!transactions.rows.length ? <p className="daily-summary-empty">No transactions for this selection.</p> : <div className="daily-summary-scroll"><table><thead><tr>{transactions.columns.map(c => <th key={c}>{c}</th>)}</tr></thead><tbody>{transactions.rows.map((row, i) => <tr key={i}>{transactions.columns.map(c => <td key={c}>{c === 'Invoice' && row['Invoice ID'] ? <button type="button" className="text-button" disabled={!!openingId} onClick={async () => { setOpeningId(String(row['Invoice ID'])); try { await onOpenInvoice(String(row['Invoice ID'])); } finally { setOpeningId(null); } }}>{openingId === row['Invoice ID'] ? 'Opening...' : row.Invoice}</button> : transactions.moneyColumns.includes(c) ? money(Number(row[c])) : row[c] || '—'}</td>)}</tr>)}</tbody></table></div>}</section>}
      {selectedView === null && <><article className="card daily-summary-table"><div className="card-title"><h2>Payment-wise Breakdown</h2></div><div className="daily-summary-scroll"><table><thead><tr><th>Payment Mode</th><th>Received</th><th>Expenses</th><th>Other Paid</th><th>Remaining</th></tr></thead><tbody>{totals.breakdown.filter(row => row.mode === 'Cash' || row.mode === 'UPI').map(row => <tr key={row.mode}><td>{row.mode}</td><td>{money(row.received)}</td><td>{money(row.expense)}</td><td>{money(row.paid)}</td><td><strong>{money(row.balance)}</strong></td></tr>)}</tbody></table></div></article>
      <article className="card daily-summary-table"><div className="card-title"><h2>Expenses · {data.expenses.rows.length}</h2></div>{!data.expenses.rows.length ? <p className="daily-summary-empty">No expenses in this period.</p> : <div className="daily-summary-scroll"><table><thead><tr>{['Date', 'Category', 'Paid To', 'Mode', 'Notes', 'Amount'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{data.expenses.rows.map((row, index) => <tr key={index}>{['Date', 'Category', 'Paid To', 'Mode', 'Notes', 'Amount'].map(key => <td key={key}>{key === 'Amount' ? money(Number(row[key])) : row[key] || '—'}</td>)}</tr>)}</tbody></table></div>}</article>
      </>}
    </>}
  </div>;
}
