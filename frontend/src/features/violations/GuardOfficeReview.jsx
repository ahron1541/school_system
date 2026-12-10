import {useRef,useState} from 'react';
import Modal from '../../shared/components/Modal';
import {BusyButton} from '../../shared/components/Loading';
import {notify} from '../../shared/components/Toast';
import {api} from '../../shared/lib/api';
import OfficeDatePicker,{officeDateAllowed,officeDateError,officeDateLabel} from './OfficeDatePicker';
import {manilaDate} from './reportDates';

const localDate=value=>value?manilaDate(new Date(value)):'';
const fullDate=value=>value?new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'Not recorded';

export default function GuardOfficeReview({id,data,studentLabel,onChanged}){
  const [open,setOpen]=useState(false),[newDeadline,setNewDeadline]=useState(''),[remarks,setRemarks]=useState(''),[error,setError]=useState(''),[fields,setFields]=useState({}),[busy,setBusy]=useState(false);
  const pending=useRef(false),request=useRef(null);
  const current=localDate(data.effectiveDeadline),today=manilaDate();
  const remaining=current?Math.ceil((Date.parse(current+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000):null;
  const visited=!!data.visitedAt,overdue=!visited&&data.effectiveDeadline&&Date.now()>Date.parse(data.effectiveDeadline);
  const status=visited?'Office Visit Completed':overdue?'Overdue':data.extensionCount?'Deadline Extended':'Awaiting Office Visit';
  async function extend(event){
    event.preventDefault();if(pending.current)return;
    const invalid={};
    if(!officeDateAllowed(newDeadline,current))invalid.newDeadline=officeDateError(newDeadline,current);
    if(!remarks.trim())invalid.remarks='Enter a reason for the extension.';
    if(Object.keys(invalid).length){setFields(invalid);return;}
    const body={version:data.version,newDeadline,remarks:remarks.trim()};
    const content=JSON.stringify(body);
    if(request.current?.content!==content)request.current={content,id:crypto.randomUUID()};
    pending.current=true;setBusy(true);setError('');
    try{
      const saved=await api(`/violations/${id}/extension`,{method:'POST',body:{...body,requestId:request.current.id}});
      const confirmed=saved?.effectiveDeadline||saved?.data?.effectiveDeadline;
      notify(confirmed?'Deadline Extended Successfully. The office visit deadline is now '+fullDate(confirmed)+'.':'Deadline Extended Successfully. Refresh the report to see the confirmed deadline.');
      setOpen(false);setNewDeadline('');setRemarks('');setFields({});request.current=null;onChanged();
    }catch(failure){setError(failure.message||'The deadline could not be extended. Check the case and retry.');setFields(failure.fields||{});}
    finally{pending.current=false;setBusy(false);}
  }
  return <section className="guard-office-review" data-case-section="case-office" tabIndex={-1} aria-label="Office visit requirement">
    <h3 className="dialog-subheading">Office visit requirement</h3>
    <p className="guard-office-status" role="status"><strong>{status}</strong>{!visited&&remaining!==null&&<span> · {overdue?Math.abs(remaining)+' days overdue':remaining===0?'Due today':remaining+' days remaining'}</span>}</p>
    <dl className="offense-details"><div><dt>Original deadline</dt><dd>{fullDate(data.originalDeadline)}</dd></div><div><dt>Current deadline</dt><dd>{fullDate(data.effectiveDeadline)}</dd></div><div><dt>Office visit</dt><dd>{visited?fullDate(data.visitedAt):'Not yet recorded'}</dd></div><div><dt>Extensions used</dt><dd>{data.extensionCount} of {data.extensionLimit??'Not available'}</dd></div></dl>
    {data.events?.length>0&&<div className="guard-extension-history"><h4>Deadline history</h4><ol>{data.events.map(event=><li key={event.id}><strong>{fullDate(event.after?.effectiveDeadline)}</strong><span> · {fullDate(event.at)} · {event.author||'Guard'}</span><p>{event.reason}</p></li>)}</ol></div>}
    {data.canExtend?<button type="button" className="button" onClick={()=>setOpen(true)}>Extend Deadline</button>:<p className="muted">{visited?'The office visit is already recorded.':!data.extensionsEnabled?'Deadline extensions are unavailable.':data.extensionCount>=data.extensionLimit?'The extension limit has been reached.':'This report is not eligible for an extension.'}</p>}
    {open&&<Modal title="Confirm Deadline Extension" onClose={()=>{if(!busy)setOpen(false);}} busy={busy} dirty={!!newDeadline||!!remarks} onSubmit={extend} footer={<><button type="button" className="button" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button><BusyButton className="button primary" busy={busy} busyLabel="Extending...">Confirm Extension</BusyButton></>}>
      <dl className="offense-details"><div><dt>Student</dt><dd>{studentLabel}</dd></div><div><dt>Current deadline</dt><dd>{fullDate(data.effectiveDeadline)}</dd></div></dl>
      <OfficeDatePicker label="New Office Visit Deadline" help="Select the new deadline for the student's office visit. It must be later than the current deadline." value={newDeadline} minDate={current} disabled={busy} error={fields.newDeadline} onChange={value=>{setNewDeadline(value);setFields(old=>({...old,newDeadline:''}));}}/>
      {newDeadline&&<p className="muted">New deadline: <strong>{officeDateLabel(newDeadline)} at 5:00 PM (Asia/Manila)</strong></p>}
      <label className="guard-extension-reason">Reason for Extension *<textarea rows={3} maxLength={2000} value={remarks} disabled={busy} aria-invalid={!!fields.remarks} onChange={event=>{setRemarks(event.target.value);setFields(old=>({...old,remarks:''}));}}/>{fields.remarks&&<span className="field-error">{fields.remarks}</span>}</label>
      {error&&<p className="notice notice-error" role="alert">{error}</p>}
      <p className="muted">This updates only this report's office visit deadline. It does not record a visit or complete the case.</p>
    </Modal>}
  </section>;
}
