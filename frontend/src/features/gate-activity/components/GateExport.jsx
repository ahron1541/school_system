import {useRef,useState,useEffect} from 'react';
import {Download} from 'lucide-react';
import Modal from '../../../shared/components/Modal';
import {BusyButton} from '../../../shared/components/Loading';
import {ExportFormat,exportReport,saveBlob} from '../../../shared/components/ReportExport';
import {displayClock} from '../../../shared/lib/displayTime';

export default function GateExport({date,studentId='',direction='',search='',scans=false,onClose}){
  const [day,setDay]=useState(date),[busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false);
  const [format,setFormat]=useState('pdf');
  const request=useRef(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  async function download(event){
    event.preventDefault();if(request.current)return;
    const controller=new AbortController();request.current=controller;
    const timeout=setTimeout(()=>controller.abort('timeout'),60000);
    setBusy(true);setError('');setDone(false);
    try{
      const params=new URLSearchParams({date:day,studentId,direction,search});
      const response=await fetch('/api/entry-logs/'+(scans?'scan-export':'export')+'?'+params,{credentials:'same-origin',signal:controller.signal});
      if(response.status===429)throw new Error('Report limit reached. Wait '+(response.headers.get('retry-after')||'60')+' seconds before trying again.');
      if(!response.ok)throw new Error(response.status===403||response.status===401?'You do not have access to this export. Sign in again or contact the administrator.':'The export could not be generated. Please try again.');
      if(!response.headers.get('content-type')?.includes('text/csv'))throw new Error('The server did not return a CSV file. Please try again.');
      let blob;
      if(format==='pdf'){
        const reader=response.body.getReader(),chunks=[];let size=0;
        for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>10*1024*1024){await reader.cancel();throw new Error('This report is too large for PDF. Choose CSV or narrow the student/activity filters.');}chunks.push(value);}
        blob=new Blob(chunks,{type:'text/csv'});
      }else blob=await response.blob();
      if(controller.signal.aborted)return;
      if(format==='csv')saveBlob(blob,'gate-activity-'+day+'.csv');
      else{
        const {default:Papa}=await import('papaparse');
        const parsed=Papa.parse(await blob.text(),{skipEmptyLines:true});
        if(parsed.errors.length)throw new Error('The server returned an invalid report. Please try again.');
        if(parsed.data.length>10001)throw new Error('PDF is limited to 10,000 rows. Choose CSV or narrow the filters; no partial PDF was created.');
        await exportReport({filename:'gate-activity-'+day,title:'Gate Activity Report',office:'SCHOOL ENTRY AND RECORDS',landscape:true,scope:'Complete matching records for '+day+' / Asia/Manila',metadata:[['Student scope',studentId?'Selected student':'All authorized students'],['Activity',direction==='IN'?'Entries':scans?(direction==='NONE'?'No entry recorded':'All scan attempts'):direction==='OUT'?'Historical exits':'Entries and historical exits'],['Search',search||'None'],['Records',parsed.data.length-1]],csvRows:parsed.data,sections:[{title:'Gate records',head:parsed.data[0],body:parsed.data.slice(1).map(row=>row.map((cell,index)=>index===0&&!/[ap]\.?m\.?/i.test(cell)?cell.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/,displayClock):cell))}],notes:scans?'Scan attempts are not attendance totals. No entry recorded means this attempt did not record movement.':'These are recorded gate events, not a statement of current campus occupancy. Demo-device events are simulations.'},'pdf');
      }
      setDone(true);
    }catch(failure){if(controller.signal.reason==='timeout')setError('The export timed out. Please try again.');else if(!controller.signal.aborted)setError(failure instanceof TypeError?'Cannot reach the local server. Check the connection and retry.':failure.message);}
    finally{clearTimeout(timeout);if(!controller.signal.aborted||controller.signal.reason==='timeout')setBusy(false);request.current=null;}
  }
  return <Modal compact className="gate-export-modal" title="Export gate activity" busy={busy} onClose={onClose} onSubmit={download} footer={({close})=><><button type="button" className="button" disabled={busy} onClick={close}>Close</button><BusyButton type="submit" className="button primary" busy={busy} busyLabel="Preparing report..." icon={Download}>Download {format.toUpperCase()}</BusyButton></>}>
    <ExportFormat value={format} onChange={value=>{setFormat(value);setDone(false);}} disabled={busy}/>
    <div className="modal-grid"><label className="full-row">Report date (Manila)<input type="date" required value={day} disabled={busy} onChange={e=>{setDay(e.target.value);setDone(false);}}/></label></div>
    <dl className="export-summary"><div><dt>Period</dt><dd>{day} to {day} (inclusive)</dd></div><div><dt>Activity</dt><dd>{direction==='IN'?'Entries':scans?(direction==='NONE'?'No entry recorded':'All scan attempts'):direction==='OUT'?'Historical exits':'Entries and historical exits'}</dd></div><div><dt>Records</dt><dd>{studentId?'Selected student':'All authorized students'} / all matching pages{search?' / current search':''}</dd></div></dl>
    <p className="muted">Weekly, monthly, and yearly exports are not yet supported by the server. This exports one complete day.</p>
    {error&&<p className="notice notice-error" role="alert">{error}</p>}
    {done&&<p role="status">{format.toUpperCase()} prepared. The download was handed to your browser.</p>}
  </Modal>;
}
