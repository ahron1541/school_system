import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import StudentsPage from '../../src/features/students/pages/StudentsPage';
import ViolationsPage from '../../src/features/violations/ViolationsPage';
import ActivityLogPage from '../../src/features/admin/pages/ActivityLogPage';
import ActivityTable from '../../src/features/gate-activity/components/ActivityTable';
import AccountsPage from '../../src/features/users/AccountsPage';
import '../../src/app/styles.css';
import '../../src/app/access.css';
import '../../src/app/loading.css';
import '../../src/app/modals.css';
import '../../src/app/polish.css';
import '../../src/features/violations/case-workspace.css';
const students=[];
function Harness(){const [view,setView]=useState('students');return <main style={{padding:24}}><nav aria-label="Fixture"><button onClick={()=>setView('students')}>Students fixture</button><button onClick={()=>setView('violations')}>Cases fixture</button><button onClick={()=>setView('logs')}>Logs fixture</button><button onClick={()=>setView('gate')}>Gate fixture</button><button onClick={()=>setView('accounts')}>Accounts fixture</button></nav>{view==='students'?<StudentsPage students={students} role="GUARD" onSelect={()=>{}}/>:view==='violations'?<ViolationsPage user={{role:'DISCIPLINE',fullName:'Test Officer'}}/>:view==='logs'?<ActivityLogPage/>:view==='gate'?<ActivityTable date="2026-11-09" onSelect={()=>{}}/>:<AccountsPage auth={{user:{id:'self'},signedOut:()=>{}}}/>}</main>;}
createRoot(document.getElementById('root')).render(<Harness/>);
