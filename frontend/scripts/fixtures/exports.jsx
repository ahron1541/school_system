import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import GateExport from '../../src/features/gate-activity/components/GateExport';
import BackupPanel from '../../src/features/system/components/BackupPanel';
import '../../src/app/styles.css';
import '../../src/app/modals.css';
function Harness(){
  const [open,setOpen]=useState(false);
  return <main><button className="button" onClick={()=>setOpen(true)}>Export gate records</button><BackupPanel/>{open&&<GateExport date="2026-11-10" onClose={()=>setOpen(false)}/>}</main>;
}
createRoot(document.getElementById('root')).render(<Harness/>);
