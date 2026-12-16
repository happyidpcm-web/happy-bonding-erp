import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, CalendarDays, Eye, Pencil, Plus, RefreshCw, Save, Search, Trash2 } from 'lucide-react';
import { api, type FabricInvoiceLine, type FabricPurchaseInvoice } from '../../api';

type DraftLine = { fabricName: string; hsnCode: string; color: string; rollNumber: string; width: string; gsm: string; meterQty: string; ratePerMeter: string; taxRate: string };
const newLine = (): DraftLine => ({ fabricName: '', hsnCode: '', color: '', rollNumber: '', width: '', gsm: '', meterQty: '', ratePerMeter: '', taxRate: '5' });
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const amount = (value: number) => `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const financialYear = (date: string) => { const d = new Date(`${date}T00:00:00`); const year = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${String(year).slice(-2)}-${String(year + 1).slice(-2)}`; };
const plusDays = (date: string, days: number) => { const value = new Date(`${date}T00:00:00`); value.setDate(value.getDate() + days); return value.toISOString().slice(0, 10); };

export function FabricInwardPage({ notify }: { notify: (message: string) => void }) {
  const [invoices, setInvoices] = useState<FabricPurchaseInvoice[]>([]);
  const [companyState, setCompanyState] = useState('33');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [viewInvoice, setViewInvoice] = useState<FabricPurchaseInvoice | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierGstin, setSupplierGstin] = useState('');
  const [supplierStateCode, setSupplierStateCode] = useState('33');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoicePrefix, setInvoicePrefix] = useState('');
  const [invoiceSequence, setInvoiceSequence] = useState('');
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentTermsDays, setPaymentTermsDays] = useState('30');
  const [dueDate, setDueDate] = useState(plusDays(new Date().toISOString().slice(0, 10), 30));
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([newLine()]);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceDateFilter, setInvoiceDateFilter] = useState('NONE');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [nextInvoices, settings] = await Promise.all([api.fabricPurchaseInvoices(), api.businessSettings()]);
      setInvoices(nextInvoices); setCompanyState(settings.stateCode || '33');
    } catch (e) { setError(e instanceof Error ? e.message : 'Fabric inward data load panna mudiyala'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!editingId) setSupplierStateCode(companyState); }, [companyState, editingId]);

  const totals = useMemo(() => {
    const intra = supplierStateCode === companyState;
    const taxable = lines.reduce((sum, line) => sum + (Number(line.meterQty) || 0) * (Number(line.ratePerMeter) || 0), 0);
    const tax = lines.reduce((sum, line) => sum + (Number(line.meterQty) || 0) * (Number(line.ratePerMeter) || 0) * (Number(line.taxRate) || 0) / 100, 0);
    return { taxable: round2(taxable), cgst: intra ? round2(tax / 2) : 0, sgst: intra ? round2(tax - round2(tax / 2)) : 0, igst: intra ? 0 : round2(tax), total: round2(taxable + tax) };
  }, [lines, supplierStateCode, companyState]);
  const filteredInvoices = useMemo(() => {
    const query = invoiceSearch.trim().toLowerCase();
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const thisWeekStart = new Date(today); thisWeekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    let dateStart: Date | null = null; let dateEnd: Date | null = null;
    if (invoiceDateFilter === 'TODAY') { dateStart = today; dateEnd = new Date(today); dateEnd.setDate(dateEnd.getDate() + 1); }
    if (invoiceDateFilter === 'YESTERDAY') { dateStart = new Date(today); dateStart.setDate(dateStart.getDate() - 1); dateEnd = today; }
    if (invoiceDateFilter === 'THIS_WEEK') { dateStart = thisWeekStart; dateEnd = new Date(today); dateEnd.setDate(today.getDate() + 1); }
    if (invoiceDateFilter === 'LAST_WEEK') { dateEnd = thisWeekStart; dateStart = new Date(thisWeekStart); dateStart.setDate(dateStart.getDate() - 7); }
    if (invoiceDateFilter === 'CUSTOM') {
      dateStart = customStartDate ? new Date(`${customStartDate}T00:00:00`) : null;
      dateEnd = customEndDate ? new Date(`${customEndDate}T00:00:00`) : null;
      if (dateEnd) dateEnd.setDate(dateEnd.getDate() + 1);
    }
    return invoices.filter(invoice => {
      const matchesQuery = !query || `${invoice.invoiceNumber} ${invoice.supplierInvoiceNumber || ''} ${invoice.supplierName} ${invoice.lines.map(line => `${line.fabricName} ${line.color}`).join(' ')}`.toLowerCase().includes(query);
      const matchesSupplier = supplierFilter === 'ALL' || invoice.supplierName === supplierFilter;
      const invoiceDay = new Date(`${invoice.invoiceDate.slice(0, 10)}T00:00:00`);
      const matchesDate = (!dateStart || invoiceDay >= dateStart) && (!dateEnd || invoiceDay < dateEnd);
      return matchesQuery && matchesSupplier && matchesDate;
    });
  }, [invoices, invoiceSearch, invoiceDateFilter, supplierFilter, customStartDate, customEndDate]);
  const purchaseTotal = invoices.reduce((sum, invoice) => sum + invoice.grandTotal, 0);
  const gstTotal = invoices.reduce((sum, invoice) => sum + invoice.cgstTotal + invoice.sgstTotal + invoice.igstTotal, 0);
  const updateLine = (index: number, field: keyof DraftLine, value: string) => setLines(current => current.map((line, i) => i === index ? { ...line, [field]: value } : line));
  const startNew = () => {
    const date = new Date().toISOString().slice(0, 10);
    const fy = financialYear(date);
    const seq = invoices.filter(i => i.invoiceNumber.includes(fy)).length + 1;
    setEditingId(null); setViewInvoice(null); setSupplierName(''); setSupplierGstin(''); setSupplierStateCode(companyState);
    const prefix = `BC/PU/${fy}/`; const sequence = String(seq).padStart(4, '0');
    setInvoicePrefix(prefix); setInvoiceSequence(sequence); setInvoiceNumber(`${prefix}${sequence}`); setSupplierInvoiceNumber(''); setInvoiceDate(date);
    setPaymentTermsDays('30'); setDueDate(plusDays(date, 30)); setNotes(''); setLines([newLine()]); setError(''); setOpen(true);
  };
  const startEdit = (invoice: FabricPurchaseInvoice) => {
    setViewInvoice(null);
    setEditingId(invoice.id); setSupplierName(invoice.supplierName); setSupplierGstin(invoice.supplierGstin || ''); setSupplierStateCode(invoice.supplierStateCode);
    const slash = invoice.invoiceNumber.lastIndexOf('/');
    const prefix = slash >= 0 ? invoice.invoiceNumber.slice(0, slash + 1) : '';
    const sequence = slash >= 0 ? invoice.invoiceNumber.slice(slash + 1) : invoice.invoiceNumber;
    setInvoicePrefix(prefix); setInvoiceSequence(sequence); setInvoiceNumber(invoice.invoiceNumber); setSupplierInvoiceNumber(invoice.supplierInvoiceNumber || ''); setInvoiceDate(invoice.invoiceDate.slice(0, 10));
    setPaymentTermsDays(String(invoice.paymentTermsDays ?? 30)); setDueDate(invoice.dueDate?.slice(0, 10) || plusDays(invoice.invoiceDate.slice(0, 10), invoice.paymentTermsDays ?? 30));
    setNotes(invoice.notes || ''); setLines(invoice.lines.map(line => ({ fabricName: line.fabricName, hsnCode: line.hsnCode || '', color: line.color, rollNumber: line.rollNumber || '', width: line.width || '', gsm: line.gsm || '', meterQty: String(line.meterQty), ratePerMeter: String(line.ratePerMeter), taxRate: String(line.taxRate) })));
    setError(''); setOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const deleteInvoice = async (invoice: FabricPurchaseInvoice) => {
    if (!window.confirm(`Delete purchase invoice ${invoice.invoiceNumber} from ${invoice.supplierName}? Remaining fabric metres will be removed from stock.`)) return;
    try { await api.deleteFabricPurchaseInvoice(invoice.id); await load(); notify('Fabric purchase invoice deleted and its unused stock reversed.'); }
    catch (e) { notify(e instanceof Error ? e.message : 'Invoice delete panna mudiyala'); }
  };

  const saveInvoice = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError('');
    const saveAndNew = (event.nativeEvent as SubmitEvent).submitter instanceof HTMLButtonElement && (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'new' && !editingId;
    try {
      const payloadLines: FabricInvoiceLine[] = lines.map(line => ({ fabricName: line.fabricName, hsnCode: line.hsnCode || undefined, color: line.color, rollNumber: line.rollNumber || undefined, width: line.width || undefined, gsm: line.gsm || undefined, meterQty: Number(line.meterQty), ratePerMeter: Number(line.ratePerMeter), taxRate: Number(line.taxRate) }));
      const payload = { supplierName, supplierGstin: supplierGstin || undefined, supplierStateCode, invoiceNumber, supplierInvoiceNumber: supplierInvoiceNumber || undefined, invoiceDate, paymentTermsDays: Number(paymentTermsDays), dueDate, notes: notes || undefined, lines: payloadLines };
      if (editingId) await api.updateFabricPurchaseInvoice(editingId, payload); else await api.createFabricPurchaseInvoice(payload);
      if (saveAndNew) {
        const date = new Date().toISOString().slice(0, 10); const fy = financialYear(date);
        const seq = invoices.filter(invoice => invoice.invoiceNumber.includes(fy)).length + 2; const prefix = `BC/PU/${fy}/`; const sequence = String(seq).padStart(4, '0');
        setEditingId(null); setSupplierName(''); setSupplierGstin(''); setSupplierStateCode(companyState); setInvoicePrefix(prefix); setInvoiceSequence(sequence); setInvoiceNumber(`${prefix}${sequence}`); setSupplierInvoiceNumber(''); setInvoiceDate(date); setPaymentTermsDays('30'); setDueDate(plusDays(date, 30)); setNotes(''); setLines([newLine()]); setOpen(true);
      } else { setOpen(false); setEditingId(null); }
      await load(); notify(editingId ? 'Fabric purchase invoice updated.' : 'Fabric purchase invoice saved; fabric metres added to stock.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Invoice save panna mudiyala'); }
    finally { setSaving(false); }
  };

  return <div className="page-content">
    {open ? <div className="page-heading"><div className="fabric-create-heading"><button type="button" className="secondary" aria-label="Back to invoices" onClick={() => { setOpen(false); setEditingId(null); }}><ArrowLeft size={16}/></button><div><h1>{editingId ? 'Edit Purchase Invoice' : 'Create Purchase Invoice'}</h1><p>Enter supplier, invoice, fabric items and GST details.</p></div></div><div className="fabric-invoice-top-actions">{!editingId && <button type="submit" form="fabric-purchase-invoice-form" name="saveMode" value="new" className="secondary" disabled={saving}>Save &amp; New</button>}<button type="submit" form="fabric-purchase-invoice-form" name="saveMode" value="save" className="primary" disabled={saving}><Save size={16}/>{saving ? 'Saving…' : editingId ? 'Update' : 'Save'}</button></div></div> : viewInvoice ? <div className="page-heading"><div><h1>Purchase Invoice {viewInvoice.invoiceNumber}</h1><p>{viewInvoice.supplierName} · {new Date(viewInvoice.invoiceDate).toLocaleDateString('en-IN')}</p></div><button className="secondary" onClick={() => setViewInvoice(null)}><ArrowLeft size={16}/> Back to invoices</button></div> : <div className="page-heading"><div><h1>Fabric Purchase Invoices</h1><p>Record supplier invoices, GST and fabric lines; every saved invoice adds fabric to Cutting stock.</p></div><button className="secondary" onClick={() => void load()}><RefreshCw size={16}/> Refresh</button></div>}
    {error && <div role="alert" className="factory-form-error">{error}</div>}
    {open && <form id="fabric-purchase-invoice-form" className="card fabric-invoice-form" onSubmit={saveInvoice}>
      <div className="fabric-create-layout"><section className="fabric-supplier-panel"><span className="fabric-panel-label">BILL TO / SUPPLIER</span><label>Supplier / Company name<input required maxLength={160} value={supplierName} onChange={e => setSupplierName(e.target.value)} placeholder="Supplier company name"/></label><div className="fabric-supplier-grid"><label>GSTIN<input maxLength={15} value={supplierGstin} onChange={e => setSupplierGstin(e.target.value.toUpperCase())} placeholder="Supplier GSTIN"/></label><label>State code<input required pattern="[0-9]{2}" maxLength={2} value={supplierStateCode} onChange={e => setSupplierStateCode(e.target.value)} placeholder="33"/></label><label>Supplier invoice ref.<input maxLength={60} value={supplierInvoiceNumber} onChange={e => setSupplierInvoiceNumber(e.target.value)} placeholder="Supplier bill number"/></label></div></section>
        <section className="fabric-invoice-meta"><div className="fabric-meta-row"><label>Invoice Prefix<input required maxLength={40} value={invoicePrefix} onChange={e => { setInvoicePrefix(e.target.value); setInvoiceNumber(e.target.value + invoiceSequence); }} placeholder="BC/PU/26-27/"/></label><label>Invoice Number<input required maxLength={20} value={invoiceSequence} onChange={e => { setInvoiceSequence(e.target.value); setInvoiceNumber(invoicePrefix + e.target.value); }} placeholder="0001"/></label><label>Purchase Invoice Date<input required type="date" value={invoiceDate} onChange={e => { setInvoiceDate(e.target.value); setDueDate(plusDays(e.target.value, Number(paymentTermsDays) || 0)); }}/></label></div><div className="fabric-meta-row"><label>Payment Terms (days)<input type="number" min="0" max="365" value={paymentTermsDays} onChange={e => { setPaymentTermsDays(e.target.value); setDueDate(plusDays(invoiceDate, Number(e.target.value) || 0)); }}/></label><label>Payment Due Date<input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)}/></label></div></section></div>
      <div className="fabric-lines-title"><h3>Items / Fabric rolls</h3><button type="button" className="secondary compact" onClick={() => setLines(current => [...current, newLine()])}><Plus size={15}/> Add Item</button></div>
      <div className="table-wrap fabric-edit-table"><table><thead><tr><th>No.</th><th>Fabric</th><th>HSN / SAC</th><th>Colour</th><th>Roll / Lot</th><th>Width / GSM</th><th>Qty (m)</th><th>Rate / m</th><th>GST</th><th>Amount</th><th></th></tr></thead><tbody>{lines.map((line, index) => {
        const taxable = (Number(line.meterQty) || 0) * (Number(line.ratePerMeter) || 0); const lineTotal = taxable * (1 + (Number(line.taxRate) || 0) / 100);
        return <tr key={index}><td>{index + 1}</td><td><input required value={line.fabricName} onChange={e => updateLine(index, 'fabricName', e.target.value)} placeholder="Cotton / poplin"/></td><td><input maxLength={12} value={line.hsnCode} onChange={e => updateLine(index, 'hsnCode', e.target.value)} placeholder="HSN"/></td><td><input required value={line.color} onChange={e => updateLine(index, 'color', e.target.value)} placeholder="Navy blue"/></td><td><input value={line.rollNumber} onChange={e => updateLine(index, 'rollNumber', e.target.value)} placeholder="Roll no."/></td><td><div className="fabric-measure-fields"><input value={line.width} onChange={e => updateLine(index, 'width', e.target.value)} placeholder="Width"/><input value={line.gsm} onChange={e => updateLine(index, 'gsm', e.target.value)} placeholder="GSM"/></div></td><td><input required type="number" min="0.001" step="0.001" value={line.meterQty} onChange={e => updateLine(index, 'meterQty', e.target.value)} placeholder="0.000"/></td><td><input required type="number" min="0" step="0.01" value={line.ratePerMeter} onChange={e => updateLine(index, 'ratePerMeter', e.target.value)} placeholder="0.00"/></td><td><select value={line.taxRate} onChange={e => updateLine(index, 'taxRate', e.target.value)}>{[0, 5, 12, 18, 28].map(rate => <option key={rate} value={rate}>{rate}%</option>)}</select></td><td><strong>{amount(lineTotal)}</strong></td><td>{lines.length > 1 && <button type="button" aria-label="Remove item" className="factory-remove-line" onClick={() => setLines(current => current.filter((_, i) => i !== index))}><Trash2 size={16}/></button>}</td></tr>;
      })}</tbody></table></div>
      <label className="fabric-notes">Notes<textarea rows={2} maxLength={1500} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Delivery details or invoice notes"/></label>
      <div className="fabric-invoice-bottom"><div className="fabric-tax-note"><CalendarDays size={16}/>{supplierStateCode === companyState ? 'Same state: CGST + SGST' : 'Different state: IGST'} · Factory state code: {companyState}</div><div className="fabric-totals"><div><span>Subtotal / Taxable</span><strong>{amount(totals.taxable)}</strong></div>{totals.cgst > 0 && <div><span>CGST</span><strong>{amount(totals.cgst)}</strong></div>}{totals.sgst > 0 && <div><span>SGST</span><strong>{amount(totals.sgst)}</strong></div>}{totals.igst > 0 && <div><span>IGST</span><strong>{amount(totals.igst)}</strong></div>}<div className="grand"><span>Invoice Total</span><strong>{amount(totals.total)}</strong></div></div></div>
      <div className="fabric-invoice-actions"><button type="button" className="secondary" onClick={() => { setOpen(false); setEditingId(null); }}>Cancel</button><button type="submit" className="primary" disabled={saving}><Save size={16}/>{saving ? 'Saving…' : editingId ? 'Update Purchase Invoice' : 'Save Purchase Invoice'}</button></div>
    </form>}
    {!open && !viewInvoice && <><div className="fabric-stock-metrics"><article className="fabric-stock-metric total"><span>Total Purchases</span><strong>{amount(purchaseTotal)}</strong></article><article className="fabric-stock-metric"><span>Total GST</span><strong>{amount(gstTotal)}</strong></article><article className="fabric-stock-metric"><span>Purchase Invoices</span><strong>{invoices.length}</strong></article></div>
    <section className="card fabric-stock-card"><div className="fabric-section-heading"><div><h2>All Purchase Invoices</h2><p>Saved supplier invoice summaries. Open View to see the full invoice and its fabric items.</p></div><strong>{filteredInvoices.length} invoices</strong></div>
      <div className="fabric-stock-toolbar"><label className="fabric-stock-search"><Search size={17}/><input aria-label="Search purchase invoices" placeholder="Search supplier, invoice or fabric" value={invoiceSearch} onChange={e => setInvoiceSearch(e.target.value)}/></label><select aria-label="Filter by invoice date" value={invoiceDateFilter} onChange={e => setInvoiceDateFilter(e.target.value)}><option value="NONE">Date range</option><option value="YESTERDAY">Yesterday</option><option value="TODAY">Today</option><option value="THIS_WEEK">This week</option><option value="LAST_WEEK">Last week</option><option value="CUSTOM">Custom</option></select>{invoiceDateFilter === 'CUSTOM' && <div className="fabric-custom-date-filter"><label>From<input type="date" value={customStartDate} onChange={e => setCustomStartDate(e.target.value)}/></label><label>To<input type="date" value={customEndDate} onChange={e => setCustomEndDate(e.target.value)}/></label></div>}<select aria-label="Filter by supplier" value={supplierFilter} onChange={e => setSupplierFilter(e.target.value)}><option value="ALL">All suppliers</option>{[...new Set(invoices.map(invoice => invoice.supplierName))].sort().map(supplier => <option key={supplier} value={supplier}>{supplier}</option>)}</select><button type="button" className="primary" onClick={startNew}><Plus size={16}/> Create Purchase Invoice</button></div>
      {loading ? <div className="factory-empty">Loading purchase invoices…</div> : !filteredInvoices.length ? <div className="factory-empty">{invoices.length ? 'Indha search-ku purchase invoice kidaikkala.' : 'Create Purchase Invoice click panni first supplier invoice enter pannunga.'}</div> : <div className="table-wrap"><table><thead><tr><th>Date</th><th>Invoice no.</th><th>Supplier</th><th>Items</th><th>Taxable</th><th>GST</th><th>Total</th><th>Actions</th></tr></thead><tbody>{filteredInvoices.map(invoice => <tr key={invoice.id}><td>{new Date(invoice.invoiceDate).toLocaleDateString('en-IN')}</td><td><button type="button" className="fabric-invoice-open" onClick={() => setViewInvoice(invoice)}>{invoice.invoiceNumber}</button><small className="fabric-gstin">Supplier ref: {invoice.supplierInvoiceNumber || '—'}</small></td><td>{invoice.supplierName}<small className="fabric-gstin">{invoice.supplierGstin || ''}</small></td><td>{invoice.lines.length} items</td><td>{amount(invoice.subtotal)}</td><td>{amount(invoice.cgstTotal + invoice.sgstTotal + invoice.igstTotal)}</td><td><strong>{amount(invoice.grandTotal)}</strong></td><td><div className="fabric-row-actions"><button type="button" className="secondary compact" onClick={() => setViewInvoice(invoice)}><Eye size={14}/> View</button><button type="button" className="secondary compact" onClick={() => startEdit(invoice)}><Pencil size={14}/> Edit</button><button type="button" className="secondary compact danger" onClick={() => void deleteInvoice(invoice)}><Trash2 size={14}/> Delete</button></div></td></tr>)}</tbody></table></div>}
    </section></>}
    {viewInvoice && <section className="card fabric-view-page" aria-labelledby="fabric-invoice-view-title">
      <h2 id="fabric-invoice-view-title">Invoice Details</h2>
      <div className="fabric-view-meta"><article><span>Supplier</span><strong>{viewInvoice.supplierName}</strong></article><article><span>Supplier GSTIN</span><strong>{viewInvoice.supplierGstin || '—'}</strong></article><article><span>Supplier state code</span><strong>{viewInvoice.supplierStateCode}</strong></article><article><span>Supplier invoice ref.</span><strong>{viewInvoice.supplierInvoiceNumber || '—'}</strong></article><article><span>Invoice date</span><strong>{new Date(viewInvoice.invoiceDate).toLocaleDateString('en-IN')}</strong></article><article><span>Payment due</span><strong>{viewInvoice.dueDate ? new Date(viewInvoice.dueDate).toLocaleDateString('en-IN') : '—'} ({viewInvoice.paymentTermsDays} days)</strong></article></div>
      <h3 className="fabric-view-lines-title">Fabric items</h3><div className="table-wrap fabric-view-lines"><table><thead><tr><th>No.</th><th>Fabric</th><th>HSN / SAC</th><th>Colour</th><th>Roll / Lot</th><th>Width</th><th>GSM</th><th>Qty (m)</th><th>Rate / m</th><th>GST</th><th>Amount</th></tr></thead><tbody>{viewInvoice.lines.map((line, index) => <tr key={line.id || index}><td>{index + 1}</td><td>{line.fabricName}</td><td>{line.hsnCode || '—'}</td><td>{line.color}</td><td>{line.rollNumber || '—'}</td><td>{line.width || '—'}</td><td>{line.gsm || '—'}</td><td>{line.meterQty.toLocaleString('en-IN', { maximumFractionDigits: 3 })}</td><td>{amount(line.ratePerMeter)}</td><td>{line.taxRate}%</td><td>{amount(line.total ?? line.meterQty * line.ratePerMeter * (1 + line.taxRate / 100))}</td></tr>)}</tbody></table></div>
      <div className="fabric-view-bottom">{viewInvoice.notes && <p>{viewInvoice.notes}</p>}<div className="fabric-totals"><div><span>Subtotal / Taxable</span><strong>{amount(viewInvoice.subtotal)}</strong></div>{viewInvoice.cgstTotal > 0 && <div><span>CGST</span><strong>{amount(viewInvoice.cgstTotal)}</strong></div>}{viewInvoice.sgstTotal > 0 && <div><span>SGST</span><strong>{amount(viewInvoice.sgstTotal)}</strong></div>}{viewInvoice.igstTotal > 0 && <div><span>IGST</span><strong>{amount(viewInvoice.igstTotal)}</strong></div>}<div className="grand"><span>Invoice Total</span><strong>{amount(viewInvoice.grandTotal)}</strong></div></div></div>
    </section>}
  </div>;
}
