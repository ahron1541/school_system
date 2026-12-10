import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile,readdir,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {parseEnv} from 'node:util';
import {randomUUID,randomBytes} from 'node:crypto';
const require=createRequire(new URL('../../backend/package.json',import.meta.url));
const {Client}=require('pg'),bcrypt=require('bcryptjs');
const {createDatabase}=require('./src/database/client'),{createApp}=require('./src/app/app');
const env=parseEnv(await readFile(new URL('../../backend/.env',import.meta.url),'utf8'));
const root=new Client({connectionString:env.DATABASE_URL});await root.connect();
const schema='test_activity_'+randomUUID().replaceAll('-','');await root.query('CREATE SCHEMA '+schema);
const url=new URL(env.DATABASE_URL);url.searchParams.set('options','-c search_path='+schema);
const db=createDatabase(url.toString());let browser,server;
try {
  const migrations=new URL('../../backend/src/database/migrations/',import.meta.url);
  for(const file of (await readdir(migrations)).filter(f=>f.endsWith('.sql')).sort())await db.query(await readFile(new URL(file,migrations),'utf8'));
  const password=randomBytes(20).toString('hex'),actors={};
  for(const role of ['ADMIN','DISCIPLINE','GUARD','REGISTRAR']){
    actors[role]=randomUUID();
    await db.query('INSERT INTO users(id,username,full_name,role,password_hash) VALUES($1,$2,$2,$3,$4)',[actors[role],role.toLowerCase(),role,await bcrypt.hash(password,4)]);
  }
  const student=randomUUID();
  await db.query("INSERT INTO students(id,student_no,full_name,course,year_level) VALUES($1,'202600099','Scroll Test Student','BSIT','3')",[student]);
  for(let i=0;i<25;i++)await db.query("INSERT INTO violations(id,student_id,reported_by,description) VALUES($1,$2,$3,$4)",[randomUUID(),student,actors.GUARD,'Test report '+i]);
  for(let i=0;i<55;i++)await db.query("INSERT INTO audit_logs(id,actor_id,action,target_id,created_at) VALUES($1,$2,'STUDENT_UPDATED',$3,$4)",[randomUUID(),actors.ADMIN,student,'2026-11-04T16:00:00Z']);
  const scan=randomUUID();
  await db.query("INSERT INTO audit_logs(id,action,target_id) VALUES($1,'GATE_ENTRY_DENIED',$2)",[randomUUID(),JSON.stringify({scanId:scan,restrictions:[{reason:'PRIVATE_REASON_NOT_FOR_LOG'}]})]);
  const origins=[];
  server=createApp({deviceId:'test-gate',deviceKey:randomBytes(32).toString('hex'),serveFrontend:true,appOrigins:origins,disciplinaryWorkflowEnabled:true,disciplinaryExtensionLimit:1,disciplinaryExtensionBase:'later'},{db}).listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;origins.push(base);
  browser=await chromium.launch({channel:'msedge',headless:true});const errors=[];
  const login=async role=>{
    const context=await browser.newContext({viewport:{width:1366,height:768}});
    const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/#students');
    await page.getByLabel('Username',{exact:true}).fill(role.toLowerCase());await page.getByLabel('Password',{exact:true}).fill(password);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(page.getByRole('navigation',{name:'Main navigation'})).toBeVisible();
    return page;
  };
  assert.equal((await fetch(base+'/api/system/activity-log')).status,401);
  const officer=await login('DISCIPLINE');
  const checkScroll=async page=>{
    await expect(page.getByRole('button',{name:'View violation for Scroll Test Student'}).first()).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>document.documentElement.dataset.motion||'')).toBe('');
    await expect.poll(()=>page.evaluate(()=>document.documentElement.style.overflow)).not.toBe('hidden');
    await page.mouse.move(1000,600);await page.mouse.wheel(0,1200);
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(100);
    await expect(page.getByRole('button',{name:'View violation for Scroll Test Student'}).first()).toBeVisible();
  };
  await officer.getByRole('link',{name:/^(Report Violation|Incident Reports)$/,exact:true}).click();
  await checkScroll(officer);
  await officer.getByRole('button',{name:'View violation for Scroll Test Student'}).first().click();
  await officer.getByRole('dialog',{name:'Violation record',exact:true}).getByRole('button',{name:'Close',exact:true}).click();
  await checkScroll(officer);
  for(let i=0;i<3;i++){
    await officer.getByRole('link',{name:/^(Student List|Student Records)$/,exact:true}).click();
    await officer.getByRole('link',{name:/^(Report Violation|Incident Reports)$/,exact:true}).click();
    await checkScroll(officer);
  }
  await officer.getByRole('button',{name:'Case notifications',exact:true}).click();
  await officer.getByRole('button',{name:'Pending cases',exact:true}).click();
  await checkScroll(officer);
  await mkdir('artifacts',{recursive:true});
  await officer.screenshot({path:'artifacts/disciplinary-scroll-fixed.png'});
  for(const role of ['DISCIPLINE','GUARD','REGISTRAR']){
    const page=role==='DISCIPLINE'?officer:await login(role);
    assert.equal((await page.request.get(base+'/api/system/activity-log')).status(),403);
    await expect(page.getByRole('link',{name:'System Activity Log',exact:true})).toHaveCount(0);
  }
  const admin=await login('ADMIN');
  await admin.getByRole('link',{name:'System Activity Log',exact:true}).click();
  await expect(admin.getByRole('heading',{name:'System Activity Log',exact:true})).toBeVisible();
  await admin.getByLabel('Action',{exact:true}).selectOption('STUDENT_UPDATED').catch(async error=>{console.error(await admin.locator('main').innerText());console.error(errors);throw error;});
  await expect(admin.locator('.activity-log tbody tr')).toHaveCount(20);
  await admin.getByLabel('Rows per page',{exact:true}).selectOption('50');
  await expect(admin.locator('.activity-log tbody tr')).toHaveCount(50);
  await admin.getByRole('navigation',{name:'Table pagination top'}).getByRole('button',{name:'Next page',exact:true}).click();
  await expect(admin.locator('.activity-log tbody tr')).toHaveCount(5);
  const get=async query=>admin.request.get(base+'/api/system/activity-log?'+query);
  const dateData=(await (await get('action=STUDENT_UPDATED&from=2026-11-05&to=2026-11-05')).json()).data;
  assert.equal(dateData.pagination.total,55);
  assert.equal((await (await get('action=STUDENT_UPDATED&to=2026-11-04')).json()).data.pagination.total,0);
  assert.equal((await (await get('action=STUDENT_UPDATED&page=999')).json()).data.pagination.page,3);
  for(const query of ['pageSize=0','pageSize=101','page=-1','from=2026-02-30','action=LOGIN%27','action[x]=LOGIN'])assert.equal((await get(query)).status(),422);
  const payload=await (await get('action=GATE_ENTRY_DENIED')).json();
  assert.equal(payload.data.records[0].reference,scan);
  assert.ok(!JSON.stringify(payload).includes('PRIVATE_REASON'));
  await admin.getByRole('button',{name:'Reset filters'}).click();
  await expect(admin.locator('.activity-log tbody tr')).toHaveCount(20);
  for(const width of [1366,390]){
    await admin.setViewportSize({width,height:768});
    assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await admin.screenshot({path:'artifacts/activity-log-'+width+'.png'});
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: sidebar scrolling, dialog close, notifications, role restrictions, audit pagination, Manila boundaries and payload privacy.');
} finally {
  await browser?.close();
  if(server)await new Promise(r=>server.close(r));
  await db.close();await root.query('DROP SCHEMA '+schema+' CASCADE');await root.end();
}
