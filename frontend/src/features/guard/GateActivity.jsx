import ResponsiveTable from '../../shared/components/ResponsiveTable.jsx';
import {studentName} from '../../shared/lib/studentName';
import {Fragment,useEffect,useState,useRef} from 'react';
import {createPortal} from 'react-dom';
import {ChevronLeft,ChevronRight,RefreshCw,MoreHorizontal,ShieldAlert,UserRound,Activity,Plus,Info} from 'lucide-react';
import {api} from '../../shared/lib/api';
import Photo from '../../shared/components/Photo';
import ScanResultBadge from './ScanResultBadge';
import {scanBadge} from './scanBadge';
import '../../shared/components/table-controls.css';

const day=value=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
const dateLabel=value=>day(value)===day(Date.now())?'Today':new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric'}).format(new Date(value));
function RowActions({item,onReport,onViewStudent}){
  const [position,setPosition]=useState(null),trigger=useRef(null),menu=useRef(null);
  useEffect(()=>{
    if(!position)return;
    menu.current?.querySelector('button')?.focus({preventScroll:true});
    const close=event=>{if(event.type==='keydown'&&event.key!=='Escape')return;if(event.type==='pointerdown'&&(menu.current?.contains(event.target)||trigger.current?.contains(event.target)))return;setPosition(null);if(event.type==='keydown')trigger.current?.focus();};
    document.addEventListener('pointerdown',close);document.addEventListener('keydown',close);window.addEventListener('resize',close);
    return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',close);window.removeEventListener('resize',close);};
  },[position]);
  return <><button ref={trigger} className="icon-button gate-row-action" aria-label={'Actions for '+(item.name||'scan')} title="Scan actions" aria-expanded={!!position} onClick={()=>{const r=trigger.current.getBoundingClientRect();setPosition(position?null:{left:Math.max(8,Math.min(r.right-200,innerWidth-208)),top:Math.min(r.bottom+4,innerHeight-120)});}}><MoreHorizontal size={20}/></button>{position&&createPortal(<div ref={menu} className="gate-row-menu" style={position} role="group" aria-label="Scan actions"><button type="button" onClick={()=>{setPosition(null);onReport(item.studentId);}}><ShieldAlert size={16}/>Report violation</button>{onViewStudent&&<button type="button" onClick={()=>{setPosition(null);onViewStudent({id:item.studentId,name:item.name});}}><UserRound size={16}/>View student record</button>}</div>,document.body)}</>;
}
export default function GateActivity({latestId,liveScan,recent=[],onReport,onViewStudent}){
  const [cursors,setCursors]=useState(['']),[data,setData]=useState({items:[],next:null}),[error,setError]=useState(''),[loading,setLoading]=useState(false),[retry,setRetry]=useState(0);
  const seen=useRef(null),[fresh,setFresh]=useState([]),[known,setKnown]=useState({});
  const cursor=cursors.at(-1),refreshKey=cursor?'history':latestId;
  useEffect(()=>{if(!liveScan)return;setKnown(old=>({...Object.fromEntries(Object.entries(old).slice(-49)),[liveScan.id]:liveScan}));},[liveScan]);
  const controls=<nav className="gate-cursor-controls" aria-label="Recent activity pagination bottom"><span>Page {cursors.length}</span><button className="icon-button" disabled={loading||cursors.length===1} aria-label="Newer activity" title="Newer activity" onClick={()=>setCursors(v=>v.slice(0,-1))}><ChevronLeft size={18}/></button><button className="icon-button" disabled={loading||!data.next} aria-label="Older activity" title="Older activity" onClick={()=>setCursors(v=>[...v,data.next])}><ChevronRight size={18}/></button></nav>;
  useEffect(()=>{const controller=new AbortController();setLoading(true);api('/gate/recent'+(cursor?'?before='+cursor:''),{signal:controller.signal}).then(result=>{if(!controller.signal.aborted){const ids=result.items.map(item=>item.id);setFresh(!cursor&&seen.current?ids.filter(id=>!seen.current.has(id)).slice(0,10):[]);if(!cursor)seen.current=new Set(ids);setData(result);setError('');}}).catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();},[cursor,refreshKey,retry]);
  useEffect(()=>{if(!fresh.length)return;const timer=setTimeout(()=>setFresh([]),2500);return()=>clearTimeout(timer);},[fresh]);
  return <section className="guard-recent"><div className="table-toolbar-heading"><h2>Recent gate activity</h2><div className="guard-activity-actions"><button className="icon-button" aria-label="Refresh recent gate activity" title="Refresh recent gate activity" disabled={loading} onClick={()=>setRetry(n=>n+1)}><RefreshCw size={18}/></button><a className="button" href="#activity"><Activity size={16}/>Gate Activity Logs</a><button className="button primary" onClick={()=>onReport('')}><Plus size={16}/>Report violation</button></div></div>
    {error&&<p className="notice notice-error" role="alert">{error}<button className="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></p>}
    <div className="table-scroll records-scroll" tabIndex={0} role="region" aria-label="Recent gate activity" aria-busy={loading}><ResponsiveTable><thead><tr><th>Time</th><th>Student</th><th>Movement</th><th>Result</th><th><span className="sr-only">Action</span></th></tr></thead><tbody>
    {data.items.map((item,index)=>{
      const detail=known[item.id]||recent.find(scan=>scan.id===item.id);
      const complete=item.result?item:known[item.id]||detail;
      const tone=complete?scanBadge(complete).tone:'neutral';
      const earlier=item.studentId&&item.direction==='IN'?data.items.slice(index+1).find(row=>row.studentId===item.studentId&&row.direction==='IN'):null;
      const minutes=earlier?Math.floor((new Date(item.receivedAt)-new Date(earlier.receivedAt))/60000):null;
      return <Fragment key={item.id}>{(index===0||day(data.items[index-1].receivedAt)!==day(item.receivedAt))&&<tr className="gate-date-group"><th colSpan={5} scope="rowgroup">{dateLabel(item.receivedAt)}</th></tr>}
      <tr className={fresh.includes(item.id)?'gate-new-row':undefined} data-tone={tone}>
        <td className="gate-time"><strong>{new Date(item.receivedAt).toLocaleTimeString('en-PH',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit',hour12:true})}</strong><small>{dateLabel(item.receivedAt)}</small></td>
        <td><div className="gate-row-person"><Photo src={item.photo || known[item.id]?.person?.photo} fallback={<UserRound size={23}/>} alt=""/><div><strong>{item.studentId?studentName(item):'Unregistered card'}</strong><small>{item.studentNo}</small>{minutes!==null&&minutes>=0&&<small title="Compared with an earlier entry in the displayed records">Repeat entry · {minutes<1?'under 1':minutes} min after earlier shown entry</small>}</div></div></td>
        <td>{item.direction==='IN'?'Entry':item.direction==='OUT'?'Historical exit':'No movement recorded'}</td>
        <td>{complete?<ScanResultBadge scan={complete}/>:<span className="guard-result-badge guard-result-badge--neutral"><Info size={16} aria-hidden="true"/>{item.direction==='IN'?'Entry recorded':item.direction==='OUT'?'Historical exit':'Check scan result'}</span>}<small className="gate-row-note">{item.message}</small></td>
        <td>{item.studentId&&(tone==='red'||tone==='orange'||tone==='yellow'||!item.direction?<button className="button gate-row-action" onClick={()=>onReport(item.studentId)}>Report violation</button>:<RowActions item={item} onReport={onReport} onViewStudent={onViewStudent}/>)}</td>
      </tr></Fragment>;
    })}
    </tbody></ResponsiveTable>{!data.items.length&&<p className="empty-state">{loading?'Retrieving recent scans...':'No gate activity yet.'}</p>}</div>
    <div className="gate-activity-footer"><span>{data.items.length} recent {data.items.length===1?'scan':'scans'} shown{loading?' · Refreshing...':''}</span>{controls}</div>
  </section>;
}
