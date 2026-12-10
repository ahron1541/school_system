const {randomUUID}=require('node:crypto');
const {ApiError}=require('../../shared/middleware/error-handler');
async function renameSemester(db,id,body,actorId){
  if(typeof id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))throw new ApiError(422,'INVALID_ID','Invalid semester.');
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['name','expectedName'].includes(k))||
    typeof body.name!=='string'||!body.name.trim()||body.name.trim().length>100||typeof body.expectedName!=='string'||body.expectedName.length>100)
    throw new ApiError(422,'INVALID_SEMESTER','Enter a semester name up to 100 characters.');
  try{return await db.transaction(async client=>{
    await client.query('SELECT pg_advisory_xact_lock(7914002)');
    if(await require('../semesters/roster.service').available(client) && (await client.query('SELECT 1 FROM mis_semesters WHERE semester_id=$1',[id])).rowCount)
      throw new ApiError(409,'STRUCTURED_SEMESTER','MIS-managed semester names are derived from their term and academic year and cannot be changed through legacy settings.');
    const row=(await client.query('SELECT id,name,active FROM semesters WHERE id=$1 FOR UPDATE',[id])).rows[0];
    if(!row)throw new ApiError(404,'NOT_FOUND','Semester not found.');
    const name=body.name.trim();
    if(row.name===name)return row;
    if(row.name!==body.expectedName)throw new ApiError(409,'SEMESTER_CHANGED','This semester was edited. Reload the settings before trying again.');
    const updated=(await client.query('UPDATE semesters SET name=$2 WHERE id=$1 RETURNING id,name,active',[id,name])).rows[0];
    await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),actorId,'SEMESTER_RENAMED',id]);
    return updated;
  });}catch(error){if(error.code==='23505')throw new ApiError(409,'SEMESTER_EXISTS','That semester name already exists.');throw error;}
}
module.exports={renameSemester};
