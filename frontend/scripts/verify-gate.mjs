import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile,readdir,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {parseEnv} from 'node:util';
import {randomUUID,randomBytes} from 'node:crypto';
const require=createRequire(new URL('../../backend/package.json',import.meta.url));
const {Client}=require('pg'),bcrypt=require('bcryptjs');
const {createDatabase}=require('./src/database/client'),{createApp}=require('./src/app/app'),{sign}=require('./src/features/gate/device-security');
const env=parseEnv(await readFile(new URL('../../backend/.env',import.meta.url),'utf8'));
const admin=new Client({connectionString:env.DATABASE_URL});await admin.connect();
const schema='test_gate_browser_'+randomUUID().replaceAll('-','');await admin.query('CREATE SCHEMA '+schema);
const url=new URL(env.DATABASE_URL);url.searchParams.set('options','-c search_path='+schema);const db=createDatabase(url.toString());
let browser,server;
try {
  const dir=new URL('../../backend/src/database/migrations/',import.meta.url);for(const name of(await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.query(await readFile(new URL(name,dir),'utf8'));
  const password=randomBytes(18).toString('hex'),actor=randomUUID(),student=randomUUID();
  await db.query("INSERT INTO users(id,username,full_name,role,password_hash) VALUES($1,'gate.browser','Gate Test Administrator','ADMIN',$2)",[actor,await bcrypt.hash(password,4)]);
  await db.query("INSERT INTO students(id,student_no,full_name,course,year_level,rfid_uid) VALUES($1,'GATE-BROWSER','Gate Browser Student','IT','1','12345678')",[student]);
  const photo=await require('sharp')({create:{width:300,height:400,channels:3,background:'#396957'}}).jpeg().toBuffer();
  await db.query('INSERT INTO student_photos(student_id,image) VALUES($1,$2)',[student,photo]);
  const origins=[],key=randomBytes(32).toString('hex');
  const config={gateEnabled:true,deviceId:'gate-01',deviceKey:key,schoolSessionStart:'00:00',schoolSessionEnd:'23:59',gateDuplicateSeconds:1,serveFrontend:true,appOrigins:origins};
  const app=createApp(config,{db});server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+server.address().port;origins.push(base);
  browser=await chromium.launch({channel:'msedge',headless:true});const context=await browser.newContext({viewport:{width:1440,height:1000}});const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);await page.getByLabel('Username',{exact:true}).fill('gate.browser');await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();
  const unconfigured=await context.newPage();await unconfigured.goto(base+'/?display=1');
  await expect(unconfigured.getByRole('heading',{name:'School setup incomplete',exact:true})).toBeVisible();
  await expect(unconfigured.getByText('ID NOT VALIDATED',{exact:false})).toHaveCount(0);await unconfigured.close();
  await page.route('**/api/semesters',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false,message:'Semester service temporarily unavailable.'})}));
  await page.getByRole('link',{name:'System status',exact:true}).click();
  await expect(page.getByText('Semester service temporarily unavailable.',{exact:false})).toBeVisible();
  await expect(page.getByText('SEMESTER NOT CONFIGURED.',{exact:false})).toHaveCount(0);
  await page.unroute('**/api/semesters');await page.getByRole('button',{name:'Retry',exact:true}).click();
  await expect(page.getByText('SEMESTER NOT CONFIGURED.',{exact:false})).toBeVisible();
  await page.getByLabel('New semester name',{exact:true}).fill('2026-2027 First semester');await page.getByRole('button',{name:'Create semester',exact:true}).click();
  await page.getByLabel('Semester',{exact:true}).selectOption({label:'2026-2027 First semester'});await page.getByRole('button',{name:'Set current semester',exact:true}).click();
  await expect(page.getByText('SEMESTER NOT CONFIGURED.',{exact:false})).toHaveCount(0);
  await page.getByRole('link',{name:/^(Student List|Student Records)$/,exact:true}).click();await page.getByRole('button',{name:'View Gate Browser Student',exact:true}).click();
  await page.getByRole('navigation',{name:'Student profile sections'}).getByRole('button',{name:'RFID',exact:true}).click();
  await page.getByRole('button',{name:'Validate current RFID',exact:true}).click();await expect(page.getByRole('button',{name:'Validate current RFID',exact:true})).toBeDisabled();
  assert.equal((await db.query('SELECT count(*)::int n FROM semester_validations')).rows[0].n,1);
  await page.getByRole('button',{name:'Close',exact:true}).click();await page.getByRole('link',{name:'Guard post',exact:true}).click();
  async function scan(uid='12345678') {const path='/api/entry-logs/scan',timestamp=String(Date.now()),body=JSON.stringify({uid,deviceId:config.deviceId,eventId:randomUUID(),scanMode:'ENTRY_ONLY_V1',occurredAt:new Date().toISOString()});const res=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','X-Device-ID':config.deviceId,'X-Timestamp':timestamp,'X-Signature':sign(key,'POST',path,timestamp,body)},body});assert.equal(res.status,201);return(await res.json()).data;}
  assert.equal((await scan()).eventType,'ENTRY');await expect(page.locator('.scan-identity').getByText('ENTRY RECORDED',{exact:true})).toBeVisible();
  await page.locator('.scan-photo img').waitFor();await page.waitForFunction(()=>document.querySelector('.scan-photo img')?.naturalWidth>0);
  const display=await context.newPage();display.on('pageerror',e=>errors.push(e.message));await display.goto(base+'/?display=1');await expect(display.getByRole('heading',{name:'Gate',exact:true})).toBeVisible();
  await expect(display.getByText('Gate Browser Student',{exact:true})).toHaveCount(0);await expect(display.locator('.public-identity .reader-light-green')).toBeVisible();await expect(display.getByText('Enrolled',{exact:true})).toBeVisible();
  await mkdir('artifacts',{recursive:true});
  for(const width of [1440,768,390]) {await page.setViewportSize({width,height:900});await display.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.ok(await display.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:`artifacts/gate-guard-${width}.png`,fullPage:true});await display.screenshot({path:`artifacts/gate-monitor-${width}.png`,fullPage:true});}
  await page.setViewportSize({width:1440,height:1000});
  await expect(page.getByLabel('Confirmed presence',{exact:true})).toHaveCount(0);
  await db.query('DELETE FROM semester_validations');await new Promise(r=>setTimeout(r,1100));
  assert.equal((await scan()).result,'ENTRY_RECORDED_WITH_NOTICE');await expect(display.locator('.public-identity .reader-light-amber')).toBeVisible();await expect(display.getByText('ID NOT VALIDATED - SEE OFFICE',{exact:true})).toHaveCount(0);
  await new Promise(r=>setTimeout(r,1100));assert.equal((await scan()).eventType,'ENTRY');await expect(display.locator('.public-identity .reader-light-amber')).toBeVisible();
  await db.query("INSERT INTO violations(id,student_id,reported_by,description) VALUES($1,$2,$3,'Private disciplinary details')",[randomUUID(),student,actor]);
  await expect(display.locator('.public-identity .reader-light-red')).toBeVisible();await expect(display.getByText('Private disciplinary details')).toHaveCount(0);
  assert.equal((await scan('FFFFFFFF')).result,'ID_NOT_REGISTERED');await expect(display.getByRole('heading',{name:'Please see the guard',exact:true})).toBeVisible();await expect(display.locator('.scan-photo img')).toHaveCount(0);
  await context.setOffline(true);await expect(display.getByRole('heading',{name:'Display unavailable',exact:true})).toBeVisible({timeout:10000});await context.setOffline(false);await expect(display.getByRole('heading',{name:'Display unavailable',exact:true})).toHaveCount(0,{timeout:15000});
  await db.query(`WITH scans AS (
    INSERT INTO scan_events(id,device_id,event_id,uid,result,received_at,student_id)
    SELECT gen_random_uuid(),'gate-01','browser-history-'||n,'12345678','{}'::jsonb,now()-interval '1 hour'-n*interval '1 second',$1
    FROM generate_series(1,1101) n RETURNING id,received_at,event_id
  ) INSERT INTO entry_logs(id,student_id,scan_id,device_id,direction,scanned_at)
    SELECT gen_random_uuid(),$1,id,'gate-01',CASE WHEN event_id='browser-history-1101' THEN 'OUT' ELSE 'IN' END,received_at FROM scans`,[student]);
  await page.getByRole('link',{name:'Overview',exact:true}).click();
  await expect(page.locator('.metrics section').nth(0).locator('.metric-value')).toHaveText('1,103');
  await expect(page.locator('.metrics section').nth(1).locator('.metric-value')).toHaveText('1');
  await expect(page.locator('.metrics section').nth(2).locator('.metric-value')).toHaveText('1');
  await page.getByRole('link',{name:'Gate Activity Logs',exact:true}).click();
  await expect(page.getByText('1-25 of 1104 records',{exact:true})).toBeVisible();
  await page.getByRole('navigation',{name:'Table pagination top'}).getByRole('button',{name:'Next page',exact:true}).click();
  await expect(page.getByText('26-50 of 1104 records',{exact:true})).toBeVisible();
  await page.getByLabel('Direction',{exact:true}).selectOption('OUT');
  await expect(page.getByText('1-1 of 1 records',{exact:true})).toBeVisible();
  await expect(page.locator('tbody .direction')).toHaveText('Exit');
  const exportHref=await page.getByRole('link',{name:'Export matching records',exact:true}).getAttribute('href');
  const exported=await context.request.get(base+exportHref);
  assert.equal(exported.status(),200);assert.equal((await exported.text()).trim().split('\r\n').length,2);
  await page.getByLabel('Direction',{exact:true}).selectOption('all');
  await page.getByPlaceholder('Search name or student ID').fill('GATE-BROWSER');
  await expect(page.getByText('1-25 of 1104 records',{exact:true})).toBeVisible();
  await page.screenshot({path:'artifacts/entry-only-history.png',fullPage:true});
  await page.getByRole('link',{name:'Guard post',exact:true}).click();
  await db.query('DELETE FROM sessions');await expect(page.getByRole('button',{name:'Sign in',exact:true})).toBeVisible({timeout:10000});
  assert.deepEqual(errors,[]);console.log('PASS: isolated browser semester setup/validation, repeated ENTRY/notices, photos, retired correction controls, reconnect, session expiry, desktop/mobile screens.');
} finally {await browser?.close();if(server)await new Promise(r=>server.close(r));await db.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();}
