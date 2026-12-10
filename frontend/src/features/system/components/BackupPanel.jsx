import ResponsiveTable from '../../../shared/components/ResponsiveTable';
import AnimatedDetails from '../../../shared/components/AnimatedDetails';
import {useState} from 'react';
import {Archive,RefreshCw,ShieldAlert} from 'lucide-react';
import {useRecords} from '../../../shared/hooks/useRecords';
import {api} from '../../../shared/lib/api';
import './backup-panel.css';

const when=value=>value?new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short',hour12:true}).format(new Date(value)):'No successful backup recorded';
export default function BackupPanel(){
  const resource=useRecords('/system/backups',true,5000),data=resource.data;
  const [requesting,setRequesting]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  async function backup(){
    if(requesting||data?.running||data?.lockNeedsReview)return;setRequesting(true);setError('');setMessage('');
    try{await api('/system/backups',{method:'POST',body:{}});setMessage('Backup requested. The status below will update when it finishes.');await resource.refresh();}
    catch(failure){setError(failure.message);}finally{setRequesting(false);}
  }
  return <section className="section-block backup-panel" aria-label="Local database backups">
    <div className="section-heading"><div><h2><Archive size={20}/>Local database backups</h2><p>Asia/Manila</p></div><div className="heading-actions"><button className="icon-button" aria-label="Refresh backup status" title="Refresh backup status" disabled={resource.refreshing} onClick={resource.refresh}><RefreshCw size={18}/></button><button className="button primary" disabled={requesting||resource.loading||!!resource.error||data?.running||data?.lockNeedsReview} onClick={backup}>{requesting||data?.running?'Backup in progress...':'Back up now'}</button></div></div>
    {(error||resource.error)&&<p className="notice notice-error" role="alert">{error||resource.error}</p>}
    {data?.lockNeedsReview&&<p className="notice notice-error" role="alert">An interrupted backup lock needs administrator review. No new backup will start until it is checked.</p>}
    {message&&<p role="status">{message}</p>}
    {resource.loading?<p role="status">Checking backups...</p>:data&&<>
      <dl className="settings-list"><div><dt>Last successful backup</dt><dd><strong>{when(data.lastSuccessful?.completedAt)}</strong>{data.stale&&<span className="backup-warning">Backup overdue or missing</span>}</dd></div><div><dt>Last attempt</dt><dd>{data.lockNeedsReview?'Administrator review required':data.running?'Running':data.lastAttempt?.state||'Not started'}{data.lastAttempt?.state==='failed'&&<p role="alert">{data.lastAttempt.message}</p>}</dd></div><div><dt>Configured schedule</dt><dd>{data.schedule?data.schedule.description:'Not configured'}</dd></div><div><dt>Retention</dt><dd>Latest {data.retention} successful archives</dd></div><div><dt>Location</dt><dd>{data.location}</dd></div><div><dt>Verification</dt><dd>{data.recoveryTest}</dd></div></dl>
      <div className="backup-local-notice"><ShieldAlert size={20}/><p><strong>Local-only protection. 3-2-1 is not complete.</strong> External storage and an off-site copy are not configured. A backup on this computer does not protect against loss of this computer or disk.</p></div>
      {data.history?.length>0&&<AnimatedDetails><summary>Recent successful backups ({data.history.length})</summary><div className="table-scroll"><ResponsiveTable><thead><tr><th>Completed (Manila)</th><th>Size</th><th>Verification</th></tr></thead><tbody>{data.history.slice(0,5).map(item=><tr key={item.filename}><td>{when(item.completedAt)}</td><td>{(item.bytes/1024/1024).toFixed(1)} MB</td><td>{item.verification}</td></tr>)}</tbody></ResponsiveTable></div></AnimatedDetails>}
    </>}
  </section>;
}
