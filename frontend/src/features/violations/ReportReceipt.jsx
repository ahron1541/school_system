import {useState} from 'react';
import {Check,Clock3,Copy,Info,Printer} from 'lucide-react';
import Modal from '../../shared/components/Modal';
import {ConfirmationBadge} from '../../shared/components/ConfirmDialog';
import {useRecords} from '../../shared/hooks/useRecords';
import {manilaDate} from './reportDates';
import './report-receipt.css';

const format=value=>new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(value));
export default function ReportReceipt({receipt,onSaved,onAnother,onView}){
 const record=useRecords('/violations/'+receipt.id,true,0);
 const [copied,setCopied]=useState(false),[error,setError]=useState('');
 const reference=record.data?.reference||receipt.reference||receipt.id;
 const stamp=record.data?.createdAt||receipt.createdAt;
 const deadline=record.data?.effectiveDeadline||receipt.effectiveDeadline;
 const validDeadline=deadline&&Number.isFinite(Date.parse(deadline));
 const days=validDeadline?Math.round((Date.parse(manilaDate(new Date(deadline))+'T00:00:00Z')-Date.parse(manilaDate()+'T00:00:00Z'))/86400000):null;
 const deadlineText=validDeadline?new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(deadline)):null;
 const relative=days>0?'in '+days+' day'+(days===1?'':'s'):days===0?'today':Math.abs(days)+' days overdue';
 const identity=[receipt.student?.name,receipt.student?.id,receipt.offense].filter(Boolean).join(' · ');
 const recorded=stamp?format(stamp):record.loading?'Loading recorded time...':'Recorded time unavailable.';
 const instruction=deadlineText?`Tell the student to report to the Disciplinary Office by ${deadlineText} · ${relative}`:'Deadline unavailable. View the report before advising the student.';
 async function copy(){try{await navigator.clipboard.writeText(reference);setCopied(true);setError('');}catch{setError('Could not copy. Select the report reference to copy it manually.');}}
 function print(){
  const popup=window.open('','_blank','width=700,height=650');
  if(!popup){setError('Allow pop-ups for this site to print the slip.');return;}
  popup.opener=null;popup.document.title='Office visit slip';
  const style=popup.document.createElement('style');style.textContent='body{font:16px system-ui;color:#1b2420;padding:32px;line-height:1.5}h1{font-size:24px}p{overflow-wrap:anywhere}';popup.document.head.append(style);
  for(const [tag,text] of [['h1','CvSU Imus - Report recorded'],['p',identity],['p','Report reference: '+reference],['p','Recorded (Asia/Manila): '+recorded],['p',instruction],['p','Office hours: Monday to Thursday, 9:00 AM to 5:00 PM'],['p','The report is awaiting officer review. It is not automatically a confirmed violation.']]){const node=popup.document.createElement(tag);node.textContent=text;popup.document.body.append(node);}
  popup.addEventListener('afterprint',()=>popup.close(),{once:true});popup.focus();popup.print();
 }
 return <Modal title="Report recorded" className="confirmation-dialog report-receipt" onClose={onSaved} footer={<><button className="button receipt-another" onClick={onAnother}>Report another</button><button className="button" onClick={print} disabled={!stamp}><Printer size={16}/>Print slip</button><button className="button" onClick={()=>onView(receipt.id)}>View report</button><button className="button primary" onClick={onSaved}>Done</button></>}>
  <section className="receipt-summary" role="status"><div className="receipt-check"><Check size={36}/></div><h3 tabIndex={-1} data-initial-focus>Report recorded</h3><p>{identity}</p><ConfirmationBadge tone="pending">Awaiting officer review</ConfirmationBadge></section>
  <section className="receipt-next"><h4>NEXT STEP FOR YOU</h4><strong>{instruction}</strong><p><Clock3 size={15}/>Office hours: Monday to Thursday, 9:00 AM to 5:00 PM</p></section>
  <dl className="receipt-details"><div><dt>Report reference</dt><dd><strong>{reference}</strong><button className="button" onClick={copy}><Copy size={14}/>{copied?'Copied':'Copy'}</button></dd></div><div><dt>Recorded (Asia/Manila)</dt><dd><strong>{recorded}</strong>{record.error&&<button className="button" onClick={record.refresh}>Retry</button>}</dd></div></dl>
  <p className="receipt-info"><Info size={16}/><span>The report is awaiting officer review. It is not automatically a confirmed violation.</span></p>
  {error&&<p role="alert">{error}</p>}<span className="sr-only" role="status">{copied?'Report reference copied.':''}</span>
 </Modal>;
}
