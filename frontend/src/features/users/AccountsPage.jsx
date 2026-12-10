import ResponsiveTable from '../../shared/components/ResponsiveTable.jsx';
import { useEffect, useState } from 'react';
import { UserPlus, Pencil, KeyRound, LogOut } from 'lucide-react';
import { useRecords } from '../../shared/hooks/useRecords';
import { RefreshFeedback, TableSkeleton } from '../../shared/components/Loading';
import AccountDialog from './AccountDialog';
import { roleNames } from './usersApi';
import './users.css';
import {TablePager,ActiveFilters,ScopedSearch,FilterPanel} from '../../shared/components/TableControls';
import DraftRecovery from '../../shared/components/DraftRecovery';
import GuardDirectory from './GuardDirectory';

export default function AccountsPage({ auth }) {
  const [tab, setTab] = useState('accounts');
  const tabs = [['accounts', 'Login accounts'], ['guards', 'Guard directory']];
  return <><div className="page-heading"><div><h1>Account management</h1><p>Staff access and reporting guards</p></div></div>
    <div className="account-management-tabs" role="tablist" aria-label="Account management sections">{tabs.map(([id, label], index) => <button type="button" role="tab" key={id} id={'account-tab-' + id} aria-controls={'account-panel-' + id} aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} onKeyDown={event => { const next = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : ['ArrowLeft', 'ArrowRight'].includes(event.key) ? 1 - index : null; if (next !== null) { event.preventDefault(); setTab(tabs[next][0]); document.getElementById('account-tab-' + tabs[next][0])?.focus(); } }}>{label}</button>)}</div>
    <div role="tabpanel" id={'account-panel-' + tab} aria-labelledby={'account-tab-' + tab}>{tab === 'guards' ? <GuardDirectory /> : <LoginAccounts auth={auth} />}</div></>;
}

function LoginAccounts({ auth }) {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ search: '', role: '', status: '', sort: 'fullName', page: 1, limit: 25 });
  const [dialog, setDialog] = useState(null);
  const [message, setMessage] = useState('');
  useEffect(() => { const timer = setTimeout(() => setFilters((current) => current.search === search.trim() ? current : { ...current, search: search.trim(), page: 1 }), 250); return () => clearTimeout(timer); }, [search]);
  const resource = useRecords('/users?' + new URLSearchParams(filters));
  const { accounts = [], pagination } = resource.data || {};
  useEffect(() => { if (pagination && filters.page > pagination.totalPages) setFilters((current) => ({ ...current, page: pagination.totalPages })); }, [pagination, filters.page]);
  const filter = (key) => (event) => { setMessage(''); setFilters((current) => ({ ...current, [key]: key === 'limit' ? Number(event.target.value) : event.target.value, page: 1 })); };
  function open(action, account) { setMessage(''); setDialog({ action, account }); }
  async function saved(result) {
    const { action, account } = dialog;
    setDialog(null);
    if (account?.id === auth.user.id && (action === 'revoke' || result.sessionsRevoked)) {
      auth.signedOut('Your account was updated. Sign in again.'); return;
    }
    setMessage({ create: 'Account created. Share the temporary password privately with the account holder.', edit: 'Account saved.', reset: 'Password reset. Share the new temporary password privately.', revoke: 'Sessions revoked.' }[action]);
    await resource.refresh();
  }
  return <>
    <div className="page-heading"><h2>Login accounts</h2><button className="button primary" onClick={() => open('create')}><UserPlus size={16} />Create account</button></div>
    {message && <div className="notice notice-success" role="status">{message}</div>}
    {!dialog && <DraftRecovery userId={auth.user.id} feature="accounts" onResume={setDialog} />}
    <div className="record-toolbar">
      <ScopedSearch label="Search staff accounts" value={search} onChange={setSearch} placeholder="Name or username" maxLength={100} settled={search.trim()===filters.search} loading={resource.loading||resource.refreshing} error={!!resource.error} suggestions={accounts.map(a=>({id:a.id,label:a.fullName,detail:a.username,value:a.username}))}/>
      <FilterPanel value={{role:filters.role,status:filters.status}} onApply={next=>{setMessage('');setFilters(old=>({...old,...next,page:1}));}}>{(draft,change)=><div className="record-filter-fields"><label>Role<select value={draft.role} onChange={e=>change('role',e.target.value)}><option value="">All roles</option>{Object.entries(roleNames).map(([value,name])=><option key={value} value={value}>{name}</option>)}</select></label><label>Status<select value={draft.status} onChange={e=>change('status',e.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label></div>}</FilterPanel>
      <RefreshFeedback resource={resource} label="accounts" showLabel/>
    </div>
    <ActiveFilters items={['role','status'].filter(key=>filters[key]).map(key=>({key,label:key==='role'?'Role':'Status',value:key==='role'?roleNames[filters[key]]:filters[key]}))} onRemove={key=>setFilters(old=>({...old,[key]:'',page:1}))}/>
    {resource.loading ? <TableSkeleton columns={['Account', 'Role', 'Status', 'Sessions', 'Actions']} label="Retrieving accounts" /> : resource.data && <>
      <TablePager position="top" page={pagination.page} pages={pagination.totalPages} total={pagination.total} size={filters.limit} busy={resource.refreshing} onPage={page=>setFilters(old=>({...old,page}))}><label>Sort by<select value={filters.sort} onChange={filter('sort')}><option value="fullName">Name</option><option value="username">Username</option><option value="createdAt">Newest first</option></select></label><label>Rows per page<select value={filters.limit} onChange={filter('limit')}>{[25,50,100].map(size=><option key={size}>{size}</option>)}</select></label></TablePager>
      <div className="table-scroll accounts-table records-scroll" role="region" aria-label="Staff accounts" tabIndex={0} aria-busy={resource.refreshing}>
        <ResponsiveTable><thead><tr><th>Account</th><th>Role</th><th>Status</th><th>Sessions</th><th>Actions</th></tr></thead><tbody>{accounts.map((account) => <tr key={account.id}>
          <td><strong>{account.fullName}</strong><small className="cell-small">@{account.username}{account.id === auth.user.id ? ' / You' : ''}</small></td>
          <td>{roleNames[account.role]}</td>
          <td><span className={'account-state ' + (account.active ? 'is-active' : '')}>{account.active ? 'Active' : 'Inactive'}</span>{account.mustChangePassword && <small className="cell-small">{new Date(account.temporaryPasswordExpiresAt) <= new Date() ? 'Temporary password expired' : 'Password change required'}</small>}{account.lockedUntil && new Date(account.lockedUntil) > new Date() && <small className="cell-small">Sign-in temporarily locked</small>}</td>
          <td>{account.activeSessions}</td>
          <td><div className="account-row-actions"><button className="icon-button" title="Edit account" aria-label={'Edit ' + account.username} disabled={!!resource.error} onClick={() => open('edit', account)}><Pencil size={16} /></button><button className="icon-button" title={account.id === auth.user.id ? 'Use Account settings for your password' : 'Reset password'} aria-label={'Reset password for ' + account.username} disabled={!!resource.error || account.id === auth.user.id} onClick={() => open('reset', account)}><KeyRound size={16} /></button><button className="icon-button" title="Revoke sessions" aria-label={'Revoke sessions for ' + account.username} disabled={!!resource.error || !account.activeSessions} onClick={() => open('revoke', account)}><LogOut size={16} /></button></div></td>
        </tr>)}</tbody></ResponsiveTable>
      </div>
      {!accounts.length && <div className="empty-state"><h3>No matching accounts</h3><p>Try a different name or filter.</p></div>}
      <TablePager page={pagination.page} pages={pagination.totalPages} total={pagination.total} size={filters.limit} busy={resource.refreshing} onPage={page=>setFilters(old=>({...old,page}))}/>
    </>}
    {dialog && <AccountDialog {...dialog} currentUserId={auth.user.id} onClose={() => setDialog(null)} onSaved={saved} />}
  </>;
}
