import ResponsiveTable from '../../../shared/components/ResponsiveTable.jsx';
import {useEffect,useRef,useState} from 'react';
import {Plus,Upload,Archive,Check,ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react';
import Modal from '../../../shared/components/Modal';
import {api} from '../../../shared/lib/api';
import {notify} from '../../../shared/components/Toast';
import {TableSkeleton} from '../../../shared/components/Loading';
import './mis-semesters.css';

const endpoint='/mis-semesters';
const periodLabel=state=>({LEGACY_CURRENT:'Current semester',LEGACY:'Existing semester',CURRENT:'Current semester',DRAFT:'Draft',ARCHIVED:'Archived'}[state]||state);
function ErrorNotice({error}) {return error?<p className="notice notice-error" role="alert">{error}</p>:null;}
function Pager({page,pages,onChange,busy=false}) {
  return <div className="mis-pager"><button type="button" className="icon-button" aria-label="Previous page" title="Previous page" disabled={busy||page<=1} onClick={()=>onChange(page-1)}><ChevronLeft size={18}/></button><span>Page {page} of {pages}</span><button type="button" className="icon-button" aria-label="Next page" title="Next page" disabled={busy||page>=pages} onClick={()=>onChange(page+1)}><ChevronRight size={18}/></button></div>;
}
export default function MisSemesters({initial,onReload}) {
  const [data,setData]=useState(initial),[selected,setSelected]=useState(initial.semesters.find(s=>s.active)?.id||initial.semesters[0]?.id||''),[modal,setModal]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const current=data.semesters.find(s=>s.id===selected);
  async function reload(){setBusy(true);try{const result=await api(endpoint);setData(result);onReload?.(result);setError('');return result;}catch(e){setError(e.message);}finally{setBusy(false);}}
  async function saved(id){setModal(null);await reload();if(id)setSelected(id);}
  return <section className="section-block mis-workspace" data-tutorial="semester-settings">
    <div className="section-heading"><div><h2>Semesters &amp; masterlists</h2><p className="muted">Official student rosters by academic period</p></div><div className="mis-actions"><button className="icon-button" title="Refresh semesters" aria-label="Refresh semesters" disabled={busy} onClick={reload}><RefreshCw size={18}/></button><button className="button primary" onClick={()=>setModal('create')}><Plus size={17}/>New semester</button></div></div>
    <ErrorNotice error={error}/>
    <label className="mis-period">Academic period<select value={selected} disabled={busy} onChange={e=>setSelected(e.target.value)}><option value="">Select semester</option>{data.semesters.map(s=><option key={s.id} value={s.id}>{s.name} ({periodLabel(s.state)})</option>)}</select></label>
    {current?<><dl className="mis-summary"><div><dt>Status</dt><dd>{periodLabel(current.state)}</dd></div><div><dt>Listed students</dt><dd>{current.state==='LEGACY'?'No saved snapshot':current.students}</dd></div><div><dt>ID-validation deadline</dt><dd>{current.validation_deadline?new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeZone:'Asia/Manila'}).format(new Date(current.validation_deadline+'T00:00:00+08:00')):'Not set'}</dd></div></dl>
      <p className="notice">{current.term==='Midyear'?'ID validation is not required during Midyear. Students must still be listed in the current masterlist.':'Validation deadlines are recorded only. Overdue warnings are not enabled. No automatic reports or sanctions.'}</p>
      <div className="mis-actions"><button className="button" onClick={()=>setModal('roster')}><Archive size={17}/>View semester records</button>
        {['DRAFT','CURRENT'].includes(current.state)&&<button className="button" onClick={()=>setModal('import')}><Upload size={17}/>Import CSV</button>}
        {current.state==='DRAFT'&&<button className="button primary" disabled={!current.complete_roster} onClick={()=>setModal('activate')}><Check size={17}/>Review activation</button>}
      </div>{current.state==='DRAFT'&&!current.complete_roster&&<p className="muted">A complete MIS masterlist is required before activation.</p>}
      {current.state.startsWith('LEGACY')&&<p className="muted">This semester predates saved masterlists. Create a new semester to import its CSV. Your current student records remain unchanged until you review and activate the new semester.</p>}
    </>:<p>No semesters yet. Create a draft to prepare the next MIS masterlist.</p>}
    {modal==='create'&&<CreatePeriod onClose={()=>setModal(null)} onSaved={saved}/>}
    {modal==='import'&&current&&<ImportRoster semester={current} onClose={()=>setModal(null)} onSaved={()=>saved(current.id)}/>}
    {modal==='activate'&&current&&<ActivatePeriod semester={current} onClose={()=>setModal(null)} onSaved={()=>saved(current.id)}/>}
    {modal==='roster'&&current&&<RosterView semester={current} onClose={()=>setModal(null)}/>}
  </section>;
}
function CreatePeriod({onClose,onSaved}) {
  const [term,setTerm]=useState('First Semester'),[academicYear,setYear]=useState(''),[validationDeadline,setDeadline]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const saving=useRef(false);
  async function submit(e){e.preventDefault();if(saving.current)return;saving.current=true;setBusy(true);setError('');try{const result=await api(endpoint,{method:'POST',body:{term,academicYear,validationDeadline}});notify('Draft created. The current semester is unchanged.');await onSaved(result.id);}catch(e){setError(e.message);}finally{saving.current=false;setBusy(false);}}
  return <Modal compact title="Create draft semester" onClose={onClose} busy={busy} dirty={!!academicYear||!!validationDeadline} onSubmit={submit} footer={({close})=><><button type="button" className="button" disabled={busy} onClick={close}>Cancel</button><button className="button primary" disabled={busy}>{busy?'Creating...':'Create draft'}</button></>}>
    <div className="mis-fields"><label>Semester<select aria-label="Semester" data-initial-focus value={term} onChange={e=>setTerm(e.target.value)} disabled={busy}>{['First Semester','Second Semester','Midyear'].map(t=><option key={t}>{t}</option>)}</select></label>
    <label>Academic year<input aria-label="Academic year" required pattern="20[0-9]{2}-20[0-9]{2}" maxLength={9} placeholder="2026-2027" value={academicYear} disabled={busy} onChange={e=>setYear(e.target.value)}/><small>Consecutive years, for example 2026-2027.</small></label>
    {term!=='Midyear'?<label>ID-validation deadline (optional)<input type="date" value={validationDeadline} disabled={busy} onChange={e=>setDeadline(e.target.value)}/><small>Asia/Manila date. Stored only; overdue warnings remain disabled.</small></label>:<p className="notice">No ID validation is required for Midyear.</p>}</div><ErrorNotice error={error}/>
  </Modal>;
}
function ImportRoster({semester,onClose,onSaved}) {
  const [mode,setMode]=useState(semester.complete_roster?'update':'complete'),[file,setFile]=useState(null),[preview,setPreview]=useState(null),[ack,setAck]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[page,setPage]=useState(1);
  const saving=useRef(false);
  function invalidate(){setPreview(null);setAck(false);setPage(1);setError('');}
  async function prepare(){if(saving.current||!file)return;saving.current=true;setBusy(true);invalidate();try{if(file.size>2*1024*1024)throw new Error('Choose a CSV file up to 2 MB.');const csv=await file.text();setPreview(await api(endpoint+'/'+semester.id+'/preview',{method:'POST',body:{csv,mode}}));}catch(e){setError(e.message);}finally{saving.current=false;setBusy(false);}}
  async function confirm(){if(saving.current||!ack||!preview)return;saving.current=true;setBusy(true);setError('');try{await api(endpoint+'/'+semester.id+'/confirm',{method:'POST',body:{previewId:preview.previewId,acknowledge:true}});notify(semester.active?'MIS masterlist updated. Student histories are preserved.':'Draft masterlist saved. Activate the semester when ready.');await onSaved();}catch(e){setError(e.message);}finally{saving.current=false;setBusy(false);}}
  const rows=preview?[...preview.changes,...preview.removals]:[],pages=Math.max(1,Math.ceil(rows.length/20));
  return <Modal title="Import MIS masterlist" className="mis-modal" onClose={onClose} busy={busy} dirty={!!file} footer={({close})=><><button type="button" className="button" disabled={busy} onClick={close}>Cancel</button>{preview?<button className="button primary" disabled={busy||!ack} onClick={confirm}>{busy?'Confirming...':'Confirm import'}</button>:<button className="button primary" disabled={busy||!file} onClick={prepare}>{busy?'Validating and comparing...':'Preview changes'}</button>}</>}>
    <p><strong>{semester.name}</strong></p><div className="mis-fields"><label>Import mode<select data-initial-focus value={mode} disabled={busy||!semester.complete_roster} onChange={e=>{setMode(e.target.value);invalidate();}}><option value="update">Add/update listed students only</option><option value="complete">Complete MIS masterlist</option></select></label><label>CSV file<input type="file" accept=".csv,text/csv" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]||null);invalidate();}}/><small>Up to 2 MB and 10,000 students. No photos or RFID assignments.</small></label></div>
    <p className="muted">Required columns: student_number, full_name, program, major, year_level, section, classification.</p>
    {mode==='complete'&&<p className="notice">Confirm this file contains the complete semester roster. Students missing from a replacement roster lose that semester's confirmed enrollment, not their profiles or cases.</p>}
    <ErrorNotice error={error}/>
    {busy&&!preview&&<p role="status">Validating the file and comparing student records...</p>}
    {preview&&<><dl className="mis-summary"><div><dt>New profiles</dt><dd>{preview.summary.newStudents}</dd></div><div><dt>Existing students</dt><dd>{preview.summary.existingStudents}</dd></div><div><dt>Enrollment removals</dt><dd>{preview.summary.removals}</dd></div></dl>
    <div className="mis-table-wrap"><ResponsiveTable><thead><tr><th>Student number</th><th>Student</th><th>Change</th><th>Program / section</th></tr></thead><tbody>{rows.slice((page-1)*20,page*20).map(r=><tr key={r.student_number}><td>{r.student_number}</td><td>{r.full_name}</td><td>{r.change==='remove'?'No longer listed':r.change}</td><td>{r.program||'Previous roster'}{r.section?' / '+r.section:''}</td></tr>)}</tbody></ResponsiveTable></div><Pager page={page} pages={pages} onChange={setPage} busy={busy}/>
    <label className="mis-check"><input type="checkbox" checked={ack} disabled={busy} onChange={e=>setAck(e.target.checked)}/>I reviewed these changes and confirm the selected MIS import mode.</label><p className="muted">Preview expires after 15 minutes. Changed records require a new preview.</p><button type="button" className="button" disabled={busy} onClick={prepare}>Refresh preview</button></>}
  </Modal>;
}
function ActivatePeriod({semester,onClose,onSaved}) {
  const [preview,setPreview]=useState(null),[ack,setAck]=useState(false),[legacy,setLegacy]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[page,setPage]=useState(1);
  const saving=useRef(false),request=useRef(0);
  async function load(){const seq=++request.current;setBusy(true);setAck(false);setLegacy(false);setPreview(null);setError('');try{const data=await api(endpoint+'/'+semester.id+'/activation-preview');if(seq===request.current)setPreview(data);}catch(e){if(seq===request.current)setError(e.message);}finally{if(seq===request.current)setBusy(false);}}
  useEffect(()=>{load();return()=>{request.current++;};},[]);
  async function activate(){if(saving.current)return;saving.current=true;setBusy(true);setError('');try{await api(endpoint+'/'+semester.id+'/activate',{method:'POST',body:{fingerprint:preview.fingerprint,acknowledge:ack,confirmLegacySnapshot:legacy}});notify('Current semester changed. Student identities and cases are preserved.');await onSaved();}catch(e){setError(e.message);}finally{saving.current=false;setBusy(false);}}
  return <Modal title="Activate semester" className="mis-modal" onClose={onClose} busy={busy} footer={({close})=><><button type="button" className="button" disabled={busy} onClick={close}>Cancel</button><button className="button primary" disabled={busy||!preview||!ack||(preview.legacySnapshot&&!legacy)} onClick={activate}>{busy?'Checking...':'Activate semester'}</button></>}>
    <h3>{semester.name}</h3><ErrorNotice error={error}/>{error&&<button className="button" onClick={load} disabled={busy}>Review again</button>}
    {!preview&&!error&&<TableSkeleton columns={['Student','Status']} rows={3}/>}
    {preview&&<><p>{preview.enrolled} students are listed by MIS for this period.</p><p>Previous semester: <strong>{preview.previous?.name||'None'}</strong></p><p className="notice">Activation changes current enrollment and starts a new ID-validation period. Existing gate rules will use the new enrollment status. No case will be cleared and no automatic violation will be created.</p>
    {preview.notInRoster.length>0&&<><h3>Currently enrolled students absent from the new roster ({preview.notInRoster.length})</h3><div className="mis-table-wrap"><ResponsiveTable><thead><tr><th>Student number</th><th>Student</th></tr></thead><tbody>{preview.notInRoster.slice((page-1)*20,page*20).map(s=><tr key={s.student_number}><td>{s.student_number}</td><td>{s.full_name}</td></tr>)}</tbody></ResponsiveTable></div><Pager page={page} pages={Math.ceil(preview.notInRoster.length/20)} onChange={setPage}/></>}
    {preview.legacySnapshot&&<label className="mis-check"><input type="checkbox" checked={legacy} onChange={e=>setLegacy(e.target.checked)} disabled={busy}/>I verified that the existing current enrollment belongs to {preview.previous.name}. Preserve its academic details as a legacy snapshot.</label>}
    <label className="mis-check"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)} disabled={busy}/>I reviewed the enrollment changes and confirm this is the new current semester.</label></>}
  </Modal>;
}
function RosterView({semester,onClose}) {
  const [data,setData]=useState(null),[page,setPage]=useState(1),[error,setError]=useState(''),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0);
  useEffect(()=>{const controller=new AbortController();setBusy(true);setError('');api(endpoint+'/'+semester.id+'/roster?page='+page,{signal:controller.signal}).then(setData).catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});return()=>controller.abort();},[semester.id,page,retry]);
  return <Modal title="Semester records" className="mis-modal" onClose={onClose} footer={({close})=><button className="button" onClick={close}>Close</button>}>
    <h3>{semester.name}</h3><ErrorNotice error={error}/>{error&&<button className="button" onClick={()=>setRetry(v=>v+1)}>Retry</button>}
    {!data&&!error?<TableSkeleton columns={['Student','Program','Year / section','MIS status']} rows={5}/>:data&&<><p role="status">{data.total} records{busy?' - refreshing...':''}</p>{data.total?<div className="mis-table-wrap" aria-busy={busy}><ResponsiveTable><thead><tr><th>No.</th><th>Student</th><th>Program / major</th><th>Year / section</th><th>MIS status</th></tr></thead><tbody>{data.items.map((s,index)=><tr key={s.student_id}><td>{(data.page-1)*20+index+1}</td><td><strong>{s.full_name}</strong><small>{s.student_no}</small></td><td>{s.course}<small>{s.major}</small></td><td>{s.year_level} / {s.section}<small>{s.classification}</small></td><td>{s.enrolled?'Listed':'No longer listed'}<small>{s.source==='LEGACY_SNAPSHOT'?'Verified legacy snapshot':''}</small></td></tr>)}</tbody></ResponsiveTable></div>:<p>No semester records have been imported or verified for this period.</p>}<Pager page={data.page} pages={data.pages} onChange={setPage} busy={busy}/></>}
  </Modal>;
}
