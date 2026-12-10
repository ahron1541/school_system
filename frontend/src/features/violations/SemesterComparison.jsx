import {useState} from 'react';
import {useRecords} from '../../shared/hooks/useRecords';
import ResponsiveTable from '../../shared/components/ResponsiveTable';
export default function SemesterComparison({studentId}){
 const [open,setOpen]=useState(false),[first,setFirst]=useState(''),[second,setSecond]=useState(''),[applied,setApplied]=useState(null);
 const options=useRecords('/violations/reports/options',open,0);
 const resource=useRecords('/violations/student/'+studentId+'/comparison?'+new URLSearchParams(applied||{}),!!applied,0);
 const stale=!!applied&&(applied.first!==first||applied.second!==second);
 return <section><button className="button" aria-expanded={open} onClick={()=>setOpen(!open)}>Semester comparison</button>{open&&<>
  <div className="report-date-controls">{[['First semester',first,setFirst],['Second semester',second,setSecond]].map(([label,value,set])=><label key={label}>{label}<select value={value} onChange={e=>set(e.target.value)}><option value="">Select semester</option>{options.data?.semesters.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>)}</div>
  <button className="button" disabled={!first||!second||first===second||resource.refreshing} onClick={()=>{if(applied?.first===first&&applied?.second===second)resource.refresh();else setApplied({first,second});}}>Compare semesters</button>
  {(options.error||resource.error)&&<p role="alert">{options.error||resource.error}</p>}{stale&&<p role="status">Selection changed. Compare again to update.</p>}
  {resource.data&&!resource.error&&!stale&&<><p>Reports use their saved semester. Historical reports without a semester are excluded. Current outcomes, not historical semester-end states. Fictional/Demo periods contain simulation data.</p><ResponsiveTable><thead><tr><th>Semester</th><th>Historical academic record</th><th>Reports</th><th>Counted violations</th><th>Minor / Major</th><th>Current outcomes</th></tr></thead><tbody>{resource.data.map(r=><tr key={r.semester.id}><td>{r.semester.name}<small>All dates through {r.range.to}</small></td><td>{r.academic?[r.academic.course,r.academic.major,r.academic.year_level,r.academic.section].filter(Boolean).join(' / '):'Historical roster unavailable'}</td><td>{r.metrics.recorded}</td><td>{r.metrics.counted}</td><td>{r.records.filter(x=>x.counted&&x.severity==='MINOR').length} / {r.records.filter(x=>x.counted&&x.severity==='MAJOR').length}</td><td>{r.metrics.pending} pending / {r.metrics.cleared} cleared / {r.metrics.reported} non-violation / {r.metrics.dismissed} dismissed</td></tr>)}</tbody></ResponsiveTable></>}
 </>}</section>;
}
