import {useEffect,useState} from 'react';

export default function GuardLiveStatus({data,error,loading}){
  const [received,setReceived]=useState(null),[now,setNow]=useState(Date.now());
  useEffect(()=>{if(data?.serverTime&&!error)setReceived(Date.now());},[data?.serverTime,error]);
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
  const connected=!!data&&!error&&!loading,reader=connected&&data.device.connection==='online';
  const age=received?Math.max(0,Math.floor((now-received)/1000)):null;
  return <div className="guard-live-status" data-tutorial="guard-connection">
    <span><i className={connected?'connection-dot connected':'connection-dot'}/>Database: <strong>{loading?'Checking':error?'Unavailable':connected?'Connected':'Unknown'}</strong></span>
    <span><i className={reader?'connection-dot connected':'connection-dot'}/>Reader: <strong>{error?'Unknown':reader?'Connected':data?.device.connection==='offline'?'Disconnected':data?.device.connection==='degraded'?'Needs attention':'Not seen'}</strong></span>
    <span className="guard-live-age"><i className={connected?'connection-dot connected live-dot':'connection-dot'}/>{connected&&age!==null?`Live · updated ${age<2?'just now':age+'s ago'}`:'Live updates unavailable'}</span>
  </div>;
}
