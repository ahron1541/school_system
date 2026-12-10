const {nameFields}=require('../students/name-display');
const {randomUUID,createHash}=require('node:crypto');
const {ApiError}=require('../../shared/middleware/error-handler');
const {studentView}=require('../students/students.validation');
const {validationPolicy}=require('../semesters/validation-policy');
const isId=v=>typeof v==='string'&&/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(v);
const isUid=v=>typeof v==='string'&&/^(?:[A-F\d]{8}|[A-F\d]{14}|[A-F\d]{20})$/.test(v);

function createValidationWorkspace(db) {
  async function lookup(body) {
    if(!body||Object.keys(body).some(k=>!['uid','semesterId'].includes(k))||!isUid(body.uid)||!isId(body.semesterId)) throw new ApiError(422,'INVALID_LOOKUP','Provide a card and current semester.');
    return db.transaction(async client=>{
      await client.query('SELECT pg_advisory_xact_lock(7914002)');
      const semester=(await client.query('SELECT id,name FROM semesters WHERE active')).rows[0];
      if(!semester)throw new ApiError(409,'SEMESTER_NOT_CONFIGURED','Configure a current semester first.');
      if(semester.id!==body.semesterId)throw new ApiError(409,'SEMESTER_CHANGED','The current semester changed. Refresh the validation list.');
      if(!(await validationPolicy(client,semester)).validationRequired)throw new ApiError(409,'VALIDATION_NOT_REQUIRED','ID validation is not required during Midyear.');
      const row=(await client.query(`SELECT s.*,${nameFields},EXISTS(SELECT 1 FROM student_photos p WHERE p.student_id=s.id) has_photo,
        v.validated_at,u.full_name AS validator FROM students s
        LEFT JOIN semester_validations v ON v.student_id=s.id AND v.semester_id=$2 AND v.uid=s.rfid_uid
        LEFT JOIN users u ON u.id=v.validated_by WHERE s.rfid_uid=$1`,[body.uid,semester.id])).rows[0];
      if(!row)return {status:'UNREGISTERED',uid:body.uid};
      return {student:studentView(row),uid:body.uid,status:!row.active?'INACTIVE':row.validated_at?'ALREADY_VALIDATED':'READY',validatedAt:row.validated_at||null,validatedBy:row.validator||null};
    });
  }
  async function batch(body,actor) {
    if(!body||Object.keys(body).some(k=>!['requestId','semesterId','items'].includes(k))||!isId(body.requestId)||!isId(body.semesterId)||!Array.isArray(body.items)||body.items.length<1||body.items.length>100||body.items.some(item=>!item||Object.keys(item).some(k=>!['studentId','uid'].includes(k))||!isId(item.studentId)||!isUid(item.uid))) throw new ApiError(422,'INVALID_BATCH','Choose between 1 and 100 registered cards.');
    const items=[...body.items].sort((a,b)=>a.studentId.localeCompare(b.studentId)||a.uid.localeCompare(b.uid));
    if(new Set(items.map(i=>i.studentId)).size!==items.length||new Set(items.map(i=>i.uid)).size!==items.length)throw new ApiError(422,'DUPLICATE_CARD','A student or card appears more than once.');
    const fingerprint=createHash('sha256').update(JSON.stringify({semesterId:body.semesterId,items})).digest('hex');
    return db.transaction(async client=>{
      await client.query('SELECT pg_advisory_xact_lock(7914002)');
      const prior=(await client.query('SELECT * FROM validation_batches WHERE id=$1',[body.requestId])).rows[0];
      if(prior){if(prior.actor_id!==actor||prior.fingerprint!==fingerprint)throw new ApiError(409,'BATCH_CONFLICT','This request was used for a different selection.');return {...prior.result,replayed:true};}
      const semester=(await client.query('SELECT id,name FROM semesters WHERE active')).rows[0];
      if(!semester)throw new ApiError(409,'SEMESTER_NOT_CONFIGURED','Configure a current semester first.');
      if(semester.id!==body.semesterId)throw new ApiError(409,'SEMESTER_CHANGED','The current semester changed. Refresh before validating.');
      if(!(await validationPolicy(client,semester)).validationRequired)throw new ApiError(409,'VALIDATION_NOT_REQUIRED','ID validation is not required during Midyear.');
      const results=[];
      for(const item of items){
        const student=(await client.query('SELECT active,rfid_uid FROM students WHERE id=$1 FOR UPDATE',[item.studentId])).rows[0];
        let status=!student?'NOT_FOUND':!student.active?'INACTIVE':student.rfid_uid!==item.uid?'CARD_CHANGED':null;
        let validatedAt=null,validatedBy=null;
        if(!status){
          const saved=await client.query('INSERT INTO semester_validations(student_id,semester_id,uid,validated_by) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING validated_at',[item.studentId,semester.id,item.uid,actor]);
          status=saved.rowCount?'VALIDATED':'ALREADY_VALIDATED';validatedAt=saved.rows[0]?.validated_at||null;
          if(saved.rowCount)await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),actor,'SEMESTER_RFID_VALIDATED',item.studentId]);
          const validation=(await client.query('SELECT v.validated_at,u.full_name FROM semester_validations v JOIN users u ON u.id=v.validated_by WHERE v.student_id=$1 AND v.semester_id=$2 AND v.uid=$3',[item.studentId,semester.id,item.uid])).rows[0];
          validatedAt=validation.validated_at;validatedBy=validation.full_name;
        }
        results.push({...item,status,validatedAt,validatedBy});
      }
      const result={semesterId:semester.id,items:results};
      await client.query('INSERT INTO validation_batches(id,actor_id,semester_id,fingerprint,result) VALUES($1,$2,$3,$4,$5)',[body.requestId,actor,semester.id,fingerprint,result]);
      return result;
    });
  }
  return {lookup,batch};
}
module.exports={createValidationWorkspace};
