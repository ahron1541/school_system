import AnimatedDetails from '../../../shared/components/AnimatedDetails';
import {Info} from 'lucide-react';
import {Skeleton} from '../../../shared/components/Loading';
import {shortProgram} from '../../../shared/lib/academicDisplay';

function Ranking({title,items,unit,programs=false}){
  const max=Math.max(1,...items.map(item=>item.count));
  return <section className="overview-ranking"><h3>{title}</h3>{items.length?<ol>{items.map((item,index)=><li key={index}><div><span title={item.label}>{programs?shortProgram(item.label):item.label.replace(/^\[FICTIONAL DEMO 2026-12-03\]\s*/, '')}</span><strong>{item.count.toLocaleString()} {unit}{item.count===1?'':'s'}</strong></div><div className="overview-rank-track" aria-hidden="true"><span style={{width:item.count/max*100+'%'}}/></div></li>)}</ol>:<p className="overview-caption">No qualifying reports in this period.</p>}</section>;
}

export default function AdministrativeSummary({resource,period,onPeriod}){
  const data=resource.data?.overview;
  const dateLabel=value=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'Asia/Manila'}).format(new Date(value+'T00:00:00+08:00'));
  return <section className="overview-panel overview-violations" aria-label="Violation summary">
    <div className="overview-panel-heading"><div className="overview-violation-title"><h2>Violations</h2>{data&&<span>{data.reports.toLocaleString()} counted reports / {data.students.toLocaleString()} students</span>}<AnimatedDetails className="overview-definition"><summary aria-label="Counted report definition" title="Counted report definition"><Info size={17}/></summary><p>Confirmed and legacy violations. Unreviewed, Reported/non-violation and dismissed records are excluded. Program totals use current student assignments.</p></AnimatedDetails></div>
      <div className="overview-period" data-tutorial="overview-period" role="group" aria-label="Reporting period">{['week','month'].map(value=><button key={value} aria-pressed={period===value} onClick={()=>onPeriod(value)}>{value==='week'?'Week':'Month'}</button>)}</div>
    </div>
    {data&&<p className="overview-period-range">{dateLabel(data.range.from)} to {dateLabel(data.range.to)} / Asia/Manila</p>}
    {resource.loading?<Skeleton className="overview-chart-placeholder"/>:data?<div className="overview-rankings"><Ranking title="Most reported types" items={data.types} unit="report"/><Ranking title="Programs with violations" items={data.programs} unit="student" programs/><section className="overview-period-totals"><h3>In this period</h3><dl><div><dt>Counted reports</dt><dd>{data.reports.toLocaleString()}</dd></div><div><dt>Students with violations</dt><dd>{data.students.toLocaleString()}</dd></div></dl><p className="overview-caption">Rankings show the top five. Counts are not violation rates.</p></section></div>:<p className="overview-no-data">Violation summary unavailable. Refresh to try again.</p>}
  </section>;
}
