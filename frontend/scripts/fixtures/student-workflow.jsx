import StudentsPage from '../../src/features/students/pages/StudentsPage';
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import ConfirmProvider from '../../src/shared/components/ConfirmProvider';
import SuccessNotice from '../../src/shared/components/SuccessNotice';
import StudentForm from '../../src/features/students/components/StudentForm';
import ActivityTable from '../../src/features/gate-activity/components/ActivityTable';
import ScanIdentity from '../../src/features/guard/ScanIdentity';
import CampusIdentity from '../../src/features/guard/CampusIdentity';
import {emptyProfile} from '../../src/features/students/profile';
import '../../src/app/styles.css';
import '../../src/app/loading.css';
import '../../src/features/guard/guard.css';
const person={id:'11111111-1111-4111-8111-111111111111',name:'Haein Arsula Cha',studentNo:'202735221',course:'BSIT',year:'2',section:'A',active:true,photo:'/test-photo.png',profile:{...emptyProfile(),givenName:'Haein',middleName:'Arsula',lastName:'Cha'}};
const scan={id:'scan',person,result:'ENTRY_RECORDED',status:'ok',direction:'IN',indicator:'green',receivedAt:new Date().toISOString(),notices:[]};
function Test(){const [show,setShow]=useState(true);const mode=new URLSearchParams(location.search).get('mode');return <ConfirmProvider><main style={{padding:24}}>{mode?.startsWith('list-')?<StudentsPage role={mode.slice(5)} students={[]} onSelect={()=>{}}/>:mode==='notice'?show&&<SuccessNotice message="Student information updated successfully." onDismiss={()=>setShow(false)}/>:mode==='logs'?<ActivityTable scans date="2026-11-19" onSelect={()=>{}}/>:mode==='photos'?<><div className="guard-workspace"><ScanIdentity scan={scan}/></div><CampusIdentity scan={{...scan,person:{name:'Haein',photo:person.photo,course:'BSIT',active:true}}} semester={{name:'First semester'}}/></>:<StudentForm student={mode==='edit'?person:undefined} currentUserId="workflow-test" onClose={()=>{}} onSaved={(record,message)=>{window.saved=record;window.saveMessage=message;}} onView={()=>{}}/>}</main></ConfirmProvider>;}
createRoot(document.getElementById('root')).render(<Test/>);
