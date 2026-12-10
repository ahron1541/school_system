// Fictional, localhost-only preview. Never seeds or migrates the application's public schema.
const {randomUUID,randomBytes}=require('node:crypto');
const {readFile,readdir}=require('node:fs/promises');
const path=require('node:path');
const {Client}=require('pg');
const bcrypt=require('bcryptjs');
const express=require('express');
const {createDatabase}=require('../src/database/client');
const {createApp}=require('../src/app/app');
const {createRosterService}=require('../src/features/semesters/roster.service');
const schema='preview_mis_'+randomUUID().replaceAll('-','');
let root,db,server,stopping=false,created=false;
async function stop(){
  if(stopping)return;stopping=true;
  if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
  await db?.close();
  if(created)await root.query('DROP SCHEMA '+schema+' CASCADE');
  await root?.end();
}
async function main(){
  if(!process.env.DATABASE_URL)throw new Error('Configure the existing database connection first.');
  root=new Client({connectionString:process.env.DATABASE_URL});await root.connect();
  await root.query('CREATE SCHEMA '+schema);created=true;
  const url=new URL(process.env.DATABASE_URL);url.searchParams.set('options','-c search_path='+schema);
  db=createDatabase(url.toString());
  const folder=path.join(__dirname,'../src/database/migrations');
  for(const file of(await readdir(folder)).filter(f=>f.endsWith('.sql')).sort())await db.query(await readFile(path.join(folder,file),'utf8'));
  await db.query(await readFile(path.join(__dirname,'../src/database/proposals/012_mis_semester_rosters.sql'),'utf8'));
  const actor=randomUUID(),password=randomBytes(12).toString('base64url');
  await db.query("INSERT INTO users(id,username,full_name,password_hash,role) VALUES($1,'mis.demo','Fictional MIS Preview',$2,'ADMIN')",[actor,await bcrypt.hash(password,10)]);
  const service=createRosterService(db);
  const first=await service.create({term:'First Semester',academicYear:'2026-2027'},actor);
  const csv=await readFile(path.join(__dirname,'../../tests/fixtures/semester-rosters/first-semester-2026-2027.csv'),'utf8');
  const p=await service.preview(first.id,{csv,mode:'complete'},actor);
  await service.confirm(first.id,{previewId:p.previewId,acknowledge:true},actor);
  const a=await service.activationPreview(first.id);
  await service.activate(first.id,{fingerprint:a.fingerprint,acknowledge:true},actor);
  await service.create({term:'Second Semester',academicYear:'2026-2027',validationDeadline:'2027-02-01'},actor);
  const origins=[];
  const wrapper=express();
  // Preview must not access real backup files or scanner operations.
  wrapper.use(['/api/system/backups','/api/admin-scanner','/api/devices','/api/gate','/api/entry-logs/scan'],(req,res)=>res.status(503).json({success:false,message:'Hardware and backups are disabled in this fictional preview.',error:{code:'PREVIEW_ONLY'}}));
  wrapper.use(createApp({serveFrontend:true,databaseUrl:url.toString(),appOrigins:origins,deviceId:'fictional-preview',deviceKey:randomBytes(32).toString('hex')},{db}));
  for(let port=4011;port<=4019;port++){
    try{
      server=await new Promise((resolve,reject)=>{const candidate=wrapper.listen(port,'127.0.0.1',()=>resolve(candidate));candidate.once('error',reject);});
      const base='http://127.0.0.1:'+port;origins.push(base);
      console.log(JSON.stringify({preview:base,username:'mis.demo',password,schema,note:'Fictional data only. Open System status, then Semesters & MIS masterlists. Ctrl+C removes the isolated preview schema.'}));
      return;
    }catch(error){if(error.code!=='EADDRINUSE')throw error;}
  }
  throw new Error('No preview port available between 4011 and 4019.');
}
process.once('SIGINT',()=>stop().then(()=>process.exit(0)).catch(()=>process.exit(1)));
process.once('SIGTERM',()=>stop().then(()=>process.exit(0)).catch(()=>process.exit(1)));
main().catch(async()=>{console.error('Fictional preview startup failed. No production migration was run.');await stop().catch(()=>{});process.exitCode=1;});
