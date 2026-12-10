const {randomUUID,createHash}=require('node:crypto');
const {ApiError}=require('../../shared/middleware/error-handler');
const {schoolSession}=require('./session');
const {validationPolicy}=require('../semesters/validation-policy');
const {applicableRestrictions,assertEnforcementReady}=require('../violations/entry-restrictions');

function createGateService(db,config,devices,{clock=()=>new Date()}={}) {
  // Retained for older callers; entry-only operation never reconciles presence.
  async function reconcile() {}
  async function heartbeat(state='ONLINE') {
    await db.query(`INSERT INTO gate_device_health(device_id,last_seen_at,state) VALUES($1,$2,$3)
      ON CONFLICT(device_id) DO UPDATE SET last_seen_at=EXCLUDED.last_seen_at,state=EXCLUDED.state`,[config.deviceId,clock(),state]);
    devices?.heartbeat(config.deviceId);
  }
  async function scan(input) {
    if(input.deviceId!==config.deviceId) throw new ApiError(403,'DEVICE_NOT_ALLOWED','Device is not configured.');
    const identity=[input.uid,input.occurredAt ?? null];
    if(Object.hasOwn(input,'scanMode')) identity.push(input.scanMode);
    const fingerprint=createHash('sha256').update(JSON.stringify(identity)).digest('hex');
    const result=await db.transaction(async client=> {
      await client.query('SELECT pg_advisory_xact_lock(2,hashtext($1))',[input.deviceId+':'+input.eventId]);
      const prior=(await client.query('SELECT uid,result,request_hash,occurred_at_device FROM scan_events WHERE device_id=$1 AND event_id=$2',[input.deviceId,input.eventId])).rows[0];
      if(prior) {
        const legacyTime=prior.occurred_at_device?new Date(prior.occurred_at_device).toISOString():null;
        if(prior.uid!==input.uid || (prior.request_hash ? prior.request_hash!==fingerprint : Object.hasOwn(input,'scanMode')||legacyTime!==(input.occurredAt??null))) throw new ApiError(409,'EVENT_CONFLICT','Event ID already belongs to different scan data.');
        return {...prior.result,duplicate:true};
      }
      await assertEnforcementReady(client,config);
      // A scan must observe enrollment and semester from the same activation state.
      await client.query('SELECT pg_advisory_xact_lock_shared(7914002)');
      const student=(await client.query('SELECT id,full_name,active FROM students WHERE rfid_uid=$1 FOR UPDATE',[input.uid])).rows[0];
      const now=clock(),session=schoolSession(now,config);
      let direction=null;
      let restrictions=[];
      let response={eventId:input.eventId,eventType:null,result:'ID_NOT_REGISTERED',status:'unknown',message:'ID NOT REGISTERED',receivedAt:now.toISOString(),duplicate:false,notices:[],scanMode:'ENTRY_ONLY_V1'};
      if(input.scanMode!=='ENTRY_ONLY_V1') {
        response={...response,result:'LEGACY_SCAN_REVIEW',status:'blocked',message:'LEGACY SCAN - PLEASE SEE GUARD AND RESCAN'};
      } else if(student) {
        const last=(await client.query('SELECT scanned_at FROM entry_logs WHERE student_id=$1 ORDER BY scanned_at DESC LIMIT 1',[student.id])).rows[0];
        const occurred=input.occurredAt ? new Date(input.occurredAt) : null;
        const delayed=input.occurredAt===null || (occurred && (now-occurred > (config.gateMaxDelaySeconds || 15)*1000 || occurred-now>5000));
        const setResult=(result,message,status='blocked')=> {response={...response,result,message,status};};
        if(delayed) {
          setResult('DELAYED_SCAN_REVIEW','DELAYED SCAN - PLEASE SEE GUARD');
        } else if(last && now-new Date(last.scanned_at)<(config.gateDuplicateSeconds || 5)*1000) {
          setResult('DUPLICATE_SCAN','CARD ALREADY READ','ignored');
        } else {
          if(!student.active) setResult('ENTRY_REJECTED_INACTIVE','Not enrolled in the current semester. Please see the Guard.');
          else if(!session.open) setResult('SESSION_CLOSED','OUTSIDE SCHOOL HOURS - SEE GUARD');
          else {
            const semester=(await client.query('SELECT id,name FROM semesters WHERE active')).rows[0];
            if(!semester) setResult('SEMESTER_NOT_CONFIGURED','SCHOOL SEMESTER NOT CONFIGURED');
            else {
              response.semesterId=semester.id;
              if(config.disciplinaryEnforcementEnabled)restrictions=await applicableRestrictions(client,student.id,now);
              if(restrictions.length){setResult('ENTRY_REJECTED_RESTRICTION','Please see the Guard for assistance.');}
              else{
              const policy=await validationPolicy(client,semester);
              const validated=!policy.validationRequired || (await client.query('SELECT 1 FROM semester_validations WHERE student_id=$1 AND semester_id=$2 AND uid=$3',[student.id,semester.id,input.uid])).rowCount;
              const alert=(await client.query(`SELECT 1 FROM violations v WHERE student_id=$1 AND status='ACTIVE'
                AND COALESCE(to_jsonb(v)->>'classification','LEGACY')<>'NON_VIOLATION'
                AND (COALESCE(to_jsonb(v)->>'classification','LEGACY') IN ('LEGACY','VIOLATION')
                  OR to_jsonb(v)->>'contact_state'='REQUIRED') LIMIT 1`,[student.id])).rowCount;
              if(!validated) response.notices.push('ID_NOT_VALIDATED');
              if(alert) response.notices.push('REPORT_TO_OFFICE');
              direction='IN'; setResult(response.notices.length ? 'ENTRY_RECORDED_WITH_NOTICE':'ENTRY_RECORDED',alert?'PLEASE REPORT TO OFFICE':!validated?'ID NOT VALIDATED - SEE OFFICE':'ENTRY RECORDED',response.notices.length?'alert':'ok');
              }
            }
          }
        }
        if(direction) response.displayName=student.full_name.split(/\s+/)[0];
      }
      response.eventType=direction==='IN'?'ENTRY':null;
      response.type=direction;
      const scanId=randomUUID();
      // Allocate ordered stream positions only after all decision locks are held.
      await client.query('SELECT pg_advisory_xact_lock(7914003)');
      await client.query(`INSERT INTO scan_events(id,device_id,event_id,uid,result,received_at,student_id,occurred_at_device,request_hash)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[scanId,input.deviceId,input.eventId,input.uid,response,now,student?.id||null,input.occurredAt||null,fingerprint]);
      if(restrictions.length){
        // Audit id equals scan id for indexed lookup. Structured target stays staff-only.
        await client.query('INSERT INTO audit_logs(id,action,target_id,created_at) VALUES($1,$2,$3,$4)',
          [scanId,'GATE_ENTRY_DENIED',JSON.stringify({scanId,studentId:student.id,restrictions}),now]);
      }
      if(direction) {
        const row=(await client.query('INSERT INTO entry_logs(id,student_id,scan_id,device_id,direction,scanned_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[randomUUID(),student.id,scanId,input.deviceId,direction,now])).rows[0];
        await client.query('INSERT INTO sync_outbox(id,entity_type,entity_id,payload) VALUES($1,$2,$3,$4)',[randomUUID(),'entry_logs',row.id,row]);
      }
      return response;
    });
    // A health write failure must not turn a committed scan into a lost result.
    await heartbeat(input.scanMode==='ENTRY_ONLY_V1'?'ONLINE':'DEGRADED').catch(()=>{});
    if(config.gateLogEvents) console.info(JSON.stringify({scope:'GATE',deviceId:input.deviceId,eventId:input.eventId,result:result.result,eventType:result.eventType,duplicate:result.duplicate}));
    return result;
  }
  async function correct() {
    throw new ApiError(410,'PRESENCE_TRACKING_RETIRED','Presence tracking is retired. Historical records remain read-only.');
  }
  return {scan,correct,reconcile,heartbeat};
}
module.exports={createGateService};
