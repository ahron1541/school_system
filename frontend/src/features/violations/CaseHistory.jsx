import {useEffect,useRef,useState} from 'react';
import {MessageSquarePlus,ChevronLeft,ChevronRight,Clock3,CheckCircle2,XCircle} from 'lucide-react';
import {useRecords} from '../../shared/hooks/useRecords';
import {api} from '../../shared/lib/api';
import {BusyButton} from '../../shared/components/Loading';
import {notify} from '../../shared/components/Toast';
import {HistoryFeedback,HistoryRemarks,HistorySkeleton,historyDate} from './HistoryPresentation';
const actions={REPORTED:['Report submitted',Clock3],CLEARED:['Case cleared',CheckCircle2],DISMISSED:['Report dismissed',XCircle],REMARK:['Remark added',MessageSquarePlus]};
export default function CaseHistory({id,canWrite,onDirty,onBusy}){
 const [page,setPage]=useState(1),[remarks,setRemarks]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[fieldError,setFieldError]=useState(''),[saved,setSaved]=useState(false),[manual,setManual]=useState(false);
 const request=useRef(null),pending=useRef(false),input=useRef(null);
 const history=useRecords('/violations/'+id+'/history?page='+page,true,manual?0:15000);
 useEffect(()=>{onDirty(!!remarks);},[remarks,onDirty]);
 async function save(event){
  event.preventDefault();if(pending.current)return;
  if(!remarks.trim()){setFieldError('Enter a remark before saving.');input.current?.focus();return;}
  const value=remarks.trim();if(request.current?.value!==value)request.current={value,id:crypto.randomUUID()};
  pending.current=true;setBusy(true);onBusy(true);setError('');setFieldError('');setSaved(false);
  try{await api('/violations/'+id+'/remarks',{method:'POST',body:{remarks:value,requestId:request.current.id}});setRemarks('');setPage(1);if(page===1)history.refresh();setSaved(true);notify('Remark saved. The case status is unchanged.');}
  catch(failure){if(failure.status===422){setFieldError(failure.message);input.current?.focus();}else setError(failure.status===403?'Your account cannot add remarks. Your text has not been cleared. Contact an administrator.':failure.status===401?'Your session expired. Sign in again before saving.':failure.message+' Your text is still here; retry when the connection is restored.');}
  finally{pending.current=false;setBusy(false);onBusy(false);}
 }
 return <section className="case-history"><h3>Case timeline</h3>
  <HistoryFeedback resource={history} manual={manual} onManual={setManual}/>
  {history.loading?<HistorySkeleton/>:history.data&&<>
   {history.data.records.length?<ol className="history-timeline">{history.data.records.map(item=>{const [label,Icon]=actions[item.action]||['Case activity',Clock3];return <li key={item.id+item.action}><span className="history-event-dot"><Icon size={14} aria-hidden="true"/></span><header><strong>{label}</strong><time dateTime={item.at}>{historyDate(item.at)}</time></header><span className="history-author">{item.author||'Staff member unavailable'}</span><HistoryRemarks>{item.remarks}</HistoryRemarks></li>;})}</ol>:<div className="history-empty"><strong>No activity on this page</strong><p>{page>1?'Return to the latest activity to continue.':'No report events or saved notes were returned. Refresh the history to check again.'}</p>{page>1&&<button type="button" className="button" onClick={()=>setPage(1)}>Latest activity</button>}</div>}
   {(page>1||history.data.hasMore)&&<nav className="case-history-pages" aria-label="Timeline pages"><button className="icon-button" aria-label="Newer case history" disabled={page===1||history.refreshing} onClick={()=>setPage(page-1)}><ChevronLeft size={17}/></button><span>Page {page}</span><button className="icon-button" aria-label="Older case history" disabled={!history.data.hasMore||history.refreshing} onClick={()=>setPage(page+1)}><ChevronRight size={17}/></button></nav>}
  </>}
  {canWrite&&<form onSubmit={save} className="case-remark-form"><label htmlFor="case-remark">Add remarks (optional)</label><textarea ref={input} id="case-remark" aria-invalid={!!fieldError} aria-describedby={fieldError?'case-remark-error':undefined} value={remarks} maxLength={2000} rows={3} disabled={busy} onChange={event=>{setRemarks(event.target.value);setFieldError('');setSaved(false);}}/>{fieldError&&<p className="field-error" id="case-remark-error" role="alert">{fieldError}</p>}{error&&<p role="alert">{error}</p>}{saved&&<p role="status">Remark saved. The case status is unchanged; the latest history is being refreshed.</p>}<div><button type="button" className="button" disabled={busy||!remarks} onClick={()=>{setRemarks('');setFieldError('');setError('');}}>Discard remark</button><BusyButton className="button" busy={busy} disabled={!remarks.trim()} busyLabel="Saving..." icon={MessageSquarePlus}>Save remark</BusyButton></div></form>}
 </section>;
}
