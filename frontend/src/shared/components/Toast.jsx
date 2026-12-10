import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { reducedMotion } from '../lib/motion';
import './decision-toast.css';
const listeners=new Set();let nextId=0;
export function notify(message,variant='success',persistent=false,details={}){for(const listener of listeners)listener({id:++nextId,message,variant,persistent,...details});}
function Toast({item,dismiss}){
  const [paused,setPaused]=useState(false);
  const [closing,setClosing]=useState(false);
  const [remaining,setRemaining]=useState(item.duration||5000);
  const close=()=>{if(reducedMotion())dismiss(item.id);else setClosing(true);};
  useEffect(()=>{if(paused||closing||item.persistent||['error','warning'].includes(item.variant))return;let previous=performance.now();const timer=setInterval(()=>{const now=performance.now();setRemaining(value=>Math.max(0,value-(now-previous)));previous=now;},100);return()=>clearInterval(timer);},[item,paused,closing]);
  useEffect(()=>{if(remaining>0||closing)return;if(reducedMotion())dismiss(item.id);else setClosing(true);},[remaining,closing,dismiss,item.id]);
  useEffect(()=>{if(!closing)return;const timer=setTimeout(()=>dismiss(item.id),160);return()=>clearTimeout(timer);},[closing,dismiss,item.id]);
  const Icon={success:CheckCircle2,error:AlertCircle,warning:AlertTriangle,info:Info}[item.variant]||Info;
  return <div className={'toast toast-'+item.variant+(item.title?' decision-toast':'')+(closing?' toast-closing':'')} role={item.variant==='error'?'alert':'status'} aria-live="polite" onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocus={()=>setPaused(true)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setPaused(false);}}><Icon size={20}/><div className="toast-copy">{item.title?<><strong>{item.title}</strong><p>{item.detail}</p><p>Case status: {item.status}</p></>:<p>{item.message}</p>}</div><button className="icon-button" title="Dismiss notification" aria-label="Dismiss notification" disabled={closing} onClick={close}><X size={16}/></button>{item.title&&<div className="decision-toast-track" aria-hidden="true"><span style={{transform:`scaleX(${remaining/(item.duration||5000)})`}}/></div>}</div>;
}
export default function ToastHost(){
  const [items,setItems]=useState([]);
  useEffect(()=>{const receive=item=>setItems(old=>[...old.filter(other=>other.message!==item.message).slice(-2),item]);listeners.add(receive);return()=>listeners.delete(receive);},[]);
  const dismiss=useCallback(id=>setItems(old=>old.filter(item=>item.id!==id)),[]);
  return <aside className="toast-region" aria-label="Notifications">{items.map(item=><Toast key={item.id} item={item} dismiss={dismiss}/>)}</aside>;
}
