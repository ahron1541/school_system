import {useId,useState} from 'react';
import {CalendarDays,ChevronLeft,ChevronRight} from 'lucide-react';
import {manilaDate} from './reportDates';
import './office-date-picker.css';

export const officeDateLabel=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')?new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'}).format(new Date(value+'T00:00:00Z')):'Select a date';
export function officeDateAllowed(value,minDate=''){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;
 const date=new Date(value+'T00:00:00Z');if(Number.isNaN(date.getTime()))return false;const day=date.getUTCDay();
 return date.toISOString().slice(0,10)===value&&value>manilaDate()&&value>minDate&&day>=1&&day<=4;
}
export function officeDateError(value,minDate=''){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return 'Select an office visit deadline.';
 const today=manilaDate();
 if(value<=today)return `Choose a date after today (${officeDateLabel(today)}, Asia/Manila). Check this computer's date if that is incorrect.`;
 if(minDate&&value<=minDate)return `Choose a date after the current deadline (${officeDateLabel(minDate)}).`;
 return 'Choose a future Monday-Thursday office date.';
}
export default function OfficeDatePicker({label,help,value,onChange,minDate='',disabled=false,error=''}){
 const today=manilaDate(),[open,setOpen]=useState(false),[month,setMonth]=useState((value||today).slice(0,7));
 const id=useId(),first=new Date(month+'-01T00:00:00Z'),year=first.getUTCFullYear(),number=first.getUTCMonth(),offset=(first.getUTCDay()+6)%7;
 const days=new Date(Date.UTC(year,number+1,0)).getUTCDate();
 const cells=Array.from({length:Math.ceil((offset+days)/7)*7},(_,index)=>{const day=index-offset+1;return day>0&&day<=days?`${month}-${String(day).padStart(2,'0')}`:null;});
 const move=direction=>{const date=new Date(Date.UTC(year,number+direction,1));setMonth(date.toISOString().slice(0,7));};
 return <div className="office-date-field"><span id={id} className="office-date-label">{label}</span><small>{help}</small><button type="button" className="button office-date-trigger" aria-labelledby={id} aria-expanded={open} aria-invalid={!!error} aria-controls={id+'-calendar'} disabled={disabled} onClick={()=>setOpen(value=>!value)}><CalendarDays size={18} aria-hidden="true"/>{officeDateLabel(value)}</button>
 {error&&<span className="field-error" role="alert">{error}</span>}
 {open&&<div id={id+'-calendar'} className="office-calendar" role="group" aria-label={label+' calendar'}><div className="office-calendar-heading"><button type="button" className="icon-button" aria-label="Previous month" disabled={month<=today.slice(0,7)} onClick={()=>move(-1)}><ChevronLeft size={18}/></button><strong>{new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'long',year:'numeric'}).format(first)}</strong><button type="button" className="icon-button" aria-label="Next month" onClick={()=>move(1)}><ChevronRight size={18}/></button></div><div className="office-calendar-grid">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=><span key={day} aria-hidden="true">{day}</span>)}{cells.map((date,index)=>date?<button key={date} type="button" aria-label={officeDateLabel(date)} aria-pressed={value===date} disabled={!officeDateAllowed(date,minDate)||disabled} onClick={()=>{onChange(date);setOpen(false);}}>{Number(date.slice(-2))}</button>:<span key={'blank-'+index}/>)}</div></div>}
 </div>;
}
