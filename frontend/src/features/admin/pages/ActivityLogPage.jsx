import ResponsiveTable from '../../../shared/components/ResponsiveTable.jsx';
import { useState } from 'react';
import { useRecords } from '../../../shared/hooks/useRecords';
import { RefreshFeedback, TableSkeleton } from '../../../shared/components/Loading';
import './activity-log.css';
import {TablePager,ActiveFilters,FilterPanel} from '../../../shared/components/TableControls';
const label = value => value.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
const time = value => new Intl.DateTimeFormat('en-PH', {timeZone:'Asia/Manila',hour12:true, dateStyle:'medium', timeStyle:'medium'}).format(new Date(value));
export default function ActivityLogPage() {
  const [filters, setFilters] = useState({action:'',from:'',to:'',page:1,pageSize:20});
  const resource = useRecords('/system/activity-log?' + new URLSearchParams(filters), true, 0);
  const data = resource.data, pagination = data?.pagination;
  const set = (key,value) => setFilters(old => ({...old,[key]:value,page:key==='page'?value:1}));
  return <section className="activity-log" aria-label="System activity log">
    <div className="page-heading"><div><h1>System Activity Log</h1><p>Recorded staff and system actions / Asia/Manila</p></div></div>
    <p className="activity-log-note">Recorded actions only; page visits are not tracked. Staff names and roles reflect current accounts.</p>
    <div className="record-toolbar record-toolbar-no-search"><FilterPanel value={{action:filters.action,from:filters.from,to:filters.to}} onApply={next=>setFilters(old=>({...old,...next,page:1}))}>{(draft,change)=><div className="record-filter-fields">
      <label>Action<select aria-label="Action" value={draft.action} onChange={e=>change('action',e.target.value)}><option value="">All actions</option>{data?.actions.map(action=><option key={action} value={action}>{label(action)}</option>)}</select></label>
      <label>From<input type="date" value={draft.from} max={draft.to||undefined} onChange={e=>change('from',e.target.value)}/></label>
      <label>Until<input type="date" value={draft.to} min={draft.from||undefined} onChange={e=>change('to',e.target.value)}/></label>
    </div>}</FilterPanel><RefreshFeedback resource={resource} label="system activity" showLabel/></div>
    <ActiveFilters items={['action','from','to'].filter(key=>filters[key]).map(key=>({key,label:{action:'Action',from:'From',to:'Until'}[key],value:key==='action'?label(filters[key]):filters[key]}))} onRemove={key=>set(key,'')}/>
    {resource.loading?<TableSkeleton columns={['Time','Performed by','Action','Record reference']} label="Loading system activity"/>:data&&<>
      <TablePager position="top" page={pagination.page} pages={pagination.totalPages} total={pagination.total} size={pagination.pageSize} busy={resource.refreshing} onPage={page=>set('page',page)}><label>Rows per page<select value={filters.pageSize} onChange={e=>set('pageSize',Number(e.target.value))}>{[10,20,50].map(size=><option key={size}>{size}</option>)}</select></label></TablePager>
      <div className="table-scroll records-scroll" role="region" aria-label="Recorded activities" tabIndex={0} aria-busy={resource.refreshing}><ResponsiveTable><thead><tr><th>Time (Manila)</th><th>Performed by</th><th>Action</th><th>Record reference</th></tr></thead><tbody>{data.records.map(row=><tr key={row.id}><td>{time(row.createdAt)}</td><td>{row.actor}<small className="cell-small">{[row.username,row.role].filter(Boolean).join(' / ')}</small></td><td>{label(row.action)}</td><td><code>{row.reference||'Not applicable'}</code><small className="cell-small">Event: {row.id}</small></td></tr>)}</tbody></ResponsiveTable></div>
      {!data.records.length&&<p className="empty-state">No recorded activities match these filters.</p>}
      <TablePager page={pagination.page} pages={pagination.totalPages} total={pagination.total} size={pagination.pageSize} busy={resource.refreshing} onPage={page=>set('page',page)}/>
    </>}
  </section>;
}
