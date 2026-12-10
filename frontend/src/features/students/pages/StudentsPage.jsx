import ResponsiveTable from '../../../shared/components/ResponsiveTable.jsx';
import {studentName} from '../../../shared/lib/studentName';
import {useEffect,useState,useId,useRef} from 'react';
import {Users,Plus,SlidersHorizontal,ChevronDown,Eye,Pencil} from 'lucide-react';
import {TableSkeleton,RefreshFeedback} from '../../../shared/components/Loading';
import AdminStudentTable from '../components/AdminStudentTable';
import {ArchiveDialog} from '../components/StudentArchive';
import SuccessNotice from '../../../shared/components/SuccessNotice';
import Photo from '../../../shared/components/Photo';
import {api} from '../../../shared/lib/api';
import {shortProgram} from '../../../shared/lib/academicDisplay';
import {useRecords} from '../../../shared/hooks/useRecords';
import {useDisclosureMotion} from '../../../shared/hooks/useDisclosureMotion';
import {useResultFade} from '../../../shared/hooks/useResultFade';
import '../students.css';
import {TablePager,ActiveFilters,ScopedSearch,SortHeading} from '../../../shared/components/TableControls';
import {workspaceLabel} from '../../../shared/lib/workspaceLabels';
import '../student-records.css';

const empty={course:'',major:'',year:'',section:'',classification:'',rfid:'',status:''};
function readListState(){
  const q=new URLSearchParams(location.search),number=(key,fallback,allowed)=>{const n=Number(q.get('student_'+key));return Number.isInteger(n)&&n>0&&(!allowed||allowed.includes(n))?n:fallback;};
  return {filters:Object.fromEntries(Object.keys(empty).map(key=>[key,q.get('student_'+key)||''])),search:q.get('student_search')||'',page:number('page',1),pageSize:number('pageSize',20,[10,20,50]),sortBy:['name','studentNumber','program','yearLevel','section'].includes(q.get('student_sortBy'))?q.get('student_sortBy'):'name',sortDirection:q.get('student_sortDirection')==='desc'?'desc':'asc'};
}
const yearLabel=value=>({'1':'1st Year','2':'2nd Year','3':'3rd Year','4':'4th Year'}[value]||value||'Not specified');
export default function StudentsPage({students,onSelect,onAdd,onEdit,privateAccess=false,role='ADMIN'}) {
  const admin=role==='ADMIN';
  const archives=useRecords('/students/archive-options',admin,0);
  const [archiveView,setArchiveView]=useState('listed'),[semesterId,setSemesterId]=useState(''),[academicYear,setAcademicYear]=useState(''),[archiveStudent,setArchiveStudent]=useState(null),[archiveMessage,setArchiveMessage]=useState('');
  const periods=archives.data?.semesters||[],semester=periods.find(s=>s.id===semesterId);
  const yearOf=s=>s.name.match(/\d{4}\s*[-–]\s*\d{4}/)?.[0]||'Not specified';
  const years=[...new Set(periods.map(yearOf))];
  const archiveDefaultApplied=useRef(false);
  useEffect(()=>{if(!archiveDefaultApplied.current&&archives.data){archiveDefaultApplied.current=true;const current=archives.data.semesters.find(s=>s.active);if(current){setSemesterId(current.id);setAcademicYear(yearOf(current));}}},[archives.data]);
  const [editing,setEditing]=useState(null),[editError,setEditError]=useState('');
  const editRequest=useRef(null);
  useEffect(()=>()=>editRequest.current?.abort(),[]);
  async function editStudent(student){
    if(editRequest.current||!admin||!onEdit)return;
    const controller=new AbortController();editRequest.current=controller;setEditing(student.id);setEditError('');
    try{const detail=await api('/students/'+encodeURIComponent(student.id),{signal:controller.signal});if(!controller.signal.aborted)onEdit(detail);}
    catch(error){if(!controller.signal.aborted)setEditError(error.message);}
    finally{if(!controller.signal.aborted)setEditing(null);if(editRequest.current===controller)editRequest.current=null;}
  }
  const [filtersOpen,setFiltersOpen]=useState(!admin),filterId=useId(),filterToggle=useRef(null);
  const filterMotion=useDisclosureMotion(filtersOpen);
  const initial=useRef(readListState()).current;
  const [search,setSearch]=useState(initial.search),[term,setTerm]=useState(initial.search),[filters,setFilters]=useState(initial.filters),[page,setPage]=useState(initial.page);
  useEffect(()=>{if(search.trim()===term)return;const timer=setTimeout(()=>{setTerm(search.trim());setPage(1);},300);return()=>clearTimeout(timer);},[search,term]);
  const [sortBy,setSortBy]=useState(initial.sortBy),[sortDirection,setSortDirection]=useState(initial.sortDirection),[pageSize,setPageSize]=useState(initial.pageSize);
  useEffect(()=>{const restore=()=>{const next=readListState();setSearch(next.search);setTerm(next.search);setFilters(next.filters);setPage(next.page);setPageSize(next.pageSize);setSortBy(next.sortBy);setSortDirection(next.sortDirection);};addEventListener('popstate',restore);return()=>removeEventListener('popstate',restore);},[]);
  useEffect(()=>{const url=new URL(location.href),before=url.href;const values={...filters,search:term,page:page===1?'':page,pageSize:pageSize===20?'':pageSize,sortBy:sortBy==='name'?'':sortBy,sortDirection:sortDirection==='asc'?'':sortDirection};for(const [key,value]of Object.entries(values)){url.searchParams.delete('student_'+key);if(value)url.searchParams.set('student_'+key,value);}if(url.href!==before)history.pushState(null,'',url);},[filters,term,page,pageSize,sortBy,sortDirection]);
  const query=new URLSearchParams({...filters,search:term,page:String(page),sortBy:sortBy==='name'?'lastName':sortBy,sortDirection,pageSize:String(pageSize)});
  if(admin&&archives.data?.enabled&&semesterId){query.set('archiveState',archiveView);query.set('archiveSemesterId',semesterId);}
  const resource=useRecords('/students/directory?'+query,true,15000,true),catalog=useRecords('/students/catalog',true,0);
  useEffect(()=>{resource.refresh();},[students]);
  const data=resource.data,options=data?.options||{},academic=catalog.data;
  const resultRef=useResultFade(query.toString(),!!data&&!resource.loading&&!resource.refreshing&&!resource.error);
  const set=(key,value)=>{setFilters(old=>({...old,[key]:value,...(key==='course'?{major:''}:{})}));setPage(1);};
  const reset=()=>{setSearch('');setTerm('');setFilters(empty);setPage(1);};
  const searching=!!search||Object.values(filters).some(Boolean);
  const archiveReady=!!(archives.data?.enabled&&semester&&!resource.refreshing&&!resource.loading&&!resource.error);
  const merged=(a=[],b=[])=>[...new Set([...a,...b])].sort();
  const choices=[['course','Program',merged(academic?.programs,options.courses)],['major','Major',academic?.majors?.[filters.course]||[]],['year','Year level',merged(academic?.years,options.years)],['section','Section',merged(academic?.sections,options.sections)],['classification','Classification',academic?.classifications||[]],['rfid','RFID status',[['registered','Registered'],['unregistered','Not registered']]],['status','Enrollment',[['active','Enrolled'],['inactive','Not enrolled']]]];
  return <div className={'student-list'+(admin?' admin-student-list':'')} data-tutorial="student-results" data-tutorial-ready={!resource.loading&&!resource.refreshing&&!resource.error&&search.trim()===term}>
    <div className="page-heading"><div><h1>{workspaceLabel('students',role)}</h1><p>Student records and RFID information</p></div><div className="student-page-actions"><div className="student-record-feedback"><RefreshFeedback resource={resource} label="students" showLabel/></div>{onAdd&&<button data-tutorial="student-add" className="button primary" onClick={onAdd}><Plus size={16}/>Add student</button>}</div></div>
    {admin&&<><nav className="student-archive-tabs" aria-label="Student lists"><button type="button" aria-pressed={archiveView==='listed'} onClick={()=>{setArchiveView('listed');setPage(1);}}>Student List</button><button type="button" aria-pressed={archiveView==='archived'} disabled={!archives.data?.enabled||!semesterId} onClick={()=>{setArchiveView('archived');setPage(1);}}>Archived Students</button></nav>
    {archives.loading?<div className="skeleton" style={{height:64}} aria-label="Loading semesters"/>:archives.error?<p role="alert">Archive options could not be loaded. <button className="button" onClick={archives.refresh}>Retry</button></p>:!archives.data?.enabled?<p className="notice">Student archive setup is pending administrator approval. Student editing remains available.</p>:<><div className="student-archive-controls"><label>Academic Year<select aria-label="Academic Year" value={academicYear} onChange={e=>{setAcademicYear(e.target.value);setSemesterId('');setPage(1);setArchiveView('listed');}}><option value="">All academic years</option>{years.map(year=><option key={year}>{year}</option>)}</select></label><label>Semester<select aria-label="Semester" value={semesterId} onChange={e=>{setSemesterId(e.target.value);setPage(1);setArchiveView('listed');}}><option value="">Select semester</option>{periods.filter(s=>!academicYear||yearOf(s)===academicYear).map(s=><option key={s.id} value={s.id}>{s.name}{s.active?' (current)':''}</option>)}</select></label></div>{!periods.some(s=>s.active)&&<p>No current semester is configured. Select an existing semester to manage its archives.</p>}{!semesterId&&<p>Select a semester before archiving or viewing archives. The list below shows all students.</p>}</>}
    {archiveMessage&&<SuccessNotice key={archiveMessage} message={archiveMessage} onDismiss={()=>setArchiveMessage('')}/>}</>}
    <div className="student-record-toolbar">
      <ScopedSearch label="Search student records" tutorial="student-search" placeholder="Student number or name" value={search} onChange={setSearch} settled={search.trim()===term} loading={resource.loading||resource.refreshing} error={!!resource.error} suggestions={(data?.items||[]).map(s=>({id:s.id,label:s.name,detail:s.studentNo,value:s.studentNo}))}/>
      {choices.slice(5).map(([key,label,values])=><fieldset key={key} className="student-record-switches"><legend className="sr-only">{label}</legend><div>{[['','All'],...values].map(([value,text])=><button key={value} type="button" aria-pressed={filters[key]===value} onClick={()=>set(key,value)}>{text}</button>)}</div></fieldset>)}
      <button ref={filterToggle} type="button" className="button student-filter-toggle" aria-controls={filterId} aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(open=>!open)}><SlidersHorizontal size={16} aria-hidden="true"/>More filters<span className="student-filter-count" style={{visibility:Object.values(filters).some(Boolean)?'visible':'hidden'}}>{Object.values(filters).filter(Boolean).length}</span><ChevronDown size={14} aria-hidden="true"/></button>
    </div>
    <div ref={filterMotion.ref} id={filterId} hidden={!filterMotion.visible} data-tutorial="student-filters" className="student-academic-panel" role="region" aria-label="Student filters" onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();setFiltersOpen(false);filterToggle.current?.focus();}}}>
      {choices.slice(0,5).map(([key,label,values])=><label key={key}><span>{label}</span><select aria-label={label} value={filters[key]} onChange={e=>set(key,e.target.value)}><option value="">All</option>{key==='classification'&&<option value="__unspecified">Not specified</option>}{values.map(item=>{const [value,text]=Array.isArray(item)?item:[item,item];return <option key={value} value={value}>{key==='year'?yearLabel(value):key==='course'?shortProgram(text):text}</option>;})}</select></label>)}
    </div>
    <div className="student-active-filter-space"><ActiveFilters items={[...(search?[{key:'search',label:'Search',value:search}]:[]),...choices.filter(([key])=>filters[key]).map(([key,label])=>({key,label,value:filters[key]==='__unspecified'?'Not specified':key==='course'?shortProgram(filters[key]):key==='year'?yearLabel(filters[key]):key==='rfid'?(filters[key]==='registered'?'Registered':'Not registered'):key==='status'?(filters[key]==='active'?'Enrolled':'Inactive'):filters[key]}))]} onRemove={key=>{if(key==='search'){setSearch('');setTerm('');setPage(1);}else set(key,'');}} onClear={reset}/></div>

    {editError&&<p className="notice notice-error" role="alert">Could not open the student editor: {editError}</p>}
    {catalog.error&&<p role="alert">Program options unavailable. <button className="button" onClick={catalog.refresh}>Retry</button></p>}
    {resource.loading?<TableSkeleton columns={admin?['Student ID','Student','Program · Year · Section','RFID','Status','Actions']:['Student ID','Student','Program','Year Level','Section','Classification',...(privateAccess?['Contact']:[]),'RFID','Status',...(admin?['Actions']:[])]} label="Retrieving students"/>:data&&<>
      <TablePager position="top" page={data.page} pages={data.pages} size={data.pageSize} total={data.total} busy={resource.refreshing} onPage={setPage}><label>Rows per page<select data-tutorial="student-page-size" aria-label="Rows per page" value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setPage(1);}}>{[10,20,50].map(n=><option key={n} value={n}>{n}</option>)}</select></label></TablePager>
      <div ref={resultRef} className="table-scroll records-scroll" role="region" aria-busy={resource.refreshing} aria-label="Students table" tabIndex={0}>{admin?<AdminStudentTable rowOffset={(data.page-1)*data.pageSize} items={data.items} sortBy={sortBy} sortDirection={sortDirection} onSort={(field,direction)=>{setSortBy(field);setSortDirection(direction);setPage(1);}} onSelect={onSelect} onEdit={onEdit?editStudent:undefined} editing={editing} archived={archiveView==='archived'} actionsDisabled={!!editing||resource.refreshing} onArchive={archiveReady?setArchiveStudent:undefined}/>:(<ResponsiveTable className={'student-records-table'+(privateAccess?' has-contact':'')}><colgroup><col className="student-col-id"/><col className="student-col-name"/><col/><col className="student-col-year"/><col className="student-col-section"/><col className="student-col-classification"/>{privateAccess&&<col className="student-col-contact"/>}<col className="student-col-rfid"/><col className="student-col-status"/></colgroup><thead><tr data-tutorial="student-sort"><SortHeading field="studentNumber" sortBy={sortBy} direction={sortDirection} onSort={(field,direction)=>{setSortBy(field);setSortDirection(direction);setPage(1);}}>Student ID</SortHeading><SortHeading field="name" sortBy={sortBy} direction={sortDirection} onSort={(field,direction)=>{setSortBy(field);setSortDirection(direction);setPage(1);}}>Student</SortHeading><SortHeading field="program" sortBy={sortBy} direction={sortDirection} onSort={(field,direction)=>{setSortBy(field);setSortDirection(direction);setPage(1);}}>Program / major</SortHeading><SortHeading field="yearLevel" sortBy={sortBy} direction={sortDirection} onSort={(field,direction)=>{setSortBy(field);setSortDirection(direction);setPage(1);}}>Year Level</SortHeading><SortHeading field="section" sortBy={sortBy} direction={sortDirection} onSort={(field,direction)=>{setSortBy(field);setSortDirection(direction);setPage(1);}}>Section</SortHeading><th>Classification</th>{privateAccess&&<th>Contact</th>}<th>RFID</th><th>Status</th>{admin&&<th>Actions</th>}</tr></thead><tbody>{data.items.map(student=><tr key={student.id}><td>{student.studentNo}</td><td><button className="person-button" aria-label={'View '+student.name} onClick={event=>onSelect(student,event.currentTarget.closest('tr')?.querySelector('.avatar'))}>{<Photo src={student.photo} className="avatar student-list-photo" fallback={student.name?.trim().charAt(0)||'?'} alt=""/>}<span><strong>{studentName(student)}</strong>{privateAccess&&<small>{student.email||'No email provided'}</small>}</span></button></td><td className="wrap-cell">{shortProgram(student.course)}{student.major&&<small className="cell-small">{student.major}</small>}</td><td>{yearLabel(student.year)}</td><td>{student.section||'Not specified'}</td><td>{student.classification||'Not specified'}</td>{privateAccess&&<td>{student.contactNumber||'Not provided'}</td>}<td>{student.uid?'Registered':'Not registered'}</td><td><span className="enrolled">{student.active?'Enrolled':'Inactive'}</span></td>{admin&&<td><div className="student-row-actions"><button type="button" className="icon-button" title="View student record" aria-label={'View record for '+student.name} onClick={()=>onSelect(student)}><Eye size={18} aria-hidden="true"/></button>{onEdit&&<button type="button" className="icon-button" title={editing===student.id?'Loading student record...':'Edit student'} aria-busy={editing===student.id||undefined} aria-label={'Edit '+student.name} disabled={!!editing} onClick={()=>editStudent(student)}><Pencil size={18} aria-hidden="true"/></button>}</div></td>}</tr>)}</tbody></ResponsiveTable>)}</div>
      {!data.items.length&&<div className="empty-state"><Users size={26}/><h3>{searching?'No matching students':archiveView==='archived'?'No archived students for this semester':'No students in this list'}</h3>{searching?<button className="button" onClick={reset}>Clear filters</button>:<p>{archiveView==='archived'?'Select another semester to view its archives.':semester?'Check Archived Students or select another semester.':'Add a student to begin.'}</p>}</div>}
      <TablePager page={data.page} pages={data.pages} size={data.pageSize} total={data.total} busy={resource.refreshing} onPage={setPage}/>
    </>}
    {archiveStudent&&semester&&<ArchiveDialog student={archiveStudent} semester={semester} onClose={()=>setArchiveStudent(null)} onSaved={message=>{setArchiveStudent(null);setArchiveMessage(message);resource.refresh();}}/>}
  </div>;
}
