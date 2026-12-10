import {shortProgram} from '../../shared/lib/academicDisplay';
import {useRecords} from '../../shared/hooks/useRecords';

export default function AcademicFilters({filters,set}) {
  const catalog=useRecords('/students/catalog',true,0);
  if(catalog.error)return <p role="alert">Program filters unavailable. <button type="button" className="button" onClick={catalog.refresh}>Retry</button></p>;
  const data=catalog.data;
  const majors=filters.course?data?.majors[filters.course]||[]:[...new Set(Object.values(data?.majors||{}).flat())];
  const fields=[['course','Program',data?.programs||[]],['major','Major',majors],['year','Year',data?.years||[]],['section','Section',data?.sections||[]],['classification','Classification',data?.classifications||[]]];
  return <div className="offense-filters academic-case-filters">{fields.map(([key,label,options])=><label key={key}>{label}<select aria-label={label} value={filters[key]} disabled={!data} onChange={event=>set(key,event.target.value)}><option value="">All {label.toLowerCase()}s</option><option value="__unspecified">Not specified</option>{filters[key]&&filters[key]!=='__unspecified'&&!options.includes(filters[key])&&<option value={filters[key]}>{filters[key]} (existing value)</option>}{options.map(value=><option key={value} value={value}>{key==='course'?shortProgram(value):value}</option>)}</select></label>)}</div>;
}
