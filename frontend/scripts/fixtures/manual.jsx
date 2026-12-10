import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import WorkspaceHelp from '../../src/shared/components/WorkspaceHelp';
import ConfirmProvider from '../../src/shared/components/ConfirmProvider';
import StudentsPage from '../../src/features/students/pages/StudentsPage';
import StudentForm from '../../src/features/students/components/StudentForm';
import ScanIdentity from '../../src/features/guard/ScanIdentity';
import CampusIdentity from '../../src/features/guard/CampusIdentity';
import ActivityTable from '../../src/features/gate-activity/components/ActivityTable';
import OffenseForm from '../../src/features/violations/OffenseForm';
import {emptyProfile} from '../../src/features/students/profile';
import '../../src/app/styles.css';
import '../../src/app/loading.css';
import '../../src/app/access.css';
import '../../src/app/modals.css';
import '../../src/app/polish.css';
import '../../src/app/motion.css';
import '../../src/features/guard/guard.css';
const query=new URLSearchParams(location.search),role=query.get('role')||'ADMIN',mode=query.get('mode')||'help',module=query.get('page')||'students';
export const student={id:'11111111-1111-4111-8111-111111111111',name:'Alex Demo Santos',nameParts:{lastName:'Santos',givenName:'Alex',middleName:'Demo'},studentNo:'209900001',course:'BS Information Technology',year:'2',section:'A',active:true,photo:'/manual-demo-photo.png',profile:{...emptyProfile(),givenName:'Alex',middleName:'Demo',lastName:'Santos'}};
const scan={id:'manual-scan',person:student,result:'ENTRY_RECORDED',status:'ok',direction:'IN',indicator:'green',receivedAt:'2026-11-19T00:30:00Z',notices:[]};
function Fixture(){const [draft,setDraft]=useState('');return <ConfirmProvider><div className="app-shell" style={{display:'block'}}><header style={{display:'flex',justifyContent:'space-between',padding:16,borderBottom:'1px solid #d8e2dd'}}><strong>Fictional example / not a live record</strong><WorkspaceHelp role={role} page={module}/></header><main style={{padding:24}}>
 {mode==='help'?<><h1>Student records</h1><label>Unfinished note<input value={draft} onChange={e=>setDraft(e.target.value)}/></label></>:mode==='students'?<StudentsPage role="ADMIN" onAdd={()=>{}} onEdit={()=>{}} onSelect={()=>{}}/>:mode==='add'||mode==='edit'||mode==='rfid'?<StudentForm student={mode==='add'?undefined:student} initialSection={mode==='rfid'?'RFID':undefined} currentUserId="manual-example" onClose={()=>{}} onSaved={()=>{}} onView={()=>{}}/>:mode==='scan'?<div className="guard-workspace"><ScanIdentity scan={scan}/></div>:mode==='display'?<CampusIdentity scan={{...scan,person:{name:'Alex',photo:student.photo,course:student.course,active:true}}} semester={{name:'First Semester'}}/>:mode==='logs'?<ActivityTable scans date="2026-11-19" onSelect={()=>{}}/>:mode==='report'?<OffenseForm initialStudentId={student.id} user={{role:'GUARD',fullName:'Demo Guard'}} types={[{code:'NO_ID',name:'No ID Card',referenceSeverity:'MINOR'}]} today="2026-11-19" onClose={()=>{}} onSaved={()=>{}}/>:null}
 </main></div></ConfirmProvider>}
createRoot(document.getElementById('root')).render(<Fixture/>);
