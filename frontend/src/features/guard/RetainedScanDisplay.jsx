import {useLayoutEffect,useRef,useState} from 'react';
import ScanIdentity from './ScanIdentity';

// Only a visual copy fades out; the current result and actions update immediately.
export default function RetainedScanDisplay({scan,connection}){
  const previous=useRef(scan),[outgoing,setOutgoing]=useState(null);
  useLayoutEffect(()=>{
    const old=previous.current;
    previous.current=scan;
    if(!scan||!old||old.id===scan.id||matchMedia('(prefers-reduced-motion: reduce)').matches){setOutgoing(null);return;}
    setOutgoing(old);
    const timer=setTimeout(()=>setOutgoing(null),200);
    return()=>clearTimeout(timer);
  },[scan]);
  return <div className="retained-scan-transition">
    {outgoing&&scan&&<div className="retained-scan-outgoing" aria-hidden="true" inert><ScanIdentity scan={outgoing} connection={connection}/></div>}
    <ScanIdentity scan={scan} connection={connection}/>
  </div>;
}
