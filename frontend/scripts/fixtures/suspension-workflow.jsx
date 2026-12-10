import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import ConfirmProvider from '../../src/shared/components/ConfirmProvider';
import ToastHost from '../../src/shared/components/Toast';
import Modal from '../../src/shared/components/Modal';
import {useRecords} from '../../src/shared/hooks/useRecords';
import DisciplinaryWorkflow from '../../src/features/violations/DisciplinaryWorkflow';
import '../../src/app/styles.css';
import '../../src/app/access.css';
import '../../src/app/modals.css';
import '../../src/features/violations/violations.css';
import '../../src/features/violations/case-review.css';
const noop=()=>{};
function Fixture(){
  const resource=useRecords('/violations/demo-case/workflow',true,0);
  const [decision,setDecision]=useState(null),[footer,setFooter]=useState(null),[busy,setBusy]=useState(false);
  return <ConfirmProvider><h1>Fictional test case</h1><Modal title="Violation record" busy={busy} className="case-review-modal case-review-split" onClose={noop} footer={<div ref={setFooter} className="case-footer-actions"/>}>
    <div className="case-review-layout"><div className="case-review-main"><h3>Demo Student / 209900001</h3>{resource.data&&<DisciplinaryWorkflow key={resource.data.version} id="demo-case" role="DISCIPLINE" studentLabel="Demo Student (209900001)" data={resource.data} onChanged={resource.refresh} onDirty={noop} onBusy={setBusy} decisionTarget={decision} footerTarget={footer}/>}</div><aside className="case-decision-panel" ref={setDecision}/></div>
  </Modal><ToastHost/></ConfirmProvider>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
