import {useEffect,useRef,useState} from 'react';
import {Bell,ArrowRight} from 'lucide-react';
import Modal from '../../shared/components/Modal';
import {notify} from '../../shared/components/Toast';
import {useRecords} from '../../shared/hooks/useRecords';
import {api} from '../../shared/lib/api';
import './case-workspace.css';
export default function CaseNotifications({resource,onOpen,onPending,currentUserId}){
  const extensions=useRecords('/violations/action-notifications',true,15000);
  const [extensionError,setExtensionError]=useState('');
  async function openExtension(item){try{await api('/violations/action-notifications/'+item.id+'/read',{method:'POST',body:{}});extensions.refresh();setOpen(false);onOpen(item.caseId);}catch{setExtensionError('Could not mark the extension as read. Please try again.');}}
  const [open,setOpen]=useState(false),latest=useRef(undefined);
  useEffect(()=>{
    if(!resource.data||resource.error)return;
    const next=resource.data.latest?.id||null;
    if(latest.current!==undefined&&next&&next!==latest.current&&resource.data.latest.reportedBy!==currentUserId)notify('New student violation reported.','info');
    latest.current=next;
  },[resource.data,resource.error]);
  const count=resource.error||extensions.error?'!':(resource.data?.unread||0)+(extensions.data?.total||0);
  return <><button className="icon-button case-bell" title="Case notifications" aria-label="Case notifications" onClick={()=>setOpen(true)}><Bell size={19}/>{!!count&&<span className="case-bell-count">{typeof count==='number'&&count>99?'99+':count}</span>}</button>
    {open&&<Modal title="New reports" compact onClose={()=>setOpen(false)} footer={<><button className="button" onClick={()=>setOpen(false)}>Close</button><button className="button primary" onClick={()=>{setOpen(false);onPending();}}>Pending cases<ArrowRight size={16}/></button></>}>
      {extensionError&&<p role="alert">{extensionError}</p>}
      {extensions.error&&<p role="alert">Extension notifications unavailable. <button className="button" onClick={extensions.refresh}>Retry</button></p>}
      {!!extensions.data?.total&&<section><h3>Office deadline extensions ({extensions.data.total})</h3><div className="case-inbox">{extensions.data.records.map(item=><button key={item.id} onClick={()=>openExtension(item)}><strong>{item.name}</strong><span>{item.reason}</span><span>Guard: {item.author}</span><time>{new Date(item.deadline).toLocaleString('en-PH',{timeZone:'Asia/Manila',hour12:true})}</time><ArrowRight size={16}/></button>)}</div></section>}
      {resource.error?<p role="alert">{resource.error}<button className="button" onClick={resource.refresh}>Retry</button></p>:!resource.data?<p role="status">Loading reports...</p>:<><p className="case-inbox-count">{resource.data.unread} unread pending {resource.data.unread===1?'report':'reports'}</p><div className="case-inbox">{resource.data.reports.map(item=><button key={item.id} onClick={()=>{setOpen(false);onOpen(item.id);}}><strong>{item.name}</strong><span>{item.studentNo}</span><span>{item.description}</span><time>{new Date(item.createdAt).toLocaleString('en-PH',{timeZone:'Asia/Manila',hour12:true})}</time><ArrowRight size={16}/></button>)}</div>{resource.data.unread===0&&<p>No unread pending reports.</p>}{resource.data.unread>20&&<p>Showing the 20 newest unread reports.</p>}</>}
    </Modal>}
  </>;
}
