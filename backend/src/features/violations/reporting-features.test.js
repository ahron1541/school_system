const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {readdir,readFile}=require('node:fs/promises');
const path=require('node:path');
const {Client}=require('pg');
const {createDatabase}=require('../../database/client');
const {boundedRange,periodRange,rankings,createDisciplinaryReports}=require('./disciplinary-reports');
const {createOffenseCatalog}=require('./offense-catalog');

test('inclusive Manila ranges, leap days, weeks, future and malformed dates',()=>{
 assert.deepEqual(boundedRange('2024-02-29','2024-02-29','2026-12-01'),{from:'2024-02-29',to:'2024-02-29',exclusiveEnd:'2024-03-01'});
 assert.equal(periodRange('week','2026-11-01').from,'2026-10-26');
 for(const [from,to]of [['2026-02-29','2026-03-01'],['2026-12-02','2026-12-02'],['2026-11-02','2026-11-01'],['bad','2026-11-01']])assert.throws(()=>boundedRange(from,to,'2026-12-01'),{status:422});
 assert.deepEqual(rankings([{counted:true,course:'A',studentId:'1'},{counted:true,course:'B',studentId:'2'},{counted:false,course:'C',studentId:'3'}],'course').map(r=>r.rank),[1,1]);
});

test('independent semester/date filters, creation snapshots, historical preservation and permissions',{skip:!process.env.DATABASE_URL},async t=>{
 const admin=new Client({connectionString:process.env.DATABASE_URL});await admin.connect();
 const schema='test_reporting_'+randomUUID().replaceAll('-','');await admin.query('CREATE SCHEMA '+schema);
 const url=new URL(process.env.DATABASE_URL);url.searchParams.set('options','-c search_path='+schema);
 const db=createDatabase(url.toString());
 t.after(async()=>{await db.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();});
 const dir=path.join(__dirname,'../../database/migrations');
 for(const file of(await readdir(dir)).filter(f=>f.endsWith('.sql')&&f!=='018_violation_semester.sql').sort())await db.query(await readFile(path.join(dir,file),'utf8'));
 await db.query(await readFile(path.join(dir,'../proposals/012_mis_semester_rosters.sql'),'utf8'));
 const actor=randomUUID(),student=randomUUID(),semester=randomUUID(),second=randomUUID();
 await db.query("INSERT INTO users(id,username,full_name,password_hash,role) VALUES($1,'report_fixture','Fictional Admin','unused','ADMIN')",[actor]);
 await db.query("INSERT INTO students(id,student_no,full_name,course,year_level) VALUES($1,'FIXTURE-ONLY','Fictional Student','CURRENT PROGRAM','4')",[student]);
 await db.query("INSERT INTO semesters(id,name,active,created_by) VALUES($1,'Fictional first',false,$3),($2,'Fictional second',false,$3)",[semester,second,actor]);
 const legacy=randomUUID();
 await db.query("INSERT INTO violations(id,student_id,reported_by,description,created_at) VALUES($1,$2,$3,'Historical fixture','2024-01-01T00:00:00+08:00')",[legacy,student,actor]);
 const before=(await db.query('SELECT * FROM violations WHERE id=$1',[legacy])).rows[0];
 await db.query(await readFile(path.join(dir,'018_violation_semester.sql'),'utf8'));
 const after=(await db.query('SELECT * FROM violations WHERE id=$1',[legacy])).rows[0];
 assert.equal(after.semester_id,null);delete after.semester_id;assert.deepEqual(after,before);
 const catalog=createOffenseCatalog(db),reports=createDisciplinaryReports(db);
 // Obsolete configuration must not assign historical reports, even with overlapping dates.
 await db.query("INSERT INTO reporting_periods(semester_id,starts_on,ends_on,updated_by) VALUES($1,'2024-01-01','2026-12-31',$3),($2,'2024-01-01','2026-12-31',$3)",[semester,second,actor]);
 assert.ok((await reports.options()).semesters.every(s=>!('from' in s)&&!('to' in s)));
 await db.query("INSERT INTO student_semester_records(semester_id,student_id,full_name,course,major,year_level,section,classification,source) VALUES($1,$2,'Fictional Student','HISTORICAL PROGRAM','Test major','3','A','REGULAR','MIS')",[semester,student]);
 const ids=[];
 for(const [at,classification,status]of [['2025-01-31T15:59:59Z','VIOLATION','ACTIVE'],['2025-01-31T16:00:00Z','VIOLATION','CLEARED'],['2025-02-01T15:59:59Z','UNREVIEWED','ACTIVE'],['2025-02-01T16:00:00Z','NON_VIOLATION','CLEARED']]){
  const id=randomUUID();ids.push(id);
  await db.query('INSERT INTO violations(id,student_id,reported_by,description,offense_code,created_at,classification,status,severity,semester_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[id,student,actor,'Original immutable report','NO_ID',at,classification,status,'MINOR',semester]);
 }
 const day=await reports.report({period:'custom',from:'2025-02-01',to:'2025-02-01'});
 assert.deepEqual(day.records.map(r=>r.id).sort(),ids.slice(1,3).sort());
 assert.equal(day.metrics.counted,1);assert.equal(day.historicalGaps,0);
 assert.equal(day.records[0].course,'HISTORICAL PROGRAM');
 assert.equal((await reports.report({period:'all',semester,course:['CURRENT PROGRAM']})).records.length,0);
 assert.equal((await reports.report({period:'all',semester,course:['HISTORICAL PROGRAM','OTHER'],year:['3'],student:[student]})).records.length,4);
 assert.equal((await reports.report({period:'all',semester,status:['REPORTED']})).records.length,1);
 assert.equal((await reports.report({period:'custom',from:'2025-02-01',to:'2025-02-01',semester})).records.length,2);
 assert.equal((await reports.report({period:'custom',from:'2025-02-01',to:'2025-02-01',semester:second})).records.length,0);
 assert.equal((await reports.report({period:'all'})).records.length,5);
 const unassigned=await reports.report({period:'all',semester:'unassigned'});
 assert.deepEqual(unassigned.records.map(r=>r.id),[legacy]);
 assert.equal(unassigned.records[0].academicSource,'Semester not assigned');assert.equal(unassigned.records[0].course,null);
 assert.equal(unassigned.range.from,null);
 for(const value of ['invalid',randomUUID(),[semester,second]])await assert.rejects(reports.report({period:'all',semester:value}),{status:422});
 await assert.rejects(reports.report({period:'custom',from:'2025-01-01',to:'2025-01-01',severity:'INVALID'}),{status:422});
 const historic=(await db.query('SELECT offense_name_snapshot,description,severity FROM violations WHERE id=$1',[ids[0]])).rows[0];
 await assert.rejects(catalog.save(null,null,actor),{status:422});
 await assert.rejects(catalog.save('OTHER',{name:'Changed Other',severity:'MINOR',active:true,revision:1},actor),{status:422});
 await catalog.save('NO_ID',{name:'New fixture name',severity:'MAJOR',active:false,revision:1},actor);
 assert.deepEqual((await db.query('SELECT offense_name_snapshot,description,severity FROM violations WHERE id=$1',[ids[0]])).rows[0],historic);
 await assert.rejects(catalog.save('NO_ID',{name:'Stale change',severity:'MINOR',active:true,revision:1},actor),{status:409});
 const custom=await catalog.save(null,{name:'Fictional catalog entry',severity:'MINOR',active:true},actor);
 assert.ok((await catalog.list()).some(r=>r.code===custom.code&&r.severity==='MINOR'));
 await assert.rejects(catalog.save(null,{name:'fictional catalog entry',severity:'MAJOR',active:true},actor),{status:409});
 await db.query('DELETE FROM student_semester_records WHERE student_id=$1',[student]);
 assert.equal((await reports.report({period:'all',semester})).historicalGaps,4);
 assert.equal((await reports.report({period:'all',semester})).records[0].academicSource,'Historical roster unavailable');
 assert.equal((await db.query('SELECT count(*)::int AS n FROM offense_catalog_events')).rows[0].n,2);
 const service=require('./violations.service').createViolationsService(db);
 const submission={studentId:student,requestId:randomUUID(),offenseCode:custom.code,semesterId:second,semester_id:second};
 await db.query('UPDATE semesters SET active=true WHERE id=$1',[semester]);
 const created=await service.report(submission,actor);
 const savedSemester=async id=>(await db.query('SELECT semester_id FROM violations WHERE id=$1',[id])).rows[0].semester_id;
 assert.equal(await savedSemester(created.id),semester,'Client cannot override current semester');
 await db.query('UPDATE semesters SET active=false');
 await db.query('UPDATE semesters SET active=true WHERE id=$1',[second]);
 const retry=await service.report(submission,actor);
 assert.equal(retry.id,created.id);assert.equal(retry.duplicate,true);assert.equal(await savedSemester(created.id),semester);
 const next=await service.report({...submission,requestId:randomUUID()},actor);assert.equal(await savedSemester(next.id),second);
 await db.query('UPDATE semesters SET active=false');
 const noActive=await service.report({...submission,requestId:randomUUID()},actor);assert.equal(await savedSemester(noActive.id),null);
 assert.equal(await savedSemester(legacy),null);
 await db.query("INSERT INTO violations(id,student_id,reported_by,description,created_at) SELECT gen_random_uuid(),$1,$2,'Oversize fictional fixture','2023-01-01T00:00:00+08:00' FROM generate_series(1,10001)",[student,actor]);
 await assert.rejects(reports.report({period:'custom',from:'2023-01-01',to:'2023-01-01'}),{status:422,code:'REPORT_TOO_LARGE'});
 await db.query("DELETE FROM violations WHERE id=(SELECT id FROM violations WHERE description='Oversize fictional fixture' LIMIT 1)");
 assert.equal((await reports.report({period:'custom',from:'2023-01-01',to:'2023-01-01'})).records.length,10000);
 await db.query("DELETE FROM violations WHERE description='Oversize fictional fixture'");
 const bcrypt=require('bcryptjs'),password='Fictional-test-password-only';
 const hash=await bcrypt.hash(password,4);
 await db.query('UPDATE users SET password_hash=$1 WHERE id=$2',[hash,actor]);
 for(const role of ['GUARD','DISCIPLINE','REGISTRAR'])await db.query('INSERT INTO users(id,username,full_name,password_hash,role) VALUES($1,$2,$2,$3,$4)',[randomUUID(),role.toLowerCase(),hash,role]);
 const origins=[],server=require('../../app/app').createApp({appOrigins:origins,deviceKey:'a'.repeat(64),deviceId:'fixture'},{db}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;origins.push(base);
 try{
  for(const [role,username]of [['ADMIN','report_fixture'],['DISCIPLINE','discipline'],['GUARD','guard'],['REGISTRAR','registrar']]){
   const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({username,password})});
   assert.equal(login.status,200);const body=await login.json(),headers={Origin:base,Cookie:login.headers.get('set-cookie').split(';')[0],'X-CSRF-Token':body.data.csrfToken,'Content-Type':'application/json'};
   for(const route of ['/violations/reports/options','/violations/reports?period=custom&from=2025-02-01&to=2025-02-01','/violations/catalog','/violations/student/'+student+'/comparison?first='+semester+'&second='+second]){
    assert.equal((await fetch(base+'/api'+route,{headers})).status,['ADMIN','DISCIPLINE'].includes(role)?200:403,role+' '+route);
   }
   assert.equal((await fetch(base+'/api/system/backups/download/missing',{headers})).status,role==='ADMIN'?404:403);
   assert.equal((await fetch(base+'/api/violations/reports/periods/'+semester,{method:'PUT',headers,body:JSON.stringify({})})).status,role==='REGISTRAR'?403:404);
   assert.equal((await fetch(base+'/api/violations/catalog',{method:'POST',headers,body:JSON.stringify({})})).status,['ADMIN','DISCIPLINE'].includes(role)?422:403);
  }
 }finally{await new Promise(r=>server.close(r));}
});
