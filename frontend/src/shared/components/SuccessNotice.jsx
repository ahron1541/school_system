import {useEffect,useRef,useState} from 'react';
import {X,CheckCircle2} from 'lucide-react';
export default function SuccessNotice({message,onDismiss}){
  const [remaining,setRemaining]=useState(5000),[hover,setHover]=useState(false),[focus,setFocus]=useState(false);
  const dismiss=useRef(onDismiss);dismiss.current=onDismiss;
  useEffect(()=>{if(hover||focus)return;let previous=performance.now();const timer=setInterval(()=>{const now=performance.now(),elapsed=now-previous;previous=now;setRemaining(value=>Math.max(0,value-elapsed));},100);return()=>clearInterval(timer);},[hover,focus]);
  useEffect(()=>{if(remaining===0)dismiss.current();},[remaining]);
  return <div className="notice notice-success success-notice" onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)} onFocus={()=>setFocus(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocus(false);}}><CheckCircle2 size={20} aria-hidden="true"/><span role="status">{message}</span><small aria-hidden="true">{Math.ceil(remaining/1000)}s</small><button type="button" className="icon-button" aria-label="Dismiss success notification" title="Dismiss notification" onClick={onDismiss}><X size={18}/></button></div>;
}
