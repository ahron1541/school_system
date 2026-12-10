const {randomUUID,createHash}=require('node:crypto');
const {ApiError}=require('../../shared/middleware/error-handler');
const {decisionReference}=require('./offense-reference');
const {validateSuspensionDates}=require('./decision-dates');
const {officeDate}=require('./office-deadline');
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const judgments=['CLEARED','COMMUNITY_SERVICE','SUSPENDED','MISDEMEANOR','REPORTED','CONTESTED','OTHER'];
const fail=(status,code,message)=>{throw new ApiError(status,code,message);};
async function available(client){
  return (await client.query("SELECT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='violations'::regclass AND attname='case_version' AND NOT attisdropped) AS ready")).rows[0].ready;
}
function contactDeadline(at){
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila'}).format(new Date(at));
  const day=new Date(date+'T00:00:00Z');day.setUTCDate(day.getUTCDate()+7);
  while(![1,2,3,4].includes(day.getUTCDay()))day.setUTCDate(day.getUTCDate()+1);
  return new Date(day.toISOString().slice(0,10)+'T17:00:00+08:00').toISOString();
}
const view=row=>({version:row.case_version,classification:row.classification,severity:row.severity,judgment:row.judgment,
  offenseCode:row.assessed_offense_code,customOffense:row.assessed_custom_offense,customJudgment:row.custom_judgment,assignedDays:row.assigned_days,
  remarks:row.decision_remarks,status:row.status,contactState:row.contact_state,originalDeadline:row.original_deadline,
  effectiveDeadline:row.effective_deadline,visitedAt:row.office_visited_at,visitedBy:row.office_visited_by,referralReviewedAt:row.referral_reviewed_at});
function extendDeadline(deadline,now,days=3){
  const base=new Date(Math.max(new Date(deadline).getTime(),new Date(now).getTime()));
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila'}).format(base);
  const day=new Date(date+'T00:00:00Z');
  for(let added=0;added<days;){day.setUTCDate(day.getUTCDate()+1);if([1,2,3,4].includes(day.getUTCDay()))added++;}
  return new Date(day.toISOString().slice(0,10)+'T17:00:00+08:00').toISOString();
}
function createDisciplinaryWorkflow(db,{enabled=false,extensionLimit=null,extensionBase=null,enforcementEnabled=false}={}){
  const extensionsEnabled=Number.isInteger(extensionLimit)&&extensionLimit>0&&extensionBase==='later';
  async function ready(client=db){return enabled&&await available(client);}
  async function get(id){
    if(!uuid.test(id))fail(422,'INVALID_ID','Invalid case ID.');
    if(!await ready())return {enabled:false,setupRequired:enabled};
    const row=(await db.query('SELECT * FROM violations WHERE id=$1',[id])).rows[0];
    if(!row)fail(404,'CASE_NOT_FOUND','Case not found.');
    const events=(await db.query(`SELECT e.id,e.action,e.reason,e.created_at AS at,u.full_name AS author,e.before_state AS before,e.after_state AS after
      FROM disciplinary_case_events e JOIN users u ON u.id=e.actor_id WHERE e.case_id=$1 ORDER BY e.created_at DESC,e.id DESC LIMIT 100`,[id])).rows;
    const restrictions=(await db.query(`SELECT id,type,starts_at AS "startsAt",ends_at AS "endsAt",released_at AS "releasedAt",reason,release_reason AS "releaseReason",
      CASE WHEN released_at IS NOT NULL THEN 'Released' WHEN ends_at<=now() THEN 'Expired' WHEN starts_at>now() THEN 'Scheduled' ELSE 'Active' END AS state
      FROM disciplinary_restrictions WHERE case_id=$1 ORDER BY imposed_at DESC,id`,[id])).rows;
    const extensionCount=Number((await db.query("SELECT count(*) FROM disciplinary_case_events WHERE case_id=$1 AND action='extension'",[id])).rows[0].count);
    return {enabled:true,...view(row),reportedOffenseCode:row.offense_code,reportedCustomOffense:row.custom_offense,reportedDescription:row.description,events,restrictions,enforcementEnabled,extensionsEnabled,extensionLimit:extensionsEnabled?extensionLimit:null,
      extensionCount,canExtend:extensionsEnabled&&extensionCount<extensionLimit&&row.status==='ACTIVE'&&row.contact_state==='REQUIRED'&&!row.office_visited_at};
  }
  async function initialize(client,id,actor,selectedDeadline){
    const active=await ready(client);
    if(!active&&!selectedDeadline)return;
    const role=(await client.query('SELECT role FROM users WHERE id=$1',[actor])).rows[0]?.role;
    // Direct officer/admin reports have no automatic deadline until their policy is approved.
    const due=role==='GUARD'?officeDate(selectedDeadline,(await client.query('SELECT now() AS at')).rows[0].at):null;
    if(active)await client.query("UPDATE violations SET classification='UNREVIEWED',contact_state=$2,original_deadline=$3,effective_deadline=$3 WHERE id=$1",[id,due?'REQUIRED':'LEGACY',due]);
    else if(due)await client.query("UPDATE violations SET contact_state='REQUIRED',original_deadline=$2,effective_deadline=$2 WHERE id=$1",[id,due]);
  }
  async function act(id,body,actor,action){
    if(!uuid.test(id)||!body||!uuid.test(body.requestId||'')||!Number.isSafeInteger(body.version)||body.version<0)fail(422,'INVALID_ACTION','Reload the case and try again.');
    const allowed=action==='decision'?['requestId','version','remarks','judgment','severity','offenseCode','customOffense','customJudgment','assignedDays','assignedHours','completed','suspensionStart','suspensionEnd','confirmOfficeVisit']:action==='release-suspension'?['requestId','version','remarks','restrictionId']:action==='extension'?['requestId','version','remarks','newDeadline']:['requestId','version','remarks'];
    if(Object.keys(body).some(key=>!allowed.includes(key)))fail(422,'INVALID_ACTION','Unexpected action fields.');
    if(body.confirmOfficeVisit!==undefined&&typeof body.confirmOfficeVisit!=='boolean')fail(422,'INVALID_ACTION','Office visit confirmation must be true or false.');
    let remarks=typeof body.remarks==='string'?body.remarks.trim():'';
    if(!remarks||remarks.length>2000)fail(422,'REMARK_REQUIRED','Enter a reason of 1-2000 characters.');
    if(action==='decision'&&body.judgment==='COMMUNITY_SERVICE'){
      if(!Number.isSafeInteger(body.assignedHours)||body.assignedHours<1||body.assignedHours>2147483647)fail(422,'INVALID_HOURS','Enter community-service hours as a positive whole number.');
      remarks='Community service: '+body.assignedHours+' hours.\n'+remarks;
      if(remarks.length>2000)fail(422,'REMARK_REQUIRED','Shorten the remarks to leave room for the community-service hours.');
    }
    const fingerprint=createHash('sha256').update(JSON.stringify([id,action,Object.keys(body).sort().map(k=>[k,body[k]])])).digest('hex');
    return db.transaction(async client=>{
      if(!await ready(client))fail(503,'WORKFLOW_NOT_ENABLED','The disciplinary workflow is not enabled.');
      const user=(await client.query('SELECT role,active FROM users WHERE id=$1',[actor])).rows[0];
      if(!user?.active||user.role!==(action==='extension'?'GUARD':'DISCIPLINE'))fail(403,'FORBIDDEN','Your role cannot perform this case action.');
      await client.query('SELECT pg_advisory_xact_lock(12,hashtext($1))',[actor+':'+body.requestId]);
      const prior=(await client.query('SELECT fingerprint,after_state FROM disciplinary_case_events WHERE actor_id=$1 AND request_id=$2',[actor,body.requestId])).rows[0];
      if(prior){if(prior.fingerprint!==fingerprint)fail(409,'ACTION_CONFLICT','This request was already used for a different action.');return {duplicate:true,...prior.after_state};}
      const student=(await client.query('SELECT student_id FROM violations WHERE id=$1',[id])).rows[0];
      if(!student)fail(404,'CASE_NOT_FOUND','Case not found.');
      await client.query('SELECT id FROM students WHERE id=$1 FOR UPDATE',[student.student_id]);
      const row=(await client.query('SELECT * FROM violations WHERE id=$1 FOR UPDATE',[id])).rows[0];
      if(row.case_version!==body.version)fail(409,'CASE_CHANGED','This case changed. Reload it before continuing.');
      if(row.status!=='ACTIVE')fail(409,'CASE_CLOSED','This case is already closed.');
      const before=view(row);
      before.restrictions=(await client.query('SELECT * FROM disciplinary_restrictions WHERE case_id=$1 ORDER BY id',[id])).rows;
      if(action==='release-suspension'){
        if(!uuid.test(body.restrictionId||''))fail(422,'INVALID_RESTRICTION','Select a suspension.');
        const released=await client.query('UPDATE disciplinary_restrictions SET released_at=now(),released_by=$3,release_reason=$4 WHERE id=$1 AND case_id=$2 AND released_at IS NULL RETURNING id',[body.restrictionId,id,actor,remarks]);
        if(!released.rowCount)fail(409,'RESTRICTION_CHANGED','This suspension is no longer available for release.');
      }else if(action==='approve-referral'){
        const due=(await client.query("SELECT 1 FROM violations WHERE id=$1 AND contact_state='REQUIRED' AND effective_deadline<=now() AND office_visited_at IS NULL AND referral_reviewed_at IS NULL",[id])).rowCount;
        if(!due)fail(409,'REFERRAL_UNAVAILABLE','Only an unreviewed overdue contact requirement can be approved.');
        await client.query('UPDATE violations SET referral_reviewed_at=now(),referral_reviewed_by=$2 WHERE id=$1',[id,actor]);
      }else if(action==='extension'){
        if(!extensionsEnabled)fail(409,'EXTENSION_POLICY_REQUIRED','The extension limit and counting rule must be approved before extensions are enabled.');
        if(row.contact_state!=='REQUIRED'||!row.effective_deadline||row.office_visited_at)fail(409,'CONTACT_NOT_REQUIRED','This case has no outstanding deadline to extend.');
        const count=Number((await client.query("SELECT count(*) FROM disciplinary_case_events WHERE case_id=$1 AND action='extension'",[id])).rows[0].count);
        if(count>=extensionLimit)fail(409,'EXTENSION_LIMIT','This case has reached its approved extension limit.');
        const now=(await client.query('SELECT now() AS at')).rows[0].at;
        await client.query('UPDATE violations SET effective_deadline=$2 WHERE id=$1',[id,officeDate(body.newDeadline,now,row.effective_deadline)]);
      }else if(action==='office-contact'){
        if(row.office_visited_at)fail(409,'VISIT_RECORDED','The office visit is already recorded.');
        await client.query("UPDATE violations SET contact_state='SATISFIED',office_visited_at=now(),office_visited_by=$2 WHERE id=$1",[id,actor]);
      }else if(action==='complete'){
        if(!row.office_visited_at)fail(409,'OFFICE_VISIT_REQUIRED','Record the student\'s actual office visit before completing this case.');
        if(!['COMMUNITY_SERVICE','MISDEMEANOR','SUSPENDED','OTHER'].includes(row.judgment))fail(409,'DECISION_REQUIRED','Choose an applicable judgment before completing the case.');
        if((await client.query('SELECT 1 FROM disciplinary_restrictions WHERE case_id=$1 AND released_at IS NULL AND ends_at>now()',[id])).rowCount)fail(409,'SUSPENSION_ACTIVE','Release the suspension explicitly or wait until it expires before completing the case.');
        await client.query("UPDATE violations SET status='CLEARED',cleared_by=$2,cleared_at=now() WHERE id=$1",[id,actor]);
      }else if(action==='decision'){
        // Explicit visit confirmation and decision share the same transaction and audit snapshot.
        if(body.confirmOfficeVisit===true&&!row.office_visited_at){
          const visit=(await client.query("UPDATE violations SET contact_state='SATISFIED',office_visited_at=now(),office_visited_by=$2 WHERE id=$1 RETURNING office_visited_at",[id,actor])).rows[0];
          row.office_visited_at=visit.office_visited_at;
        }
        if(!judgments.includes(body.judgment)||!['MINOR','MAJOR'].includes(body.severity))fail(422,'INVALID_DECISION','Choose a supported judgment and severity.');
        if((await client.query('SELECT 1 FROM disciplinary_restrictions WHERE case_id=$1 AND released_at IS NULL AND ends_at>now()',[id])).rowCount)fail(409,'SUSPENSION_ACTIVE','Release the existing suspension before changing its judgment.');
        if(body.judgment==='SUSPENDED'){
          const now=(await client.query('SELECT now() AS at')).rows[0].at;
          validateSuspensionDates(body.suspensionStart,body.suspensionEnd,now);
          await client.query("INSERT INTO disciplinary_restrictions(id,case_id,student_id,type,starts_at,ends_at,imposed_by,reason) VALUES($1,$2,$3,'FORMAL_SUSPENSION',$4,$5,$6,$7)",[randomUUID(),id,row.student_id,body.suspensionStart,body.suspensionEnd,actor,remarks]);
        }
        const closing=['CLEARED','REPORTED','CONTESTED'].includes(body.judgment)||(body.judgment==='OTHER'&&body.completed===true);
        if(closing&&!row.office_visited_at)fail(409,'OFFICE_VISIT_REQUIRED','The student must visit the office before this decision can close the case.');
        if(body.judgment==='OTHER'&&(typeof body.completed!=='boolean'||typeof body.customJudgment!=='string'||body.customJudgment.trim().length<3||body.customJudgment.length>160))fail(422,'INVALID_OTHER','Enter the custom judgment and choose Pending or Completed.');
        // Community-service hours are recorded in decision remarks, not as a timed restriction.
        if(typeof body.offenseCode!=='string'||!(await client.query('SELECT 1 FROM offense_types WHERE code=$1 AND active',[body.offenseCode])).rowCount)fail(422,'INVALID_OFFENSE','Choose an available violation category.');
        if(body.offenseCode==='OTHER'&&(typeof body.customOffense!=='string'||body.customOffense.trim().length<3||body.customOffense.length>160))fail(422,'INVALID_OFFENSE','Describe the assessed violation in 3-160 characters.');
        await client.query(`UPDATE violations SET severity=$2,judgment=$3,classification=$4,assessed_offense_code=$5,assessed_custom_offense=$6,
          custom_judgment=$7,assigned_days=$8,decision_remarks=$9,decision_by=$10,decision_at=now(),status=$11,
          cleared_by=CASE WHEN $12 THEN $10::uuid ELSE NULL END,cleared_at=CASE WHEN $12 THEN now() ELSE NULL END,
          contact_state=CASE WHEN $3 IN ('REPORTED','CONTESTED') THEN 'RETIRED' ELSE contact_state END WHERE id=$1`,
        [id,body.severity,body.judgment,['REPORTED','CONTESTED'].includes(body.judgment)?'NON_VIOLATION':'VIOLATION',body.offenseCode,body.offenseCode==='OTHER'?body.customOffense.trim():null,
          body.judgment==='OTHER'?body.customJudgment.trim():null,null,remarks,actor,closing?'CLEARED':'ACTIVE',closing]);
      }else fail(422,'INVALID_ACTION','Unsupported case action.');
      const updated=(await client.query('UPDATE violations SET case_version=case_version+1 WHERE id=$1 RETURNING *',[id])).rows[0],after=view(updated);
      after.restrictions=(await client.query('SELECT * FROM disciplinary_restrictions WHERE case_id=$1 ORDER BY id',[id])).rows;
      if(action==='decision'){
        after.referenceAssessment=decisionReference(body);
        const catalog=(await client.query("SELECT name,to_jsonb(offense_types)->>'catalog_severity' AS severity FROM offense_types WHERE code=$1",[body.offenseCode])).rows[0];
        after.referenceAssessment.offenseName=catalog.name;
        if(catalog.severity)Object.assign(after.referenceAssessment,{referenceSeverity:catalog.severity,referenceSource:'School-managed violation catalog',policyReviewRequired:false,overridesReference:catalog.severity!==body.severity});
      }
      await client.query('INSERT INTO disciplinary_case_events(id,case_id,actor_id,request_id,fingerprint,action,reason,before_state,after_state) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[randomUUID(),id,actor,body.requestId,fingerprint,action,remarks,before,after]);
      await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[randomUUID(),actor,'DISCIPLINE_'+action.toUpperCase(),id]);
      await client.query('INSERT INTO sync_outbox(id,entity_type,entity_id,payload) VALUES($1,$2,$3,$4)',[randomUUID(),'violations',id,updated]);
      return {duplicate:false,...after};
    });
  }
  async function notifications(actor){
    if(!await ready())return {records:[],total:0};
    const user=(await db.query('SELECT role FROM users WHERE id=$1',[actor])).rows[0];
    if(user?.role!=='DISCIPLINE')return {records:[],total:0};
    const records=(await db.query(`SELECT e.id,e.case_id AS "caseId",e.reason,e.created_at AS at,u.full_name AS author,s.full_name AS name,
      e.after_state->>'effectiveDeadline' AS deadline,count(*) OVER()::int AS total
      FROM disciplinary_case_events e JOIN violations v ON v.id=e.case_id JOIN students s ON s.id=v.student_id JOIN users u ON u.id=e.actor_id
      WHERE e.action='extension' AND NOT EXISTS(SELECT 1 FROM disciplinary_event_reads r WHERE r.event_id=e.id AND r.user_id=$1)
      ORDER BY e.created_at DESC,e.id DESC LIMIT 50`,[actor])).rows;
    return {records,total:records[0]?.total||0};
  }
  async function readNotification(id,actor){
    if(!uuid.test(id))fail(422,'INVALID_ID','Invalid notification.');
    if(!await ready())fail(503,'WORKFLOW_NOT_ENABLED','Workflow unavailable.');
    await db.query("INSERT INTO disciplinary_event_reads(event_id,user_id) SELECT e.id,$2 FROM disciplinary_case_events e JOIN users u ON u.id=$2 WHERE e.id=$1 AND e.action='extension' AND u.role='DISCIPLINE' ON CONFLICT DO NOTHING",[id,actor]);
  }
  return {enabled,get,act,initialize,ready,notifications,readNotification};
}
module.exports={createDisciplinaryWorkflow,contactDeadline,extendDeadline,available};
