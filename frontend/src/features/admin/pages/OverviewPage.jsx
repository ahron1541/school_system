import {useEffect,useRef,useState} from 'react';
import {RefreshCw,Download,CircleX,Clock3,ContactRound,Server,Database,Radio,CheckCircle2,TriangleAlert,Info} from 'lucide-react';
import {useRecords} from '../../../shared/hooks/useRecords';
import {Skeleton} from '../../../shared/components/Loading';
import {systemStates} from '../../system/components/SystemPanel';
import ReportExport from '../../../shared/components/ReportExport';
import GateExport from '../../gate-activity/components/GateExport';
import AdministrativeSummary from './AdministrativeSummary';
import './overview.css';

const dayLabel=value=>new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric'}).format(new Date(value+'T00:00:00+08:00'));
const timeLabel=value=>value&&Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(value)):'Not recorded';
const number=value=>Number.isFinite(value)?value.toLocaleString():'Unavailable';
const clock=hour=>(hour%12||12)+(hour<12?' AM':' PM');
const stateLabels={connected:'Connected',online:'Online',offline:'Offline',disconnected:'Disconnected',never_seen:'Awaiting device',checking:'Checking',unknown:'Unavailable',not_configured:'Not configured',invalid_configuration:'Configuration error',degraded:'Needs attention'};

function HealthBadge({state}){
  const good=['online','connected'].includes(state),bad=['offline','disconnected','invalid_configuration'].includes(state);
  const Icon=good?CheckCircle2:bad?CircleX:Info;
  return <span className={'overview-badge '+(good?'is-good':bad?'is-danger':'is-neutral')}><Icon size={14} aria-hidden="true"/>{stateLabels[state]||'Unavailable'}</span>;
}

function EntryChart({data,loading,date,onExport}){
  const bins=Array.from({length:6},(_,i)=>({hour:i*4,count:data?.bins?.[i]??0}));
  const maximum=Math.max(4,...bins.map(bin=>bin.count));
  return <section className="overview-panel overview-entry-chart" aria-label="Entry scans by time">
    <div className="overview-panel-heading"><h2>Entries by time <span> / {dayLabel(date)}</span></h2><a href="#activity">View all logs</a></div>
    <p className="overview-caption">{data?.entries===0?'No entry scans recorded for this date.':'Entry scans grouped into four-hour periods.'}</p>
    {loading?<Skeleton className="overview-chart-placeholder"/>:data?<div className="overview-bars" role="img" aria-label={bins.map(bin=>clock(bin.hour)+' to '+clock((bin.hour+4)%24)+': '+bin.count+' entries').join('. ')}>
      <div className="overview-axis"><span>{number(maximum)}</span><span>{number(Math.floor(maximum/2))}</span><span>0</span></div>
      <div className="overview-plot">{bins.map(bin=><div className="overview-bar-column" key={bin.hour}><div className="overview-bar-track"><div className={'overview-bar'+(bin.count===maximum?' is-peak':'')} style={{height:bin.count/maximum*100+'%'}}><span>{bin.count||''}</span></div></div><span>{clock(bin.hour)}</span></div>)}</div>
    </div>:<p className="overview-no-data">Entry totals unavailable. Refresh to try again.</p>}
    <div className="overview-chart-foot"><span>Asia/Manila</span><button className="overview-link" onClick={onExport}>Export gate logs</button></div>
  </section>;
}

function Coverage({total,registered,loading,error}){
  const valid=Number.isFinite(total)&&Number.isFinite(registered)&&registered<=total;
  const percent=valid&&total?Math.round(registered/total*100):0;
  return <section className="overview-panel overview-coverage"><h2>RFID coverage</h2>
    {loading?<Skeleton className="overview-chart-placeholder"/>:error||!valid?<p className="overview-no-data">RFID totals unavailable. Refresh to try again.</p>:<>
      <div className="overview-coverage-body"><div className="overview-donut" role="img" aria-label={registered+' of '+total+' students have registered RFID cards'}><svg viewBox="0 0 120 120" aria-hidden="true"><circle className="donut-track" cx="60" cy="60" r="48"/><circle className="donut-value" cx="60" cy="60" r="48" pathLength="100" strokeDasharray={(total?registered/total*100:0)+' 100'}/></svg><strong>{total?percent+'%':'0'}</strong></div>
      <ul><li><i className="overview-swatch registered"/><span><strong>{number(registered)}</strong> registered</span></li><li><i className="overview-swatch"/><span><strong>{number(total-registered)}</strong> not yet</span></li></ul></div>
      <p className="overview-caption">{total?'Of '+number(total)+' students.':'No students yet.'}</p>
    </>}
  </section>;
}

export default function OverviewPage({summaryResource,system,date,onDateChange,onGateExport,onPending}){
  const [period,setPeriod]=useState('month');
  const [exportData,setExportData]=useState(null),[gateExport,setGateExport]=useState(false);
  const violations=useRecords('/violations/summary?'+new URLSearchParams({period,anchor:date}));
  const validation=useRecords('/semesters/summary',true,60000);
  // Use global server counts, never the ten returned directory rows.
  const students=useRecords('/students/directory?pageSize=10&page=1',true,60000);
  const registered=useRecords('/students/directory?pageSize=10&page=1&rfid=registered',true,60000);
  const [refreshing,setRefreshing]=useState(false),refreshLock=useRef(false);
  const [updated,setUpdated]=useState(null),[now,setNow]=useState(Date.now);
  useEffect(()=>{if(summaryResource.data&&!summaryResource.error)setUpdated(Date.now());},[summaryResource.data,summaryResource.error]);
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),10000);return()=>clearInterval(timer);},[]);
  const resources=[summaryResource,violations,validation,students,registered];
  const busy=refreshing||resources.some(resource=>resource.loading||resource.refreshing)||system.checking;
  async function refresh(){
    if(refreshLock.current||busy)return;
    refreshLock.current=true;setRefreshing(true);
    try{await Promise.all([...resources.map(resource=>resource.refresh()),system.refresh()]);}
    finally{refreshLock.current=false;setRefreshing(false);}
  }
  const summary=summaryResource.data,overview=violations.data?.overview,states=systemStates(system);
  const readerOffline=['offline','disconnected','never_seen'].includes(states.device);
  const readerOnline=['online','connected'].includes(states.device);
  const errors=resources.map((resource,index)=>resource.error?['Entry totals','Violation summary','ID validation','Student totals','RFID totals'][index]+': '+resource.error:null).filter(Boolean);
  const metrics=[['Entry scans',summary?.entries,'Recorded entries'],['Unique students',summary?.uniqueStudents,'Distinct students with an entry'],['Historical exits',summary?.historicalExits,'Historical records; scanners are ENTRY-only'],['Entries with current alerts',summary?.alerts,'Entry records linked to currently active cases']];
  const age=updated?Math.max(0,Math.floor((now-updated)/1000)):null;
  const isToday=date===new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  function exportSummary(){
    if(resources.some(resource=>resource.loading||resource.refreshing||resource.error)||!summary||!overview)return;
    const csvRows=[
      ['CvSU Imus - Overview summary'],['Timezone','Asia/Manila'],['Gate activity date',date],['Exported at',new Date().toISOString()],[],
      ['Daily metric','Count'],...metrics.map(([label,value])=>[label,value]),
      ['Students (all records)',students.data?.total],['Registered RFID',registered.data?.total],
      ['Current semester',validation.data?.semester?.name||'Not configured'],['Unvalidated IDs (enrolled with RFID)',validation.data?.unvalidated??'Unavailable'],
      [],['Violation period',overview.range.from,overview.range.to],['Pending cases (all dates)',overview.pending],['Counted reports',overview.reports],['Distinct students with counted reports',overview.students],
      ['Counted report basis','Confirmed and legacy violations; excludes unreviewed, Reported/non-violation and dismissed records'],
      [],['Top violation types','Reports'],...overview.types.map(item=>[item.label,item.count]),
      [],['Top programs (current assignments)','Distinct students'],...overview.programs.map(item=>[item.label,item.count]),
      [],['Scope','Summary aggregates, not individual gate or disciplinary records. Rankings limited to the top five.'],
    ];
    setExportData({filename:'overview-summary-'+date,title:'Gate and Records Summary',office:'ADMINISTRATION OFFICE',scope:'Activity date: '+dayLabel(date)+' / Complete summary aggregates',csvRows,metadata:[['Reporting timezone','Asia/Manila'],['Violation period',overview.range.from+' to '+overview.range.to]],sections:[{title:'Daily gate activity',head:['Metric','Count'],body:metrics.filter(([label])=>label!=='Historical exits').map(([label,value])=>[label,number(value)])},{title:'Student and RFID coverage',head:['Metric','Count'],body:[['Students',students.data.total],['Registered RFID',registered.data.total],['Unvalidated IDs',validation.data?.unvalidated??'Not available']]},{title:'Violation summary',head:['Measure','Count'],body:[['Pending cases (all dates)',overview.pending],['Counted reports in period',overview.reports],['Students in period',overview.students]]},{title:'Top reported types',head:['Original report','Count'],body:overview.types.map(item=>[item.label,item.count])},{title:'Top current programs',head:['Program','Distinct students'],body:overview.programs.map(item=>[item.label,item.count])}],notes:'Summary only, not individual gate records. Rankings show the top five. Counted reports exclude unreviewed, Reported/non-violation and dismissed records.'});
  }
  return <div className="admin-overview" aria-busy={resources.some(resource=>resource.loading)}>
    <header className="overview-heading"><div><h1>Overview</h1><div className="overview-subtitle"><span>Gate and records</span><span aria-hidden="true"> / </span><label><span className="sr-only">Activity date</span><input aria-label="Activity date" type="date" min="1900-01-01" max="9998-12-31" value={date} onChange={event=>{if(event.target.validity.valid&&event.target.value)onDateChange(event.target.value);}}/></label><span> / Asia/Manila</span></div></div>
      <div className="overview-heading-actions"><span className="overview-updated" title="Last successful gate totals refresh"><i className={summaryResource.error?'is-stale':''}/>{summaryResource.error?'Totals may be out of date':summaryResource.loading||age===null?'Loading totals...':age<10?'Updated just now':'Updated '+age+'s ago'}</span><button className="button overview-refresh" title="Refresh overview" aria-label="Refresh overview" disabled={busy} aria-busy={refreshing} onClick={refresh}><RefreshCw size={20}/></button><button className="button" onClick={exportSummary} disabled={busy||errors.length>0||!overview||!summary}><Download size={18}/>Export summary</button></div>
    </header>
    {errors.length>0&&<div className="overview-error" role="alert"><strong>Some dashboard information could not be updated.</strong>{errors.map(error=><p key={error}>{error}</p>)}<span>Use Refresh overview to retry. Previously loaded figures may be out of date.</span></div>}
    <div className="overview-alerts" data-tutorial="overview-admin">
      <section className={'overview-alert '+(readerOffline?'is-danger':readerOnline?'is-neutral':'is-warning')}><div className="overview-alert-icon">{readerOffline?<CircleX/>:readerOnline?<Radio/>:<Info/>}</div><div><h2>{readerOffline?'Gate device offline':readerOnline?'Gate device online':'Gate device status unavailable'}</h2><p>{readerOffline?'No recent reader heartbeat. Last seen '+timeLabel(system.data?.device?.lastSeenAt)+'.':readerOnline?'Reader connected. Monitor live scans at the Guard post.':'Open system details to check the connection.'}</p></div><a className="button" href="#system">Check device</a></section>
      <section className={'overview-alert '+(overview?.pending>0?'is-warning':'is-neutral')}><Clock3 className="overview-alert-icon"/><div><h2>{violations.loading?'Checking cases...':overview?number(overview.pending)+' pending cases':'Pending cases unavailable'}</h2><p>Across all reporting dates.</p></div><button className="button" onClick={onPending}>Review cases</button></section>
      <section className="overview-alert is-neutral"><ContactRound className="overview-alert-icon"/><div><h2>{validation.loading?'Checking ID validation...':validation.error?'ID validation unavailable':validation.data?.semester?.validationRequired===false?'Midyear: ID validation not required':validation.data?.semester?number(validation.data.unvalidated)+' students with unvalidated IDs':'No current semester'}</h2><p>{validation.data?.semester?.validationRequired===false?'Current enrollment and registered RFID are still required.':validation.data?.semester?'Enrolled, with registered RFID.':'Set the current semester in System management.'}</p></div><a className="button" href={validation.data?.semester?'#validation':'#system'}>{validation.data?.semester?'Open ID Validation':'Semester settings'}</a></section>
    </div>
    <section className="overview-daily" data-tutorial="overview-entry" aria-label="Daily gate totals"><h2 className="overview-eyebrow">{isToday?'Today':'Selected date'} <span>/ auto-refreshing totals</span></h2><div className="overview-metrics">{metrics.filter(([label])=>label!=='Historical exits').map(([label,value,note])=><article key={label}><h3>{label}</h3>{summaryResource.loading?<Skeleton className="skeleton-value"/>:<strong>{number(value)}</strong>}<p>{readerOffline&&isToday&&label==='Entry scans'?<span className="overview-badge is-warning"><TriangleAlert size={13}/>Reader offline; totals may be incomplete</span>:note}</p></article>)}</div></section>
    <div className="overview-analysis"><EntryChart data={summary} loading={summaryResource.loading} date={date} onExport={()=>setGateExport(true)}/><Coverage total={students.data?.total} registered={registered.data?.total} loading={students.loading||registered.loading} error={students.error||registered.error}/><section className="overview-panel overview-health" aria-label="System health"><div className="overview-panel-heading"><h2>System health</h2><a href="#system">Details</a></div>{[['Backend API',Server,states.api],['Database',Database,states.database],['Gate device',Radio,states.device]].map(([label,Icon,state])=><div className="overview-service" key={label}><span><Icon size={19}/>{label}</span><HealthBadge state={state}/></div>)}{system.error&&<p className="overview-caption">{system.error}</p>}</section></div>
    <AdministrativeSummary resource={violations} period={period} onPeriod={setPeriod}/>
    {exportData&&<ReportExport report={exportData} onClose={()=>setExportData(null)}/>}
    {gateExport&&<GateExport date={date} onClose={()=>setGateExport(false)}/>}
  </div>;
}
