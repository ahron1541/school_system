import {useLayoutEffect,useRef,useState} from 'react';
import {Download} from 'lucide-react';
import {exportReport} from './ReportExport';
import {tableReport} from '../lib/tableReport';
import './responsive-table.css';

// Read rendered headings so custom sort headings and conditional columns share
// the same labels on mobile, without duplicating records or their controls.
export default function ResponsiveTable({children,className='',exportDisabled=false,...props}) {
  const ref=useRef(null);
  const lock=useRef(false);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  async function download(){
    if(lock.current||exportDisabled)return;
    if(ref.current.closest('[aria-busy="true"]')){setMessage('Wait for the table to finish updating, then try again.');return;}
    lock.current=true;setBusy(true);setMessage('');
    try{await exportReport(tableReport(ref.current),'pdf');setMessage('PDF sent to your browser for download.');}
    catch(error){setMessage(error.message||'PDF could not be prepared. Try again.');}
    finally{lock.current=false;setBusy(false);}
  }
  useLayoutEffect(()=>{
    const table=ref.current;
    const labelCells=()=>{
      const headings=Array.from(table.tHead?.rows[0]?.cells||[]);
      for(const heading of headings){
        heading.setAttribute('role','columnheader');
        heading.dataset.mobileControl=String(!!heading.querySelector('button,input,select'));
      }
      for(const section of [table.tHead,...table.tBodies].filter(Boolean)){
        section.setAttribute('role','rowgroup');
        for(const row of section.rows){
          row.setAttribute('role','row');
          let column=0;
          for(const cell of row.cells){
            cell.setAttribute('role',cell.tagName==='TH'?(section===table.tHead?'columnheader':'rowheader'):'cell');
            if(section!==table.tHead&&cell.tagName==='TD'){
              const label=headings[column]?.textContent.trim()||'';
              cell.dataset.mobileLabel=cell.colSpan===1?label:'';
              cell.dataset.mobileIdentity=String(cell.colSpan===1&&/^(student|reference \/ student)$/i.test(label));
            }
            column+=cell.colSpan;
          }
        }
      }
    };
    labelCells();
    const observer=new MutationObserver(labelCells);
    observer.observe(table,{subtree:true,childList:true,characterData:true});
    return()=>observer.disconnect();
  },[]);
  return <><div className="table-export-toolbar"><button type="button" className="button" disabled={busy||exportDisabled} onClick={download}><Download size={16} aria-hidden="true"/>{busy?'Preparing PDF...':'Export displayed rows (PDF)'}</button>{message&&<span role="status">{message}</span>}</div><table {...props} ref={ref} role="table" className={`responsive-record-table ${className}`}>{children}</table></>;
}
