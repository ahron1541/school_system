import {useRef,useState} from 'react';
import {FileText,Table2,Download} from 'lucide-react';
import Modal from './Modal';
import {BusyButton} from './Loading';
import {downloadCsv} from '../lib/csv';
import './report-export.css';

export function saveBlob(blob,filename){
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export async function exportReport(report,format){
  if(format==='csv'){downloadCsv(report.filename+'.csv',report.csvRows);return;}
  const {buildReportPdf}=await import('../lib/reportPdf');
  saveBlob(await buildReportPdf(report),report.filename+'.pdf');
}
export function ExportFormat({value,onChange,disabled=false}){
  return <fieldset className="report-format"><legend>File format</legend>{[['pdf','PDF report','Formatted A4 document',FileText],['csv','CSV data','Rows for spreadsheets and analysis',Table2]].map(([key,title,note,Icon])=><label key={key} className={value===key?'selected':''}><input type="radio" name="export-format" value={key} checked={value===key} disabled={disabled} onChange={()=>onChange(key)}/><Icon size={20} aria-hidden="true"/><span><strong>{title}</strong><small>{note}</small></span></label>)}</fieldset>;
}
export default function ReportExport({report,onClose}){
  const [format,setFormat]=useState('pdf'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false),lock=useRef(false);
  async function download(event){event.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError('');setDone(false);
    try{await exportReport(report,format);setDone(true);}catch{setError('The report could not be generated. Please try again.');}
    finally{lock.current=false;setBusy(false);}
  }
  return <Modal compact title="Export report" onClose={onClose} busy={busy} onSubmit={download} footer={({close})=><><button className="button" type="button" disabled={busy} onClick={close}>Close</button><BusyButton type="submit" className="button primary" icon={Download} busy={busy} busyLabel="Preparing report...">Download {format.toUpperCase()}</BusyButton></>}>
    <h3>{report.title}</h3><p className="export-scope">{report.scope}</p>
    <ExportFormat value={format} onChange={value=>{setFormat(value);setDone(false);}} disabled={busy}/>
    {error&&<p role="alert" className="notice notice-error">{error}</p>}
    {done&&<p role="status">Your {format.toUpperCase()} file was handed to the browser for download.</p>}
  </Modal>;
}
