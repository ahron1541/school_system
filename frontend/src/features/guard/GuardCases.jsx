import ResponsiveTable from '../../shared/components/ResponsiveTable.jsx';
import AnimatedDetails from '../../shared/components/AnimatedDetails';
import {useRecords} from '../../shared/hooks/useRecords';
import {RefreshFeedback} from '../../shared/components/Loading';
import {Clock3} from 'lucide-react';
import {complianceTime} from './complianceTime';
const label=value=>value==='FORMAL_SUSPENSION'?'Formal suspension':'Overdue office referral';
const date=value=>value&&Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',hour12:true,dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'No deadline assigned';
export default function GuardCases({studentId,onOpenCase}){
  const resource=useRecords('/guard/students/'+studentId+'/cases',true,5000),data=resource.data;
  const outstanding=(data?.cases||[]).filter(c=>c.contactState==='REQUIRED'&&!c.visitedAt);
  if(data?.enabled&&data.enforcementEnabled&&!resource.error&&!data.cases.length&&!data.restrictions.length)return <section className="guard-case-section guard-case-clear" aria-label="Current student cases"><p>No pending cases or current entry restrictions.</p><RefreshFeedback resource={resource} label="student cases"/></section>;
  return <section className="guard-case-section" aria-label="Current student cases">
    <h2>Office compliance</h2><RefreshFeedback resource={resource} label="student cases"/>
    {data?.enabled&&!resource.loading&&<div className="guard-compliance-summary">
      {resource.error?<p>Compliance information may be out of date. Reconnect or refresh before relying on the deadline.</p>:null}
      {outstanding.length?<ul>{outstanding.map(c=><li key={c.id}>
        <Clock3 size={18} aria-hidden="true"/>
        <div><strong>{c.description}</strong><p className="guard-compliance-time">{complianceTime(c.effectiveDeadline,data.asOf)}</p><p>Office deadline: {date(c.effectiveDeadline)} (Asia/Manila)</p></div>
        <button type="button" className="button" onClick={()=>onOpenCase(c.id)}>{c.canExtend?'Review / extend deadline':'View case'}</button>
      </li>)}</ul>:<p>No outstanding office visit in the available pending cases.</p>}
      {outstanding.length>0&&<small>Time remaining as of {date(data.asOf)}. Office deadlines include recorded extensions.</small>}
    </div>}
    {resource.loading?<p role="status">Checking case status...</p>:data?.enabled?<>
      <p>{data.enforcementEnabled?'Entry restriction checks are enabled.':'Entry restriction checks are disabled.'} Current status may differ from the last scan decision.</p>
      {data.restrictions.length?<ul>{data.restrictions.map(r=><li key={r.type+r.id}>{label(r.type)} / <button className="button" onClick={()=>onOpenCase(r.caseId)}>View source case</button></li>)}</ul>:<p>No currently applicable disciplinary restriction.</p>}
      {!!data.cases.length&&<AnimatedDetails><summary>Pending cases and office deadlines ({data.cases.length})</summary><div className="table-scroll"><ResponsiveTable><thead><tr><th>Report</th><th>Office deadline</th><th>Office contact</th><th>Action</th></tr></thead><tbody>{data.cases.map(c=><tr key={c.id}><td>{c.description}</td><td>{date(c.effectiveDeadline)}</td><td>{c.visitedAt?'Visit recorded':c.contactState==='REQUIRED'?'Visit required':'Legacy / no automatic requirement'}</td><td><button className="button" onClick={()=>onOpenCase(c.id)}>{c.canExtend?'Review / extend deadline':'View case'}</button></td></tr>)}</tbody></ResponsiveTable></div></AnimatedDetails>}
      {!data.cases.length&&<p>No pending cases.</p>}{data.more&&<p>Showing the first 100 pending cases. Use Violations for the full list.</p>}
    </>:!resource.error&&<p>Case workflow unavailable.</p>}
  </section>;
}
