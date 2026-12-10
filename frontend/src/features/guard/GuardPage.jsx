import {useRetainedScan} from './useRetainedScan';
import GuardCases from './GuardCases';
import {MonitorUp,ShieldAlert,Activity,X,ScanLine,Search,Plus,UserRound} from 'lucide-react';
import {useGateStream} from './useGateStream';
import GateActivity from './GateActivity';
import RetainedScanDisplay from './RetainedScanDisplay';
import ScanLegend from './ScanLegend';
import GuardSkeleton from './GuardSkeleton';
import GuardLiveStatus from './GuardLiveStatus';
import GuardCounter from './GuardCounter';
import './guard-workspace.css';

export default function GuardPage({onReport,onOpenCase,onViewStudent,onPending}){
  const {data,loading,error}=useGateStream();
  const displayed=useRetainedScan(data?.scan),person=displayed.scan?.person;
  const ready=!error&&data?.device.connection==='online';
  return <div className="guard-workspace guard-dashboard">
    <div className="page-heading"><div><h1>Guard post</h1><p>Live gate monitoring{data?.device.deviceId?' · '+data.device.deviceId:''} · Asia/Manila</p></div><a className="button" data-tutorial="guard-display" href="/?display=1" target="_blank" rel="noopener"><MonitorUp size={17}/>Open scan display</a></div>
    <GuardLiveStatus data={data} error={error} loading={loading}/>
    {error&&<div className="notice notice-error" role="alert">{error} Reconnecting automatically.</div>}
    {loading?<GuardSkeleton/>:data&&<>
      {Object.hasOwn(data,'semester')&&!data.semester&&<p className="notice" role="status">School semester not configured. Ask the administrator to set the current semester.</p>}
      {data.device.connection==='offline'&&!error&&<div className="notice notice-error guard-reader-warning" role="status"><strong>Reader disconnected</strong><p>No recent reader heartbeat. Check the reader connection. The last scan below is a recorded result, not a new access decision.</p></div>}
      <dl className="guard-stat-grid">
        <div><dt>Entry scans today</dt><dd><GuardCounter value={data.totals.entries}/></dd><p>{data.totals.entries===0?'No entries recorded today':'Accepted entry scans'}</p></div>
        <div><dt>Unique students scanned</dt><dd><GuardCounter value={data.totals.uniqueStudents}/></dd><p>Distinct students with an entry today</p></div>
        <div className="guard-stat-pending"><dt>Pending reports / cases</dt><dd><GuardCounter value={data.totals.alerts}/></dd>{onPending?<button type="button" className="guard-text-action" onClick={onPending}>View pending cases</button>:<a className="guard-text-action" href="#violations">View pending cases</a>}</div>
      </dl>
      {data.scan?.result==='ENTRY_REJECTED_INACTIVE'&&<div className="notice notice-error" role="alert"><ShieldAlert size={20} aria-hidden="true"/><div><strong>{data.scan.person?.name||'Student'}: not enrolled in the current semester</strong><p>No entry was recorded. Verify the current masterlist with the administrator. The student's RFID and previous records remain saved.</p></div></div>}
      {displayed.scan?<section className="guard-latest-card" aria-label="Latest scan">
        <button type="button" className="icon-button danger guard-clear-scan" title="Clear displayed scan" aria-label="Clear displayed scan" onClick={displayed.clear}><X size={20}/></button>
        <RetainedScanDisplay scan={displayed.scan} connection={error?'unknown':data.device.connection}/>
        <div className="guard-latest-actions"><button type="button" className="button" disabled={!person?.id} onClick={()=>onReport(person.id)}><ShieldAlert size={16}/>Report violation</button>{onViewStudent&&<button type="button" className="button" disabled={!person?.id} onClick={()=>onViewStudent(person)}><UserRound size={16}/>View student record</button>}</div>
      </section>:<section className="guard-ready" aria-label="Scan status">
        <div className={'guard-ready-icon'+(ready?' is-ready':'')}><ScanLine size={38}/></div>
        <div><h2>{ready?(data.totals.entries===0?'Ready for the first scan':'Ready for the next scan'):'Waiting for reader connection'}</h2>
        {ready?<ol><li>Student taps their ID.</li><li>Photo and scan result appear here.</li><li>Compare the face and take the appropriate action.</li></ol>:<p>Scan results will appear here when the reader reconnects.</p>}
        <div className="guard-ready-actions"><a className="button" href="#students"><Search size={16}/>Look up a student</a><button type="button" className="button primary" onClick={()=>onReport('')}><Plus size={16}/>Report violation</button></div></div>
      </section>}
      {person?.id&&<GuardCases key={person.id} studentId={person.id} onOpenCase={onOpenCase}/>}
      <div data-tutorial="guard-legend"><ScanLegend compact/></div>
      <GateActivity latestId={data.recent[0]?.id} liveScan={data.scan} recent={data.recent} onReport={onReport} onViewStudent={onViewStudent}/>
    </>}
  </div>;
}
