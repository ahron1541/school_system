const {randomUUID}=require('node:crypto');
const {ApiError}=require('../../shared/middleware/error-handler');
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const invalid=()=>new ApiError(422,'INVALID_ARCHIVE','Select a valid student and semester. A request ID and a reason of at most 500 characters are required.');
function createStudentArchives(db){
 async function options(){
  const enabled=!!(await db.query("SELECT to_regclass('student_archives') AS table_name")).rows[0].table_name;
  return {enabled,semesters:(await db.query('SELECT id,name,active FROM semesters ORDER BY created_at DESC,id')).rows};
 }
 async function ready(client){if(!(await client.query("SELECT to_regclass('student_archives') AS table_name")).rows[0].table_name)throw new ApiError(503,'ARCHIVE_SETUP_REQUIRED','Student archive setup is pending. Contact the system administrator.');}
 async function history(studentId){
  await ready(db);
  return (await db.query(`SELECT a.*,s.name AS semester_name,u.full_name AS archived_by_name,r.full_name AS restored_by_name
   FROM student_archives a JOIN semesters s ON s.id=a.semester_id JOIN users u ON u.id=a.archived_by
   LEFT JOIN users r ON r.id=a.restored_by WHERE a.student_id=$1 ORDER BY a.archived_at DESC,a.id`,[studentId])).rows;
 }
 async function change(studentId,input,actorId,archiveId){
  if(!input||Object.keys(input).some(k=>!['semesterId','requestId','reason'].includes(k))||!uuid(studentId)||!uuid(input.semesterId)||!uuid(input.requestId)|| (archiveId&&!uuid(archiveId))|| (input.reason!==undefined&&(typeof input.reason!=='string'||input.reason.length>500)))throw invalid();
  const reason=(input.reason||'').trim();
  return db.transaction(async client=>{
   await ready(client);
   const actor=(await client.query('SELECT role,active FROM users WHERE id=$1',[actorId])).rows[0];
   if(actor?.role!=='ADMIN'||actor.active===false)throw new ApiError(403,'FORBIDDEN','Only an active Administrator can manage student archives.');
   // Serialize retries for this actor before locking the student, including cross-student retries.
   await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[actorId+':'+input.requestId]);
   if(!(await client.query('SELECT id FROM students WHERE id=$1 FOR UPDATE',[studentId])).rows[0])throw new ApiError(404,'STUDENT_NOT_FOUND','Student not found.');
   const retry=(await client.query('SELECT * FROM student_archives WHERE (archived_by=$1 AND request_id=$2) OR (restored_by=$1 AND restore_request_id=$2)',[actorId,input.requestId])).rows[0];
   if(retry){
    const matches=retry.student_id===studentId&&retry.semester_id===input.semesterId&&(archiveId?retry.id===archiveId&&retry.restore_request_id===input.requestId:retry.request_id===input.requestId&&retry.reason===reason);
    if(!matches)throw new ApiError(409,'ARCHIVE_RETRY_CONFLICT','This request was already used for another action. Refresh the student list.');
    const current=(await client.query('SELECT id FROM student_archives WHERE student_id=$1 AND semester_id=$2 AND restored_at IS NULL',[studentId,input.semesterId])).rows[0];
    if(archiveId?!!current:current?.id!==retry.id)throw new ApiError(409,'ARCHIVE_CHANGED','The student archive changed after this request. Refresh the list before taking another action.');
    return {id:retry.id,replayed:true};
   }
   if(!(await client.query('SELECT id FROM semesters WHERE id=$1',[input.semesterId])).rows[0])throw new ApiError(422,'INVALID_SEMESTER','Semester not found.');
   let id;
   if(archiveId){
    const row=(await client.query('UPDATE student_archives SET restored_by=$1,restored_at=now(),restore_request_id=$2 WHERE id=$3 AND student_id=$4 AND semester_id=$5 AND restored_at IS NULL RETURNING id',[actorId,input.requestId,archiveId,studentId,input.semesterId])).rows[0];
    if(!row)throw new ApiError(409,'ARCHIVE_CHANGED','This archive has already changed. Refresh the list before trying again.');
    id=row.id;
   }else{
    if((await client.query('SELECT id FROM student_archives WHERE student_id=$1 AND semester_id=$2 AND restored_at IS NULL',[studentId,input.semesterId])).rows[0])throw new ApiError(409,'ALREADY_ARCHIVED','This student is already archived for the selected semester. Refresh the list.');
    id=randomUUID();await client.query('INSERT INTO student_archives(id,student_id,semester_id,archived_by,reason,request_id) VALUES($1,$2,$3,$4,$5,$6)',[id,studentId,input.semesterId,actorId,reason,input.requestId]);
   }
   await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),actorId,archiveId?'student.restored':'student.archived',id]);
   return {id,replayed:false};
  });
 }
 return {options,history,change};
}
module.exports={createStudentArchives,uuid};
