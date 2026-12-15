import { useEffect, useState } from 'react';
import { api } from '../api';

export function OrganizationSwitcher() {
  const [data, setData] = useState<{ currentOrganizationId: string; organizations: { id: string; name: string }[] }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { api.organizations().then(setData).catch(e => setError(e.message)); }, []);
  if (data && data.organizations.length <= 1) return null;
  return <div className="branch-card" style={{ display: 'block', padding: 12 }}><label style={{ display: 'grid', gap: 8, width: '100%', minWidth: 0, color: '#684b2a', fontFamily: 'inherit', fontSize: 15, fontWeight: 600 }}>Organisation
    <select aria-label="Organisation" disabled={busy || !data} value={data?.currentOrganizationId || ''} onChange={async event => {
      const id = event.target.value;
      if (id === data?.currentOrganizationId) return;
      if (!window.confirm('Switch organisation? Unsaved changes on this screen will be discarded.')) return;
      setBusy(true); setError('');
      try { await api.switchOrganization(id); } catch (e) { setError(e instanceof Error ? e.message : 'Could not switch organisation'); setBusy(false); }
    }} style={{ boxSizing: 'border-box', display: 'block', width: '100%', minWidth: 0, height: 42, padding: '0 34px 0 10px', border: '1px solid #ead8aa', borderRadius: 8, backgroundColor: '#fff', color: '#382714', font: '600 16px/1.3 inherit', outlineColor: '#efc342', cursor: 'pointer' }}>
      {data?.organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
    {error && <small role="alert">{error}</small>}
  </label></div>;
}
