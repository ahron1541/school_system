import ResponsiveTable from '../../shared/components/ResponsiveTable.jsx';
import {studentName} from '../../shared/lib/studentName';
import AnimatedDetails from '../../shared/components/AnimatedDetails';
import {caseStatus,judgmentLabel} from './caseLabels';
import {useEffect,useRef,useState} from 'react';
import {Plus,Download,ChevronRight,Check,ClipboardList,SlidersHorizontal,X} from 'lucide-react';
import {useRecords} from '../../shared/hooks/useRecords';
import {useDisclosureMotion} from '../../shared/hooks/useDisclosureMotion';
import {BusyButton,RefreshFeedback,TableSkeleton} from '../../shared/components/Loading';
import Modal from '../../shared/components/Modal';
import Photo from '../../shared/components/Photo';
import {notify} from '../../shared/components/Toast';
import ReportExport from '../../shared/components/ReportExport';
import {clearViolation} from './violationApi';
import CaseGateRecords from './CaseGateRecords';
import OffenseForm from './OffenseForm';
import CaseHistory from './CaseHistory';
import StudentCases from './StudentCases';
import {HistoryFeedback,HistorySkeleton} from './HistoryPresentation';
import AcademicFilters from './AcademicFilters';
import DisciplinaryReport from './DisciplinaryReport';
import OffenseCatalog from './OffenseCatalog';
import DisciplinaryWorkflow from './DisciplinaryWorkflow';
import GuardOfficeReview from './GuardOfficeReview';
import {api} from '../../shared/lib/api';
import './violations.css';
import {CaseStatusBadge,SeverityBadge} from './CaseBadges';
import {reportPeriod,reportAge} from './reportDates';
import {shortProgram} from '../../shared/lib/academicDisplay';
import './incident-workspace.css';
import './case-review.css';
import './guard-office-review.css';
import {TablePager,ActiveFilters,ScopedSearch,SlidingTabs} from '../../shared/components/TableControls';
import {workspaceLabel} from '../../shared/lib/workspaceLabels';
const time=value=>value?new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',hour12:true,dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'Not recorded';
const calendarDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')?new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'}).format(new Date(value+'T00:00:00Z')):value||'Not specified';
const defaults={page:'1',pageSize:'20',search:'',status:'ACTIVE',offense:'',severity:'',judgment:'',from:'',to:'',sort:'oldest',course:'',major:'',year:'',section:'',classification:''};
function readFilters(){const query=new URLSearchParams(location.search);return Object.fromEntries(Object.entries(defaults).map(([key,value])=>[key,query.get('offense_'+key)??value]));}
function Detail({id,role,onClose,onChanged,onReview,onOpen}){
  const workflow=useRecords('/violations/'+id+'/workflow',true,0);
  const catalog=useRecords('/violations/types',role==='GUARD',0);
  const [decisionTarget,setDecisionTarget]=useState(null),[historyCounts,setHistoryCounts]=useState(null),[tab,setTab]=useState('overview'),[footerTarget,setFooterTarget]=useState(null);
  const split=role==='DISCIPLINE'&&workflow.data?.enabled;
  const [workflowDirty,setWorkflowDirty]=useState(false),[workflowBusy,setWorkflowBusy]=useState(false);
  const resource=useRecords('/violations/'+id),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const pending=useRef(false),record=resource.data;
  const [remarkDirty,setRemarkDirty]=useState(false),[remarkBusy,setRemarkBusy]=useState(false),[readError,setReadError]=useState('');
  const read=useRef(false),changed=useRef(onChanged);changed.current=onChanged;
  useEffect(()=>{if(!record||read.current)return;read.current=true;api('/violations/'+id+'/read',{method:'POST',body:{}}).then(()=>changed.current()).catch(()=>setReadError('Could not mark this report as read. Reopen the case to retry.'));},[record,id]);
  async function clear(){if(pending.current)return;pending.current=true;setBusy(true);setError('');try{await clearViolation(id);notify('Violation cleared.');onChanged();onClose();}catch(failure){setError(failure.message);}finally{pending.current=false;setBusy(false);}}
  return <Modal className={'record-modal case-review-modal'+(split?' case-review-split':'')} title={confirm?'Clear violation?':'Violation record'} onClose={onClose} busy={busy||remarkBusy||workflowBusy} dirty={remarkDirty||workflowDirty} footer={({close})=><><button className="button" disabled={busy||remarkBusy||workflowBusy} onClick={confirm?()=>setConfirm(false):close}>{confirm?'Back':'Close'}</button>{record&&!split&&['ADMIN','DISCIPLINE'].includes(role)&&!confirm&&<button className="button" disabled={remarkDirty||remarkBusy||workflowDirty||workflowBusy} onClick={()=>onReview(record)}><ClipboardList size={16}/><span>Review gate records</span></button>}{record?.status==='ACTIVE'&&workflow.data?.enabled===false&&!workflow.data?.setupRequired&&(!record.caseClassification||record.caseClassification==='LEGACY')&&['ADMIN','DISCIPLINE'].includes(role)&&<BusyButton className="button primary" busy={busy} disabled={remarkDirty||remarkBusy} title={remarkDirty?'Save or discard the remark first':undefined} busyLabel="Clearing..." icon={Check} onClick={confirm?clear:()=>setConfirm(true)}>{confirm?'Confirm clearance':'Clear violation'}</BusyButton>}{split&&<div className="case-footer-actions" ref={setFooterTarget}/>}</>}>
    {error&&<p className="notice notice-error" role="alert">{error}</p>}
    {readError&&<p role="alert">{readError}</p>}
    {resource.error&&<HistoryFeedback resource={resource}/>}
    {resource.loading?<HistorySkeleton/>:record&&<>
      {confirm&&<p className="notice">This marks the violation as cleared. The original report and issuing officer remain in the record.</p>}
      {split&&<div className="case-next-step" role="status"><strong>{record.status!=='ACTIVE'?caseStatus(record):record.judgment?'Case requirements pending':'Awaiting your decision'}</strong><span>{record.status==='ACTIVE'?'Reported '+reportAge(record.createdAt)+' · ':''}Reported by {record.reportedBy||'Not recorded'}</span></div>}
      <div className="case-review-layout"><div className="case-review-main">
      <section className="case-identity" aria-label="Student identity"><div className="offense-student"><Photo src={record.photo} fallback={record.name.slice(0,1)} alt=""/><div><strong>{record.name}</strong><p>{record.studentNo} · {shortProgram(record.course)}{record.major?' / '+record.major:''}</p><p>Year {record.year}{record.section?' · Section '+record.section:''}{record.classification?' · '+record.classification:''}</p>{historyCounts&&<p className="case-history-summary">{historyCounts.total} reports in case history · {historyCounts.pending} pending · {historyCounts.counted??'Not available'} counted violations</p>}</div><CaseStatusBadge record={record}/></div></section>
      {!confirm&&!split&&<nav className="case-review-nav" aria-label="Case sections">{[['case-original','Original report'],...(workflow.data?.enabled?[['case-office','Office contact']]:[]),...(role==='GUARD'?[]:[['case-decision','Officer decision'],['case-history','History']])].map(([target,label])=><button type="button" className="button" key={target} onClick={event=>{const section=event.currentTarget.closest('dialog').querySelector(`[data-case-section="${target}"]`);if(section){if(section.tagName==='DETAILS')section.open=true;section.scrollIntoView({block:'start'});section.focus({preventScroll:true});}}}>{label}</button>)}</nav>}
      {split&&<div className="case-review-tabs" role="tablist" aria-label="Case sections">{[['overview','Overview'],['timeline','Timeline'],['student','Student history'],['gate','Gate records']].map(([key,label],index)=><button type="button" role="tab" id={'case-tab-'+key} aria-controls={'case-panel-'+key} aria-selected={tab===key} tabIndex={tab===key?0:-1} key={key} onClick={()=>setTab(key)} onKeyDown={event=>{const keys=['overview','timeline','student','gate'];const next=event.key==='ArrowRight'?(index+1)%4:event.key==='ArrowLeft'?(index+3)%4:event.key==='Home'?0:event.key==='End'?3:null;if(next!==null){event.preventDefault();setTab(keys[next]);event.currentTarget.parentElement.children[next].focus();}}}>{label}{key==='student'&&historyCounts?<span> {historyCounts.total}</span>:null}</button>)}</div>}
      <div id="case-panel-overview" role={split?'tabpanel':undefined} aria-labelledby={split?'case-tab-overview':undefined} hidden={split&&tab!=='overview'}>
      <h3 className="dialog-subheading" data-case-section="case-original" tabIndex={-1}>Original report</h3>
      <dl className="offense-details"><div><dt>Report reference</dt><dd>{record.id}</dd></div><div><dt>Violation</dt><dd>{record.description}</dd></div>{role==='GUARD'&&<div><dt>Preliminary classification</dt><dd>{record.preliminarySeverity||catalog.data?.types?.find(type=>type.code===record.offenseCode)?.referenceSeverity||'For officer review'}</dd></div>}<div><dt>Violation date</dt><dd>{record.offenseDate?calendarDate(record.offenseDate):time(record.createdAt)}</dd></div><div><dt>Reported by</dt><dd>{record.reportingGuardName||record.reportedBy}<br/>{time(record.createdAt)}</dd></div>{(role!=='GUARD'||record.validFrom)&&<div><dt>Validity</dt><dd>{record.validFrom?calendarDate(record.validFrom)+' – '+calendarDate(record.validUntil):'Not specified'}{record.validFrom&&record.validUntil&&(Date.parse(record.validUntil)-Date.parse(record.validFrom)<7*86400000)&&<small className="case-validity-warning">Recorded range is shorter than 7 days. Review the dates; history is unchanged.</small>}</dd></div>}<div><dt>Report status</dt><dd>{caseStatus(record)}</dd></div><div className="full-row"><dt>Original remarks</dt><dd>{record.remarks||'None recorded'}</dd></div>{record.status==='CLEARED'&&role!=='GUARD'&&<div className="full-row"><dt>Cleared</dt><dd>{record.clearedBy} / {time(record.clearedAt)}</dd></div>}</dl>
      {workflow.error&&<p role="alert">Case workflow unavailable. <button className="button" onClick={workflow.refresh}>Retry</button></p>}
      {workflow.data?.setupRequired&&<p role="alert" className="notice notice-error">The disciplinary database migration has not been applied. Case decisions are unavailable.</p>}
      {record.reportingGuardName&&<p className="muted">Submitted through account: {record.reportingAccount}</p>}
      {workflow.data?.enabled&&(role==='GUARD'?<GuardOfficeReview id={id} data={workflow.data} studentLabel={record.name+' ('+record.studentNo+')'} onChanged={()=>{workflow.refresh();resource.refresh();onChanged();}}/>:<DisciplinaryWorkflow key={id+':'+workflow.data.version} id={id} role={role} studentLabel={record.name+' ('+record.studentNo+')'} student={{name:record.name,id:record.studentNo,photoUrl:record.photo}} onDecisionSaved={onClose} decisionTarget={split?decisionTarget:null} footerTarget={split?footerTarget:null} data={{...workflow.data,preliminarySeverity:record.preliminarySeverity}} onDirty={setWorkflowDirty} onBusy={setWorkflowBusy} onChanged={()=>{workflow.refresh();resource.refresh();onChanged();}}/>)}
      </div>
      <div id="case-panel-timeline" role={split?'tabpanel':undefined} aria-labelledby={split?'case-tab-timeline':undefined} hidden={split&&tab!=='timeline'}>
      {!confirm&&role!=='GUARD'&&<AnimatedDetails open={split?true:undefined} className="case-background" data-case-section="case-history" tabIndex={-1}><summary>Report history and saved notes</summary><CaseHistory id={id} canWrite={!workflow.data?.enabled&&['ADMIN','DISCIPLINE'].includes(role)} onDirty={setRemarkDirty} onBusy={setRemarkBusy}/></AnimatedDetails>}
      </div>
      <div id="case-panel-student" role={split?'tabpanel':undefined} aria-labelledby={split?'case-tab-student':undefined} hidden={split&&tab!=='student'}>
      {!confirm&&!remarkDirty&&!remarkBusy&&!workflowDirty&&!workflowBusy&&['ADMIN','DISCIPLINE'].includes(role)&&<AnimatedDetails open={split?true:undefined} className="case-background"><summary>Student case history</summary><StudentCases key={record.studentId} studentId={record.studentId} onOpen={onOpen} onSummary={setHistoryCounts}/></AnimatedDetails>}
      </div>
      {split&&<div id="case-panel-gate" role="tabpanel" aria-labelledby="case-tab-gate" hidden={tab!=='gate'}>{tab==='gate'&&<CaseGateRecords report={record} embedded/>}</div>}
      </div>{split&&<aside className="case-decision-panel" aria-label="Your decision" ref={setDecisionTarget}/>}</div>
    </>}
  </Modal>;
}
export default function ViolationsPage({user,initialStudent=null,initialStudentId='',onChanged,caseSummary,requestedCase,onCaseOpened}){
  const [catalogOpen,setCatalogOpen]=useState(false);
  const [exportData,setExportData]=useState(null);
  const [reporting,setReporting]=useState(false),[filtersOpen,setFiltersOpen]=useState(false),[customDates,setCustomDates]=useState(false),filterTrigger=useRef(null);
  const filterMotion=useDisclosureMotion(filtersOpen,{side:true});
  const officerView=user.role!=='GUARD';
  const [filters,setFilters]=useState(readFilters),[search,setSearch]=useState(filters.search),[adding,setAdding]=useState(!!initialStudent),[detail,setDetail]=useState(null),[review,setReview]=useState(null);
  useEffect(()=>{if(initialStudentId)setAdding(true);},[initialStudentId]);
  useEffect(()=>{if(requestedCase){setDetail(requestedCase);onCaseOpened?.();}},[requestedCase]);
  useEffect(()=>{const timer=setTimeout(()=>setFilters(old=>old.search===search?old:{...old,search,page:'1'}),300);return()=>clearTimeout(timer);},[search]);
  useEffect(()=>{const url=new URL(location.href);for(const [key,value] of Object.entries(filters)){url.searchParams.delete('offense_'+key);if(value!==defaults[key])url.searchParams.set('offense_'+key,value);}history.replaceState(null,'',url);},[filters]);
  useEffect(()=>{const restore=()=>{const next=readFilters();setFilters(next);setSearch(next.search);};addEventListener('popstate',restore);return()=>removeEventListener('popstate',restore);},[]);
  const query=new URLSearchParams(Object.entries(filters).filter(([,value])=>value));
  const resource=useRecords('/violations?'+query,true,15000,true),catalog=useRecords('/violations/types',true,0);
  const localSummary=useRecords('/violations/summary',!caseSummary),summary=caseSummary||localSummary;
  const rows=resource.data?.records||[],pagination=resource.data?.pagination;
  const set=(key,value)=>setFilters(old=>({...old,[key]:value,...(key==='course'?{major:''}:{}),page:key==='page'?value:'1'}));
  const filterKeys=['offense','severity','judgment','from','to','course','major','year','section','classification'];
  const filterCount=filterKeys.filter(key=>filters[key]).length;
  const period=key=>{const range=reportPeriod(key);return filters.from===range.from&&filters.to===range.to;};
  const changed=()=>{resource.refresh();summary.refresh();onChanged?.();};
  const filtered=['search','offense','severity','judgment','from','to','course','major','year','section','classification'].some(key=>!!filters[key]);
  function exportPage(){const csvRows=[['Student number','Name','Original report','Status','Case classification',...(officerView?['Judgment']:[]),'Severity','Violation date','Issuing officer'],...rows.map(row=>[row.studentNo,row.name,row.description,caseStatus(row),row.caseClassification||'LEGACY',...(officerView?[row.judgment||'']:[]),row.severity||'',row.offenseDate,row.reportedBy])];setExportData({filename:'violations-page-'+pagination.page,title:'Incident Report Register',office:user.role==='DISCIPLINE'?'DISCIPLINARY OFFICE':'SCHOOL ENTRY AND RECORDS',scope:'Current page only: page '+pagination.page+' / '+rows.length+' of '+pagination.total+' matching records',landscape:true,metadata:[['Prepared by',user.fullName],['Filters',Object.entries(filters).filter(([,value])=>value).map(([key,value])=>key+': '+value).join(' / ')]],csvRows,sections:[{title:'Records on this page',head:csvRows[0],body:csvRows.slice(1)}]});}
  return <div className="incident-workspace">
    {exportData&&<ReportExport report={exportData} onClose={()=>setExportData(null)}/>}
    <div className="page-heading"><div><h1>{workspaceLabel('violations',user.role)}</h1><p>Incident reports and disciplinary cases</p></div><div className="heading-actions"><button className="button" title="Export current page" aria-label="Export current page" onClick={exportPage} disabled={!rows.length||!!resource.error||resource.refreshing}><Download size={16}/>Export page</button><button data-tutorial="violation-add" className="button primary" disabled={!catalog.data||!!catalog.error} onClick={()=>setAdding(true)}><Plus size={17}/>New report</button></div></div>
    {['ADMIN','DISCIPLINE'].includes(user.role)&&<button data-tutorial="case-report" className="button" onClick={()=>setReporting(true)}><ClipboardList size={16}/>Disciplinary report</button>}
    {user.role==='DISCIPLINE'&&<button className="button" onClick={()=>setCatalogOpen(true)}>Manage violation catalog</button>}
    {catalogOpen&&user.role==='DISCIPLINE'&&<Modal title="Violation catalog" onClose={()=>setCatalogOpen(false)}><OffenseCatalog onChanged={catalog.refresh}/></Modal>}
    <SlidingTabs value={filters.status} data-tutorial="case-status" className="case-status-tabs" role="group" aria-label="Case status">{[['ACTIVE','Pending','pending'],['CLEARED','Completed / cleared','cleared'],['REPORTED','Contested','reported'],['DISMISSED','Dismissed','dismissed'],['','All',null]].map(([value,label,count])=><button key={label} className={filters.status===value?'selected':''} aria-pressed={filters.status===value} onClick={()=>set('status',value)}>{label} <span>{summary.error||!summary.data?'--':count?summary.data[count]||0:summary.data.pending+summary.data.cleared+(summary.data.dismissed||0)+(summary.data.reported||0)}</span></button>)}</SlidingTabs>
    {summary.error&&<p role="alert">Case counts unavailable. <button className="button" onClick={summary.refresh}>Retry counts</button></p>}
    {catalog.error&&<p className="notice notice-error" role="alert">Violation options unavailable. <button className="button" onClick={catalog.refresh}>Retry options</button></p>}
    <div className="incident-toolbar">
      <ScopedSearch label="Search incident reports" value={search} onChange={setSearch} placeholder="Student number, name or report text" settled={search.trim()===filters.search.trim()} loading={resource.loading||resource.refreshing} error={!!resource.error} suggestions={Array.from(new Map(rows.map(row=>[row.studentId,{id:row.studentId,label:row.name,detail:row.studentNo,value:row.studentNo}])).values())}/>
      <button ref={filterTrigger} className="button" type="button" aria-expanded={filtersOpen} aria-controls="incident-filters" onClick={()=>setFiltersOpen(open=>!open)}><SlidersHorizontal size={16}/>Filters{filterCount>0&&<span className="incident-filter-count">{filterCount}</span>}</button>
      <RefreshFeedback resource={resource} label="violation records" showLabel/>
    </div>
    <ActiveFilters items={Object.entries(filters).filter(([key,value])=>value&&['offense','severity','judgment','from','to','course','major','year','section','classification'].includes(key)).map(([key,value])=>({key,label:({course:'Program',offense:'Category',from:'From',to:'Until',year:'Year level'})[key]||judgmentLabel(key),value:value==='__unspecified'?'Not specified':key==='offense'?catalog.data?.types.find(t=>t.code===value)?.name||value:value}))} onRemove={key=>set(key,'')} onClear={()=>setFilters(old=>({...old,...Object.fromEntries(['offense','severity','judgment','from','to','course','major','year','section','classification'].map(key=>[key,''])),page:'1'}))}/>
    <div className={'incident-results-layout'+(filterMotion.visible?' filters-visible':'')}><div className="incident-results-main">
    {resource.loading?<TableSkeleton columns={['Student','Original report','Judgment / severity','Recorded','Status','Action']} label="Loading violations"/>:resource.error&&!resource.data?null:<>
      {pagination&&<TablePager hideSinglePage position="top" page={pagination.page} pages={pagination.totalPages} total={pagination.total} size={pagination.pageSize} busy={resource.refreshing} onPage={page=>set('page',String(page))}><label>Order<select value={filters.sort} onChange={event=>set('sort',event.target.value)}><option value="newest">Newest first</option><option value="oldest">{filters.status==='ACTIVE'?'Longest waiting first':'Oldest first'}</option><option value="student">Student name</option></select></label><label>Rows per page<select value={filters.pageSize} onChange={e=>set('pageSize',e.target.value)}>{[10,20,50].map(size=><option key={size}>{size}</option>)}</select></label></TablePager>}
      <div data-tutorial="case-results" className="table-scroll offense-table records-scroll" role="region" aria-label="Violation records" tabIndex={0} aria-busy={resource.refreshing}><ResponsiveTable><thead><tr><th>Student</th><th>Original report</th><th>{officerView?'Severity / outcome':'Severity'}</th><th>{filters.status==='ACTIVE'?'Waiting':'Recorded'}</th><th>Status</th><th><span className="sr-only">Action</span></th></tr></thead><tbody>{rows.map(row=><tr key={row.id} className="incident-record-row" onClick={event=>{if(!event.target.closest('button,a,input,select'))setDetail(row.id);}}>
        <td><div className="offense-student">{row.isNew&&<span className="incident-unread" role="img" aria-label="Unread report"/>}<Photo src={row.photo} fallback={row.name.slice(0,1)} alt=""/><div><strong>{studentName(row)}</strong><small className="incident-student-meta" title={[row.studentNo,row.course,row.major,row.year,row.section].filter(Boolean).join(' · ')}>{[row.studentNo,shortProgram(row.course),row.year?'Y'+row.year:null,row.section].filter(Boolean).join(' · ')}</small></div></div></td>
        <td className="wrap-cell">{row.description}</td>
        <td><SeverityBadge value={row.severity}/>{officerView&&<small className="cell-small">{row.judgment?judgmentLabel(row.judgment):'Awaiting judgment'}</small>}</td>
        <td>{filters.status==='ACTIVE'&&<strong className="incident-age">{reportAge(row.createdAt)}</strong>}<time dateTime={row.createdAt}>{time(row.createdAt)}</time><small className="cell-small">{row.reportedBy}</small></td>
        <td><CaseStatusBadge record={row}/></td>
        <td><button className="icon-button incident-open" title="View report" aria-label={'View violation for '+row.name} onClick={()=>setDetail(row.id)}><ChevronRight size={18}/></button></td>
      </tr>)}</tbody></ResponsiveTable></div>
      {!rows.length&&!resource.error&&<div className="empty-state"><h3>{filters.search?'No reports match your search':filtered?'No records match the selected filters':'No reports in this view'}</h3><p>{filters.search?'Check the spelling, or try the full student number. You can remove the search and keep your other filters.':filtered?'The selected filters returned no records. Clear them to broaden the list.':'This status view has no records. Select All to check the other statuses.'}</p><button type="button" className="button" onClick={()=>{if(filters.search){setSearch('');set('search','');}else{setSearch('');setFilters({...defaults,status:''});}}}>{filters.search?'Clear search':filtered?'Clear filters':'Show all statuses'}</button></div>}
      {pagination&&pagination.totalPages>1&&<TablePager page={pagination.page} pages={pagination.totalPages} total={pagination.total} size={pagination.pageSize} busy={resource.refreshing} onPage={page=>set('page',String(page))}/>}
    </>}
    </div><aside ref={filterMotion.ref} id="incident-filters" className="incident-filter-aside" hidden={!filterMotion.visible} aria-label="Incident report filters" data-tutorial="case-filters" onKeyDown={event=>{if(event.key==='Escape'){setFiltersOpen(false);filterTrigger.current?.focus();}}}>
      <div className="incident-filter-heading"><h2>Filters</h2><button type="button" className="icon-button" aria-label="Hide filters" title="Hide filters" onClick={()=>{setFiltersOpen(false);filterTrigger.current?.focus();}}><X size={16}/></button></div>
      <div className="record-filter-fields">
        <label>Violation<select value={filters.offense} onChange={e=>set('offense',e.target.value)}><option value="">All violations</option>{catalog.data?.types.map(type=><option value={type.code} key={type.code}>{type.name}</option>)}</select></label>
        <fieldset className="incident-segments"><legend>Date</legend><div>{[['today','Today'],['week','7 days'],['month','Month']].map(([key,label])=><button key={key} type="button" aria-pressed={!customDates&&period(key)} onClick={()=>{setCustomDates(false);setFilters(old=>({...old,...reportPeriod(key),page:'1'}));}}>{label}</button>)}<button type="button" aria-pressed={customDates} onClick={()=>setCustomDates(true)}>Custom</button></div></fieldset>
        {(customDates||filters.from||filters.to)&&<div className="incident-custom-dates"><label>From<input type="date" value={filters.from} onChange={e=>setFilters(old=>({...old,from:e.target.value,to:old.to&&e.target.value>old.to?e.target.value:old.to,page:'1'}))}/></label><label>Until<input type="date" value={filters.to} min={filters.from||undefined} onChange={e=>setFilters(old=>({...old,to:e.target.value,from:e.target.value&&old.from>e.target.value?e.target.value:old.from,page:'1'}))}/></label></div>}
        <fieldset className="incident-segments"><legend>Severity</legend><div>{[['','Any'],['MINOR','Minor'],['MAJOR','Major']].map(([value,label])=><button key={value} type="button" aria-pressed={filters.severity===value} onClick={()=>set('severity',value)}>{label}</button>)}</div></fieldset>
        {officerView&&<label>Judgment<select value={filters.judgment} onChange={e=>set('judgment',e.target.value)}><option value="">All judgments</option>{['CLEARED','COMMUNITY_SERVICE','SUSPENDED','MISDEMEANOR','REPORTED','OTHER'].map(value=><option key={value} value={value}>{judgmentLabel(value)}</option>)}</select></label>}
      </div><AcademicFilters filters={filters} set={set}/>
    </aside></div>
    {adding&&catalog.data&&<OffenseForm user={user} types={catalog.data.types} today={catalog.data.today} initialStudent={initialStudent} initialStudentId={initialStudentId} onClose={()=>{setAdding(false);onChanged?.();}} onViewReport={id=>{setAdding(false);setDetail(id);changed();}} onSaved={()=>{setAdding(false);set('status','ACTIVE');changed();}}/>}
    {detail&&<Detail key={detail} id={detail} role={user.role} onOpen={setDetail} onClose={()=>setDetail(null)} onChanged={changed} onReview={record=>{setDetail(null);setReview(record);}}/>}
    {review&&<CaseGateRecords report={review} onClose={()=>{setDetail(review.id);setReview(null);}}/>}
    {reporting&&['ADMIN','DISCIPLINE'].includes(user.role)&&<DisciplinaryReport user={user} types={catalog.data?.types||[]} onClose={()=>setReporting(false)}/>}
  </div>;
}
