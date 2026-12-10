import {useEffect,useRef,useState} from 'react';
export default function GuardCounter({value}){
  const previous=useRef(value),[shown,setShown]=useState(value);
  useEffect(()=>{
    const startValue=previous.current;previous.current=value;
    if(!Number.isFinite(value)||!Number.isFinite(startValue)||matchMedia('(prefers-reduced-motion: reduce)').matches){setShown(value);return;}
    let frame;const start=performance.now();
    const tick=now=>{const progress=Math.min(1,(now-start)/250);setShown(Math.round(startValue+(value-startValue)*progress));if(progress<1)frame=requestAnimationFrame(tick);};
    frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
  },[value]);
  return <><span aria-hidden="true">{Number.isFinite(shown)?shown.toLocaleString():'--'}</span><span className="sr-only">{Number.isFinite(value)?value:'Unavailable'}</span></>;
}
