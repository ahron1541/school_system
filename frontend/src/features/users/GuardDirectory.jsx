import ResponsiveTable from '../../shared/components/ResponsiveTable.jsx';
import { useRef, useState } from 'react';
import { Pencil, UserPlus, UserCheck, UserX } from 'lucide-react';
import { useRecords } from '../../shared/hooks/useRecords';
import { api } from '../../shared/lib/api';
import Modal from '../../shared/components/Modal';
import { BusyButton, RefreshFeedback, TableSkeleton } from '../../shared/components/Loading';
import { useConfirm } from '../../shared/components/ConfirmProvider';
import SuccessNotice from '../../shared/components/SuccessNotice';

function GuardEditor({ guard, onClose, onSaved }) {
  const [name, setName] = useState(guard?.fullName || ''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function save(event) {
    event.preventDefault(); if (pending.current) return;
    if (name.trim().length < 2) { setError('Enter the full name using at least 2 characters.'); return; }
    pending.current = true; setBusy(true); setError('');
    try {
      await api('/guard-directory' + (guard ? '/' + guard.id : ''), { method: guard ? 'PATCH' : 'POST', body: { fullName: name, ...(guard ? { active: guard.active, version: guard.version } : {}) } });
      onSaved();
    } catch (failure) { setError(failure.message); }
    finally { pending.current = false; setBusy(false); }
  }
  return <Modal title={guard ? 'Edit guard name' : 'Add guard'} onClose={onClose} onSubmit={save} busy={busy} dirty={name !== (guard?.fullName || '')} footer={({ close }) => <><button type="button" className="button" disabled={busy} onClick={close}>Cancel</button><BusyButton className="button primary" busy={busy} busyLabel="Saving...">Save guard</BusyButton></>}>
    <label>Full name *<input aria-label="Full name *" autoFocus value={name} maxLength={120} disabled={busy} aria-required="true" aria-invalid={!!error} aria-describedby={error ? 'guard-name-error' : undefined} onChange={event => { setName(event.target.value); setError(''); }} /></label>
    {error && <p id="guard-name-error" className="field-error" role="alert">{error}</p>}
  </Modal>;
}

export default function GuardDirectory() {
  const resource = useRecords('/guard-directory', true, 0), confirm = useConfirm();
  const [editor, setEditor] = useState(null), [message, setMessage] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [search, setSearch] = useState('');
  const pending = useRef(false);
  async function toggle(guard) {
    if (pending.current) return;
    pending.current = true;
    try {
      if (!await confirm(guard.active ? `${guard.fullName} will be removed from new-report choices. Past reports will retain the recorded name.` : `${guard.fullName} will be available for new reports.`, { title: guard.active ? 'Deactivate guard?' : 'Reactivate guard?', confirmLabel: guard.active ? 'Deactivate' : 'Reactivate', cancelLabel: 'Cancel' })) return;
      setBusy(true); setError('');
      await api('/guard-directory/' + guard.id, { method: 'PATCH', body: { fullName: guard.fullName, active: !guard.active, version: guard.version } });
      setMessage(guard.active ? 'Guard deactivated. Past reports are unchanged.' : 'Guard reactivated.'); await resource.refresh();
    } catch (failure) { setError(failure.message); }
    finally { pending.current = false; setBusy(false); }
  }
  const rows = (resource.data || []).filter(guard => guard.fullName.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="guard-directory" aria-label="Guard directory">
    <div className="page-heading"><h2>Guard directory</h2><button type="button" className="button primary" disabled={busy || !!resource.error} onClick={() => setEditor({})}><UserPlus size={18} />Add guard</button></div>
    {message && <SuccessNotice key={message} message={message} onDismiss={() => setMessage('')} />}
    {error && <p className="notice notice-error" role="alert">{error}</p>}
    <div className="record-toolbar"><label>Search guards<input type="search" value={search} onChange={event => setSearch(event.target.value)} maxLength={120} /></label><RefreshFeedback resource={resource} label="guard directory" showLabel /></div>
    {resource.loading ? <TableSkeleton columns={['Guard name', 'Status', 'Actions']} label="Loading guard names" /> : resource.data && <>
      <div className="table-scroll"><ResponsiveTable><thead><tr><th>Guard name</th><th>Status</th><th>Actions</th></tr></thead><tbody>{rows.map(guard => <tr key={guard.id}><td>{guard.fullName}</td><td>{guard.active ? 'Active' : 'Inactive'}</td><td><div className="account-row-actions"><button type="button" className="icon-button" title="Edit name" aria-label={'Edit ' + guard.fullName} disabled={busy || !!resource.error} onClick={() => setEditor({ guard })}><Pencil size={18} /></button><button type="button" className="icon-button" title={guard.active ? 'Deactivate' : 'Reactivate'} aria-label={(guard.active ? 'Deactivate ' : 'Reactivate ') + guard.fullName} disabled={busy || !!resource.error} onClick={() => toggle(guard)}>{guard.active ? <UserX size={18} /> : <UserCheck size={18} />}</button></div></td></tr>)}</tbody></ResponsiveTable></div>
      {!rows.length && <div className="empty-state"><h3>{search ? 'No matching guards' : 'No guards added yet'}</h3><p>{search ? 'Try another name or clear the search.' : 'Add a guard before the shared Guard account submits a report.'}</p>{search && <button className="button" onClick={() => setSearch('')}>Clear search</button>}</div>}
    </>}
    {editor && <GuardEditor guard={editor.guard} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); setMessage('Guard name saved.'); resource.refresh(); }} />}
  </section>;
}
