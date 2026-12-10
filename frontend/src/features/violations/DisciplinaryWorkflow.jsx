import AnimatedDetails from '../../shared/components/AnimatedDetails';
import {useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Check,Save,CalendarPlus,Info} from 'lucide-react';
import {api} from '../../shared/lib/api';
import {useRecords} from '../../shared/hooks/useRecords';
import {useConfirm} from '../../shared/components/ConfirmProvider';
import {notify} from '../../shared/components/Toast';
import OffenseReference from './OffenseReference';
import Modal from '../../shared/components/Modal';
import ConfirmDialog,{ConfirmationBadge} from '../../shared/components/ConfirmDialog';
import {manilaDate} from './reportDates';
import {nextDay,suspensionErrors,suspensionTimestamp,suspensionState} from './suspensionDates';

const date=value=>value?new Date(value).toLocaleString('en-PH',{timeZone:'Asia/Manila',hour12:true,dateStyle:'medium',timeStyle:'short'}):'Not recorded';
const title=value=>value==='REPORTED'||value==='CONTESTED'?'Contested':value?value.replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase()):'Not assigned';
export default function DisciplinaryWorkflow({id,role,data,onChanged,onDirty,onBusy,decisionTarget,footerTarget,studentLabel,student,onDecisionSaved}){
  const catalog=useRecords('/violations/types'),confirm=useConfirm();
  const [values,setValues]=useState({judgment:data.judgment||'',severity:data.severity||'',offenseCode:data.offenseCode||data.reportedOffenseCode||'',customOffense:data.customOffense||data.reportedCustomOffense||'',customJudgment:data.customJudgment||'',assignedHours:'',completed:'false',confirmOfficeVisit:false,remarks:'',suspensionStart:'',suspensionEnd:''});
  const [dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [changeCategory,setChangeCategory]=useState(!data.offenseCode&&!data.reportedOffenseCode);
  const [showEntryNotice,setShowEntryNotice]=useState(false);
  const entryNoticeId=useId();
  const lock=useRef(false),request=useRef(null);
  const confirming=useRef(false);
  const [decisionReview,setDecisionReview]=useState(null);
  async function saveReviewedDecision(){
    if(lock.current)return;
    lock.current=true;setBusy(true);onBusy(true);
    try{
      const saved=await api(`/violations/${id}/decision`,{method:'POST',body:{...decisionReview.body,requestId:decisionReview.requestId}});
      setDirty(false);onDirty(false);setDecisionReview(null);
      notify('Judgment saved successfully','success',false,{title:'Judgment saved successfully',detail:`${student?.name||studentLabel||'Student'} · ${decisionReview.offense} · ${title(decisionReview.body.judgment)}`,status:saved.status==='CLEARED'?'Completed / cleared':saved.status==='ACTIVE'?'Pending':title(saved.status),duration:10000});
      onChanged();onDecisionSaved?.();
    }finally{lock.current=false;setBusy(false);onBusy(false);}
  }
  const [release,setRelease]=useState(null),[releaseRemarks,setReleaseRemarks]=useState(''),[releaseError,setReleaseError]=useState('');
  const [dateErrors,setDateErrors]=useState({}),[now,setNow]=useState(Date.now());
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
  const restrictions=data.restrictions.map(r=>({...r,state:suspensionState(r,now)}));
  const blocked=restrictions.some(r=>['Active','Scheduled'].includes(r.state));
  const ended=restrictions.some(r=>r.state==='Expired');
  const today=manilaDate(new Date(now));
  const selectedType=catalog.data?.types.find(type=>type.code===values.offenseCode);
  const referenceSeverity=selectedType?.referenceSeverity||'';
  useEffect(()=>{
    if(catalog.data&&values.offenseCode!=='OTHER')setValues(old=>({...old,severity:referenceSeverity}));
  },[referenceSeverity,catalog.data,values.offenseCode]);
  useEffect(()=>{onDirty(dirty);return()=>onDirty(false);},[dirty,onDirty]);
  const set=(key,value)=>{setValues(old=>({...old,[key]:value,...(key==='offenseCode'&&value!==old.offenseCode?{severity:value==='OTHER'?'':catalog.data?.types.find(type=>type.code===value)?.referenceSeverity||''}: {})}));setDateErrors(old=>({...old,[key]:''}));setDirty(true);};
  async function act(action,restrictionId){
    if(confirming.current)return;
    confirming.current=true;
    try{await performAction(action,restrictionId);}finally{confirming.current=false;}
  }
  async function performAction(action,restrictionId){
    if(lock.current)return;
    const remarks=action==='release-suspension'?releaseRemarks:values.remarks;
    if(!remarks.trim()){(action==='release-suspension'?setReleaseError:setError)('Enter a short remark before continuing.');return;}
    if(action==='decision'&&blocked){setError('Release the suspension before changing the violation or judgment.');return;}
    if(action==='decision'&&((values.offenseCode==='OTHER'?!['MINOR','MAJOR'].includes(values.severity):!referenceSeverity)||catalog.error)){setError(values.offenseCode==='OTHER'?'Choose Minor or Major for the custom violation.':'This offense has no available classification. A new judgment requires an approved Minor/Major classification.');return;}
    if(action==='decision'&&values.offenseCode==='OTHER'&&values.customOffense.trim().length<3){setError('Describe the violation in 3-160 characters.');return;}
    if(action==='complete'&&!await confirm('Confirm that the student has completed the case requirements.',{title:'Complete case',confirmLabel:'Complete case'}))return;
    if(action==='extension'&&!await confirm('Extend this office-contact deadline by three office days? Other restrictions will not be removed.',{title:'Extend office deadline',confirmLabel:'Extend deadline'}))return;
    if(action==='approve-referral'&&!await confirm('Confirm that you reviewed the overdue referral and the student-notification circumstances. Only the reviewed overdue requirement can deny future scans when enforcement is enabled.',{title:'Review overdue referral',confirmLabel:'Record approval'}))return;
    const body={version:data.version,remarks};
    if(action==='decision')Object.assign(body,{...values,version:data.version,assignedHours:values.judgment==='COMMUNITY_SERVICE'?Number(values.assignedHours):null,completed:values.completed==='true'});
    if(action==='decision'&&values.judgment==='SUSPENDED'){
      const invalid=suspensionErrors(values.suspensionStart,values.suspensionEnd);
      setDateErrors(invalid);if(Object.keys(invalid).length)return;
      body.suspensionStart=suspensionTimestamp(values.suspensionStart);body.suspensionEnd=suspensionTimestamp(values.suspensionEnd);
    }
    if(restrictionId)body.restrictionId=restrictionId;
    if(action==='decision'){
      const suspension=values.judgment==='SUSPENDED'?`\nSuspension: ${values.suspensionStart} to ${values.suspensionEnd} (Asia/Manila). ${data.enforcementEnabled?'Entry will be denied during the effective dates.':'Automatic gate blocking is disabled.'}`:'';
      if(values.judgment==='COMMUNITY_SERVICE'&&(!/^[1-9]\d*$/.test(values.assignedHours)||Number(values.assignedHours)>2147483647)){setError('Enter community-service hours as a positive whole number.');return;}
      const signature=JSON.stringify([action,body]);
      if(request.current?.signature!==signature)request.current={signature,id:crypto.randomUUID()};
      setError('');setDecisionReview({body,requestId:request.current.id,offense:values.offenseCode==='OTHER'?values.customOffense:selectedType?.name||values.offenseCode,suspension});return;
    }
    const signature=JSON.stringify([action,body]);if(request.current?.signature!==signature)request.current={signature,id:crypto.randomUUID()};
    lock.current=true;setBusy(true);onBusy(true);setError('');
    try{await api(`/violations/${id}/${action}`,{method:'POST',body:{...body,requestId:request.current.id}});setDirty(false);setRelease(null);setReleaseRemarks('');notify(action==='extension'?'Office deadline extended.':action==='office-contact'?'Office visit recorded. The case is not automatically completed.':action==='complete'?'Case Completed. The disciplinary case has been successfully completed.':action==='release-suspension'?"Suspension Released. The student's suspension has been successfully released.":'Judgment Saved. The disciplinary judgment has been successfully recorded.');onChanged();}
    catch(e){(action==='release-suspension'?setReleaseError:setError)(e.message);}finally{lock.current=false;setBusy(false);onBusy(false);}
  }
  const officer=role==='DISCIPLINE',open=data.status==='ACTIVE',closing=['CLEARED','REPORTED','CONTESTED'].includes(values.judgment)||(values.judgment==='OTHER'&&values.completed==='true');
  const visitOnly=!values.judgment&&!data.visitedAt&&values.confirmOfficeVisit;
  const releaseActions=officer&&open&&restrictions.filter(r=>r.state!=="Released").map(r=><button key={r.id} type="button" className="button" disabled={busy} onClick={()=>{setRelease(r);setReleaseRemarks("");setReleaseError("");}}>Release Suspension{restrictions.filter(item=>item.state!=="Released").length>1?' ending '+date(r.endsAt):''}</button>);
  const decision=<><div className="workflow-decision-heading" data-case-section="case-decision" tabIndex={-1}><h3>{decisionTarget?'Your decision':'Officer decision'}</h3>{data.enforcementEnabled&&<button type="button" className="icon-button" title="About disciplinary entry checks" aria-label="About disciplinary entry checks" aria-expanded={showEntryNotice} aria-controls={entryNoticeId} onClick={()=>setShowEntryNotice(value=>!value)} onKeyDown={event=>{if(event.key==='Escape'&&showEntryNotice){event.preventDefault();event.stopPropagation();setShowEntryNotice(false);}}}><Info size={18}/></button>}</div>
    {data.enforcementEnabled?<p id={entryNoticeId} className="workflow-entry-notice" hidden={!showEntryNotice}>Disciplinary entry checks are enabled. Restricted scans show ACCESS DENIED on the web and red CHECK REQUIRED on the physical scanner.</p>:<p className="notice">Automatic disciplinary Gate blocking is disabled. Recorded suspensions and deadlines do not currently deny scans.</p>}
    {!!releaseActions.length&&<div className="workflow-actions">{releaseActions}</div>}
    {(!officer||!open)&&<dl className="offense-details"><div><dt>Judgment</dt><dd>{title(data.judgment)}</dd></div><div><dt>Classification</dt><dd>{title(data.classification)}</dd></div><div><dt>Severity</dt><dd>{title(data.severity)}</dd></div>{data.assignedDays&&<div><dt>Assigned community-service days</dt><dd>{data.assignedDays}</dd></div>}{data.remarks&&<div className="full-row"><dt>Decision remarks</dt><dd>{data.remarks}</dd></div>}</dl>}
    {officer&&open&&<fieldset disabled={busy} className="workflow-fields"><legend className="sr-only">Officer decision</legend>
      <div className="full-row"><strong>Original report: </strong>{data.reportedDescription||'Not specified'}<OffenseReference type={catalog.data?.types.find(type=>type.code===data.reportedOffenseCode)}/></div>
      {data.preliminarySeverity&&<p className="full-row">Reported preliminary severity: <strong>{title(data.preliminarySeverity)}</strong>. Subject to your assessment.</p>}
      <div className="full-row"><strong>Violation: </strong>{catalog.data?.types.find(item=>item.code===values.offenseCode)?.name||data.reportedDescription||'Not selected'}{values.offenseCode==='OTHER'&&values.customOffense?' / '+values.customOffense:''} <button type="button" className="button" disabled={blocked} onClick={()=>setChangeCategory(!changeCategory)}>{changeCategory?'Hide violation options':'Change Violation'}</button></div>
      {changeCategory&&!blocked&&<label>Violation category<select aria-label="Violation category" value={values.offenseCode} onChange={e=>set('offenseCode',e.target.value)}><option value="">Select violation</option>{catalog.data?.types.map(item=><option key={item.code} value={item.code}>{item.name}</option>)}</select></label>}
      {catalog.error&&<p role="alert">Violation categories unavailable. <button type="button" className="button" onClick={catalog.refresh}>Retry</button></p>}
      {!blocked&&values.offenseCode==='OTHER'&&<label>Violation description *<input aria-label="Violation description *" required minLength={3} maxLength={160} value={values.customOffense} onChange={e=>set('customOffense',e.target.value)}/></label>}
      {values.offenseCode!==data.reportedOffenseCode&&<div className="full-row"><OffenseReference type={selectedType}/></div>}
      {data.severity&&<p className="muted full-row">Recorded assessment: {title(data.severity)}. This saved assessment remains unchanged until a new judgment is confirmed.</p>}
      {values.offenseCode==='OTHER'?<label>Severity *<select aria-label="Severity *" required disabled={blocked} value={values.severity} onChange={e=>set('severity',e.target.value)}><option value="">Select severity</option><option value="MINOR">Minor</option><option value="MAJOR">Major</option></select></label>:<p className="full-row" role="status"><strong>Severity: </strong>{referenceSeverity?title(referenceSeverity):"Unclassified - review required"}{!referenceSeverity&&" A new judgment cannot be saved until this offense has an approved classification."}</p>}
      {decisionTarget?<fieldset disabled={blocked} className="decision-options"><legend>Judgment *</legend>{['CLEARED','COMMUNITY_SERVICE','SUSPENDED','MISDEMEANOR','REPORTED','OTHER'].map(value=><label key={value}><input type="radio" name={id+'-judgment'} value={value} checked={values.judgment===value} onChange={()=>set('judgment',value)}/><span>{title(value)}</span></label>)}</fieldset>:<label>Judgment<select disabled={blocked} aria-label="Judgment" value={values.judgment} onChange={e=>set('judgment',e.target.value)}><option value="">Select judgment</option>{['CLEARED','COMMUNITY_SERVICE','SUSPENDED','MISDEMEANOR','REPORTED','OTHER'].map(value=><option key={value} value={value}>{title(value)}</option>)}</select></label>}
      {values.judgment==="SUSPENDED"&&!blocked&&<><label>Suspension Starts<input aria-label="Suspension Starts" type="date" min={today} value={values.suspensionStart} aria-invalid={!!dateErrors.suspensionStart} aria-describedby={id+"-start-error"} onChange={e=>set("suspensionStart",e.target.value)}/><span className="field-error" id={id+"-start-error"}>{dateErrors.suspensionStart}</span></label><label>Suspension Ends<input aria-label="Suspension Ends" type="date" min={nextDay(values.suspensionStart>today?values.suspensionStart:today)} value={values.suspensionEnd} aria-invalid={!!dateErrors.suspensionEnd} aria-describedby={id+"-end-error"} onChange={e=>set("suspensionEnd",e.target.value)}/><span className="field-error" id={id+"-end-error"}>{dateErrors.suspensionEnd}</span></label><p className="muted full-row">Starts at midnight in Manila. Ends at midnight at the start of the end date; the end date is excluded.</p></>}
      {values.judgment==='COMMUNITY_SERVICE'&&<label>Community service hours *<input aria-label="Community service hours" type="number" inputMode="numeric" min="1" max="2147483647" step="1" value={values.assignedHours} onChange={e=>set('assignedHours',e.target.value)}/></label>}
      {values.judgment==='OTHER'&&!blocked&&<><label>Custom judgment<input maxLength={160} value={values.customJudgment} onChange={e=>set('customJudgment',e.target.value)}/></label><label>Case status<select value={values.completed} onChange={e=>set('completed',e.target.value)}><option value="false">Pending</option><option value="true">Completed</option></select></label></>}
      <label className="full-row">Remarks *<textarea aria-label="Remarks *" rows={3} maxLength={2000} value={values.remarks} onChange={e=>set('remarks',e.target.value)}/></label>

      {!data.visitedAt&&closing&&!values.confirmOfficeVisit&&<p className="muted full-row">Confirm the actual office visit before closing this case.</p>}
      {data.visitedAt&&<p className="muted full-row">Office visit recorded: {date(data.visitedAt)}</p>}
      {decisionTarget&&<p className="decision-save-hint" role="status">{blocked?"Release the suspension before changing the violation or judgment.":!values.remarks.trim()?'Add remarks to save this decision.':!visitOnly&&(!values.severity||!values.judgment)?'A classified offense and judgment are required to save.':closing&&!data.visitedAt&&!values.confirmOfficeVisit?'Confirm the actual office visit before closing this case.':'Ready to save.'}</p>}
      <div className="workflow-actions full-row">{footerTarget?createPortal(<button type="button" className="button primary" disabled={busy||(!visitOnly&&(blocked||!!catalog.error))||(!visitOnly&&(!values.judgment||!values.severity||!values.offenseCode||(closing&&!data.visitedAt&&!values.confirmOfficeVisit)))||!values.remarks.trim()} onClick={()=>act(visitOnly?'office-contact':'decision')}><Save size={16}/>{visitOnly?'Save office visit':'Save decision'}</button>,footerTarget):<button type="button" className="button primary" disabled={busy||(!visitOnly&&(blocked||!!catalog.error))||(!visitOnly&&(!values.judgment||!values.severity||!values.offenseCode||(closing&&!data.visitedAt&&!values.confirmOfficeVisit)))||!values.remarks.trim()} onClick={()=>act(visitOnly?'office-contact':'decision')}><Save size={16}/>{visitOnly?'Save office visit':'Save decision'}</button>}{['COMMUNITY_SERVICE','MISDEMEANOR','SUSPENDED','OTHER'].includes(data.judgment)&&<button type="button" className="button" disabled={busy||!values.remarks.trim()||!data.visitedAt||blocked} onClick={()=>act('complete')}><Check size={16}/>Complete case</button>}
      {data.contactState==='REQUIRED'&&!data.referralReviewedAt&&data.effectiveDeadline&&new Date(data.effectiveDeadline)<=new Date()&&<button type="button" className="button" onClick={()=>act('approve-referral')}>Approve overdue referral after review</button>}
      </div>
      {busy&&<p role="status">Saving case action...</p>}{error&&<p className="notice notice-error full-row" role="alert">{error}</p>}
    </fieldset>}
</>;
  return <section className="disciplinary-workflow" aria-label="Disciplinary workflow">
    {decisionReview&&createPortal(<ConfirmDialog title="Save this judgment?" student={student||{name:studentLabel||'Current student'}}
      rows={[
        {label:'Offense',value:decisionReview.offense},
        {label:'Severity',value:<ConfirmationBadge tone={decisionReview.body.severity==='MAJOR'?'major':'minor'}>{title(decisionReview.body.severity)}</ConfirmationBadge>},
        {label:'Judgment',value:<ConfirmationBadge tone={decisionReview.body.judgment==='CLEARED'?'success':'neutral'}>{title(decisionReview.body.judgment)}{decisionReview.body.customJudgment?' - '+decisionReview.body.customJudgment:''}</ConfirmationBadge>},
        {label:'Student visited the office',value:<ConfirmationBadge tone={data.visitedAt||decisionReview.body.confirmOfficeVisit?'success':'neutral'}>{data.visitedAt||decisionReview.body.confirmOfficeVisit?'Yes':'No'}</ConfirmationBadge>},
        ...(decisionReview.body.judgment==='COMMUNITY_SERVICE'?[{label:'Community service',value:decisionReview.body.assignedHours+' hours'}]:[]),
        ...(decisionReview.suspension?[{label:'Suspension',value:decisionReview.suspension.trim()}]:[]),
      ]} remarks={decisionReview.body.remarks}
      callout={{tone:'info',title:'What happens next',items:[<span>Case status: <ConfirmationBadge tone="pending">{data.status==='ACTIVE'?'Pending':title(data.status)}</ConfirmationBadge> {' → '} <ConfirmationBadge tone={closing?'success':'pending'}>{closing?'Completed / cleared':'Pending'}</ConfirmationBadge></span>,'Recorded in the case audit history with your name and the time.']}}
      primaryLabel="Save judgment" loadingLabel="Saving..." isLoading={busy} onBack={()=>setDecisionReview(null)} onConfirm={saveReviewedDecision}/>,document.body)}
    {release&&createPortal(<Modal compact className="suspension-release-modal" title="Release Suspension?" busy={busy} dirty={!!releaseRemarks.trim()} onClose={()=>setRelease(null)} onSubmit={event=>{event.preventDefault();act("release-suspension",release.id);}} footer={({close})=><><button type="button" className="button" disabled={busy} onClick={close}>Cancel</button><button type="submit" className="button primary" disabled={busy||!releaseRemarks.trim()}>{busy?"Releasing...":"Confirm Release"}</button></>}><p>This will release the selected student's suspension. Please confirm before continuing. Other cases and restrictions remain unchanged.</p><p>{studentLabel} / {date(release.startsAt)} to {date(release.endsAt)}</p><fieldset className="workflow-fields"><label className="full-row">Release Remarks<textarea rows={4} data-initial-focus required maxLength={2000} aria-label="Release Remarks" value={releaseRemarks} onChange={event=>setReleaseRemarks(event.target.value)} disabled={busy}/></label></fieldset>{releaseError&&<p role="alert" className="notice notice-error">{releaseError}</p>}</Modal>,document.body)}
    <section className="case-contact-summary" aria-label="Office contact" data-case-section="case-office" tabIndex={-1}>
      <h3>Office contact</h3>
      {blocked&&<p className="notice suspension-status" role="status"><strong>{restrictions.some(r=>r.state==="Active")?"Suspension is active":"Suspension is scheduled"}</strong><br/>Release the suspension before changing the violation or judgment. Recording an office visit does not release it.</p>}
      {ended&&!blocked&&open&&<p className="notice suspension-status" role="status"><strong>Suspension Period Ended</strong><br/>{data.visitedAt?"Office visit recorded. Awaiting case completion.":"Awaiting office visit and case completion."} Expiry does not automatically release or complete this case.</p>}
      <dl className="offense-details"><div><dt>Office visit</dt><dd>{data.visitedAt?date(data.visitedAt):'Not yet recorded'}</dd></div><div><dt>Effective deadline</dt><dd>{data.contactState==='REQUIRED'?date(data.effectiveDeadline):'No outstanding contact requirement'}</dd></div></dl>
      {officer&&open&&<>      {!data.visitedAt&&<label className="workflow-visit full-row"><input type="checkbox" disabled={busy} checked={values.confirmOfficeVisit} onChange={e=>set('confirmOfficeVisit',e.target.checked)}/>Student personally visited the office</label>}</>}
      {officer&&open&&!data.visitedAt&&data.judgment&&<button type="button" className="button" disabled={busy||!values.confirmOfficeVisit||!values.remarks.trim()} onClick={()=>act("office-contact")}>Save office visit</button>}
      {officer&&open&&data.judgment&&!data.visitedAt&&<p className="muted">Confirm the actual visit, enter remarks in Your decision, then save the office visit before completing the case.</p>}
    </section>
    <AnimatedDetails className="case-background"><summary>Deadline history and office hours</summary>
    <dl className="offense-details"><div><dt>Office visit</dt><dd>{data.visitedAt?date(data.visitedAt):'Not yet recorded'}</dd></div><div><dt>Contact requirement</dt><dd>{title(data.contactState)}</dd></div><div><dt>Original deadline</dt><dd>{date(data.originalDeadline)}</dd></div><div><dt>Effective deadline</dt><dd>{date(data.effectiveDeadline)}</dd></div></dl>
    <p className="muted">Office hours: Monday–Thursday, 9:00 AM–5:00 PM.</p></AnimatedDetails>
    {role==='GUARD'&&open&&data.contactState==='REQUIRED'&&<fieldset disabled={busy||!data.canExtend} className="workflow-fields"><legend>Extend office deadline</legend><label className="full-row">Reason for extension *<textarea rows={3} maxLength={2000} value={values.remarks} onChange={e=>set('remarks',e.target.value)}/></label><button type="button" className="button" onClick={()=>act('extension')}><CalendarPlus size={16}/>Extend by 3 office days</button></fieldset>}
    {role==='GUARD'&&open&&!data.extensionsEnabled&&<p className="notice">Extensions are awaiting approval of the maximum count and counting start.</p>}
    {role==='GUARD'&&open&&data.extensionsEnabled&&<p className="muted">Extensions used: {data.extensionCount} of {data.extensionLimit}. Each extension adds three Monday-Thursday office days from the later of the deadline or grant time.</p>}
    {role==='GUARD'&&error&&<p role="alert" className="notice notice-error">{error}</p>}
    {decisionTarget&&officer?createPortal(<div className="case-decision-content">{decision}</div>,decisionTarget):decision}
    {!!restrictions.length&&<><h3>Suspension records</h3><ul>{restrictions.map(r=><li key={r.id}>{r.state}: {date(r.startsAt)} to {date(r.endsAt)}<p>{r.reason}</p>{r.releaseReason&&<p>Release: {r.releaseReason}</p>}</li>)}</ul></>}
    {data.events.length>0&&<AnimatedDetails className="case-background"><summary>Officer action history</summary><ol className="workflow-history">{data.events.map(event=><li key={event.id}><strong>{title(event.action.replaceAll('-','_'))}</strong><span>{event.author} / {date(event.at)}</span><p>{event.reason}</p></li>)}</ol></AnimatedDetails>}
  </section>;
}
