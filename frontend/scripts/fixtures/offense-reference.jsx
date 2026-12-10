import React from 'react';
import {createRoot} from 'react-dom/client';
import OffenseForm from '../../src/features/violations/OffenseForm';
import DisciplinaryWorkflow from '../../src/features/violations/DisciplinaryWorkflow';
import ConfirmProvider from '../../src/shared/components/ConfirmProvider';
import {useRecords} from '../../src/shared/hooks/useRecords';
import '../../src/app/styles.css';
import '../../src/app/access.css';
import '../../src/app/loading.css';
import '../../src/app/polish.css';
import '../../src/app/modals.css';
import '../../src/features/violations/violations.css';
import '../../src/features/violations/case-workspace.css';
import '../../src/features/violations/incident-workspace.css';
function Harness(){
 const catalog=useRecords('/violations/types',true,0),mode=new URLSearchParams(location.search).get('mode');
 if(!catalog.data)return null;
 const data={version:0,status:'ACTIVE',reportedOffenseCode:'NO_ID',reportedDescription:'No ID Card',contactState:'REQUIRED',enforcementEnabled:true,restrictions:[],events:[],severity:mode==='saved'?'MAJOR':null};
 return <ConfirmProvider>{mode==='guard'?<OffenseForm user={{role:'GUARD',fullName:'Guard'}} types={catalog.data.types} today="2026-11-15" initialStudentId="student" onClose={()=>{}} onSaved={()=>{}}/>:<main style={{maxWidth:700,padding:20}}><DisciplinaryWorkflow id="case" role="DISCIPLINE" data={data} onChanged={()=>{}} onDirty={()=>{}} onBusy={()=>{}}/></main>}</ConfirmProvider>;
}
createRoot(document.getElementById('root')).render(<Harness/>);
