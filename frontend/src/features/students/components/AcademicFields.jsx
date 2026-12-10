import {useRecords} from '../../../shared/hooks/useRecords';

export default function AcademicFields({values,set,busy,errors}) {
  const catalog=useRecords('/students/catalog',true,0);
  if(catalog.error)return <p role="alert">{catalog.error} <button className="button" type="button" onClick={catalog.refresh}>Retry program options</button></p>;
  const data=catalog.data;
  const fields=[['course','Course / program',data?.programs||[],true],['major','Major',data?.majors[values.course]||[],false],['year','Year level',data?.years||[],true],['section','Section',data?.sections||[],false],['classification','Classification',data?.classifications||[],false]];
  return fields.map(([key,label,options,required])=><label key={key}>{label}{required?' *':''}
    <select value={values[key]||''} disabled={busy||!data} aria-label={label+(required?' *':'')} aria-required={required} aria-invalid={!!errors[key]} onChange={e=>{set(key,e.target.value);if(key==='course')set('major','');}}>
      <option value="">{required?'Select '+label.toLowerCase():'Not specified'}</option>
      {values[key]&&!options.includes(values[key])&&<option value={values[key]}>{values[key]} (existing value)</option>}
      {options.map(value=><option key={value} value={value}>{key==='year'?`${value}${value==='1'?'st':value==='2'?'nd':value==='3'?'rd':'th'} Year`:value}</option>)}
    </select>{errors[key]&&<span className="field-error">{errors[key]}</span>}
  </label>);
}
