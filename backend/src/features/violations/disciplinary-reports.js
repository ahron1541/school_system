const {ApiError}=require('../../shared/middleware/error-handler');
const {validDate,manilaDate}=require('./violations.validation');
const {countedSql}=require('./case-counting');
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const fail=message=>{throw new ApiError(422,'INVALID_REPORT',message);};
const nextDay=value=>{const d=new Date(value+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);};
function periodRange(period,anchor){
 if(!['day','week','month'].includes(period)||!validDate(anchor)||anchor<'1900-01-01'||anchor>'9998-12-31')fail('Choose a valid reporting date.');
 const start=new Date(anchor+'T00:00:00Z');
 if(period==='week')start.setUTCDate(start.getUTCDate()-((start.getUTCDay()+6)%7));
 if(period==='month')start.setUTCDate(1);
 const end=new Date(start);
 if(period==='month')end.setUTCMonth(end.getUTCMonth()+1);else end.setUTCDate(end.getUTCDate()+(period==='week'?7:1));
 const last=new Date(end);last.setUTCDate(last.getUTCDate()-1);
 return {from:start.toISOString().slice(0,10),to:last.toISOString().slice(0,10),exclusiveEnd:end.toISOString().slice(0,10)};
}
function boundedRange(from,to,today=manilaDate()){
 if(!validDate(from)||!validDate(to)||from<'1900-01-01'||to>'9998-12-31'||from>to||to>today)fail('Select a start and end date on or before today. End date must not precede start date.');
 return {from,to,exclusiveEnd:nextDay(to)};
}
function choices(value){
 const items=value===undefined||value===''?[]:Array.isArray(value)?value:[value];
 if(items.length>100||items.some(v=>typeof v!=='string'||!v.trim()||v.length>160))fail('Invalid report filter.');
 return [...new Set(items)];
}
function rankings(records,key){
 const map=new Map();
 for(const r of records.filter(r=>r.counted)){
  const parts=key==='section'?[r.course,r.major,r.year,r.section]:key==='major'?[r.course,r.major]:[r[key]];
  const label=parts.map(v=>v||'Historical details unavailable').join(' / ');
  const g=map.get(label)||{label,count:0,students:new Set()};g.count++;g.students.add(r.studentId);map.set(label,g);
 }
 let previous=-1,rank=0;
 return [...map.values()].sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label)).map((g,i)=>{if(g.count!==previous)rank=i+1;previous=g.count;return {label:g.label,count:g.count,students:g.students.size,rank};});
}
function createDisciplinaryReports(db){
 async function options(){
  const semesters=(await db.query('SELECT id,name,active FROM semesters ORDER BY active DESC,created_at DESC,id')).rows;
  const hasRoster=!!(await db.query("SELECT to_regclass('student_semester_records') AS present")).rows[0].present;
  const academic=hasRoster?(await db.query('SELECT DISTINCT course,major,year_level AS year,section FROM student_semester_records ORDER BY course,major,year_level,section LIMIT 10001')).rows:[];
  if(academic.length>10000)fail('Too many academic combinations. Contact school IT.');
  const offenses=(await db.query('SELECT code,name,active FROM offense_types ORDER BY name')).rows;
  return {semesters,academic,offenses,today:manilaDate()};
 }
 async function report(query={}){
  const allowed=['period','anchor','from','to','semester','course','major','year','section','classification','student','offense','severity','judgment','status'];
  if(Object.keys(query).some(k=>!allowed.includes(k)))fail('Invalid reporting filter.');
  const period=query.period||'month',today=manilaDate();
  let range;
  const semesterFilter=query.semester||'';
  if(typeof semesterFilter!=='string'||(semesterFilter&&semesterFilter!=='unassigned'&&!uuid.test(semesterFilter)))fail('Choose a valid semester.');
  if(period==='custom')range=boundedRange(query.from,query.to,today);
  else if(period==='all')range={from:null,to:today,exclusiveEnd:nextDay(today)};
  else{
   if((query.anchor||today)>today)fail('Future reporting dates are unavailable.');
   const full=periodRange(period,query.anchor||today);
   range=boundedRange(full.from,full.to>today?today:full.to,today);
  }
  const filters=Object.fromEntries(allowed.slice(5).map(k=>[k,choices(query[k])]));
  if(filters.student.some(id=>!uuid.test(id)))fail('Choose valid students.');
  for(const [key,values]of Object.entries({severity:['MINOR','MAJOR'],judgment:['CLEARED','COMMUNITY_SERVICE','SUSPENDED','MISDEMEANOR','REPORTED','CONTESTED','OTHER'],status:['ACTIVE','CLEARED','DISMISSED','REPORTED']}))if(filters[key].some(v=>!values.includes(v)))fail('Invalid '+key+' filter.');
  return db.transaction(async c=>{
   await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
   let semester=null;
   if(semesterFilter&&semesterFilter!=='unassigned'){
    semester=(await c.query('SELECT id,name,active FROM semesters WHERE id=$1',[semesterFilter])).rows[0];
    if(!semester)fail('Semester not found.');
   }
   const hasRoster=!!(await c.query("SELECT to_regclass('student_semester_records') AS present")).rows[0].present;
   const values=[range.from,range.exclusiveEnd],conditions=[];
   if(semesterFilter==='unassigned')conditions.push('v.semester_id IS NULL');
   else if(semester){values.push(semester.id);conditions.push('v.semester_id=$'+values.length+'::uuid');}
   const column={course:'r.course',major:'r.major',year:'r.year_level',section:'r.section',classification:'r.classification',student:'s.id::text',offense:'v.offense_code',severity:"to_jsonb(v)->>'severity'",judgment:"to_jsonb(v)->>'judgment'"};
   for(const [key,expression]of Object.entries(column))if(filters[key].length){values.push(filters[key].map(v=>v==='__unspecified'?'':v));conditions.push('COALESCE('+expression+",'')=ANY($"+values.length+'::text[])');}
   if(filters.status.length){values.push(filters.status);conditions.push("(CASE WHEN v.status<>'DISMISSED' AND to_jsonb(v)->>'classification'='NON_VIOLATION' THEN 'REPORTED' ELSE v.status END)=ANY($"+values.length+'::text[])');}
   const roster=hasRoster?'LEFT JOIN student_semester_records r ON r.student_id=s.id AND r.semester_id=v.semester_id':"LEFT JOIN LATERAL (SELECT NULL::text AS course,NULL::text AS major,NULL::text AS year_level,NULL::text AS section,NULL::text AS classification,NULL::uuid AS student_id) r ON true";
   const rows=(await c.query(`SELECT v.id,s.id AS "studentId",s.student_no AS "studentNo",s.full_name AS name,r.course,r.major,r.year_level AS year,r.section,r.classification,
    v.description,v.status,v.offense_code AS "offenseCode",v.offense_date::text AS "incidentDate",to_jsonb(v)->>'classification' AS "caseClassification",to_jsonb(v)->>'judgment' AS judgment,to_jsonb(v)->>'severity' AS severity,
    v.created_at AS "recordedAt",v.cleared_at AS "clearedAt",v.dismissed_at AS "dismissedAt",true AS "recordedInPeriod",
    (${countedSql()}) AS counted,v.semester_id AS "semesterId",semester_name.name AS "semesterName",
    CASE WHEN v.semester_id IS NULL THEN 'Semester not assigned' WHEN r.student_id IS NULL THEN 'Historical roster unavailable' ELSE 'Historical roster' END AS "academicSource"
    FROM violations v JOIN students s ON s.id=v.student_id
    LEFT JOIN semesters semester_name ON semester_name.id=v.semester_id
    ${roster}
    WHERE ($1::date IS NULL OR v.created_at>=($1::date::timestamp AT TIME ZONE 'Asia/Manila')) AND v.created_at<($2::date::timestamp AT TIME ZONE 'Asia/Manila')
    ${conditions.length?' AND '+conditions.join(' AND '):''} ORDER BY v.created_at,v.id LIMIT 10001`,values)).rows;
   if(rows.length>10000)throw new ApiError(422,'REPORT_TOO_LARGE','More than 10,000 matching reports. Narrow the date range or filters.');
   const metrics={recorded:rows.length,counted:rows.filter(r=>r.counted).length,pending:rows.filter(r=>r.status==='ACTIVE').length,cleared:rows.filter(r=>r.status==='CLEARED'&&r.caseClassification!=='NON_VIOLATION').length,reported:rows.filter(r=>r.caseClassification==='NON_VIOLATION'&&r.status!=='DISMISSED').length,dismissed:rows.filter(r=>r.status==='DISMISSED').length};
   return {period,range,semester,semesterLabel:semester?.name||(semesterFilter==='unassigned'?'Semester not assigned':'All semesters'),timezone:'Asia/Manila',dateBasis:'Recorded date',toDate:range.to===today,filters,generatedAt:new Date().toISOString(),metrics,records:rows,rankings:Object.fromEntries(['course','major','year','section'].map(key=>[key,rankings(rows,key)])),historicalGaps:rows.filter(r=>r.academicSource!=='Historical roster').length};
  });
 }
 return {report,options};
}
module.exports={periodRange,boundedRange,rankings,createDisciplinaryReports};
