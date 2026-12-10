import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import ConfirmProvider from '../../src/shared/components/ConfirmProvider';
import AccountsPage from '../../src/features/users/AccountsPage';
import OffenseForm from '../../src/features/violations/OffenseForm';
import DisciplinaryWorkflow from '../../src/features/violations/DisciplinaryWorkflow';
import GuardOfficeReview from '../../src/features/violations/GuardOfficeReview';
import Modal from '../../src/shared/components/Modal';
import {manilaDate} from '../../src/features/violations/reportDates';
import '../../src/app/styles.css';
import '../../src/app/loading.css';
import '../../src/app/access.css';
import '../../src/app/modals.css';
import '../../src/features/violations/violations.css';
const student = { id: '11111111-1111-4111-8111-111111111111', name: 'Demo Student', studentNo: '209900001', course: 'BS IT', year: '2' };
const noop = () => {};
const nextOfficeDate=after=>{const date=new Date(manilaDate(after)+'T00:00:00Z');do{date.setUTCDate(date.getUTCDate()+1);}while(date.getUTCDay()<1||date.getUTCDay()>4);return date.toISOString().slice(0,10);};
const officeTimestamp=value=>value+'T09:00:00Z';
function Fixture() {
  const [open, setOpen] = useState(true);
  const [office,setOffice]=useState(()=>({enabled:true,version:0,contactState:'REQUIRED',originalDeadline:officeTimestamp(nextOfficeDate(new Date())),effectiveDeadline:officeTimestamp(nextOfficeDate(new Date())),visitedAt:null,extensionsEnabled:true,extensionLimit:1,extensionCount:0,canExtend:true,events:[]}));
  const mode = new URLSearchParams(location.search).get('mode');
  return <ConfirmProvider><main style={{padding:24,maxWidth:1100,margin:'auto'}}><h1>Fictional test data</h1>{mode === 'directory' ? <AccountsPage auth={{user:{id:'demo-admin'},signedOut:noop}} /> : mode === 'office-review' ? <Modal title="Violation record" onClose={noop}><GuardOfficeReview id="demo-case" data={office} studentLabel="Demo Student (209900001)" onChanged={()=>setOffice(old=>({...old,version:old.version+1,effectiveDeadline:officeTimestamp(nextOfficeDate(new Date(old.effectiveDeadline))),extensionCount:1,canExtend:false}))}/></Modal> : mode === 'decision' ? <DisciplinaryWorkflow id="demo-case" role="DISCIPLINE" studentLabel="Demo Student (209900001)" data={{status:'ACTIVE',version:1,reportedOffenseCode:'NO_ID',reportedDescription:'No ID Card',restrictions:[],events:[],contactState:'NONE',visitedAt:'2026-11-19T01:00:00Z'}} onChanged={noop} onDirty={noop} onBusy={noop} /> : open ? <OffenseForm user={{role:mode==='officer-report'?'DISCIPLINE':'GUARD',fullName:'Shared Gate Guard'}} initialStudent={student} types={[{code:'NO_ID',name:'No ID Card',referenceSeverity:'MINOR'},{code:'OTHER',name:'Other'}]} today="2026-11-19" onClose={()=>setOpen(false)} onSaved={()=>setOpen(false)} /> : <button onClick={()=>setOpen(true)}>New report</button>}</main></ConfirmProvider>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
