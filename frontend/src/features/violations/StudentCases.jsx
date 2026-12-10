import {useEffect,useState} from 'react';
import SemesterComparison from './SemesterComparison';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {useRecords} from '../../shared/hooks/useRecords';
import {HistoryFeedback,HistoryRows,HistorySkeleton} from './HistoryPresentation';
export default function StudentCases({studentId,onOpen,onSummary}) {
 const [page,setPage]=useState(1),[status,setStatus]=useState(''),[manual,setManual]=useState(false);
 const resource=useRecords('/violations/student/'+studentId+'?page='+page+'&status='+status,true,manual?0:15000),data=resource.data;
 useEffect(()=>{onSummary?.(data?.counts||null);},[data?.counts,onSummary]);
 return <section className="student-cases" aria-label="Student violation history"><h3>Student violation history</h3>
  <SemesterComparison studentId={studentId}/>
  <HistoryFeedback resource={resource} manual={manual} onManual={setManual}/>
  {resource.loading?<HistorySkeleton/>:data&&<>
   <dl className="history-summary">{[['Reports in this history',data.counts.total],['Pending',data.counts.pending],['Counted violations',data.counts.counted??'Unavailable']].map(([label,count])=><div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}</dl>
   <p className="history-scope">{data.counts.cleared} completed / cleared · {data.counts.dismissed||0} dismissed. Reported / non-violation records are excluded from this history. Reports are not automatically confirmed violations.</p>
   <label>Case status<select value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="">All available cases</option><option value="ACTIVE">Pending</option><option value="CLEARED">Completed / cleared</option><option value="DISMISSED">Dismissed</option></select></label>
   {data.records.length?<HistoryRows records={data.records} onOpen={onOpen}/>:<div className="history-empty"><strong>{status?'No cases with this status':'No case history recorded'}</strong><p>{status?'Other case statuses may have records.':'No records are available in this history scope. Continue reviewing the current report.'}</p>{status&&<button type="button" className="button" onClick={()=>{setStatus('');setPage(1);}}>Show all available cases</button>}</div>}
   {data.pages>1&&<nav className="student-pagination" aria-label="Student history pages"><button className="icon-button" title="Previous cases" aria-label="Previous cases" disabled={data.page===1||resource.refreshing} onClick={()=>setPage(data.page-1)}><ChevronLeft size={16}/></button><span>Page {data.page} of {data.pages}</span><button className="icon-button" title="Next cases" aria-label="Next cases" disabled={data.page===data.pages||resource.refreshing} onClick={()=>setPage(data.page+1)}><ChevronRight size={16}/></button></nav>}
  </>}
 </section>;
}
