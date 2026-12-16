import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Boxes, PackageCheck, RefreshCw, Search, X } from 'lucide-react';
import { api, type FactoryTrackingRecord } from '../../api';
import { ItemActions } from './ItemActions';

const garmentSizes = ['S', 'M', 'L', 'XL', 'XXL', '3XL'] as const;
type FinishedSize = typeof garmentSizes[number];
type QcLine = { size: FinishedSize; sourceQuantity?: number; processedQuantity?: number; acceptedQuantity: number; rejectedQuantity?: number };
type QcBreakdown = { sourceButtonId?: string; lines?: QcLine[] };
type FinishedStockRow = { product: string; colour: string; sizes: Record<FinishedSize, number>; total: number };
type FinishedStockLine = { record: FactoryTrackingRecord; product: string; colour: string; size: FinishedSize; quantity: number };

function acceptedLines(record: FactoryTrackingRecord): QcBreakdown['lines'] {
  const serialized = record.notes?.match(/\[QC_BREAKDOWN\](\{.*\})/s)?.[1];
  if (!serialized) return [];
  try { return (JSON.parse(serialized) as QcBreakdown).lines || []; }
  catch { return []; }
}

function makeFinishedStock(records: FactoryTrackingRecord[]): FinishedStockRow[] {
  const aggregate = new Map<string, FinishedStockRow>();
  records.forEach(record => {
    const [productPart, colourPart] = record.itemName.split('/').map(value => value.trim());
    const product = productPart || record.itemName.trim() || 'Unspecified product';
    const colour = colourPart || 'Unspecified colour';
    const key = `${product.toLocaleLowerCase()}::${colour.toLocaleLowerCase()}`;
    let row = aggregate.get(key);
    if (!row) {
      row = { product, colour, sizes: Object.fromEntries(garmentSizes.map(size => [size, 0])) as Record<FinishedSize, number>, total: 0 };
      aggregate.set(key, row);
    }
    acceptedLines(record)?.forEach(line => {
      if (!garmentSizes.includes(line.size)) return;
      const accepted = Math.max(0, Number(line.acceptedQuantity) || 0);
      row!.sizes[line.size] += accepted;
      row!.total += accepted;
    });
  });
  return [...aggregate.values()].filter(row => row.total > 0).sort((a, b) => a.product.localeCompare(b.product) || a.colour.localeCompare(b.colour));
}

function makeFinishedStockLines(records: FactoryTrackingRecord[]): FinishedStockLine[] {
  return records.flatMap(record => {
    const [productPart, colourPart] = record.itemName.split('/').map(value => value.trim());
    const product = productPart || record.itemName.trim() || 'Unspecified product';
    const colour = colourPart || 'Unspecified colour';
    return (acceptedLines(record) || []).filter(line => garmentSizes.includes(line.size) && Number(line.acceptedQuantity) > 0)
      .map(line => ({ record, product, colour, size: line.size, quantity: Math.max(0, Number(line.acceptedQuantity) || 0) }));
  }).sort((a, b) => a.product.localeCompare(b.product) || a.colour.localeCompare(b.colour) || garmentSizes.indexOf(a.size) - garmentSizes.indexOf(b.size) || a.record.batchNumber.localeCompare(b.record.batchNumber));
}

function withAcceptedQuantity(record: FactoryTrackingRecord, size: FinishedSize, quantity: number): string {
  const match = record.notes?.match(/(\[QC_BREAKDOWN\])(\{.*\})/s);
  if (!match) throw new Error('QC size details are missing for this stock row.');
  const breakdown = JSON.parse(match[2]) as QcBreakdown;
  const line = breakdown.lines?.find(item => item.size === size);
  if (!line) throw new Error(`QC details for size ${size} were not found.`);
  const maximum = Math.max(0, (Number(line.processedQuantity) || 0) - (Number(line.rejectedQuantity) || 0));
  if (quantity < 0 || quantity > maximum) throw new Error(`Accepted quantity must be between 0 and ${maximum} pcs for size ${size}.`);
  line.acceptedQuantity = quantity;
  const updatedMarker = `${match[1]}${JSON.stringify(breakdown)}`;
  return (record.notes || '').replace(match[0], updatedMarker);
}

/** Compact read-only finished stock panel shown directly on the Items page. */
export function FinishedGoodsStockPanel({ onInventorySynced }: { onInventorySynced?: (rows: import('../../types').Product[]) => void }) {
  const [records, setRecords] = useState<FactoryTrackingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [syncNotice, setSyncNotice] = useState('');
  const [viewLine, setViewLine] = useState<FinishedStockLine | null>(null);
  const [editLine, setEditLine] = useState<FinishedStockLine | null>(null);
  const [editMode, setEditMode] = useState<'edit' | 'adjust'>('edit');
  const [editQuantity, setEditQuantity] = useState('');
  const [adjustmentType, setAdjustmentType] = useState<'increase' | 'decrease'>('increase');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setSyncNotice('');
    api.factoryTracking('IRONING_QC').then(data => { if (active) setRecords(data); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load finished goods stock'); })
      .finally(() => { if (active) setLoading(false); });
    void api.syncFinishedGoodsStock().then(() => api.products()).then(rows => { if (active) onInventorySynced?.(rows); })
      .catch(reason => { if (active) setSyncNotice(reason instanceof Error ? `Sale stock sync is unavailable: ${reason.message}` : 'Sale stock sync is unavailable.'); });
    return () => { active = false; };
  }, [refreshKey, onInventorySynced]);

  const stock = useMemo(() => makeFinishedStock(records), [records]);
  const stockLines = useMemo(() => makeFinishedStockLines(records), [records]);
  const totalPieces = stock.reduce((sum, row) => sum + row.total, 0);

  const saveAcceptedQuantity = async (line: FinishedStockLine, quantity: number) => {
    const notes = withAcceptedQuantity(line.record, line.size, quantity);
    await api.updateFactoryTrackingRecord(line.record.id, { batchNumber: line.record.batchNumber, itemName: line.record.itemName, quantity: line.record.quantity, vendor: line.record.vendor || undefined, expectedDate: line.record.expectedDate || undefined, notes });
    setRefreshKey(key => key + 1);
  };

  return <section className="card finished-stock-inline">
    <div className="finished-stock-inline-heading">
      <div><h2>Finished Goods Stock</h2><p>QC accepted garments available by colour and size.</p></div>
      <div className="finished-stock-inline-actions"><strong>{totalPieces.toLocaleString('en-IN')} pcs</strong><button type="button" className="secondary" onClick={() => setRefreshKey(key => key + 1)}><RefreshCw size={15}/> Refresh</button></div>
    </div>
    {loading ? <div className="finished-stock-inline-empty">Loading finished stock…</div>
      : error ? <div className="finished-stock-inline-empty error">{error}<button type="button" className="secondary" onClick={() => setRefreshKey(key => key + 1)}>Try again</button></div>
      : !stock.length ? <div className="finished-stock-inline-empty">QC accepted stock will appear here once garments pass quality check.</div>
      : <div className="table-scroll finished-stock-inline-table-wrap"><table className="finished-stock-inline-table">
        <thead><tr><th>Product</th><th>Colour</th><th>Size</th><th className="right">Stock Qty</th><th className="right">Actions</th></tr></thead>
        <tbody>{stockLines.map(line => <tr key={`${line.record.id}-${line.size}`}><td><strong>{line.product}</strong></td><td>{line.colour}</td><td><span className="inventory-size-badge">{line.size}</span></td><td className="right"><strong>{line.quantity.toLocaleString('en-IN')} <small>PCS</small></strong></td><td className="right"><ItemActions name={`${line.product} ${line.colour} ${line.size}`} onView={() => setViewLine(line)} onEdit={() => { setActionError(''); setEditMode('edit'); setEditLine(line); setEditQuantity(String(line.quantity)); }} onAdjust={() => { setActionError(''); setEditMode('adjust'); setAdjustmentType('increase'); setEditLine(line); setEditQuantity(''); }} onDelete={() => { setActionError(''); setEditMode('edit'); setEditLine(line); setEditQuantity('0'); }} /></td></tr>)}</tbody>
        <tfoot><tr><th colSpan={3}>Total accepted stock</th><td className="right">{totalPieces.toLocaleString('en-IN')} PCS</td><td /></tr></tfoot>
      </table></div>}
    {syncNotice && <p className="finished-stock-sync-notice" role="status">{syncNotice}</p>}
    {viewLine && <div className="finished-stock-modal-overlay" onMouseDown={() => setViewLine(null)}><section className="card finished-stock-action-modal" role="dialog" aria-modal="true" aria-labelledby="finished-stock-view-title" onMouseDown={event => event.stopPropagation()}><header><div><h2 id="finished-stock-view-title">Finished stock details</h2><p>{viewLine.product} · {viewLine.colour} · Size {viewLine.size}</p></div><button type="button" className="icon-button" aria-label="Close" onClick={() => setViewLine(null)}><X size={17}/></button></header><div className="finished-stock-action-details"><span>QC batch<strong>{viewLine.record.batchNumber}</strong></span><span>QC date<strong>{new Date(viewLine.record.processDate).toLocaleDateString('en-IN')}</strong></span><span>Vendor<strong>{viewLine.record.vendor || '—'}</strong></span><span>Accepted stock<strong>{viewLine.quantity} pcs</strong></span></div><footer><button type="button" className="secondary" onClick={() => setViewLine(null)}>Close</button></footer></section></div>}
    {editLine && <div className="finished-stock-modal-overlay" onMouseDown={() => !saving && setEditLine(null)}><section className="card finished-stock-action-modal" role="dialog" aria-modal="true" aria-labelledby="finished-stock-edit-title" onMouseDown={event => event.stopPropagation()}><header><div><h2 id="finished-stock-edit-title">{editMode === 'adjust' ? 'Adjust Stock' : editQuantity === '0' ? 'Remove accepted stock' : 'Edit accepted quantity'}</h2><p>{editLine.product} · {editLine.colour} · Size {editLine.size}</p></div><button type="button" className="icon-button" aria-label="Close" disabled={saving} onClick={() => setEditLine(null)}><X size={17}/></button></header>{editMode === 'adjust' ? <><div className="finished-stock-adjust-summary"><div><span>Current stock</span><strong>{editLine.quantity} <small>pcs</small></strong></div><div className="finished-stock-adjust-controls"><label>Adjustment type<select value={adjustmentType} onChange={event => setAdjustmentType(event.target.value as 'increase' | 'decrease')}><option value="increase">Increase stock (+)</option><option value="decrease">Decrease stock (−)</option></select></label><label>Quantity (PCS)<input type="number" step="1" min="1" value={editQuantity} placeholder={adjustmentType === 'increase' ? 'Quantity to add' : 'Quantity to remove'} onChange={event => setEditQuantity(event.target.value)}/></label></div><div className="finished-stock-adjust-preview"><span><small>Current stock</small><strong>{editLine.quantity}</strong></span><b>{adjustmentType === 'increase' ? '+' : '−'}</b><span><small>{adjustmentType === 'increase' ? 'Adding' : 'Removing'}</small><strong>{Number(editQuantity) || 0}</strong></span><b>=</b><span className="new-stock"><small>New stock</small><strong>{editLine.quantity + (adjustmentType === 'increase' ? 1 : -1) * (Number(editQuantity) || 0)} <i>pcs</i></strong></span></div><p className="finished-stock-adjust-help">This changes the accepted stock for this size only. The QC batch record stays in place.</p></div></> : <div className="finished-stock-action-form">{editQuantity === '0' && <p className="finished-stock-delete-note">This sets this size’s accepted quantity to zero. The QC batch record remains available.</p>}<label>Accepted quantity (pcs)<input type="number" step="1" min={0} value={editQuantity} onChange={event => setEditQuantity(event.target.value)}/></label>{actionError && <p className="finished-stock-action-error">{actionError}</p>}<small>Accepted quantity is limited by the QC checked and rejected quantities.</small></div>}<footer><button type="button" className="secondary" disabled={saving} onClick={() => setEditLine(null)}>Cancel</button><button type="button" className="primary" disabled={saving || (editMode === 'adjust' && (!editQuantity || Number(editQuantity) <= 0 || (adjustmentType === 'decrease' && Number(editQuantity) > editLine.quantity)))} onClick={() => { void (async () => { try { setSaving(true); const amount = Number(editQuantity || 0); const desired = editMode === 'adjust' ? editLine.quantity + (adjustmentType === 'increase' ? amount : -amount) : amount; await saveAcceptedQuantity(editLine, desired); setEditLine(null); } catch (reason) { setActionError(reason instanceof Error ? reason.message : 'Could not update finished stock'); } finally { setSaving(false); } })(); }}>{saving ? 'Saving…' : editMode === 'adjust' ? 'Save Adjustment' : editQuantity === '0' ? 'Remove stock' : 'Save changes'}</button></footer></section></div>}
  </section>;
}

export function FinishedGoodsStockScreen({ onBack }: { onBack: () => void }) {
  const [records, setRecords] = useState<FactoryTrackingRecord[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.factoryTracking('IRONING_QC').then(data => { if (active) setRecords(data); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load Finished Goods stock'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshKey]);

  const stock = useMemo(() => makeFinishedStock(records), [records]);
  const filtered = useMemo(() => {
    const value = query.trim().toLocaleLowerCase();
    return stock.filter(row => !value || `${row.product} ${row.colour}`.toLocaleLowerCase().includes(value));
  }, [stock, query]);
  const totalPieces = stock.reduce((sum, row) => sum + row.total, 0);
  const styleCount = new Set(stock.map(row => row.product.toLocaleLowerCase())).size;

  return <div className="page-content finished-stock-page">
    <div className="page-heading"><div><button type="button" className="finished-stock-back" onClick={onBack}><ArrowLeft size={16}/> Items &amp; Inventory</button><h1>Finished Goods Stock</h1><p>Accepted QC quantities grouped by garment colour and size.</p></div><button type="button" className="secondary" onClick={() => setRefreshKey(key => key + 1)}><RefreshCw size={16}/> Refresh</button></div>
    <section className="finished-stock-metrics" aria-label="Finished goods stock summary">
      <article><span className="finished-stock-metric-icon"><PackageCheck size={19}/></span><div><small>Total saleable finished stock</small><strong>{totalPieces.toLocaleString('en-IN')} <em>pcs</em></strong></div></article>
      <article><span className="finished-stock-metric-icon"><Boxes size={19}/></span><div><small>Garment styles</small><strong>{styleCount.toLocaleString('en-IN')}</strong></div></article>
      <article><span className="finished-stock-metric-icon"><Boxes size={19}/></span><div><small>Colour combinations</small><strong>{stock.length.toLocaleString('en-IN')}</strong></div></article>
    </section>
    <section className="card finished-stock-card"><div className="finished-stock-card-heading"><div><h2>Available by product, colour &amp; size</h2><p>Only accepted pieces from Ironing &amp; Quality Check are included.</p></div><span>{filtered.length} combinations</span></div>
      <label className="finished-stock-search"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search product or colour" aria-label="Search finished goods stock"/></label>
      {loading ? <div className="finished-stock-empty">Loading Finished Goods stock…</div> : error ? <div className="finished-stock-empty error">{error}<button type="button" className="secondary" onClick={() => setRefreshKey(key => key + 1)}>Try again</button></div> : !filtered.length ? <div className="finished-stock-empty"><PackageCheck size={28}/><strong>{stock.length ? 'No matching finished stock' : 'No accepted finished stock yet'}</strong><span>{stock.length ? 'Change the product or colour search.' : 'Accepted QC quantities will appear here automatically.'}</span></div> : <div className="table-scroll finished-stock-table-wrap"><table className="finished-stock-table"><thead><tr><th>Product</th><th>Colour</th>{garmentSizes.map(size => <th key={size}>{size}</th>)}<th>Total available</th></tr></thead><tbody>{filtered.map(row => <tr key={`${row.product}-${row.colour}`}><td><strong>{row.product}</strong></td><td>{row.colour}</td>{garmentSizes.map(size => <td key={size}>{row.sizes[size].toLocaleString('en-IN')} <small>pcs</small></td>)}<td><strong className="finished-stock-total">{row.total.toLocaleString('en-IN')} pcs</strong></td></tr>)}</tbody><tfoot><tr><th colSpan={2}>Total accepted stock</th>{garmentSizes.map(size => <td key={size}>{filtered.reduce((sum, row) => sum + row.sizes[size], 0).toLocaleString('en-IN')} pcs</td>)}<td>{filtered.reduce((sum, row) => sum + row.total, 0).toLocaleString('en-IN')} pcs</td></tr></tfoot></table></div>}
    </section>
    <div className="finished-stock-note"><PackageCheck size={17}/><span>This view is calculated directly from QC accepted quantities. Refreshing does not create duplicate stock entries.</span></div>
  </div>;
}
