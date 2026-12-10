import { ScanLine, UserRound } from 'lucide-react';
import Photo from '../../shared/components/Photo';
import ScanResultBadge from './ScanResultBadge';
import {scanBadge} from './scanBadge';

export default function ScanIdentity({ scan, publicDisplay = false, connection = 'never_seen' }) {
  if (!scan) {
    const online = connection === 'online';
    return <div className="scan-idle" role="status"><ScanLine size={48} /><h2>{online ? 'Ready for the next scan' : connection === 'degraded' ? 'Reader needs attention' : connection === 'offline' ? 'Reader disconnected' : 'Waiting for reader connection'}</h2><p>{online ? 'No recent card scan' : publicDisplay ? 'Please see the guard.' : connection === 'degraded' ? 'Check the scanner display for the reported fault.' : 'No recent reader heartbeat received.'}</p></div>;
  }
  if(publicDisplay) return <section className="scan-identity public-identity" aria-live="polite" aria-atomic="true">
    <div className="scan-photo"><Photo key={scan.id} src={scan.person?.photo} alt={scan.person?'Photo of '+scan.person.name:''} fallback={<UserRound size={64}/>}/></div>
    <div className="scan-details"><div className="public-entry-result"><strong>{scan.result}</strong>{scan.receivedAt&&<time dateTime={scan.receivedAt}>{new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Manila',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date(scan.receivedAt))}</time>}</div><span className={'reader-light reader-light-'+scan.indicator} role="img" aria-label={scan.indicator==='green'?'Scan accepted':scan.indicator==='red'?'Guard review required':'Guard attention required'}/><h2>{scan.person?.name||'Please see the guard'}</h2>{scan.person&&<><p className="reader-program">{scan.person.course}</p><p className="reader-enrollment">{scan.person.active?'Enrolled':'Enrollment inactive'}</p></>}</div>
  </section>;
  return <section key={scan.id} data-indicator={scanBadge(scan).tone} className={'scan-identity scan-' + scan.status} aria-live="polite" aria-atomic="true">
    <div className="scan-photo"><Photo key={scan.id} src={scan.person?.photo} alt={scan.person?'Photo of '+scan.person.name:''} fallback={<><UserRound size={64}/><span>{scan.person?'No photo available':'Unknown card'}</span></>}/></div>
    <div className="scan-details">
      <div className="guard-scan-eyebrow">Latest scan · <time dateTime={scan.receivedAt}>{new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(scan.receivedAt))}</time></div>
      <h2>{scan.person?.name||'Please see the Guard'}</h2>
      {scan.person&&<p className="guard-scan-academics">{[scan.person.studentNo,scan.person.course,scan.person.year?'Year '+scan.person.year:null,scan.person.section?'Section '+scan.person.section:null].filter(Boolean).join(' · ')}</p>}
      <ScanResultBadge scan={scan}/>
      {scan.message&&scan.message.replace(/[.!]/g,'').toLowerCase()!==scanBadge(scan).label.toLowerCase()&&<p className="guard-scan-message">{scan.message}</p>}
      {!!scan.decisionRestrictions?.length&&<div className="scan-alert"><strong>Reason at scan time</strong><ul>{scan.decisionRestrictions.map(r=><li key={r.id+r.type}>{r.type==='FORMAL_SUSPENSION'?'Formal suspension':'Overdue office referral'} / Case {r.caseId}</li>)}</ul></div>}
    </div>
  </section>;
}
