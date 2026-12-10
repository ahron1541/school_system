const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {readFile,readdir}=require('node:fs/promises');
const path=require('node:path');
const {Client}=require('pg');
const {createDatabase}=require('../../database/client');
const {validationPolicy}=require('./validation-policy');
const {createRosterService}=require('./roster.service');
const {createGateService}=require('../gate/gate.service');
const {createGuardService}=require('../guard/guard.service');
const {createValidationWorkspace}=require('../gate/validation-workspace');

test('Midyear exemption follows the catalog, not a misleading display name',async()=>{
  const db={query:async sql=>({rows:sql.includes('to_regclass')?[{present:true}]:[{term:'First Semester'}]})};
  assert.equal((await validationPolicy(db,{id:'test',name:'Midyear'})).validationRequired,true);
  const legacy={query:async()=>({rows:[{present:null}]})};
  assert.equal((await validationPolicy(legacy,{name:'Summer Semester'})).validationRequired,false);
  assert.equal((await validationPolicy(legacy,{name:'First Semester'})).validationRequired,true);
});

test('Midyear skips validation only; missing current roster produces guard and public notifications',{skip:!process.env.DATABASE_URL},async t=>{
  const root=new Client({connectionString:process.env.DATABASE_URL});await root.connect();
  const schema='test_midyear_'+randomUUID().replaceAll('-','');await root.query('CREATE SCHEMA '+schema);
  const url=new URL(process.env.DATABASE_URL);url.searchParams.set('options','-c search_path='+schema);
  const db=createDatabase(url.toString());
  t.after(async()=>{await db.close();await root.query('DROP SCHEMA '+schema+' CASCADE');await root.end();});
  const dir=path.join(__dirname,'../../database/migrations');
  for(const file of(await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.query(await readFile(path.join(dir,file),'utf8'));
  await db.query(await readFile(path.join(__dirname,'../../database/proposals/012_mis_semester_rosters.sql'),'utf8'));
  const actor=randomUUID();await db.query("INSERT INTO users(id,username,full_name,role,password_hash) VALUES($1,'policy.test','Policy Test','ADMIN','test')",[actor]);
  const roster=createRosterService(db),csv=await readFile(path.join(__dirname,'../../../../tests/fixtures/semester-rosters/first-semester-2026-2027.csv'),'utf8');
  async function activate(term,csvText){
    const semester=await roster.create({term,academicYear:'2026-2027'},actor);
    const preview=await roster.preview(semester.id,{csv:csvText,mode:'complete'},actor);
    await roster.confirm(semester.id,{previewId:preview.previewId,acknowledge:true},actor);
    const review=await roster.activationPreview(semester.id);
    await roster.activate(semester.id,{fingerprint:review.fingerprint,acknowledge:true},actor);
    return semester;
  }
  const first=await activate('First Semester',csv);
  const student=(await db.query("UPDATE students SET rfid_uid='AABBCCDD' WHERE student_no='202603581' RETURNING id")).rows[0];
  await db.query("INSERT INTO semester_validations(student_id,semester_id,uid,validated_by) VALUES($1,$2,'AABBCCDD',$3)",[student.id,first.id,actor]);
  const midyear=await activate('Midyear',csv);
  let now=new Date();
  const config={gateEnabled:true,deviceId:'gate-01',schoolSessionStart:'00:00',schoolSessionEnd:'23:59',gateDuplicateSeconds:1};
  const gate=createGateService(db,config,null,{clock:()=>now});
  const scan=()=>gate.scan({uid:'AABBCCDD',deviceId:'gate-01',eventId:randomUUID(),occurredAt:now.toISOString(),scanMode:'ENTRY_ONLY_V1'});
  assert.equal((await scan()).result,'ENTRY_RECORDED');
  assert.equal((await db.query('SELECT count(*)::int n FROM semester_validations WHERE semester_id=$1',[midyear.id])).rows[0].n,0);
  const workspace=createValidationWorkspace(db);
  await assert.rejects(workspace.lookup({uid:'AABBCCDD',semesterId:midyear.id}),{code:'VALIDATION_NOT_REQUIRED'});
  await assert.rejects(workspace.batch({requestId:randomUUID(),semesterId:midyear.id,items:[{studentId:student.id,uid:'AABBCCDD'}]},actor),{code:'VALIDATION_NOT_REQUIRED'});
  await db.query("INSERT INTO violations(id,student_id,reported_by,description) VALUES($1,$2,$3,'Fictional office referral')",[randomUUID(),student.id,actor]);
  now=new Date(+now+2000);assert.deepEqual((await scan()).notices,['REPORT_TO_OFFICE']);
  const missing=csv.split('\n').filter(line=>!line.startsWith('202603581,')).join('\n');
  const second=await activate('Second Semester',missing);
  now=new Date(+now+2000);const denied=await scan();
  assert.equal(denied.result,'ENTRY_REJECTED_INACTIVE');assert.equal(denied.eventType,null);
  assert.match(denied.message,/Not enrolled in the current semester/);
  const guard=createGuardService(db,config,null);
  assert.equal((await guard.latest()).scan.result,'ENTRY_REJECTED_INACTIVE');
  assert.equal((await guard.latest(true)).scan.result,'NOT ENROLLED');
  const preview=await roster.preview(second.id,{csv,mode:'update'},actor);
  await roster.confirm(second.id,{previewId:preview.previewId,acknowledge:true},actor);
  now=new Date(+now+2000);assert.ok((await scan()).notices.includes('ID_NOT_VALIDATED'));
  assert.equal((await db.query('SELECT rfid_uid FROM students WHERE id=$1',[student.id])).rows[0].rfid_uid,'AABBCCDD');
  assert.equal((await db.query('SELECT count(*)::int n FROM violations WHERE student_id=$1',[student.id])).rows[0].n,1);
});
