const {ApiError}=require('../../shared/middleware/error-handler');
const {studentView}=require('../students/students.validation');
const {nameFields}=require('../students/name-display');

const timeFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Manila',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const view=row=>({id:row.log_id,person:studentView(row),direction:row.direction,alert:row.alert,gate:row.device_id,scannedAt:row.scanned_at,time:timeFormat.format(new Date(row.scanned_at))});
const select=`SELECT e.id AS log_id,e.direction,e.device_id,e.scanned_at,s.*,${nameFields},
 EXISTS(SELECT 1 FROM student_photos p WHERE p.student_id=s.id) AS has_photo,
 EXISTS(SELECT 1 FROM violations v WHERE v.student_id=s.id AND v.status='ACTIVE') AS alert`;
function filters(query={}) {
  const {date,studentId='',search='',direction=''}=query;
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date.startsWith('0000')||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date) throw new ApiError(422,'INVALID_DATE','Choose a valid date.');
  if(typeof studentId!=='string'||(studentId&&!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(studentId))||typeof search!=='string'||search.length>150||!['','IN','OUT'].includes(direction)) throw new ApiError(422,'INVALID_FILTER','Invalid entry history filter.');
  const values=[date];
  const conditions=["e.scanned_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Manila')","e.scanned_at < (($1::date+1)::timestamp AT TIME ZONE 'Asia/Manila')"];
  if(studentId){values.push(studentId);conditions.push(`e.student_id=$${values.length}`);}
  if(search.trim()){values.push('%'+search.trim().replace(/[\\%_]/g,'\\$&')+'%');conditions.push(`(s.full_name ILIKE $${values.length} OR s.student_no ILIKE $${values.length})`);}
  if(direction){values.push(direction);conditions.push(`e.direction=$${values.length}`);}
  return {values,from:' FROM entry_logs e JOIN students s ON s.id=e.student_id WHERE '+conditions.join(' AND ')};
}
function csvCell(value){let text=String(value??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';}
function createHistoryService(db){
  async function page(query){
    const {from,values}=filters(query);
    const page=Number(query.page??1),limit=Number(query.limit??25);
    if(!Number.isSafeInteger(page)||page<1||page>1000000||!Number.isInteger(limit)||limit<1||limit>100)throw new ApiError(422,'INVALID_PAGE','Choose a valid page and a page size from 1 to 100.');
    return db.transaction(async client=>{
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const total=Number((await client.query('SELECT count(*) AS total'+from,values)).rows[0].total);
      const rows=(await client.query(select+from+` ORDER BY e.scanned_at DESC,e.id DESC LIMIT $${values.length+1} OFFSET $${values.length+2}`,[...values,limit,(page-1)*limit])).rows;
      return {items:rows.map(view),total,page,limit};
    });
  }
  async function summary(query){
    const {from,values}=filters(query);
    const row=(await db.query(`SELECT count(*) FILTER(WHERE e.direction='IN')::int AS entries,
      count(DISTINCT e.student_id) FILTER(WHERE e.direction='IN')::int AS "uniqueStudents",
      count(*) FILTER(WHERE e.direction='OUT')::int AS "historicalExits",
      count(*) FILTER(WHERE e.direction='IN' AND EXISTS(SELECT 1 FROM violations v WHERE v.student_id=s.id AND v.status='ACTIVE'))::int AS alerts,
      ARRAY[${Array.from({length:6},(_,i)=>`count(*) FILTER(WHERE e.direction='IN' AND EXTRACT(HOUR FROM e.scanned_at AT TIME ZONE 'Asia/Manila') >= ${i*4} AND EXTRACT(HOUR FROM e.scanned_at AT TIME ZONE 'Asia/Manila') < ${(i+1)*4})::int`).join(',')}] AS bins`+from,values)).rows[0];
    return row;
  }
  async function exportCsv(query,write){
    const {from,values}=filters(query);
    await db.transaction(async client=>{
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      await client.query('DECLARE entry_export NO SCROLL CURSOR FOR SELECT e.scanned_at,e.direction,e.device_id,s.student_no,s.full_name,s.course'+from+' ORDER BY e.scanned_at DESC,e.id DESC',values);
      await write('Time (Asia/Manila),Student number,Name,Program,Event,Scanner\r\n');
      while(true){
        const {rows}=await client.query('FETCH FORWARD 250 FROM entry_export');
        if(!rows.length)break;
        await write(rows.map(row=>[new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',dateStyle:'short',timeStyle:'medium'}).format(new Date(row.scanned_at)),row.student_no,row.full_name,row.course,row.direction==='IN'?'ENTRY':'EXIT',row.device_id].map(csvCell).join(',')).join('\r\n')+'\r\n');
      }
      await client.query('CLOSE entry_export');
    });
  }
  return {page,summary,exportCsv};
}
module.exports={createHistoryService,filters,csvCell};
