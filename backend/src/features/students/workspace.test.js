const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID,randomBytes}=require('node:crypto');
const {readFile,readdir}=require('node:fs/promises');
const path=require('node:path');
const {Client}=require('pg');
const bcrypt=require('bcryptjs');
const {createDatabase}=require('../../database/client');
const {createApp}=require('../../app/app');

test('academic directory, validation batches, capture isolation and student case permissions',{skip:!process.env.DATABASE_URL},async t=>{
  const admin=new Client({connectionString:process.env.DATABASE_URL});await admin.connect();
  const schema='test_workspace_'+randomUUID().replaceAll('-','');await admin.query('CREATE SCHEMA '+schema);
  const url=new URL(process.env.DATABASE_URL);url.searchParams.set('options','-c search_path='+schema);
  const db=createDatabase(url.toString());let server;
  t.after(async()=>{if(server)await new Promise(r=>server.close(r));await db.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();});
  const dir=path.join(__dirname,'../../database/migrations');for(const file of(await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.query(await readFile(path.join(dir,file),'utf8'));
  const password=randomBytes(24).toString('hex'),actors={},sessions={},key=randomBytes(32).toString('hex');
  for(const role of ['ADMIN','GUARD','DISCIPLINE','REGISTRAR']){actors[role]=randomUUID();await db.query('INSERT INTO users(id,username,full_name,role,password_hash) VALUES($1,$2,$2,$3,$4)',[actors[role],role.toLowerCase(),role,await bcrypt.hash(password,4)]);}
  const origins=[];server=createApp({appOrigins:origins,adminScannerKey:key,deviceKey:randomBytes(32).toString('hex'),deviceId:'gate-01'},{db}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+server.address().port;origins.push(base);
  async function req(route,method='GET',body,role='ADMIN',extra={}){const s=sessions[role];const res=await fetch(base+'/api'+route,{method,headers:{Origin:base,...(s?{Cookie:s.cookie,'X-CSRF-Token':s.csrf}:{}),...(body?{'Content-Type':'application/json'}:{}),...extra},body:body?JSON.stringify(body):undefined});return {status:res.status,headers:res.headers,body:await res.json()};}
  for(const role of Object.keys(actors)){
    const first=await req('/auth/login','POST',{username:role.toLowerCase(),password},role);assert.equal(first.status,200);
    sessions[role]={cookie:first.headers.get('set-cookie').split(';')[0],csrf:first.body.data.csrfToken};
    assert.equal((await req('/auth/me','GET',undefined,role)).status,200);
    await db.query('DELETE FROM sessions WHERE user_id=$1',[actors[role]]);
    const stale=await req('/auth/login','POST',{username:role.toLowerCase(),password},role);assert.equal(stale.status,200);
    sessions[role]={cookie:stale.headers.get('set-cookie').split(';')[0],csrf:stale.body.data.csrfToken};
  }
  for(const role of ['ADMIN','GUARD','DISCIPLINE','REGISTRAR']){
    const response=await req('/entry-logs/scan-history?date=2026-11-19','GET',undefined,role);
    assert.equal(response.status,['ADMIN','GUARD'].includes(role)?200:403);
  }
  const unauth=await fetch(base+'/api/entry-logs/scan-history?date=2026-11-19');assert.equal(unauth.status,401);
  const catalog=(await req('/students/catalog')).body.data;assert.equal(catalog.programs.length,12);
  const businessMajors=['Marketing Management','Financial Management','Operations Management','Human Resource and Development Management','Economics'];
  assert.deepEqual(catalog.majors['Bachelor of Science in Business Management'],businessMajors);
  assert.deepEqual(catalog.majors['Bachelor of Science in Business Administration'],businessMajors);
  assert.deepEqual(catalog.majors['Bachelor of Secondary Education'],['English','Mathematics']);
  assert.equal(catalog.majors['Bachelor of Science in Information Technology'],undefined);
  const student=randomUUID(),second=randomUUID(),inactive=randomUUID();
  for(const [id,no,uid,active] of [[student,'ZZ-TARGET','12345678',true],[second,'SECOND','ABCDEF01',true],[inactive,'INACTIVE','ABCDEF02',false]])await db.query("INSERT INTO students(id,student_no,full_name,course,year_level,section,classification,rfid_uid,active) VALUES($1,$2,$2,$3,'3','F','Irregular',$4,$5)",[id,no,catalog.programs[6],uid,active]);
  for(let i=0;i<1001;i++)await db.query("INSERT INTO students(id,student_no,full_name,course,year_level) VALUES($1,$2,$2,'Legacy program','2')",[randomUUID(),'A-'+String(i).padStart(4,'0')]);
  const search=await req('/students/directory?search=ZZ-TARGET&year=3&section=F&classification=Irregular');assert.equal(search.status,200);assert.equal(search.body.data.total,1);assert.equal(search.body.data.items[0].id,student);
  assert.equal((await req('/students/directory')).body.data.total,1004);
  assert.equal((await req('/students/directory')).body.data.pageSize,25);
  for(const size of [10,20,50]){
    const result=(await req('/students/directory?pageSize='+size)).body.data;
    assert.equal(result.items.length,size);assert.equal(result.pageSize,size);assert.equal(result.pages,Math.ceil(1004/size));
  }
  for(const sortBy of ['name','studentNumber','program','yearLevel','section'])for(const sortDirection of ['asc','desc']){
    const route='/students/directory?'+new URLSearchParams({sortBy,sortDirection,pageSize:'20'});
    const first=(await req(route)).body.data,second=(await req(route+'&page=2')).body.data;
    assert.equal(first.items.length,20);assert.equal(second.items.length,20);
    assert.equal(new Set([...first.items,...second.items].map(s=>s.id)).size,40);
    assert.deepEqual((await req(route)).body.data.items.map(s=>s.id),first.items.map(s=>s.id));
  }
  assert.equal((await req('/students/directory?sortBy=name&sortDirection=desc')).body.data.items[0].studentNo,'ZZ-TARGET');
  assert.equal((await req('/students/directory?sortBy=yearLevel&sortDirection=desc')).body.data.items[0].year,'3');
  assert.equal((await req('/students/directory?page=999999&pageSize=50')).body.data.page,21);
  for(const query of ['pageSize=0','pageSize=100000','pageSize=25','sortBy=constructor','sortBy=name%3BDROP%20TABLE%20students','sortDirection=DESC','sortDirection=sideways'])assert.equal((await req('/students/directory?'+query)).status,422);
  assert.deepEqual((await req('/semesters/summary')).body.data,{semester:null,unvalidated:null});
  assert.equal((await req('/students/directory?classification=__unspecified')).body.data.total,1001);
  assert.equal((await req('/students/directory?page=0')).status,422);
  assert.equal((await req('/students/directory?search=%27%3B%20DROP%20TABLE%20students')).body.data.total,0);
  for(const role of ['GUARD','DISCIPLINE','REGISTRAR']){
    assert.equal((await req('/semesters/summary','GET',undefined,role)).status,403);
    assert.equal((await req('/violations/summary?period=month&anchor=2026-11-03','GET',undefined,role)).status,403);
    assert.equal((await req('/semesters/lookup','POST',{uid:'12345678',semesterId:randomUUID()},role)).status,403);
    assert.equal((await req('/semesters/validate-batch','POST',{},role)).status,403);
    assert.equal((await req('/admin-scanner/captures','POST',{purpose:'validation'},role)).status,403);
  }
  const sem=randomUUID();assert.equal((await req('/semesters/lookup','POST',{uid:'12345678',semesterId:sem})).body.error.code,'SEMESTER_NOT_CONFIGURED');
  await db.query('INSERT INTO semesters(id,name,active,created_by) VALUES($1,$2,true,$3)',[sem,'Test semester',actors.ADMIN]);
  assert.equal((await req('/semesters/summary')).body.data.unvalidated,2);
  const start=await req('/admin-scanner/captures','POST',{purpose:'validation'});assert.equal(start.status,201);
  assert.equal((await req('/admin-scanner/captures','POST',{})).status,409);
  const received=await req('/admin-scanner/device/scans','POST',{captureId:start.body.data.id,uid:'12345678'},null,{'X-Device-Key':key});assert.equal(received.body.data.state,'captured');
  await req('/admin-scanner/captures/'+start.body.data.id,'DELETE');
  const enrollment=await req('/admin-scanner/captures','POST',{});
  const conflict=await req('/admin-scanner/device/scans','POST',{captureId:enrollment.body.data.id,uid:'12345678'},null,{'X-Device-Key':key});assert.equal(conflict.body.data.state,'conflict');await req('/admin-scanner/captures/'+enrollment.body.data.id,'DELETE');
  assert.equal((await req('/semesters/lookup','POST',{uid:'12345678',semesterId:sem})).body.data.status,'READY');
  assert.equal((await req('/semesters/lookup','POST',{uid:'FFFFFFFF',semesterId:sem})).body.data.status,'UNREGISTERED');
  const body={requestId:randomUUID(),semesterId:sem,items:[{studentId:student,uid:'12345678'},{studentId:inactive,uid:'ABCDEF02'}]};
  const first=await req('/semesters/validate-batch','POST',body);assert.equal(first.status,200);assert.equal(first.body.data.items.find(i=>i.studentId===student).status,'VALIDATED');assert.equal(first.body.data.items.find(i=>i.studentId===inactive).status,'INACTIVE');
  assert.equal((await req('/semesters/validate-batch','POST',body)).body.data.replayed,true);
  assert.equal(first.body.data.items.find(i=>i.studentId===student).validatedBy,'admin');
  assert.equal((await req('/semesters/validate-batch','POST',{...body,items:body.items.slice(0,1)})).status,409);
  assert.equal((await req('/semesters/validate-batch','POST',{...body,requestId:randomUUID(),items:[body.items[0],body.items[0]]})).status,422);
  await db.query("UPDATE students SET rfid_uid='11112222' WHERE id=$1",[second]);
  const changed=await req('/semesters/validate-batch','POST',{requestId:randomUUID(),semesterId:sem,items:[{studentId:second,uid:'ABCDEF01'}]});assert.equal(changed.body.data.items[0].status,'CARD_CHANGED');
  const simultaneous=await Promise.all([1,2].map(()=>req('/semesters/validate-batch','POST',{requestId:randomUUID(),semesterId:sem,items:[{studentId:second,uid:'11112222'}]})));
  assert.deepEqual(simultaneous.map(r=>r.body.data.items[0].status).sort(),['ALREADY_VALIDATED','VALIDATED']);
  assert.equal((await db.query('SELECT count(*)::int n FROM semester_validations')).rows[0].n,2);
  assert.equal((await req('/semesters/summary')).body.data.unvalidated,0);
  const newSem=randomUUID();await db.query('UPDATE semesters SET active=false');await db.query('INSERT INTO semesters(id,name,active,created_by) VALUES($1,$2,true,$3)',[newSem,'Next semester',actors.ADMIN]);
  assert.equal((await req('/semesters/validate-batch','POST',{...body,requestId:randomUUID()})).body.error.code,'SEMESTER_CHANGED');
  assert.equal((await req('/semesters/validate-batch','POST',body)).body.data.replayed,true);
  for(let i=0;i<3;i++)assert.equal((await req('/violations','POST',{studentId:student,offenseCode:'OTHER',customOffense:'Test custom violation',requestId:randomUUID()},'GUARD')).status,201);
  const cases=await req('/violations/student/'+student,'GET',undefined,'DISCIPLINE');assert.equal(cases.body.data.counts.pending,3);
  assert.equal((await req('/violations/student/'+student,'GET',undefined,'GUARD')).status,403);
  await req('/violations/'+cases.body.data.records[0].id+'/clear','PATCH',{},'DISCIPLINE');
  const after=await req('/violations/student/'+student);assert.equal(after.body.data.counts.pending,2);assert.equal(after.body.data.counts.cleared,1);
  assert.equal((await req('/violations/student/'+second)).body.data.counts.total,0);
  const anchor=require('../violations/violations.validation').manilaDate();
  const overview=(await req('/violations/summary?period=week&anchor='+anchor)).body.data.overview;
  assert.equal(overview.pending,2);assert.equal(overview.reports,3);assert.equal(overview.students,1);
  assert.equal(overview.types[0].count,3);assert.equal(overview.programs[0].count,1);
  assert.equal(overview.programBasis,'current');
  await db.query("UPDATE violations SET status='DISMISSED',dismissed_at=now(),dismissed_by=$1,dismissal_reason='Test dismissal' WHERE id=$2",[actors.DISCIPLINE,cases.body.data.records[1].id]);
  const dismissed=(await req('/violations/summary?period=week&anchor='+anchor)).body.data.overview;
  assert.equal(dismissed.reports,2);assert.equal(dismissed.pending,1);assert.equal(dismissed.students,1);
  assert.equal((await req('/violations/summary?period=year&anchor='+anchor)).status,422);
  assert.equal((await req('/violations/summary?period=month&anchor=bad')).status,422);
  const ids=Array.from({length:1001},()=>randomUUID());
  await db.query("INSERT INTO violations(id,student_id,reported_by,description) SELECT unnest($1::uuid[]),$2,$3,'Legacy summary test'",[ids,second,actors.GUARD]);
  const full=(await req('/violations/summary?period=month&anchor='+anchor)).body.data.overview;
  assert.equal(full.reports,1003);assert.equal(full.students,2);assert.equal(full.types[0].count,1001);
  assert.equal(full.programs[0].count,2);
});
