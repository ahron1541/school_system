import ResponsiveTable from '../../shared/components/ResponsiveTable.jsx';
import { useEffect, useState } from 'react';
import {gateRecordsPage} from './gateRecordsPage';
import Modal from '../../shared/components/Modal';
import { useRecords } from '../../shared/hooks/useRecords';
import { RefreshFeedback, TableSkeleton } from '../../shared/components/Loading';

export default function CaseGateRecords({ report, onClose, embedded=false }) {
  const [date, setDate] = useState(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date(report.createdAt)));
  const [page, setPage] = useState(1);
  const serverPage=Math.floor((page-1)/5)+1;
  const resource = useRecords('/violations/'+encodeURIComponent(report.id)+'/gate-activity?'+new URLSearchParams({ date, page:serverPage }));
  const data = resource.data;
  const view=gateRecordsPage(data,page);
  useEffect(()=>{if(data&&page>view.pages)setPage(view.pages);},[data,page,view.pages]);
  const content=<>
    <div className="report-filters"><label>Gate record date<input type="date" required value={date} onChange={(event) => { if (event.target.value) { setDate(event.target.value); setPage(1); } }} /></label><span className="muted">Asia/Manila</span></div>
    <RefreshFeedback resource={resource} label="case gate records" />
    {resource.loading ? <TableSkeleton columns={['Time','Activity','Gate']} label="Retrieving case gate records" /> : data && <>
      <div className="table-scroll" role="region" aria-label="Case gate records" tabIndex={0}><ResponsiveTable><thead><tr><th>Time</th><th>Activity</th><th>Gate</th></tr></thead><tbody>{view.events.map(entry=><tr key={entry.id}><td>{new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(entry.scannedAt))}</td><td><span className="case-label">{entry.direction==='IN'?'→ Entry':'← Exit'}</span></td><td>{entry.gate}</td></tr>)}</tbody></ResponsiveTable></div>
      {!view.events.length&&<p>No gate records on this date.</p>}
      <div className="report-pagination"><span>{data.pagination.total} records · 10 per page</span><button className="button" disabled={page<=1||resource.refreshing} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page} of {view.pages}</span><button className="button" disabled={page>=view.pages||resource.refreshing} onClick={()=>setPage(page+1)}>Next</button></div>
    </>}
  </>;
  if(embedded)return content;
  return <Modal title="Case gate records" onClose={onClose} footer={<button className="button" onClick={onClose}>Back to violation record</button>}><p><strong>{report.name}</strong> / {report.studentNo}</p><p className="case-description">{report.description}</p>{content}</Modal>;
}
