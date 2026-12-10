const {randomUUID}=require('node:crypto');
const {ApiError}=require('../../shared/middleware/error-handler');
const {offenseReference}=require('./offense-reference');
function createOffenseCatalog(db){
 async function list(){return (await db.query('SELECT code,name,active,catalog_severity AS severity,catalog_revision AS revision FROM offense_types ORDER BY active DESC,name')).rows.map(r=>({...r,reference:offenseReference(r.code).referenceSeverity}));}
 async function save(code,body,actor){
  body=body||{};
  if(typeof body.name!=='string'||body.name.trim().length<2||body.name.trim().length>120||!['MINOR','MAJOR'].includes(body.severity)||typeof body.active!=='boolean'||(code&&!/^[A-Z0-9_]{1,50}$/.test(code)))throw new ApiError(422,'INVALID_CATALOG','Enter a name, Minor/Major classification, and active state.');
  if(code==='OTHER')throw new ApiError(422,'RESERVED_OFFENSE','Other remains available for custom reports and cannot be changed.');
  try{return await db.transaction(async c=>{
   await c.query('SELECT pg_advisory_xact_lock(7914017)');
   const before=code?(await c.query('SELECT * FROM offense_types WHERE code=$1 FOR UPDATE',[code])).rows[0]:null;
   if(code&&!before)throw new ApiError(404,'OFFENSE_NOT_FOUND','Violation not found.');
   if(before&&before.catalog_revision!==body.revision)throw new ApiError(409,'STALE_CATALOG','This violation changed. Refresh before editing.');
   const key=code||'CUSTOM_'+randomUUID().replaceAll('-','').toUpperCase();
   const after=(await c.query(`INSERT INTO offense_types(code,name,active,catalog_severity) VALUES($1,$2,$3,$4) ON CONFLICT(code) DO UPDATE SET name=$2,active=$3,catalog_severity=$4,catalog_revision=offense_types.catalog_revision+1 RETURNING *`,[key,body.name.trim(),body.active,body.severity])).rows[0];
   await c.query('INSERT INTO offense_catalog_events(id,code,actor_id,before_state,after_state) VALUES($1,$2,$3,$4,$5)',[randomUUID(),key,actor,before,after]);
   await c.query('INSERT INTO audit_logs(id,actor_id,action) VALUES($1,$2,$3)',[randomUUID(),actor,'OFFENSE_CATALOG_UPDATED']);
   return {code:key};
  });}catch(e){if(e.code==='23505')throw new ApiError(409,'DUPLICATE_OFFENSE','A violation with this name already exists.');throw e;}
 }
 return {list,save};
}
module.exports={createOffenseCatalog};
