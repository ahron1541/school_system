import {useEffect,useRef,useState} from 'react';
import {api} from '../../../shared/lib/api';
import {saveBlob} from '../../../shared/components/ReportExport';
import {useRecords} from '../../../shared/hooks/useRecords';

const stages={checking:'Checking backup storage',dumping:'Copying database records and photos',verifying:'Verifying the database archive',sql:'Preparing SQL and checksum metadata',packaging:'Packaging the download'};
const size=n=>(n/1024/1024).toFixed(1)+' MB';
export default function ManualBackup(){
 const [password,setPassword]=useState(''),[job,setJob]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[transfer,setTransfer]=useState(null),[sent,setSent]=useState(false),[now,setNow]=useState(Date.now());
 const pending=useRef(false),downloading=useRef(null);
 const status=useRecords('/system/backups/download/'+job,!!job,2000);
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>{clearInterval(timer);downloading.current?.abort();};},[]);
 async function request(e){e.preventDefault();if(pending.current)return;pending.current=true;setBusy(true);setError('');setSent(false);setTransfer(null);try{const result=await api('/system/backups/download',{method:'POST',body:{password}});setPassword('');setJob(result.id);}catch(e){setError(e.message);}finally{pending.current=false;setBusy(false);}}
 async function download(){
  if(downloading.current)return;
  const controller=new AbortController();downloading.current=controller;setError('');setSent(false);setTransfer({bytes:0,total:0});
  try{
   const response=await fetch('/api/system/backups/download/'+job+'/file',{credentials:'same-origin',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10*60*1000)])});
   if(!response.ok){const result=await response.json().catch(()=>({}));throw Error(result.message||'Download failed. Please try again.');}
   const total=Number(response.headers.get('Content-Length'))||0,reader=response.body.getReader(),chunks=[];let bytes=0;
   for(;;){const {done,value}=await reader.read();if(done)break;chunks.push(value);bytes+=value.byteLength;setTransfer({bytes,total});}
   if(!bytes||(total&&bytes!==total))throw Error('Download was incomplete. Please retry.');
   const blob=new Blob(chunks,{type:'application/gzip'});
   const magic=new Uint8Array(await blob.slice(0,2).arrayBuffer());
   if(magic[0]!==31||magic[1]!==139)throw Error('The server did not return a valid backup archive. Please prepare a new backup.');
   const filename=response.headers.get('Content-Disposition')?.match(/filename="?([^";]+)/i)?.[1]||'cvsu-backup.tar.gz';
   saveBlob(blob,filename);setSent(true);
  }catch(e){if(!controller.signal.aborted)setError(e.message||'Download interrupted. Check your connection and retry.');}
  finally{downloading.current=null;setTransfer(null);status.refresh();}
 }
 const running=!!job&&!status.error&&(!status.data||status.data.state==='running');
 const locked=busy||running||!!transfer||status.data?.state==='downloading';
 const elapsed=status.data?.createdAt?Math.max(0,Math.floor((now-status.data.createdAt)/1000)):0;
 return <section className="manual-backup"><h2>Download backup</h2><p>Confidential: contains student records, photos and account password hashes. Automatic backups remain disabled.</p><p>The archive saves on this device. Your browser controls the download folder. Keep it in secure storage.</p>
  <form onSubmit={request}><label>Confirm your password<input type="password" autoComplete="current-password" required value={password} disabled={locked} onChange={e=>setPassword(e.target.value)}/></label><button className="button primary" disabled={locked}>{busy?'Requesting...':running?'Preparing backup...':transfer?'Downloading...':'Prepare download'}</button></form>
  {(busy||running||transfer)&&<div className="backup-progress" aria-busy="true">
   <p role="status">{transfer?'Downloading backup archive':busy?'Confirming access':stages[status.data?.stage]||'Preparing backup'}</p>
   <progress aria-label={transfer?'Backup download progress':'Backup preparation in progress'} max={transfer?.total||100} value={transfer?.total?transfer.bytes:undefined}/>
   <p className="muted">{transfer?size(transfer.bytes)+(transfer.total?' of '+size(transfer.total)+' ('+Math.floor(transfer.bytes/transfer.total*100)+'%)':' received'):elapsed+' seconds elapsed.'}</p>
  </div>}
  {error&&<p role="alert">{error}</p>}{status.error&&job&&<p role="alert">{status.error}<button className="button" onClick={status.refresh}>Check status</button></p>}
  {job&&status.data?.state==='failed'&&<p role="alert">{status.data.message}</p>}
  {job&&status.data?.state==='ready'&&!transfer&&!sent&&<div><p role="status">Backup ready. Available for 15 minutes.</p><button type="button" className="button primary" onClick={download}>Download backup archive</button></div>}
  {sent&&<p role="status">Backup received and handed to your browser. Choose Save if prompted, then check your downloads. The file ends in .tar.gz.</p>}
  {!sent&&!transfer&&status.data?.state==='downloaded'&&<p role="status">The server sent this archive. Check your browser downloads; prepare another backup if you did not receive it.</p>}
 </section>;
}
