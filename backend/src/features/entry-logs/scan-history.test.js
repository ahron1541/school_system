const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Client}=require('pg');
const {createScanHistoryService,filters}=require('./scan-history.service');
test('scan filters reject invalid dates and injection',()=>{
 for(const q of [{date:'2026-02-30'},{date:'2026-11-19',direction:'OUT'},{date:'2026-11-19',studentId:"';DROP TABLE students"}])assert.throws(()=>filters(q),{status:422});
});
test('scan attempts preserve unknown cards, Manila boundaries, photos, exports and pagination',async()=>{
 const c=new Client({connectionString:process.env.DATABASE_URL});await c.connect();
 try{
  await c.query(`CREATE TEMP TABLE students(id uuid,student_no text,full_name text,course text,year_level text,section text,active boolean,rfid_uid text);
   CREATE TEMP TABLE student_profiles(student_id uuid,data jsonb);
   CREATE TEMP TABLE student_photos(student_id uuid);
   CREATE TEMP TABLE scan_events(id uuid,sequence bigserial,student_id uuid,received_at timestamptz,device_id text,result jsonb);
   CREATE TEMP TABLE entry_logs(id uuid);`);
  const id='11111111-1111-4111-8111-111111111111';
  await c.query("INSERT INTO students VALUES($1,'202735221','Haein Arsula Cha','BSIT','2','A',true,'ABCD1234')",[id]);
  await c.query('INSERT INTO student_profiles VALUES($1,$2)',[id,{lastName:'Cha',givenName:'Haein',middleName:'Arsula',email:'private@test.local'}]);
  await c.query('INSERT INTO student_photos VALUES($1)',[id]);
  const kinds=[['ENTRY_RECORDED','IN',[]],['ENTRY_RECORDED_WITH_NOTICE','IN',['ID_NOT_VALIDATED']],['ENTRY_REJECTED_INACTIVE',null,[]],['ID_NOT_REGISTERED',null,[]],['DUPLICATE',null,[]]];
  for(const [i,[result,type,notices]] of kinds.entries())await c.query('INSERT INTO scan_events(id,student_id,received_at,device_id,result) VALUES(gen_random_uuid(),$1,$2,\'gate-01\',$3)',[i===3?null:id,'2026-11-18T16:00:0'+i+'Z',{result,type,notices,status:i===4?'ignored':'ok',message:'=test'}]);
  for(const time of ['2026-11-18T15:59:59Z','2026-11-19T16:00:00Z'])await c.query("INSERT INTO scan_events(id,student_id,received_at,device_id,result) VALUES(gen_random_uuid(),$1,$2,'gate-01','{}')",[id,time]);
  const db={transaction:async work=>{await c.query('BEGIN');try{const result=await work(c);await c.query('COMMIT');return result;}catch(e){await c.query('ROLLBACK');throw e;}}};
  const service=createScanHistoryService(db),q={date:'2026-11-19'};
  const all=await service.page(q);assert.equal(all.total,5);assert.equal(all.items.find(x=>x.result==='ID_NOT_REGISTERED').person,null);
  const person=all.items.find(x=>x.person).person;assert.ok(person.photo);assert.equal(person.nameParts.lastName,'Cha');assert.equal(person.nameParts.email,undefined);
  assert.equal((await service.page({...q,direction:'IN'})).total,2);assert.equal((await service.page({...q,direction:'NONE'})).total,3);
  assert.equal((await service.page({...q,search:'202735221'})).total,4);
  assert.equal((await service.page({...q,search:'Unregistered card'})).total,1);
  const first=await service.page({...q,limit:'2'}),second=await service.page({...q,limit:'2',page:'2'});assert.equal(new Set([...first.items,...second.items].map(x=>x.id)).size,4);
  let csv='';await service.exportCsv(q,chunk=>{csv+=chunk;});assert.ok(csv.includes('CHA, HAEIN ARSULA'));assert.ok(csv.includes('No entry recorded'));assert.ok(csv.includes("'=test"));assert.equal(csv.trim().split('\r\n').length,6);
  assert.equal((await c.query('SELECT count(*) FROM entry_logs')).rows[0].count,'0');
 }finally{await c.end();}
});
