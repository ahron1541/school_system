import ResponsiveTable from '../../../shared/components/ResponsiveTable.jsx';
import {studentName} from '../../../shared/lib/studentName';
import ScanResultBadge from '../../guard/ScanResultBadge';
import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ScanLine, Download } from 'lucide-react';
import { useRecords } from '../../../shared/hooks/useRecords';
import { TableSkeleton,RefreshFeedback } from '../../../shared/components/Loading';
import {displayClock} from '../../../shared/lib/displayTime';
import { Avatar } from '../../../shared/components/Status';
import {TablePager,ActiveFilters,ScopedSearch} from '../../../shared/components/TableControls';

import GateExport from './GateExport';

export function Direction({ value }) {
  return <span className={`direction direction-${value.toLowerCase()}`}>{value === 'IN' ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}{value === 'IN' ? 'Entry' : 'Exit'}</span>;
}

export default function ActivityTable({ events=[], onSelect, compact = false, loading = false,date,studentId='',hideSearch=false,scans=false }) {
  const [exporting,setExporting]=useState(false);
  const [search, setSearch] = useState(''),[term,setTerm]=useState(''),[pageSize,setPageSize]=useState(25);
  useEffect(()=>{if(search.trim()===term)return;const timer=setTimeout(()=>{setTerm(search.trim());setPage(0);},300);return()=>clearTimeout(timer);},[search,term]);
  useEffect(()=>setPage(0),[date,studentId]);
  const [direction, setDirection] = useState('all');
  const [page, setPage] = useState(0);
  const query=new URLSearchParams({date:date||'',studentId,search:hideSearch?'':term,direction:direction==='all'?'':direction});
  const remote=useRecords('/entry-logs/'+(scans?'scan-history':'history')+'?'+query+'&page='+(page+1)+'&limit='+pageSize,!!date&&!compact,scans?5000:0,true);
  const serverSide=!!date&&!compact;
  const matches = serverSide?(remote.data?.items||[]):events.filter((event) => `${event.person.name} ${event.person.studentNo}`.toLowerCase().includes(search.toLowerCase()) && (direction === 'all' || event.direction === direction));
  const size = serverSide?pageSize:compact ? 6 : 8;
  const total=serverSide?(remote.data?.total||0):matches.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  const currentPage = Math.min(page, pageCount - 1);
  useEffect(()=>{if(serverSide&&remote.data&&!remote.loading&&page>=pageCount)setPage(pageCount-1);},[serverSide,remote.data,remote.loading,page,pageCount]);
  const visible = serverSide?matches:matches.slice(currentPage * size, (currentPage + 1) * size);
  loading=loading||(serverSide&&remote.loading);
  return <>
    {exporting&&<GateExport scans={scans} date={date} studentId={studentId} direction={direction==='all'?'':direction} search={hideSearch?'':term} onClose={()=>setExporting(false)}/>}
    {serverSide&&<div className="table-toolbar"><button className="button" onClick={()=>setExporting(true)}><Download size={16}/>Export gate activity</button></div>}
    <div className={serverSide?(hideSearch?"gate-log-toolbar":"record-toolbar"):"table-toolbar"}>
      {!hideSearch&&<ScopedSearch label={compact?'Search recent entries':'Search gate activity logs'} value={search} onChange={setSearch} placeholder="Student number or name" settled={!serverSide||search.trim()===term} loading={serverSide&&remote.refreshing} error={serverSide&&!!remote.error} suggestions={Array.from(new Map(matches.filter(row=>row.person).map(row=>[row.person.id,{id:row.person.id,label:studentName(row.person),detail:row.person.studentNo,value:row.person.studentNo}])).values())}/>}
      <label className="filter-label"><span>Activity type</span><select aria-label="Direction" value={direction} onChange={(event) => { setDirection(event.target.value); setPage(0); }}><option value="all">All activity</option><option value="IN">Entries</option>{scans?<option value="NONE">No entry recorded</option>:<option value="OUT">Historical exits</option>}</select></label>
      {serverSide&&<RefreshFeedback resource={remote} label="gate activity logs" showLabel/>}
    </div>
    <ActiveFilters items={direction==='all'?[]:[{key:'direction',label:'Activity',value:direction==='IN'?'Entries':scans?'No entry recorded':'Historical exits'}]} onRemove={()=>{setDirection('all');setPage(0);}}/>
    {serverSide&&remote.data&&<TablePager position="top" page={currentPage+1} pages={pageCount} total={total} size={size} busy={remote.refreshing} onPage={p=>setPage(p-1)}><label>Rows per page<select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setPage(0);}}>{[10,25,50].map(n=><option key={n}>{n}</option>)}</select></label></TablePager>}
    {serverSide&&remote.error&&!remote.data?<div className="empty-state" role="alert"><h3>Unable to load gate activity</h3><p>{remote.error}</p><button className="button" onClick={remote.refresh}>Retry</button></div>:loading ? <TableSkeleton columns={compact ? ['Student','Time','Activity','Review'] : ['Student','Time','Activity','Gate','Review']} rows={compact ? 6 : 5} label="Retrieving gate activity" /> : <><div className={'table-scroll'+(compact?'':' records-scroll')} tabIndex={0} role="region" aria-label="Gate activity table">
      <ResponsiveTable><thead><tr><th>Student</th><th>Time</th><th>Activity</th>{!compact && <th>Gate</th>}<th>{scans?'Result':'Review'}</th></tr></thead>
        <tbody>{visible.map((event) => <tr key={event.id}>
          <td>{event.person?<button className="person-button" onClick={() => onSelect(event.person)}><Avatar person={event.person} /><span><strong>{studentName(event.person)}</strong><small>{event.person.studentNo}</small></span></button>:<span>Unregistered card</span>}</td>
          <td className="numeric">{scans?new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit',second:'2-digit'}).format(new Date(event.scannedAt)):displayClock(event.time)}</td>
          <td>{event.direction?<Direction value={event.direction} />:'No entry recorded'}</td>
          {!compact && <td>{event.gate}</td>}
          <td>{scans?<><ScanResultBadge scan={event}/><small className="cell-small">{event.message}</small></>:event.alert ? <button className="alert-link" onClick={() => onSelect(event.person)}>Active alert</button> : <span className="muted">Clear</span>}</td>
        </tr>)}</tbody>
      </ResponsiveTable>
    </div>
    {!matches.length && <div className="empty-state"><ScanLine size={24} /><h3>{search||direction!=='all'?'No matching activity':'No gate activity for this date'}</h3><p>{search||direction!=='all'?'Try the student number or clear the filters.':'Choose another date or scan a registered card. This list shows saved records only.'}</p>{(search || direction !== 'all') && <button className="button" onClick={() => { setSearch(''); setDirection('all'); }}>Clear filters</button>}</div>}
    <TablePager page={currentPage+1} pages={pageCount} total={total} size={size} busy={serverSide&&remote.refreshing} onPage={p=>setPage(p-1)}/>
    </>}
  </>;
}
