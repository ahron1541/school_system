import {useEffect,useRef,useState} from 'react';
import {Search} from 'lucide-react';
import Modal from '../../shared/components/Modal';
import Photo from '../../shared/components/Photo';
import {BusyButton} from '../../shared/components/Loading';
import {useRecords} from '../../shared/hooks/useRecords';
import {reportViolation} from './violationApi';
import {useConfirm} from '../../shared/components/ConfirmProvider';
import ConfirmDialog,{ConfirmationBadge} from '../../shared/components/ConfirmDialog';
import {minimumValidityEnd} from './validityDates';
import OffenseReference from './OffenseReference';
import {manilaDate} from './reportDates';
import OfficeDatePicker,{officeDateAllowed,officeDateError,officeDateLabel} from './OfficeDatePicker';
import {HistoryFeedback,HistoryRows,HistorySkeleton} from './HistoryPresentation';
import './report-form.css';
import ReportReceipt from './ReportReceipt';

const displayDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')?new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'}).format(new Date(value+'T00:00:00Z')):'Not selected';
const recordedTime=value=>value?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Manila',hour12:true,dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'Not available';
const deadlineSummary=value=>{
  const date=new Date(value+'T17:00:00+08:00');
  const label=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',hour12:true}).format(date);
  const days=Math.round((Date.parse(value+'T00:00:00Z')-Date.parse(manilaDate()+'T00:00:00Z'))/86400000);
  return `${label} \u00b7 ${days>0?'in '+days+' day'+(days===1?'':'s'):days===0?'today':Math.abs(days)+' days overdue'}`;
};

function StudentReportHistory({student}){
  const resource=useRecords('/violations?'+new URLSearchParams({search:student.studentNo,pageSize:'10',sort:'newest'}),!!student.studentNo,0);
  const rows=(resource.data?.records||[]).filter(row=>row.studentId===student.id);
  return <div id="report-student-history" className="case-background" role="region" aria-label="Student report history">
    {!student.studentNo?<div className="history-empty"><strong>History lookup unavailable</strong><p>This student has no student number for the lookup. Check the selected student record.</p></div>:<>
      <HistoryFeedback resource={resource}/>
      {resource.loading?<HistorySkeleton/>:resource.data&&<>
        <p className="history-scope">Recent matching records only, up to 10 search results. This is not a complete violation count.</p>
        {rows.length?<HistoryRows records={rows}/>:<div className="history-empty"><strong>No recent matching reports</strong><p>No reports for this student were found in the latest search results. Continue entering the current report.</p></div>}
      </>}
    </>}
  </div>;
}

export default function OffenseForm(props){
  const resource=useRecords('/students/'+props.initialStudentId,!!props.initialStudentId,0);
  if(props.initialStudentId){
    if(resource.loading||resource.error)return <Modal title="Report violation" onClose={props.onClose} footer={<button type="button" className="button" onClick={props.onClose}>Close</button>}>
      {resource.error?<p role="alert">Could not load the selected student. <button type="button" className="button" onClick={resource.refresh}>Retry</button></p>:<p role="status">Loading selected student...</p>}
    </Modal>;
    return <ReportForm {...props} key={props.initialStudentId} initialStudent={resource.data}/>;
  }
  return <ReportForm {...props}/>;
}

function ReportForm({user,types,today,initialStudent,onClose,onSaved,onViewReport}){
  const confirm=useConfirm();
  const guards=useRecords('/guard-directory',user.role==='GUARD',0);
  const [reportingGuardId,setReportingGuardId]=useState('');
  const [student,setStudent]=useState(initialStudent||null),[search,setSearch]=useState(''),[term,setTerm]=useState(''),[historyOpen,setHistoryOpen]=useState(false);
  const [values,setValues]=useState({offenseCode:'',customOffense:'',preliminarySeverity:'',offenseDate:manilaDate(),validFrom:'',validUntil:'',officeVisitDeadline:'',remarks:''});
  const [errors,setErrors]=useState({}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [confirmation,setConfirmation]=useState(null);
  const [withValidity,setWithValidity]=useState(false),[receipt,setReceipt]=useState(null),[duration,setDuration]=useState('7');
  const fromEdited=useRef(false);
  const currentDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const minimumUntil=minimumValidityEnd(values.validFrom,currentDay);
  const pending=useRef(false),request=useRef(null),root=useRef(null);
  function chooseDuration(days){setDuration(days);if(days==='custom')return;const start=values.validFrom||values.offenseDate;const end=new Date(start+'T00:00:00Z');if(Number.isNaN(end.getTime()))return;end.setUTCDate(end.getUTCDate()+Number(days));setValues(old=>({...old,validFrom:start,validUntil:[end.toISOString().slice(0,10),minimumValidityEnd(start,currentDay)].sort().at(-1)}));setErrors(old=>({...old,validFrom:'',validUntil:''}));}
  useEffect(()=>{const timer=setTimeout(()=>setTerm(search.trim()),300);return()=>clearTimeout(timer);},[search]);
  const lookup=useRecords('/violations/students?search='+encodeURIComponent(term),term.length>=2&&!student,0);
  const recent=useRecords('/violations/recent-students',!student&&!search.trim(),5000);
  const dirty=!!student||!!search||values.offenseDate!==today||Object.entries(values).some(([key,value])=>key!=='offenseDate'&&!!value);
  const set=(key,value)=>{if(key==='validFrom'){fromEdited.current=true;setDuration('custom');}if(key==='offenseDate'&&withValidity)setDuration('custom');setValues(old=>({...old,[key]:value,...(key==='offenseCode'?{customOffense:'',preliminarySeverity:''}:{}),...(key==='offenseDate'&&withValidity&&!fromEdited.current?{validFrom:value}:{})}));setErrors(old=>({...old,[key]:''}));};
  useEffect(()=>{if(!confirmation&&Object.keys(errors).length)root.current?.querySelector('[aria-invalid="true"]')?.focus();},[errors,confirmation]);
  async function submit(event){
    event.preventDefault();if(pending.current)return;
    const found={};
    if(!student)found.studentId='Search for and select a student.';
    if(user.role==='GUARD'&&(!reportingGuardId||guards.error||!guards.data?.some(guard=>guard.id===reportingGuardId&&guard.active)))found.reportingGuardId='Select your name from the available guards.';
    if(!values.offenseCode)found.offenseCode='Select a violation.';
    if(values.offenseCode==='OTHER'&&values.customOffense.trim().length<3)found.customOffense='Describe the violation in 3-160 characters.';
    if(values.offenseCode==='OTHER'&&!values.preliminarySeverity)found.preliminarySeverity='Choose Minor or Major.';
    if(values.offenseDate!==manilaDate()&&!request.current){setValues(old=>({...old,offenseDate:manilaDate()}));setError('The Manila date has changed. Review the updated incident date and submit again.');return;}
    if(user.role==='GUARD'&&!officeDateAllowed(values.officeVisitDeadline))found.officeVisitDeadline=officeDateError(values.officeVisitDeadline);
    if(user.role!=='GUARD'){
      if(!!values.validFrom!==!!values.validUntil)found.validUntil='Provide both dates or leave both empty.';
      if(values.validFrom&&values.validUntil<values.validFrom)found.validUntil='Valid until must be on or after valid from.';
      if(values.validUntil&&values.validUntil<minimumUntil)found.validUntil='Valid until must be on or after '+minimumUntil+'.';
    }
    if(Object.keys(found).length){setErrors(found);return;}
    const {officeVisitDeadline,validFrom,validUntil,...reportValues}=values;
    const body={...reportValues,studentId:student.id,...(user.role==='GUARD'?{reportingGuardId,officeVisitDeadline}:{validFrom,validUntil})},content=JSON.stringify(body);
    if(request.current?.content!==content)request.current={content,id:crypto.randomUUID()};
    if(user.role==='GUARD'){
      setErrors({});setError('');
      setConfirmation({body,requestId:request.current.id,student:{name:student.name,id:student.studentNo,photoUrl:student.photo},guardName:guards.data.find(guard=>guard.id===reportingGuardId).fullName,offense:values.offenseCode==='OTHER'?values.customOffense:types.find(type=>type.code===values.offenseCode)?.name});
      return;
    }
    pending.current=true;setBusy(true);setError('');
    try{
      const guardName=user.role==='GUARD'?guards.data.find(guard=>guard.id===reportingGuardId).fullName:user.fullName;
      const summary=`Student: ${student.name} (${student.studentNo})\nOffense: ${values.offenseCode==='OTHER'?values.customOffense:types.find(type=>type.code===values.offenseCode)?.name}\nPreliminary severity: ${values.offenseCode==='OTHER'?values.preliminarySeverity:(types.find(type=>type.code===values.offenseCode)?.referenceSeverity||'For officer review')}\nIncident date: ${displayDate(values.offenseDate)}\nReporting guard/officer: ${guardName}\n${user.role==='GUARD'?'Office visit deadline: '+officeDateLabel(values.officeVisitDeadline)+' at 5:00 PM':'Compliance validity: '+(values.validFrom?displayDate(values.validFrom)+' to '+displayDate(values.validUntil):'None')}\nRemarks: ${values.remarks||'None'}\n\nSubmit this report? You cannot edit or delete it from this form after submission. It will await disciplinary review; submission does not confirm a violation.`;
      if(!await confirm(summary,{title:'Confirm violation report',confirmLabel:'Confirm submission',cancelLabel:'Back to report'}))return;
      const saved=await reportViolation({...body,requestId:request.current.id});
      setReceipt({...saved,student:{name:student.name,id:student.studentNo,photoUrl:student.photo},offense:values.offenseCode==='OTHER'?values.customOffense:types.find(type=>type.code===values.offenseCode)?.name});
    }
    catch(failure){setError(failure.message);setErrors(failure.fields||{});if(failure.code==='INVALID_INCIDENT_DATE'){request.current=null;setValues(old=>({...old,offenseDate:manilaDate()}));}if(failure.fields?.reportingGuardId)guards.refresh();}
    finally{pending.current=false;setBusy(false);}
  }
  async function confirmGuardReport(){
    if(pending.current||!confirmation)return;
    pending.current=true;setBusy(true);setError('');
    try{
      const saved=await reportViolation({...confirmation.body,requestId:confirmation.requestId});
      setConfirmation(null);setReceipt({...saved,student:confirmation.student,offense:confirmation.offense});
    }catch(failure){
      setErrors(failure.fields||{});
      if(failure.code==='INVALID_INCIDENT_DATE'){
        request.current=null;setValues(old=>({...old,offenseDate:manilaDate()}));
        failure.message='The Manila date has changed. Select Back to edit to review the updated incident date before submitting.';
      }
      if(failure.fields?.reportingGuardId)guards.refresh();
      throw failure;
    }finally{pending.current=false;setBusy(false);}
  }
  function field(key,label,type='text',required=false){const id='offense-'+key;return <label htmlFor={id}>{label}{required?' *':''}<input id={id} aria-label={label+(required?' *':'')} type={type} min={key==='validUntil'?minimumUntil:undefined} value={values[key]} disabled={busy} maxLength={key==='customOffense'?160:undefined} aria-required={required} aria-invalid={!!errors[key]} aria-describedby={errors[key]?id+'-error':undefined} onChange={event=>set(key,event.target.value)}/>{errors[key]&&<span className="field-error" id={id+'-error'}>{errors[key]}</span>}</label>;}
  if(receipt)return <ReportReceipt receipt={receipt} onSaved={onSaved} onView={onViewReport||onSaved} onAnother={()=>{request.current=null;setReceipt(null);setStudent(null);setSearch('');setTerm('');setHistoryOpen(false);setErrors({});setError('');setValues({offenseCode:'',customOffense:'',preliminarySeverity:'',offenseDate:manilaDate(),validFrom:'',validUntil:'',officeVisitDeadline:'',remarks:''});}}/>;
  return <><Modal tutorialTarget="violation-form" className="offense-modal report-compose" title="Report violation" onClose={onClose} busy={busy} dirty={dirty} lossWarning={dirty?'This violation has not been saved. Close without saving?':''} onSubmit={submit} footer={({close})=><><span className="report-footer-note">* required · Reporting as <strong>{user.fullName}</strong></span><button type="button" className="button" disabled={busy} onClick={close}>Cancel</button><BusyButton className="button primary" busy={busy} busyLabel="Recording...">Submit report</BusyButton></>}>
    <div className="offense-form" ref={root}>
      {error&&<p className="notice notice-error" role="alert">{error}</p>}
      <section className="offense-person-section">{student?<div className="offense-student"><Photo src={student.photo} fallback={student.name.slice(0,1)} alt=""/><div><strong>{student.name}</strong><span className="report-student-number"> · {student.studentNo}</span><p>{student.course} · Year {student.year}{student.section?' · Section '+student.section:''}</p></div><button className="button report-history-button" type="button" aria-label="Student report history" aria-expanded={historyOpen} aria-controls="report-student-history" onClick={()=>setHistoryOpen(open=>!open)}>History</button><button className="button" type="button" aria-label="Change student" disabled={busy} onClick={()=>{setStudent(null);setHistoryOpen(false);}}>Change</button></div>:<>
        <label className="offense-search">Search student *<span><Search size={16}/><input autoFocus type="search" value={search} maxLength={120} disabled={busy} aria-invalid={!!errors.studentId} aria-describedby={errors.studentId?'student-search-error':undefined} onChange={event=>setSearch(event.target.value)}/></span></label>
        {errors.studentId&&<p id="student-search-error" className="field-error">{errors.studentId}</p>}
        {term.length>=2&&<div className="student-results" aria-label="Student results">{lookup.error?<p role="alert">{lookup.error}</p>:lookup.loading||lookup.refreshing?<p role="status">Searching students...</p>:lookup.data?.length?lookup.data.map(item=><button className="student-result" type="button" key={item.id} onClick={()=>{setStudent(item);setErrors(old=>({...old,studentId:''}));}}><strong>{item.name}</strong><span>{item.studentNo} / {item.course}</span></button>):<p>No students match this search. Check the spelling or try the full student number.</p>}</div>}
        {!search.trim()&&<section className="offense-recent" aria-label="Recent scans"><h4>Recent scans <span>Last 24 hours</span></h4>{recent.error?<p role="alert">{recent.error}</p>:recent.loading?<p role="status">Loading recent scans...</p>:recent.data?.length?<div className="recent-scan-list">{recent.data.map(item=><button type="button" className="recent-scan-student" key={item.id} disabled={busy} onClick={()=>{setStudent(item);setErrors(old=>({...old,studentId:''}));}}><Photo src={item.photo} fallback={item.name.slice(0,1)} alt=""/><span><strong>{item.name}</strong><span>{item.studentNo}</span></span></button>)}</div>:<p>No student scans in the last 24 hours.</p>}</section>}
      </>}</section>
      {student&&historyOpen&&<StudentReportHistory key={student.id} student={student}/>}
      <section className="offense-details-section"><div className="modal-grid">
        <label>Violation type *<select aria-label="Violation type *" value={values.offenseCode} disabled={busy} aria-required="true" aria-invalid={!!errors.offenseCode} aria-describedby={errors.offenseCode?'offense-code-error':undefined} onChange={event=>set('offenseCode',event.target.value)}><option value="">Select violation</option>{types.map(type=><option value={type.code} key={type.code}>{type.name}</option>)}</select>{errors.offenseCode&&<span className="field-error" id="offense-code-error">{errors.offenseCode}</span>}</label>
        <label>Incident Date<input aria-label="Incident Date" readOnly value={displayDate(values.offenseDate)}/><small>Automatically set to today's date (Asia/Manila).</small>{errors.offenseDate&&<span className="field-error" role="alert">{errors.offenseDate}</span>}</label>
        {values.offenseCode&&values.offenseCode!=='OTHER'&&<div className="full-row"><OffenseReference type={types.find(type=>type.code===values.offenseCode)}/></div>}
        {values.offenseCode==='OTHER'&&<div className="full-row">{field('customOffense','Specify violation','text',true)}</div>}
        {values.offenseCode==='OTHER'&&<label className="full-row">Preliminary severity *<select aria-label="Preliminary severity *" value={values.preliminarySeverity} disabled={busy} aria-required="true" aria-invalid={!!errors.preliminarySeverity} aria-describedby="preliminary-severity-help" onChange={event=>set('preliminarySeverity',event.target.value)}><option value="">Select severity</option><option value="MINOR">Minor</option><option value="MAJOR">Major</option></select><small id="preliminary-severity-help">{errors.preliminarySeverity||'Preliminary only; subject to officer review.'}</small></label>}
        <div className="report-common full-row"><span>Common</span>{types.filter(type=>/no id|lost id|uniform|\bpda\b/i.test(type.name)).slice(0,4).map(type=><button type="button" className="button" key={type.code} aria-pressed={values.offenseCode===type.code} disabled={busy} onClick={()=>set('offenseCode',type.code)}>{type.name}</button>)}</div>
        {user.role==='GUARD'?<div className="full-row"><OfficeDatePicker label="Office Visit Deadline" help="Select the date when the student must report to the Disciplinary Office. Deadline is 5:00 PM (Asia/Manila)." value={values.officeVisitDeadline} onChange={value=>set('officeVisitDeadline',value)} disabled={busy} error={errors.officeVisitDeadline}/></div>:<div className="report-validity full-row"><label className="report-validity-toggle"><span><strong>Compliance Student Requirements</strong><small>Optional validity period. Separate from the office-contact deadline.</small></span><input aria-label="Set validity period (optional)" type="checkbox" role="switch" checked={withValidity} disabled={busy} onChange={event=>{const enabled=event.target.checked;setWithValidity(enabled);setDuration('7');fromEdited.current=false;setValues(old=>({...old,validFrom:enabled?old.offenseDate:'',validUntil:enabled?minimumValidityEnd(old.offenseDate,currentDay):''}));setErrors(old=>({...old,validFrom:'',validUntil:''}));}}/></label>
        {withValidity&&<div className="report-validity-fields"><div className="report-durations full-row"><span>Duration</span>{['7','14','30','custom'].map(days=><button type="button" className="button" aria-pressed={duration===days} key={days} disabled={busy} onClick={()=>chooseDuration(days)}>{days==='custom'?'Custom':days+' days'}</button>)}</div>{duration==='custom'?<>{field('validFrom','Valid from','date',true)}{field('validUntil','Valid until','date',true)}<p className="full-row">Must end at least 7 days after the start date (earliest: {displayDate(minimumUntil)}).</p></>:<div className="report-validity-summary full-row" role="status"><strong>Validity period</strong><span>{displayDate(values.validFrom)} – {displayDate(values.validUntil)}</span>{(errors.validFrom||errors.validUntil)&&<span className="field-error">{errors.validFrom||errors.validUntil}</span>}</div>}</div>}</div>}
        <label className="full-row">Remarks (optional)<textarea aria-label="Remarks" placeholder="What happened? Where? Who else was involved?" rows={2} maxLength={2000} disabled={busy} value={values.remarks} aria-invalid={!!errors.remarks} onChange={event=>set('remarks',event.target.value)}/>{errors.remarks&&<span className="field-error">{errors.remarks}</span>}</label>
      </div></section>
      {user.role==='GUARD'&&<section className="offense-details-section"><p>Signed-in account: <strong>{user.fullName}</strong></p><label htmlFor="reporting-guard">Reporting guard *<select id="reporting-guard" value={reportingGuardId} disabled={busy||guards.loading||!!guards.error} aria-required="true" aria-invalid={!!errors.reportingGuardId} aria-describedby={errors.reportingGuardId?'reporting-guard-error':undefined} onChange={event=>{setReportingGuardId(event.target.value);setErrors(old=>({...old,reportingGuardId:''}));}}><option value="">Select your name</option>{(guards.data||[]).filter(guard=>guard.active).map(guard=><option key={guard.id} value={guard.id}>{guard.fullName}</option>)}</select></label>{guards.loading&&<p role="status">Loading guard names...</p>}{guards.error&&<p role="alert">Guard names could not be loaded. <button type="button" className="button" onClick={guards.refresh}>Retry</button></p>}{guards.data&&!guards.data.length&&<p>No active guard names. Ask the administrator to add or reactivate your name in Account management.</p>}{errors.reportingGuardId&&<p className="field-error" id="reporting-guard-error">{errors.reportingGuardId}</p>}</section>}
    </div>
  </Modal>{confirmation&&<ConfirmDialog title="Submit this report?" student={confirmation.student}
    rows={[
      {label:'Offense',value:confirmation.offense},
      {label:'Incident date',value:(confirmation.body.offenseDate===manilaDate()?'Today, ':'')+displayDate(confirmation.body.offenseDate)},
      {label:'Reported by',value:confirmation.guardName},
      {label:'Report to office by',value:deadlineSummary(confirmation.body.officeVisitDeadline)},
      {label:'Severity',value:<ConfirmationBadge>Assessed by the Discipline Office</ConfirmationBadge>},
    ]}
    remarks={confirmation.body.remarks}
    callout={{tone:'warning',title:"You can't edit or delete this after submitting.",items:['The Discipline Office will review it.','Submitting is not a finding of violation.']}}
    primaryLabel="Submit report" loadingLabel="Submitting..." isLoading={busy}
    onConfirm={confirmGuardReport} onBack={()=>setConfirmation(null)}/>}</>;
}
