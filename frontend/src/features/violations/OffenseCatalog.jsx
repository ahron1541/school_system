import {useState} from 'react';
import {createPortal} from 'react-dom';
import {Plus,Pencil} from 'lucide-react';
import {useRecords} from '../../shared/hooks/useRecords';
import {api} from '../../shared/lib/api';
import {useConfirm} from '../../shared/components/ConfirmProvider';
import Modal from '../../shared/components/Modal';
import ResponsiveTable from '../../shared/components/ResponsiveTable';
export default function OffenseCatalog({onChanged}){
 const resource=useRecords('/violations/catalog',true,0),confirm=useConfirm();
 const [draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[search,setSearch]=useState('');
 async function save(e){
  e.preventDefault();if(busy)return;
  setBusy(true);setError('');
  try{
   if(!await confirm('Save '+draft.name+' as '+draft.severity+'? '+(draft.active?'It will be available for new reports.':'It will be unavailable for new reports.')+' Existing reports and judgments remain unchanged.',{title:'Save violation catalog change?',confirmLabel:'Save change',cancelLabel:'Back to edit'}))return;
   await api('/violations/catalog'+(draft.code?'/'+draft.code:''),{method:draft.code?'PUT':'POST',body:draft});
   setDraft(null);setMessage('Violation catalog saved.');await resource.refresh();onChanged?.();
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 return <section className="offense-catalog"><div className="section-heading"><h2>Violation catalog</h2><button className="button" onClick={()=>{setError('');setDraft({name:'',severity:'',active:true});}}><Plus size={16}/>Add violation</button></div><p>Deactivated violations remain in historical reports. Other stays available for custom reports.</p>
  {resource.loading&&<p role="status">Loading violation catalog...</p>}
  {resource.error&&<p role="alert">{resource.error}<button className="button" onClick={resource.refresh}>Retry</button></p>}{message&&<p role="status">{message}</p>}
  <label>Search violations<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>
  <ResponsiveTable><thead><tr><th>Violation</th><th>Classification</th><th>Availability</th><th>Action</th></tr></thead><tbody>{resource.data?.filter(r=>r.name.toLowerCase().includes(search.toLowerCase())).map(r=><tr key={r.code}><td>{r.name}</td><td>{r.code==='OTHER'?'Set per report':r.severity||('Requires review'+(r.reference?' / reference: '+r.reference:''))}</td><td>{r.active?'Active':'Inactive'}</td><td>{r.code!=='OTHER'&&<button className="button" onClick={()=>{setError('');setDraft({...r,severity:r.severity||''});}}><Pencil size={16}/>Edit</button>}</td></tr>)}</tbody></ResponsiveTable>
  {draft&&createPortal(<Modal compact title={draft.code?'Edit violation':'Add violation'} busy={busy} onClose={()=>setDraft(null)}><form className="catalog-form" onSubmit={save}><label>Violation name<input required maxLength={120} value={draft.name} disabled={busy} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Classification<select required value={draft.severity} disabled={busy} onChange={e=>setDraft({...draft,severity:e.target.value})}><option value="">Select classification</option><option value="MINOR">Minor</option><option value="MAJOR">Major</option></select></label><label><input type="checkbox" checked={draft.active} disabled={busy} onChange={e=>setDraft({...draft,active:e.target.checked})}/>Available for new reports</label>{error&&<p role="alert">{error}</p>}<button className="button" type="button" disabled={busy} onClick={()=>setDraft(null)}>Cancel</button><button className="button primary" disabled={busy}>{busy?'Saving...':'Review change'}</button></form></Modal>,document.body)}
 </section>;
}
