import {CheckCircle2,AlertTriangle,XCircle,Info,UserRound} from 'lucide-react';
import Photo from '../../shared/components/Photo';
import campus from '../../../images/bg/bg1.svg';
import './campus-identity.css';

export default function CampusIdentity({scan,semester}){
  const color=['green','yellow','orange','red'].includes(scan.indicator)?scan.indicator:'neutral';
  const Icon=color==='green'?CheckCircle2:color==='red'?XCircle:color==='neutral'?Info:AlertTriangle;
  return <section className={'campus-id campus-id-'+color} aria-live="polite" aria-atomic="true">
    <div className="campus-id-heading" style={{backgroundImage:`linear-gradient(90deg,rgba(113,165,75,.78),rgba(67,135,46,.83)),url("${campus}")`}}>
      <h1>CAVITE STATE UNIVERSITY<span>IMUS CAMPUS</span></h1>
    </div>
    <div className="campus-id-body">
      <div className="scan-photo campus-id-photo"><Photo key={scan.id} src={scan.person?.photo} alt={scan.person?'Photo of '+scan.person.name:''} fallback={<UserRound size={64}/>}/></div>
      <div className="campus-id-student"><h2>{scan.person?.name||'Please see the Guard'}</h2>
        {scan.person&&<p className="campus-id-program">{scan.person.course}</p>}
        <p className="campus-id-semester">{semester?.name||'Current semester not configured'}</p>
      </div>
    </div>
    <div className="campus-id-result"><Icon size={48} aria-hidden="true"/><div><strong>{scan.result}</strong><p>{scan.message}</p></div></div>
    <time className="campus-id-time" dateTime={scan.receivedAt}>{new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Manila',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date(scan.receivedAt))}</time>
  </section>;
}
