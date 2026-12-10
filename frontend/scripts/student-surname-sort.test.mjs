import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../backend/package.json',import.meta.url));
const {Client}=require('pg');
const {createStudentService}=require('./src/features/students/students.service');

test('surname sorting is global, stable and private; legacy names use a full-name fallback',async()=>{
 const client=new Client({connectionString:process.env.DATABASE_URL});await client.connect();
 try{
  // Session-local tables shadow real tables. No persistent records or migrations are touched.
  await client.query(`CREATE TEMP TABLE students(id text PRIMARY KEY,student_no text,full_name text,course text,year_level text,section text,classification text,major text,rfid_uid text,active boolean);
   CREATE TEMP TABLE student_profiles(student_id text PRIMARY KEY,data jsonb);
   CREATE TEMP TABLE student_photos(student_id text);`);
  const fixtures=[['Zoe Abad','Abad','Zoe'],['Ana Abad','Abad','Ana'],['Beto Dela Cruz','Dela Cruz','Beto'],['Aaron Zulu','Zulu','Aaron'],['Legacy Person',null,null],...Array.from({length:15},(_,i)=>['Name Surname'+String(i).padStart(2,'0'),'Surname'+String(i).padStart(2,'0'),'Name'])];
  for(const [i,[full,last,given]]of fixtures.entries()){
   await client.query("INSERT INTO students VALUES($1,$1,$2,'BSIT','2','A','Regular','',NULL,true)",[String(i),full]);
   if(last)await client.query('INSERT INTO student_profiles VALUES($1,$2)',[String(i),{lastName:last,givenName:given,email:'private@example.test'}]);
  }
  const db={transaction:async fn=>{await client.query('BEGIN');try{const result=await fn(client);await client.query('COMMIT');return result;}catch(error){await client.query('ROLLBACK');throw error;}}};
  const service=createStudentService(db),params={sortBy:'lastName',sortDirection:'asc',pageSize:'10'};
  const first=await service.directory({...params,page:'1'},false),second=await service.directory({...params,page:'2'},false);
  const names=[...first.items,...second.items].map(s=>s.name);
  assert.deepEqual(names.slice(0,4),['Ana Abad','Zoe Abad','Beto Dela Cruz','Legacy Person']);
  assert.equal(names.at(-1),'Aaron Zulu');assert.equal(new Set(names).size,20);
  assert.equal(first.items[0].profile,undefined);assert.equal(first.items[0].email,undefined);
  const descending=await service.directory({...params,sortDirection:'desc'},true);
  assert.equal(descending.items[0].name,'Aaron Zulu');assert.equal(descending.items[0].email,'private@example.test');
  const original=await service.directory({sortBy:'name',pageSize:'10'},false);assert.equal(original.items[0].name,'Aaron Zulu');
  await assert.rejects(service.directory({sortBy:'lastName; DROP TABLE students'},false),{status:422});
 }finally{await client.end();}
});
