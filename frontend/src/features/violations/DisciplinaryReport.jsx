import {useState} from 'react';
import {createPortal} from 'react-dom';
import {Download} from 'lucide-react';
import Modal from '../../shared/components/Modal';
import ResponsiveTable from '../../shared/components/ResponsiveTable';
import ReportExport from '../../shared/components/ReportExport';
import FilterChoices from '../../shared/components/FilterChoices';
import {useRecords} from '../../shared/hooks/useRecords';
import {summarizeReport} from './reportSummary';
import {reportDateSummary} from './reportDateSummary';
import {caseStatus,judgmentLabel} from './caseLabels';
import './disciplinary-report.css';

const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const when=v=>v?new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'}).format(new Date(v)):'';
const fields=[['course','Program'],['major','Major'],['year','Year Level'],['section','Section']];
const emptyFilters=()=>({period:'month',anchor:today(),from:today().slice(0,8)+'01',to:today(),semester:'',course:[],major:[],year:[],section:[],student:[],offense:[],severity:[],judgment:[],status:[]});
function queryOf(filters){const q=new URLSearchParams();for(const [k,v]of Object.entries(filters))for(const item of Array.isArray(v)?v:[v])if(item)q.append(k,item);return q.toString();}
export function ReportChoices({label,options,value,onChange}){
 return <FilterChoices {...{label,options,value,onChange}}/>;
}
export default function DisciplinaryReport({types,user,onClose}){
 const [filters,setFilters]=useState(emptyFilters),[applied,setApplied]=useState(null),[exportData,setExportData]=useState(null),[page,setPage]=useState(1),[group,setGroup]=useState('course'),[search,setSearch]=useState(''),[students,setStudents]=useState([]);
 const options=useRecords('/violations/reports/options',true,0),clock=options.data?.today||today();
 const matches=useRecords('/violations/students?search='+encodeURIComponent(search),search.trim().length>=2,0);
 const resource=useRecords('/violations/reports?'+(applied?queryOf(applied):''),!!applied,0),data=resource.data;
 const changed=JSON.stringify(filters)!==JSON.stringify(applied);
 const ready=!!data&&!changed&&!resource.error&&!resource.loading&&!resource.refreshing;
 const summary=data?summarizeReport(data.records):null;
 const set=(key,value)=>setFilters(old=>{const index=fields.findIndex(([k])=>k===key);return {...old,[key]:value,...(index>=0?Object.fromEntries([...fields.slice(index+1).map(([k])=>[k,[]]),['student',[]]]):{})};});
 const dateError=filters.period==='all'?'':filters.period==='custom'?(!filters.from||!filters.to||filters.to<filters.from||filters.to>clock?'Choose a valid range ending on or before today.':''):!filters.anchor||filters.anchor>clock?'Choose a date on or before today.':'';
 const rangeLabel=data?(data.range.from?data.range.from+' to '+data.range.to:'All dates through '+data.range.to):'';
 const academicOptions=(key,index)=>[...new Set((options.data?.academic||[]).filter(row=>fields.slice(0,index).every(([k])=>!filters[k].length||filters[k].includes(row[k]||'__unspecified'))).map(r=>r[key]||'__unspecified'))].sort().map(v=>({value:v,label:v==='__unspecified'?'Not specified':v}));
 function preview(){if(dateError)return;setPage(1);if(!changed)resource.refresh();else setApplied({...filters});}
 const selected=data?Object.entries(data.filters).filter(([,v])=>v.length).map(([k,v])=>k+': '+v.map(item=>k==='student'?students.find(s=>s.id===item)?.studentNo||item:k==='offense'?types.find(t=>t.code===item)?.name||item:item).join(', ')).join(' / '):'';
 function exportPreview(){
  if(!ready)return;
  const head=['Student number','Student','Semester','Historical data','Program','Major','Year','Section','Original report','Current status','Judgment','Severity','Recorded','Incident date','Cleared','Dismissed'];
  const body=data.records.map(r=>[r.studentNo,r.name,r.semesterName||'Not assigned',r.academicSource,r.course||'',r.major||'',r.year||'',r.section||'',r.description,caseStatus(r),judgmentLabel(r.judgment),r.severity||'',when(r.recordedAt),r.incidentDate||'',when(r.clearedAt),when(r.dismissedAt)]);
  const stats=Object.entries(data.rankings).map(([key,rows])=>({title:key+' disciplinary counts',head:['Rank','Group','Counted violations','Distinct students'],body:rows.map(r=>[r.rank,r.label,r.count,r.students])}));
  const notes='Recorded-date basis, Asia/Manila. Current outcomes, not historical period-end states. Counts are not rates or academic rankings. Historical roster gaps: '+data.historicalGaps+'. Semester labels containing Fictional/Demo identify simulation data.';
  const metadata=[['Prepared by',user.fullName],['Semester',data.semesterLabel],['Recorded date range',rangeLabel+(data.toDate?' (to date)':'')],['Filters',selected||'All'],['Generated',when(data.generatedAt)],['Notes',notes]];
  setExportData({filename:'disciplinary-'+(data.range.from||'all')+'-'+data.range.to,title:'Disciplinary Case Report',office:'DISCIPLINARY OFFICE',landscape:true,scope:data.records.length+' matching reports',metadata,notes,csvRows:[...metadata,[],...summary.metrics,[],head,...body,...stats.flatMap(s=>[[],[s.title],s.head,...s.body])],sections:[{title:'Summary',head:['Measure','Count'],body:summary.metrics},...stats,{title:'Recorded reports',head,body}]});
 }
 return createPortal(<><Modal title="Disciplinary report" className="disciplinary-report record-modal" onClose={onClose} footer={<><button className="button" onClick={onClose}>Close</button><button className={'button'+(!ready?' primary':'')} disabled={!!dateError||!!options.error||options.loading||resource.refreshing} onClick={preview}>{resource.refreshing?'Preparing...':'Preview Report'}</button><button className={'button'+(ready?' primary':'')} disabled={!ready} onClick={exportPreview}><Download size={16}/>Export report</button></>}>
  {options.error&&<p role="alert">{options.error}<button className="button" onClick={options.refresh}>Retry</button></p>}
  <div className="report-date-controls"><label>Semester<select value={filters.semester} onChange={e=>set('semester',e.target.value)}><option value="">All semesters</option><option value="unassigned">Semester not assigned</option>{options.data?.semesters.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Period<select value={filters.period} onChange={e=>set('period',e.target.value)}>{[['all','All dates'],['day','Day'],['week','Week'],['month','Month'],['custom','Custom Range']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  {filters.period==='custom'?<><label>Start date<input type="date" min="1900-01-01" max={clock} value={filters.from} onChange={e=>set('from',e.target.value)}/></label><label>End date<input type="date" min={filters.from} max={clock} value={filters.to} onChange={e=>set('to',e.target.value)}/></label></>:filters.period!=='all'&&<label>{filters.period==='day'?'Date':'Date within '+filters.period}<input type="date" min="1900-01-01" max={clock} value={filters.anchor} onChange={e=>set('anchor',e.target.value)}/></label>}</div>
  {!dateError&&<p role="status"><strong>{reportDateSummary(filters,clock)}</strong><br/><span className="muted">Recorded date / Asia/Manila{filters.period==='custom'?' / Both dates included':''}</span></p>}{dateError&&<p role="alert">{dateError}</p>}
  <h3 className="report-section-title">Academic scope</h3>
  <div className="report-filter-grid">{fields.map(([key,label],i)=><ReportChoices key={key} label={label} options={academicOptions(key,i)} value={filters[key]} onChange={v=>set(key,v)}/>)}</div>
  <FilterChoices label="Students" options={Array.from(new Map([...students.filter(s=>filters.student.includes(s.id)),...(search.trim().length>=2?matches.data||[]:[])].map(s=>[s.id,s])).values()).map(s=>({value:s.id,label:s.name+' / '+s.studentNo}))} value={filters.student} onChange={value=>{setStudents(old=>Array.from(new Map([...old,...(matches.data||[])].map(s=>[s.id,s])).values()));set('student',value);}} search={search} onSearch={setSearch} loading={search.trim().length>=2&&(matches.loading||matches.refreshing)} error={search.trim().length>=2?matches.error:''}/>
  <h3 className="report-section-title">Case details</h3><div className="report-filter-grid">
  <ReportChoices label="Violation" options={(options.data?.offenses||types).map(t=>({value:t.code,label:t.name+(t.active===false?' (inactive)':'')}))} value={filters.offense} onChange={v=>set('offense',v)}/>
  <ReportChoices label="Severity" options={['MINOR','MAJOR'].map(v=>({value:v,label:v}))} value={filters.severity} onChange={v=>set('severity',v)}/>
  <ReportChoices label="Judgment" options={['CLEARED','COMMUNITY_SERVICE','SUSPENDED','MISDEMEANOR','REPORTED','OTHER'].map(v=>({value:v,label:judgmentLabel(v)}))} value={filters.judgment} onChange={v=>set('judgment',v)}/>
  <ReportChoices label="Status" options={['ACTIVE','CLEARED','DISMISSED','REPORTED'].map(v=>({value:v,label:v==='ACTIVE'?'Pending':v==='REPORTED'?'Contested':v}))} value={filters.status} onChange={v=>set('status',v)}/></div>
  <div className="heading-actions"><button className="button" onClick={()=>setFilters(emptyFilters())}>Reset filters</button></div>
  {applied&&changed&&<p role="status">Filters changed. Preview again before exporting.</p>}
  {applied&&resource.error&&<p role="alert">{resource.error}<button className="button" onClick={preview}>Retry preview</button></p>}
  {data&&!resource.error&&<section className="report-output" aria-busy={resource.refreshing}><h2>{rangeLabel}{data.toDate?' (to date)':''}</h2><p>{data.semesterLabel} / Asia/Manila / Recorded date</p><p>Current outcomes, not historical semester-end states. {data.historicalGaps} reports lack a saved semester or historical roster. Unassigned historical reports appear under All semesters or Semester not assigned, not under individual semesters.</p>
   <dl className="report-metrics">{summary.metrics.map(([label,n])=><div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}</dl>
   <label>Group disciplinary statistics<select value={group} onChange={e=>setGroup(e.target.value)}>{fields.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><p>Counts, not violation rates or academic rankings. Equal counts share a rank.</p>
   <ResponsiveTable exportDisabled={!ready}><thead><tr><th>Rank</th><th>Group</th><th>Counted violations</th><th>Distinct students</th></tr></thead><tbody>{data.rankings[group].map(r=><tr key={r.label}><td>{r.rank}</td><td>{r.label}</td><td>{r.count}</td><td>{r.students}</td></tr>)}</tbody></ResponsiveTable>
   {!data.records.length?<p>No reports in the selected range.</p>:<div className="table-scroll"><ResponsiveTable exportDisabled={!ready}><thead><tr><th>Student</th><th>Historical academic details</th><th>Report</th><th>Current status</th><th>Recorded</th></tr></thead><tbody>{data.records.slice((page-1)*25,page*25).map(r=><tr key={r.id}><td>{r.name}<small className="cell-small">{r.studentNo}</small></td><td>{r.semesterName||'Semester not assigned'}<small className="cell-small">{r.academicSource}: {[r.course,r.major,r.year,r.section].filter(Boolean).join(' / ')}</small></td><td>{r.description}</td><td>{caseStatus(r)}</td><td>{when(r.recordedAt)}</td></tr>)}</tbody></ResponsiveTable></div>}
   <div className="record-pager"><span>{data.records.length} matching reports</span><button className="button" disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page} of {Math.max(1,Math.ceil(data.records.length/25))}</span><button className="button" disabled={page*25>=data.records.length} onClick={()=>setPage(page+1)}>Next</button></div>
  </section>}
 </Modal>{exportData&&<ReportExport report={exportData} onClose={()=>setExportData(null)}/>}</>,document.body);
}
