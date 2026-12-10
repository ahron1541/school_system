import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import GuardPage from '../../src/features/guard/GuardPage';
import ScanDisplay from '../../src/features/guard/ScanDisplay';
import StudentDialog from '../../src/features/students/components/StudentDialog';
import Modal from '../../src/shared/components/Modal';
import DisciplinaryWorkflow from '../../src/features/violations/DisciplinaryWorkflow';
import '../../src/features/violations/violations.css';
import ActivityTable from '../../src/features/gate-activity/components/ActivityTable';
import '../../src/app/styles.css';
import '../../src/app/access.css';
import '../../src/app/loading.css';
import '../../src/app/modals.css';
import '../../src/features/guard/guard.css';
const sample={id:'student-A',name:'Sample Andrea Dela Cruz',studentNo:'202600003',course:'Bachelor of Science in Business Management',major:'Human Resource and Development Management',year:'4',section:'A',active:true};
const workflow={version:1,status:'ACTIVE',contactState:'REQUIRED',effectiveDeadline:'2026-11-12T09:00:00Z',originalDeadline:'2026-11-12T09:00:00Z',reportedOffenseCode:'UNIFORM',reportedDescription:'Uniform',enforcementEnabled:true,restrictions:[],events:[],extensionsEnabled:true};
const noop=()=>{};
function Harness(){
 const [view,setView]=useState('guard'),[target,setTarget]=useState('');
 return <main style={{padding:24}}><nav aria-label="Test views"><button onClick={()=>setView('guard')}>Guard fixture</button><button onClick={()=>setView('public')}>Monitor fixture</button><button onClick={()=>setView('logs')}>Logs fixture</button><button onClick={()=>setView('profile')}>Profile fixture</button><button onClick={()=>setView('case')}>Case fixture</button></nav><output aria-label="Report target">{target}</output>{view==='guard'?<GuardPage onReport={setTarget} onOpenCase={setTarget}/>:view==='public'?<ScanDisplay theme="light" toggleTheme={()=>{}}/>:view==='profile'?<StudentDialog person={sample} showActivity={false} onClose={()=>setView('guard')}/>:view==='case'?<Modal className="record-modal" title="Incident record" onClose={()=>setView('guard')} footer={({close})=><button className="button" onClick={close}>Close</button>}><section className="case-identity"><div className="offense-student"><div><strong>{sample.name}</strong><p>{sample.studentNo} / {sample.course}</p></div></div></section><DisciplinaryWorkflow id="test-case" role="DISCIPLINE" data={workflow} onChanged={noop} onDirty={noop} onBusy={noop}/></Modal>:<ActivityTable date="2026-11-10" onSelect={()=>{}} hideSearch/>}</main>;
}
createRoot(document.getElementById('root')).render(<Harness/>);
