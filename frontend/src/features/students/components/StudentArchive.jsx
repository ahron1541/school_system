import {useId,useRef,useState} from 'react';
import {MoreHorizontal,Eye,Pencil,Archive,ArchiveRestore} from 'lucide-react';
import Modal from '../../../shared/components/Modal';
import {api} from '../../../shared/lib/api';
import {useRecords} from '../../../shared/hooks/useRecords';
import {studentName} from '../../../shared/lib/studentName';
import './student-archive.css';

export const archiveDate=value=>value?new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'Not recorded';
export function StudentActions({student,onSelect,onEdit,onArchive,disabled}){
 const id=useId(),menu=useRef(null);
 function open(event){const rect=event.currentTarget.getBoundingClientRect(),el=menu.current;el.style.left=Math.max(8,Math.min(rect.right-210,innerWidth-218))+'px';el.style.top=Math.max(8,Math.min(rect.bottom+4,innerHeight-170))+'px';el.showPopover();el.querySelector('button')?.focus();}
 function run(action){menu.current.hidePopover();action(student);}
 return <><button type="button" className="icon-button" title="Student actions" aria-label={'Actions for '+studentName(student)} aria-controls={id} onClick={open} disabled={disabled}><MoreHorizontal size={20}/></button>
 <div id={id} ref={menu} popover="auto" className="student-action-menu"><button type="button" onClick={()=>run(onSelect)}><Eye size={16}/>View Student</button>{onEdit&&<button type="button" onClick={()=>run(onEdit)}><Pencil size={16}/>Edit Student</button>}{onArchive&&<button type="button" onClick={()=>run(onArchive)}>{student.archive?<ArchiveRestore size={16}/>:<Archive size={16}/ >}{student.archive?'Restore Student':'Archive Student'}</button>}</div></>;
}
export function ArchiveDialog({student,semester,onClose,onSaved}){
 const restoring=!!student.archive,[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const request=useRef(null),pending=useRef(false);
 async function submit(event){
  event.preventDefault();if(pending.current)return;
  pending.current=true;setBusy(true);setError('');
  const payload={semesterId:semester.id,...(!restoring?{reason:reason.trim()}:{})},signature=JSON.stringify(payload);
  if(request.current?.signature!==signature)request.current={signature,id:crypto.randomUUID()};
  try{await api('/students/'+student.id+'/archives'+(restoring?'/'+student.archive.id+'/restore':''),{method:'POST',body:{...payload,requestId:request.current.id}});onSaved(restoring?'Student Restored Successfully. The student has been restored to the student list for '+semester.name+'.':'Student Archived Successfully. The student has been archived for '+semester.name+'.');}
  catch(failure){setError(failure.message||'The archive action could not be confirmed. Retry with the same details.');}
  finally{pending.current=false;setBusy(false);}
 }
 return <Modal title={restoring?'Restore Student?':'Archive Student?'} onClose={onClose} busy={busy} onSubmit={submit} footer={<><button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" className="button primary" disabled={busy}>{busy?'Saving...':restoring?'Restore Student':'Archive Student'}</button></>}>
 <dl className="archive-facts"><dt>Student</dt><dd>{studentName(student)}</dd><dt>Student Number</dt><dd>{student.studentNo}</dd><dt>Semester / Academic Year</dt><dd>{semester.name}</dd></dl>
 <p>{restoring?"This student will be restored to the student list for the selected semester.":"The student's records and history will be preserved."} Enrollment, RFID assignment, and disciplinary records will not change.</p>
 {!restoring&&<label>Reason (optional)<textarea value={reason} maxLength={500} disabled={busy} onChange={e=>setReason(e.target.value)}/></label>}{error&&<p className="notice notice-error" role="alert">{error}</p>}
 </Modal>;
}
export function ArchiveInformation({studentId}){
 const resource=useRecords('/students/'+studentId+'/archive-history',true,0);
 return <section className="archive-information"><h3>Archive Information</h3>{resource.loading?<div className="skeleton" style={{height:80}} aria-label="Loading archive history"/>:resource.error?<p role="alert">{resource.error.message||resource.error} <button className="button" onClick={resource.refresh}>Retry</button></p>:!resource.data?.length?<p>No archive actions have been recorded for this student.</p>:<ul>{resource.data.map(item=><li key={item.id}><strong>{item.semester_name}</strong><p>{item.restored_at?'Restored':'Archived'} · Archived {archiveDate(item.archived_at)} by {item.archived_by_name}</p>{item.reason&&<p>Reason: {item.reason}</p>}{item.restored_at&&<p>Restored {archiveDate(item.restored_at)} by {item.restored_by_name}</p>}</li>)}</ul>}</section>;
}
