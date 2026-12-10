const {ApiError} = require('../../shared/middleware/error-handler');
const {filters:validateFilters,csvCell} = require('./history.service');
const {studentView} = require('../students/students.validation');
const {nameFields} = require('../students/name-display');
function filters(query) {
  const {direction='',...rest}=query;
  if(!['','IN','NONE'].includes(direction))throw new ApiError(422,'INVALID_FILTER','Choose all scans, recorded entries or no entry recorded.');
  validateFilters({...rest,direction:''});
  const values=[query.date];
  const conditions=["e.received_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Manila')","e.received_at < (($1::date+1)::timestamp AT TIME ZONE 'Asia/Manila')"];
  if(query.studentId){values.push(query.studentId);conditions.push(`e.student_id=$${values.length}`);}
  if(query.search?.trim()){values.push('%'+query.search.trim().replace(/[\\%_]/g,'\\$&')+'%');conditions.push(`(s.full_name ILIKE $${values.length} OR s.student_no ILIKE $${values.length} OR (s.id IS NULL AND 'Unregistered card' ILIKE $${values.length}))`);}
  if(direction==='IN')conditions.push("e.result->>'type'='IN'");
  if(direction==='NONE')conditions.push("COALESCE(e.result->>'type','')<>'IN'");
  return {values,from:' FROM scan_events e LEFT JOIN students s ON s.id=e.student_id WHERE '+conditions.join(' AND ')};
}
const selection=`SELECT e.id AS scan_id,e.sequence,e.received_at,e.device_id,e.result,s.*,${nameFields},EXISTS(SELECT 1 FROM student_photos p WHERE p.student_id=s.id) AS has_photo`;
function view(row){return {id:row.scan_id,person:row.id?studentView(row):null,scannedAt:row.received_at,time:row.received_at,gate:row.device_id,direction:row.result?.type||null,result:row.result?.result,status:row.result?.status,message:row.result?.message||'',notices:row.result?.notices||[]};}
function createScanHistoryService(db){
  async function page(query){
    const {from,values}=filters(query),page=Number(query.page||1),limit=Number(query.limit||25);
    if(!Number.isSafeInteger(page)||page<1||page>1000000||!Number.isInteger(limit)||limit<1||limit>100)throw new ApiError(422,'INVALID_PAGE','Choose a valid page and page size.');
    return db.transaction(async client=>{
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const total=Number((await client.query('SELECT count(*) AS total'+from,values)).rows[0].total);
      const rows=(await client.query(selection+from+` ORDER BY e.received_at DESC,e.sequence DESC LIMIT $${values.length+1} OFFSET $${values.length+2}`,[...values,limit,(page-1)*limit])).rows;
      return {items:rows.map(view),total,page,limit};
    });
  }
  async function exportCsv(query,write){
    const {from,values}=filters(query);
    await db.transaction(async client=>{
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      await client.query('DECLARE scan_export NO SCROLL CURSOR FOR '+selection+from+' ORDER BY e.received_at DESC,e.sequence DESC',values);
      await write('Time (Asia/Manila),Student number,Name,Program,Movement,Result,Message,Scanner\r\n');
      for(;;){const {rows}=await client.query('FETCH FORWARD 250 FROM scan_export');if(!rows.length)break;
        await write(rows.map(row=>{const p=row.nameParts;const name=p?.lastName&&p?.givenName?`${p.lastName}, ${[p.givenName,p.middleName,p.suffix].filter(Boolean).join(' ')}`:row.full_name||'Unregistered card';return [new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'medium'}).format(new Date(row.received_at)),row.student_no,name.toUpperCase(),row.course,row.result?.type==='IN'?'Entry':'No entry recorded',row.result?.result,row.result?.message,row.device_id].map(csvCell).join(',');}).join('\r\n')+'\r\n');
      }
      await client.query('CLOSE scan_export');
    });
  }
  return {page,exportCsv};
}
module.exports={createScanHistoryService,filters};
