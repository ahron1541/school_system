import ResponsiveTable from '../../../shared/components/ResponsiveTable.jsx';
import {studentName} from '../../../shared/lib/studentName';
import {useEffect,useRef,useState} from 'react';
import {ScanLine,Square,Check,Trash2} from 'lucide-react';
import {api} from '../../../shared/lib/api';
import '../../../shared/components/table-controls.css';
import {useRecords} from '../../../shared/hooks/useRecords';
import {useConfirm} from '../../../shared/components/ConfirmProvider';
import Photo from '../../../shared/components/Photo';
import {academicPeriod} from '../academicPeriod';
import '../students.css';

const labels={READY:'Ready to validate',UNREGISTERED:'ID not registered',INACTIVE:'Enrollment inactive',ALREADY_VALIDATED:'Already validated',VALIDATED:'Validated',CARD_CHANGED:'Assigned card changed',NOT_FOUND:'Student not found'};
export default function IdValidationPage({leaveGuard}) {
  const semesters=useRecords('/semesters'),requestConfirm=useConfirm();
  const confirm=text=>requestConfirm(text,{title:'Confirm ID validation action',confirmLabel:'Confirm',cancelLabel:'Cancel'});
  const current=semesters.data?.find(s=>s.active);
  const exempt=current?.validationRequired===false;
  const period=academicPeriod(current?.name);
  const [semester,setSemester]=useState(null),[rows,setRows]=useState([]),[scanning,setScanning]=useState(false),[saving,setSaving]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(''),[retry,setRetry]=useState(null);
  const live=useRef(true),run=useRef(null),capture=useRef(null),queue=useRef([]),saveLock=useRef(false),scanLock=useRef(false);
  const dirty=rows.some(r=>r.status==='READY')||!!retry;
  const changed=!!semester&&(!current||current.id!==semester.id);
  const update=fn=>{queue.current=fn(queue.current);setRows(queue.current);};
  async function release(id){try{await api('/admin-scanner/captures/'+id,{method:'DELETE'});}catch(e){if(e.status!==410)throw e;}if(capture.current===id)capture.current=null;}
  async function stop(){run.current=null;const id=capture.current;if(id)try{await release(id);}catch(e){if(live.current)setError(e.message);return false;}setScanning(false);setMessage('Scanning stopped. Previously selected students remain in the list.');return true;}
  useEffect(()=>{live.current=true;return()=>{live.current=false;run.current=null;if(capture.current)void release(capture.current).catch(()=>{});};},[]);
  useEffect(()=>{if(current&&!rows.length&&!scanning&&!saving&&!retry&&current.id!==semester?.id)setSemester(current);},[current,semester,rows.length,scanning,saving,retry]);
  useEffect(()=>{if(changed||semesters.error||exempt)void stop();},[changed,semesters.error,exempt]);
  useEffect(()=>{const warn=e=>{if(dirty||scanning||saving){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty,scanning,saving]);
  useEffect(()=>{leaveGuard.current=async()=>{if(saving||retry)return false;if((dirty||scanning)&&!await confirm('Leave ID validation? Unsubmitted cards will be discarded.'))return false;return await stop();};return()=>{leaveGuard.current=null;};});
  async function reset(){
    if(saveLock.current||retry)return;
    const pending=queue.current.filter(row=>row.status==='READY').length;
    if((rows.length||scanning)&&!await requestConfirm(`This will stop the current scan request and remove ${pending} pending student${pending===1?'':'s'} from this list. Completed validations will not be affected.`,{title:'Discard pending validations?',confirmLabel:'Cancel and remove',cancelLabel:'Keep selected IDs',destructive:true}))return;
    if(!await stop())return;
    update(()=>[]);setSemester(current||null);setError('');setMessage('Pending selections removed. Completed validations are unchanged.');
  }
  async function scan(){
    if(exempt||scanLock.current||run.current||capture.current||saveLock.current||retry||!semester||changed||semesters.error)return;
    scanLock.current=true;
    const token={};run.current=token;setScanning(true);setError('');
    const active=()=>live.current&&run.current===token;
    try{
      while(active()&&queue.current.length<100){
        setMessage('Starting scan request...');
        const request=await api('/admin-scanner/captures',{method:'POST',body:{purpose:'validation'}});
        capture.current=request.id;
        if(!active()){await release(request.id);break;}
        setMessage('Scan request started. Waiting for Admin Scanner...');
        let result=request;
        while(active()&&result.state==='waiting'){
          await new Promise(r=>setTimeout(r,600));if(!active())break;
          result=await api('/admin-scanner/captures/'+request.id);
        }
        if(!active()){await release(request.id);break;}
        if(result.state!=='captured'||!result.uid)throw new Error('Capture did not complete. Start scanning again.');
        setMessage('ID received. Checking student information...');
        const found=await api('/semesters/lookup',{method:'POST',body:{uid:result.uid,semesterId:semester.id}});
        await release(request.id);
        if(!active())break;
        if(queue.current.some(r=>r.uid===found.uid||(found.student&&r.student?.id===found.student.id)))setMessage('Already in list');
        else{update(items=>[...items,{...found,selected:found.status==='READY'}]);setMessage(labels[found.status]);}
        await new Promise(r=>setTimeout(r,700));
      }
      if(active()&&queue.current.length>=100)setMessage('List limit reached: 100 IDs');
    }catch(e){if(active())setError(e.status===410?'Scan request expired. Start scanning again.':e.message);}
    finally{const id=capture.current;if(run.current===token)run.current=null;if(id)try{await release(id);}catch(e){if(live.current)setError(e.message);}scanLock.current=false;if(live.current)setScanning(false);}
  }
  async function save(){
    if(saveLock.current||scanning||(!retry&&(changed||semesters.error||exempt)))return;
    const items=queue.current.filter(r=>r.selected&&r.status==='READY').map(r=>({studentId:r.student.id,uid:r.uid}));
    if(!retry&&!items.length)return;
    if(!retry&&!await confirm(`Validate ${items.length} ID${items.length===1?'':'s'} for ${semester.name}?`))return;
    const request=retry||{requestId:crypto.randomUUID(),semesterId:semester.id,items};
    saveLock.current=true;setSaving(true);setError('');
    try{
      const result=await api('/semesters/validate-batch',{method:'POST',body:request});
      update(list=>list.map(row=>{const saved=result.items.find(i=>i.studentId===row.student?.id&&i.uid===row.uid);return saved?{...row,...saved,selected:false}:row;}));
      setRetry(null);setMessage(`${result.items.filter(i=>['VALIDATED','ALREADY_VALIDATED'].includes(i.status)).length} IDs validated or already validated; review individual results below.`);
    }catch(e){setError(e.message);if(!e.status||e.status>=500)setRetry(request);else setRetry(null);}
    finally{saveLock.current=false;if(live.current)setSaving(false);}
  }
  const selected=rows.filter(r=>r.selected&&r.status==='READY').length;
  return <section className="id-validation">
    <div className="page-heading"><div><h1>ID Validation</h1></div>{selected>1&&<button data-tutorial="validation-discard" className="button validation-danger" disabled={saving||!!retry} onClick={()=>reset()}><Trash2 size={16}/>Cancel and remove</button>}</div>
    <dl className="validation-period" aria-label="Current academic period"><div><dt>Current semester</dt><dd>{semesters.loading?'Checking...':semesters.error?'Unavailable':period.semester}</dd></div><div><dt>School year</dt><dd>{semesters.loading?'Checking...':semesters.error?'Unavailable':period.schoolYear}</dd></div></dl>
    {changed&&<p className="notice">Selected IDs belong to: {semester.name}</p>}
    {semesters.loading&&<p role="status">Checking current semester...</p>}
    {semesters.error&&<p role="alert">{semesters.error}<button className="button" onClick={semesters.refresh}>Retry</button></p>}
    {!semesters.loading&&!semesters.error&&!current&&<p className="notice">Set the current semester in <a href="#system">System management</a> before validating IDs.</p>}
    {changed&&<p className="notice" role="alert">The current semester changed. Start a new list and scan the cards again.</p>}
    {exempt&&<p className="notice" role="status"><strong>ID validation is not required during Midyear.</strong> Students must still be listed in the current masterlist and use their registered RFID. Validation is required again in a regular semester.</p>}
    <fieldset disabled={exempt&&!retry} style={{border:0,padding:0,margin:0,minWidth:0}} aria-label="ID validation controls">
    <div className="validation-tools">
      {scanning?<button data-tutorial="validation-capture" className="button validation-danger" onClick={stop}><Square size={16}/>Stop scanning</button>:<button data-tutorial="validation-capture" className="button primary" disabled={!semester||changed||!!semesters.error||saving||!!retry||rows.length>=100} onClick={scan}><ScanLine size={16}/>Start scanning</button>}
      <button data-tutorial="validation-submit" className="button primary" disabled={saving||scanning||(!retry&&(changed||!!semesters.error))||(!selected&&!retry)} onClick={save}><Check size={16}/>{saving?'Validating...':retry?'Retry submission':`Validate selected IDs (${selected})`}</button>
    </div>
    </fieldset>
    {<p data-tutorial="validation-status" className="validation-status" role="status" aria-live="polite" aria-atomic="true">{message||'No scan request is active. Capture and validation are separate operations.'}</p>}{error&&<p role="alert" className="notice notice-error">{error}</p>}
    {retry&&<p className="notice">The response was not confirmed. Retry the same submission to retrieve its saved result before changing this list.</p>}
    <h2 data-tutorial="validation-list">Selected IDs <small>({rows.length})</small></h2>
    <div data-tutorial="validation-table" className="table-scroll validation-table records-scroll" role="region" aria-label="Pending ID validations" tabIndex={0}><ResponsiveTable><thead><tr><th>Select</th><th>Student</th><th>Student ID</th><th>Program</th><th>Status</th><th>Action</th></tr></thead><tbody>{rows.map(row=><tr key={row.uid}><td><input type="checkbox" aria-label={'Select '+(row.student?.name||'unregistered card')} checked={row.selected} disabled={saving||!!retry||row.status!=='READY'} onChange={e=>update(list=>list.map(item=>item.uid===row.uid?{...item,selected:e.target.checked}:item))}/></td><td><div className="validation-student"><Photo src={row.student?.photo} fallback="?"/><span><strong>{row.student?studentName(row.student):'Unregistered card'}</strong><small>{row.student?(row.student.active?'Enrolled':'Inactive'):row.uid}</small></span></div></td><td>{row.student?.studentNo||'Not assigned'}</td><td className="wrap-cell">{row.student?.course||'-'}</td><td>{labels[row.status]}{row.validatedAt&&<small className="cell-small">{new Date(row.validatedAt).toLocaleString('en-PH')}{row.validatedBy?' / '+row.validatedBy:''}</small>}</td><td><button className="icon-button" title="Remove from list" aria-label={'Remove '+(row.student?.name||'card')+' from selected IDs'} disabled={saving||!!retry||scanning} onClick={()=>update(list=>list.filter(item=>item.uid!==row.uid))}><Trash2 size={16}/></button></td></tr>)}</tbody></ResponsiveTable></div>
    {!rows.length&&<p className="empty-state">No IDs in this list.</p>}
  </section>;
}
