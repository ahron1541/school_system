import AnimatedDetails from '../../shared/components/AnimatedDetails';
import {useEffect,useState} from 'react';
import {RefreshCw,Clock3,ChevronRight} from 'lucide-react';
import {LoadingRegion,Skeleton} from '../../shared/components/Loading';
import {CaseStatusBadge} from './CaseBadges';
import './history-presentation.css';
export const historyDate=value=>value&&Number.isFinite(new Date(value).getTime())?new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short',hour12:true}).format(new Date(value)):'Date unavailable';
export function HistorySkeleton(){return <LoadingRegion label="Loading history"><div className="history-skeleton">{[0,1,2].map(i=><div key={i}><Skeleton className="skeleton-name"/><Skeleton className="skeleton-secondary"/><Skeleton className="skeleton-cell"/></div>)}</div></LoadingRegion>;}
export function HistoryFeedback({resource,manual,onManual}){
 const [slow,setSlow]=useState(false);
 useEffect(()=>{setSlow(false);if(!resource.refreshing)return;const timer=setTimeout(()=>setSlow(true),3000);return()=>clearTimeout(timer);},[resource.refreshing]);
 const denied=resource.errorStatus===403,expired=resource.errorStatus===401;
 return <div className="history-feedback">
  {resource.error&&<div className="history-notice" role="alert"><strong>{expired?'Your session has expired':denied?'History access unavailable':'History could not be updated'}</strong><p>{expired?'Sign in again to access student records.':denied?'Your account cannot access these records. Ask an administrator to check your role if access is required.':resource.errorStatus>=500?'The server could not complete the request. Retry shortly; contact the administrator if it continues.':'The request could not be completed. Check your local connection and retry.'}</p>{resource.data&&<p>Previously loaded records remain readable. New activity is not confirmed.</p>}{(denied||expired)&&<a className="button" href={expired?'#':'#students'}>{expired?'Return to sign in':'Back to student records'}</a>}</div>}
  <div className="history-tools"><span>{resource.updatedAt?'Last loaded: '+historyDate(resource.updatedAt):''}</span>{!denied&&!expired&&<button type="button" className="button" disabled={resource.refreshing} onClick={resource.refresh}><RefreshCw size={15}/>{resource.error?'Retry history':resource.refreshing?'Updating...':'Refresh history'}</button>}</div>
  {slow&&<p role="status"><Clock3 size={15} aria-hidden="true"/> Still waiting for the server. {resource.data?'You can read the loaded records.':''}</p>}
  {onManual&&(slow||resource.error||manual)&&!denied&&!expired&&<button type="button" className="button" onClick={()=>onManual(!manual)}>{manual?'Resume automatic updates':'Use manual refresh'}</button>}
 </div>;
}
export function HistoryRows({records,onOpen}){return <ul className="history-record-list">{records.map(row=><li key={row.id}><div className="history-record-main">{onOpen?<button type="button" className="history-record-link" onClick={()=>onOpen(row.id)}>{row.description}<ChevronRight size={16}/></button>:<strong>{row.description}</strong>}<span>{historyDate(row.createdAt)} · {row.reportedBy||'Reporter unavailable'}</span></div><CaseStatusBadge record={row}/></li>)}</ul>;}
export function HistoryRemarks({children}){return children?.length>220?<AnimatedDetails className="history-remarks"><summary>Read remarks</summary><p>{children}</p></AnimatedDetails>:children?<p className="history-remarks">{children}</p>:null;}
