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
const schema='test_polish_browser_'+randomUUID().replaceAll('-','');await admin.query('CREATE SCHEMA '+schema);
const url=new URL(env.DATABASE_URL);url.searchParams.set('options','-c search_path='+schema);const db=createDatabase(url.toString());
let browser,server;
try{
  const dir=new URL('../../backend/src/database/migrations/',import.meta.url);for(const file of(await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.query(await readFile(new URL(file,dir),'utf8'));
  const password=randomBytes(24).toString('hex'),actors={},students=[randomUUID(),randomUUID()];
  for(const role of ['ADMIN','GUARD','DISCIPLINE','REGISTRAR']){actors[role]=randomUUID();await db.query('INSERT INTO users(id,username,full_name,role,password_hash) VALUES($1,$2,$2,$3,$4)',[actors[role],role.toLowerCase(),role,await bcrypt.hash(password,4)]);}
  for(let i=0;i<2;i++)await db.query("INSERT INTO students(id,student_no,full_name,course,year_level,section,rfid_uid) VALUES($1,$2,$3,'Bachelor of Science in Information Technology','2','A',$4)",[students[i],'POLISH-'+i,'Polish Student '+i,i?'ABCDEF01':'12345678']);
  for(let i=0;i<2;i++)await db.query('INSERT INTO student_profiles(student_id,data) VALUES($1,$2)',[students[i],require('./src/features/students/profile.validation').validateProfile({givenName:'Polish',lastName:'Student '+i})]);
  const photo=await require('sharp')({create:{width:2400,height:3200,channels:3,background:'#396957'}}).jpeg().toBuffer();
  await db.query('INSERT INTO student_photos(student_id,image) VALUES($1,$2)',[students[0],photo]);
  const semester=randomUUID();await db.query('INSERT INTO semesters(id,name,active,created_by) VALUES($1,$2,true,$3)',[semester,'Browser current semester',actors.ADMIN]);
  const key=randomBytes(32).toString('hex'),scannerKey=randomBytes(32).toString('hex'),origins=[];
  const config={gateEnabled:true,deviceId:'gate-01',deviceKey:key,adminScannerKey:scannerKey,schoolSessionStart:'00:00',schoolSessionEnd:'23:59',gateDuplicateSeconds:1,serveFrontend:true,appOrigins:origins};
  server=createApp(config,{db}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;origins.push(base);
  browser=await chromium.launch({channel:'msedge',headless:true});const errors=[];
  async function login(role){const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base);await page.getByLabel('Username',{exact:true}).fill(role.toLowerCase());await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('navigation',{name:'Main navigation'})).toBeVisible();return {context,page};}
  const {context,page}=await login('ADMIN');
  async function verifyNavigationMotion(target){
    const original=await target.evaluate(()=>location.hash);
    await target.evaluate(()=>{
      const start=document.startViewTransition.bind(document);
      window.__navigationMotion=0;
      document.startViewTransition=(...args)=>{window.__navigationMotion++;return start(...args);};
    });
    const links=await target.getByRole('navigation',{name:'Main navigation'}).locator('a[href^="#"]').evaluateAll(items=>items.map(item=>item.getAttribute('href')));
    for(const href of [...links,original]){
      if(await target.evaluate(value=>location.hash===value,href))continue;
      const before=await target.evaluate(()=>window.__navigationMotion);
      await target.getByRole('navigation',{name:'Main navigation'}).locator(`a[href="${href}"]`).click();
      await expect.poll(()=>target.evaluate(()=>window.__navigationMotion)).toBeGreaterThan(before);
      await expect.poll(()=>target.evaluate(()=>document.documentElement.dataset.motion||'')).toBe('');
      await expect(target.locator('#main-content')).toBeVisible();
    }
  }
  await verifyNavigationMotion(page);
  await expect(page.getByRole('heading',{name:'Administrative summary',exact:true})).toBeVisible();
  await expect(page.locator('.administrative-current')).toContainText('2');
  await page.getByRole('button',{name:'Help',exact:true}).click();await expect(page.getByRole('dialog',{name:'User manual'})).toBeVisible();
  await page.getByRole('button',{name:'Validate student IDs',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('not confirmed reader readiness');
  await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);
  async function tutorial(topic,title){await page.getByRole('button',{name:'Help',exact:true}).click();const labels={'Finding a student':'Find a student and view history','Reporting a violation':'Report an incident'};await page.getByRole('button',{name:labels[topic]||topic,exact:true}).click();await page.getByRole('button',{name:'Guided tour',exact:true}).click();await expect(page.locator('[data-tutorial-panel]')).toBeVisible();}
  const tour=page.locator('[data-tutorial-panel]');
  await tutorial('Finding a student','Find a student');
  await expect(tour.getByRole('button',{name:'Next',exact:true})).toBeDisabled();
  await page.getByRole('link',{name:/^(Student List|Student Records)$/,exact:true}).click();
  await page.getByRole('combobox',{name:'Search student records',exact:true}).fill('Polish');
  await expect(tour.getByRole('button',{name:'Next',exact:true})).toBeEnabled();await tour.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('button',{name:'Filters',exact:true}).click();await page.getByLabel('Year level',{exact:true}).selectOption('2');await page.getByRole('button',{name:'Apply filters',exact:true}).click();await expect(tour.getByRole('button',{name:'Next',exact:true})).toBeEnabled();await tour.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('columnheader',{name:'Student',exact:true}).getByRole('button').click();await expect(tour.getByRole('button',{name:'Next',exact:true})).toBeEnabled();await tour.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByLabel('Rows per page',{exact:true}).selectOption('10');await expect(tour.getByRole('button',{name:'Next',exact:true})).toBeEnabled();await tour.getByRole('button',{name:'Next',exact:true}).click();
  await tour.getByRole('button',{name:'Next',exact:true}).click();await expect(tour).toContainText('Tutorial completed');await tour.getByRole('button',{name:'Back to Help',exact:true}).click();await expect(page.getByRole('dialog',{name:'User manual'})).toBeVisible();await page.keyboard.press('Escape');
  await expect(page.locator('.tutorial-target')).toHaveCount(0);
  await tutorial('Reporting a violation','Report a violation');await page.getByRole('link',{name:/^(Report Violation|Incident Reports)$/,exact:true}).click();await page.getByRole('button',{name:'Report violation',exact:true}).click();
  await expect(tour.getByRole('button',{name:'Next',exact:true})).toBeEnabled();await tour.getByRole('button',{name:'Next',exact:true}).click();
  await page.keyboard.press('Escape');await expect(tour).toHaveCount(0);await expect(page.getByRole('dialog',{name:'Report violation',exact:true})).toBeVisible();await page.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal((await db.query('SELECT count(*)::int n FROM violations')).rows[0].n,0);
  await page.getByRole('link',{name:'Overview',exact:true}).click();
  for(const role of ['GUARD','DISCIPLINE','REGISTRAR']){const check=await login(role);await verifyNavigationMotion(check.page);await expect(check.page.getByRole('link',{name:'ID Validation',exact:true})).toHaveCount(0);await check.page.getByRole('button',{name:'Help',exact:true}).click();await expect(check.page.getByRole('dialog',{name:'User manual'})).toBeVisible();await expect(check.page.getByRole('button',{name:'Validate student IDs',exact:true})).toHaveCount(0);await check.page.keyboard.press('Escape');await check.context.close();}
  await mkdir('artifacts',{recursive:true});
  for(const theme of ['light','dark'])for(const width of [1440,768,390]){
    await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);await page.setViewportSize({width,height:1000});
    await page.locator('.administrative-summary').scrollIntoViewIfNeeded();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator('.administrative-summary').screenshot({path:`artifacts/administrative-summary-${theme}-${width}.png`});
  }
  await page.evaluate(()=>document.documentElement.dataset.theme='light');await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('link',{name:/^(Student List|Student Records)$/,exact:true}).click();await page.getByRole('button',{name:'Filters',exact:true}).click();await page.getByLabel('Year level',{exact:true}).selectOption('2');await page.getByLabel('Section',{exact:true}).selectOption('A');await page.getByRole('button',{name:'Apply filters',exact:true}).click();await expect(page.getByRole('button',{name:'View Polish Student 0',exact:true})).toBeVisible();
  await expect(page.getByRole('columnheader',{name:'Year Level',exact:true})).toBeVisible();await expect(page.getByRole('columnheader',{name:'Section',exact:true})).toBeVisible();
  await page.getByRole('columnheader',{name:'Student ID',exact:true}).getByRole('button').click();await page.getByRole('columnheader',{name:'Student ID',exact:true}).getByRole('button').click();await page.getByLabel('Rows per page',{exact:true}).selectOption('10');
  await expect(page.locator('.student-list tbody tr').first()).toContainText('POLISH-1');
  await page.getByRole('columnheader',{name:'Student ID',exact:true}).getByRole('button').click();await page.getByLabel('Rows per page',{exact:true}).selectOption('50');
  await expect(page.locator('.student-list tbody tr').first()).toContainText('POLISH-0');
  await mkdir('artifacts',{recursive:true});
  await page.getByRole('button',{name:/^Filters/}).click();
  for(const theme of ['light','dark']){
    await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
    await page.waitForTimeout(200);
    for(const width of [1440,768,390]){
      await page.setViewportSize({width,height:1000});
      const checks=await page.locator('.record-filter-body select').evaluateAll(elements=>elements.map(el=>{
        const style=getComputedStyle(el),box=el.getBoundingClientRect(),parent=el.parentElement.getBoundingClientRect();
        const lum=color=>{const c=color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return c[0]*.2126+c[1]*.7152+c[2]*.0722;};
        const a=lum(style.color),b=lum(style.backgroundColor);
        return {fontSize:parseFloat(style.fontSize),inside:box.left>=0&&box.right<=innerWidth,contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
      }));
      assert.ok(checks.every(c=>c.fontSize>=14&&c.inside&&c.contrast>=4.5),JSON.stringify(checks));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.locator('.record-filter-body').screenshot({path:`artifacts/student-filters-${theme}-${width}.png`});
    }
  }
  await page.evaluate(()=>document.documentElement.dataset.theme='light');await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('button',{name:'Reset filters',exact:true}).click();
  await expect(page.getByLabel('Year level',{exact:true})).toHaveValue('');
  await expect(page.getByLabel('Section',{exact:true})).toHaveValue('');
  await expect(page.getByRole('button',{name:'Apply filters',exact:true})).toBeVisible();
  for(const program of ['Bachelor of Science in Business Management','Bachelor of Science in Business Administration']){
    await page.getByLabel('Program',{exact:true}).selectOption(program);
    await expect(page.getByLabel('Major',{exact:true}).locator('option')).toHaveText(['All','Marketing Management','Financial Management','Operations Management','Human Resource and Development Management','Economics']);
    await page.getByLabel('Major',{exact:true}).selectOption('Economics');
  }
  await page.getByLabel('Program',{exact:true}).selectOption('Bachelor of Secondary Education');
  await expect(page.getByLabel('Major',{exact:true})).toHaveValue('');
  await expect(page.getByLabel('Major',{exact:true}).locator('option')).toHaveText(['All','English','Mathematics']);
  await page.getByLabel('Program',{exact:true}).selectOption('Bachelor of Science in Information Technology');
  await expect(page.getByLabel('Major',{exact:true}).locator('option')).toHaveText(['All']);
  await page.getByRole('button',{name:'Reset filters',exact:true}).click();
  await page.getByRole('button',{name:'Apply filters',exact:true}).click();
  await expect(page.getByRole('button',{name:'View Polish Student 0',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'View Polish Student 0',exact:true}).click();
  await mkdir('artifacts',{recursive:true});await page.screenshot({path:'artifacts/student-profile-wide.png'});
  await expect(page.locator('.profile-status')).toHaveCount(2);
  await page.getByRole('button',{name:'Education',exact:true}).click();
  await expect(page.getByRole('button',{name:'Education',exact:true})).toHaveAttribute('aria-current','page');
  await page.getByRole('button',{name:'Overview',exact:true}).last().click();
  await expect(page.locator('.profile-tab-content')).toContainText('Student ID');
  const exitMotion=await page.locator('.profile-modal').evaluate(dialog=>{
    const animate=dialog.animate.bind(dialog);
    window.__dialogExit=null;
    dialog.animate=(frames,options)=>{window.__dialogExit={frames,options};return animate(frames,options);};
    dialog.querySelector('.modal-footer button').click();
    return {exists:dialog.isConnected,exit:window.__dialogExit};
  });
  assert.equal(exitMotion.exists,true);
  assert.equal(exitMotion.exit.frames.at(-1).opacity,0);
  await expect(page.locator('.profile-modal')).toHaveCount(0);
  await page.getByRole('button',{name:'View Polish Student 0',exact:true}).click();
  await expect(page.locator('.profile-status')).toHaveCount(2);
  for(const theme of ['light','dark']){
    await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:900});
      const checks=await page.locator('.profile-status').evaluateAll(elements=>elements.map(el=>{
        const style=getComputedStyle(el),box=el.getBoundingClientRect(),parent=el.parentElement.getBoundingClientRect();
        const lum=color=>{const channels=color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;};
        const a=lum(style.color),b=lum(style.backgroundColor);
        return {width:box.width,inside:box.left>=parent.left&&box.right<=parent.right+1,contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
      }));
      assert.ok(checks.every(item=>item.width<220&&item.inside&&item.contrast>=4.5),JSON.stringify(checks));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.screenshot({path:`artifacts/profile-status-${theme}-${width}.png`,animations:'disabled'});
    }
  }
  await page.evaluate(()=>document.documentElement.dataset.theme='light');await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('button',{name:'Edit student',exact:true}).click();
  assert.ok((await page.getByRole('dialog').boundingBox()).width>=1000);
  const editorProgram=page.getByRole('dialog').getByLabel('Course / program *',{exact:true});
  const editorMajor=page.getByRole('dialog').getByLabel('Major',{exact:true});
  await editorProgram.selectOption('Bachelor of Science in Business Management');
  await expect(editorMajor.locator('option')).toHaveText(['Not specified','Marketing Management','Financial Management','Operations Management','Human Resource and Development Management','Economics']);
  await editorMajor.selectOption('Economics');
  await editorProgram.selectOption('Bachelor of Secondary Education');
  await expect(editorMajor).toHaveValue('');
  await expect(editorMajor.locator('option')).toHaveText(['Not specified','English','Mathematics']);
  await editorProgram.selectOption('Bachelor of Science in Information Technology');
  const classification=page.getByRole('dialog').getByLabel('Classification',{exact:true});const originalClassification=await classification.inputValue();
  await classification.selectOption('Irregular');await page.getByRole('button',{name:'Cancel',exact:true}).click();await expect(page.getByRole('dialog',{name:'Discard unsaved changes?',exact:true})).toBeVisible();await page.getByRole('button',{name:'Keep editing',exact:true}).click();await expect(classification).toHaveValue('Irregular');
  await classification.selectOption(originalClassification);await page.getByRole('button',{name:'Cancel',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'View Polish Student 0',exact:true}).click();await page.getByRole('button',{name:'Edit student',exact:true}).click();
  await page.getByRole('dialog').getByLabel('Classification',{exact:true}).selectOption('Irregular');
  for(const width of [1440,390]){await page.setViewportSize({width,height:900});await page.screenshot({path:`artifacts/student-edit-${width}.png`});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
  await page.setViewportSize({width:1440,height:1000});await page.getByRole('button',{name:'Save changes',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  assert.equal((await db.query('SELECT classification FROM students WHERE id=$1',[students[0]])).rows[0].classification,'Irregular');
  await page.getByLabel('Classification',{exact:true}).selectOption('Irregular');await expect(page.getByRole('button',{name:'View Polish Student 1',exact:true})).toHaveCount(0);
  await page.getByRole('link',{name:'ID Validation',exact:true}).click();await expect(page.getByText('Browser current semester',{exact:true})).toBeVisible();
  await expect(page.getByRole('group',{name:'Validation mode'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Cancel and remove',exact:true})).toHaveCount(0);
  await expect(page.getByRole('heading',{name:/Selected IDs/})).toBeVisible();
  await tutorial('Validating student IDs','Student ID validation');
  for(let i=0;i<6;i++){await expect(tour.getByRole('button',{name:'Next',exact:true})).toBeEnabled();await tour.getByRole('button',{name:'Next',exact:true}).click();}
  await expect(tour).toContainText('Tutorial completed');await tour.getByRole('button',{name:'Finish',exact:true}).click();
  assert.equal((await db.query('SELECT count(*)::int n FROM semester_validations')).rows[0].n,0);
  assert.equal((await (await fetch(base+'/api/admin-scanner/device/capture',{headers:{'X-Device-Key':scannerKey}})).json()).data,null);
  await page.getByRole('button',{name:'Start scanning',exact:true}).click();
  await expect(page.getByText('Scan request started. Waiting for Admin Scanner...',{exact:true})).toBeVisible();
  await tutorial('Validating student IDs','Student ID validation');
  for(const theme of ['light','dark'])for(const width of [1440,768,390]){
    await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);await page.setViewportSize({width,height:900});
    await expect(tour).toBeVisible();const b=await tour.boundingBox();assert.ok(b.x>=0&&b.y>=0&&b.x+b.width<=width+1&&b.y+b.height<=901,JSON.stringify(b));
    await page.screenshot({path:`artifacts/tutorial-${theme}-${width}.png`});
  }
  await tour.getByRole('button',{name:'Cancel tutorial',exact:true}).click();await expect(page.locator('.tutorial-target')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Stop scanning',exact:true})).toBeVisible();
  await page.evaluate(()=>document.documentElement.dataset.theme='light');await page.setViewportSize({width:1440,height:1000});
  async function capture(uid){
    let id;
    await expect.poll(async()=>{const response=await fetch(base+'/api/admin-scanner/device/capture',{headers:{'X-Device-Key':scannerKey}});const body=await response.json();id=body.data?.id;return !!id;}).toBe(true);
    const response=await fetch(base+'/api/admin-scanner/device/scans',{method:'POST',headers:{'Content-Type':'application/json','X-Device-Key':scannerKey},body:JSON.stringify({captureId:id,uid})});assert.equal(response.status,200);
  }
  await capture('12345678');await expect(page.locator('.validation-student')).toHaveCount(1);
  await expect(page.getByRole('button',{name:'Cancel and remove',exact:true})).toHaveCount(0);
  await capture('12345678');await expect(page.getByText('Already in list',{exact:true})).toBeVisible();await expect(page.locator('.validation-student')).toHaveCount(1);
  await capture('ABCDEF01');await expect(page.locator('.validation-student')).toHaveCount(2);
  await page.getByRole('checkbox',{name:'Select Polish Student 1',exact:true}).uncheck();
  await expect(page.getByRole('button',{name:'Cancel and remove',exact:true})).toHaveCount(0);
  await page.getByRole('checkbox',{name:'Select Polish Student 1',exact:true}).check();
  await expect(page.getByRole('button',{name:'Cancel and remove',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Stop scanning',exact:true}).click();
  await expect(page.locator('.validation-student')).toHaveCount(2);
  await page.getByRole('button',{name:'Cancel and remove',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('2 pending students');await page.getByRole('button',{name:'Keep selected IDs',exact:true}).click();await expect(page.locator('.validation-student')).toHaveCount(2);
  await page.route('**/api/semesters/validate-batch',async route=>{await route.fetch();await route.abort('failed');},{times:1});
  await page.getByRole('button',{name:'Validate selected IDs (2)',exact:true}).click();await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await expect(page.getByRole('button',{name:'Retry submission',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Cancel and remove',exact:true})).toBeDisabled();await expect(page.getByRole('button',{name:'Single card',exact:true})).toHaveCount(0);
  assert.equal((await db.query('SELECT count(*)::int n FROM semester_validations')).rows[0].n,2);
  await page.getByRole('button',{name:'Retry submission',exact:true}).click();await expect(page.getByText('2 IDs validated or already validated; review individual results below.',{exact:true})).toBeVisible();
  assert.equal((await db.query('SELECT count(*)::int n FROM semester_validations')).rows[0].n,2);
  await mkdir('artifacts',{recursive:true});await page.screenshot({path:'artifacts/validation-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'artifacts/validation-mobile.png',fullPage:true});await page.setViewportSize({width:1440,height:1000});
  await expect(page.getByRole('button',{name:'Cancel and remove',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Remove Polish Student 0 from selected IDs',exact:true}).click();
  await page.getByRole('button',{name:'Remove Polish Student 1 from selected IDs',exact:true}).click();
  await expect(page.locator('.validation-student')).toHaveCount(0);
  assert.equal((await db.query('SELECT count(*)::int n FROM semester_validations')).rows[0].n,2);
  await page.getByRole('button',{name:'Start scanning',exact:true}).click();
  for(let i=0;i<8;i++){
    const uid='A00000'+String(i).padStart(2,'0');
    await db.query("INSERT INTO students(id,student_no,full_name,course,year_level,section,rfid_uid) VALUES($1,$2,$3,'Bachelor of Science in Information Technology','4','F',$4)",[randomUUID(),'BATCH-'+i,'Batch Student '+i,uid]);
    await capture(uid);await expect(page.locator('.validation-student')).toHaveCount(i+1);
  }
  await page.getByRole('button',{name:'Stop scanning',exact:true}).click();
  for(const theme of ['light','dark'])for(const width of [1440,768,390]){
    await page.evaluate(value=>document.documentElement.dataset.theme=value,theme);await page.setViewportSize({width,height:900});
    const region=page.getByRole('region',{name:'Pending ID validations'});await region.evaluate(el=>{el.scrollTop=el.scrollHeight;});
    const positions=await region.evaluate(el=>({top:el.getBoundingClientRect().top,header:el.querySelector('th').getBoundingClientRect().top,scroll:el.scrollTop}));
    assert.ok(positions.scroll>0&&Math.abs(positions.top-positions.header)<3,JSON.stringify(positions));
    await region.focus();await page.keyboard.press('Home');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:`artifacts/validation-batch-${theme}-${width}.png`,fullPage:true});
  }
  await page.evaluate(()=>document.documentElement.dataset.theme='light');await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('button',{name:'Cancel and remove',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Cancel and remove',exact:true}).click();await expect(page.locator('.validation-student')).toHaveCount(0);
  await page.getByRole('link',{name:/^(Report Violation|Incident Reports)$/,exact:true}).click();await page.getByRole('button',{name:'Report violation',exact:true}).click();await page.getByLabel('Search student *',{exact:true}).fill('POLISH-0');await page.locator('.student-result').first().click();await page.getByLabel('Violation type *',{exact:true}).selectOption('OTHER');await page.getByLabel('Specify violation *',{exact:true}).fill('Browser custom violation');await page.getByRole('dialog').getByRole('button',{name:'Report violation',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'View violation for Polish Student 0',exact:true}).click();await page.getByText('Student case history',{exact:true}).click();await expect(page.getByText('1 reports total · 1 pending · 0 cleared',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('link',{name:'Guard post',exact:true}).click();
  async function scan(uid='12345678'){const route='/api/entry-logs/scan',timestamp=String(Date.now()),body=JSON.stringify({uid,deviceId:'gate-01',eventId:randomUUID(),scanMode:'ENTRY_ONLY_V1',occurredAt:new Date().toISOString()});const response=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json','X-Device-ID':'gate-01','X-Timestamp':timestamp,'X-Signature':sign(key,'POST',route,timestamp,body)},body});assert.equal(response.status,201);}
  await page.route('**/api/students/*/photo*',async route=>{await new Promise(r=>setTimeout(r,600));await route.continue();});
  await scan();await expect(page.locator('.scan-photo img')).toBeVisible();await page.waitForFunction(()=>document.querySelector('.scan-photo img')?.complete);
  const monitor=await context.newPage();await monitor.goto(base+'/?display=1');await expect(monitor.locator('.display-border-orange')).toBeVisible();await expect(monitor.getByText('Browser custom violation',{exact:true})).toHaveCount(0);
  for(const width of [1440,390]){await page.setViewportSize({width,height:900});await monitor.setViewportSize({width,height:900});for(const target of [page,monitor]){assert.ok(await target.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));const box=await target.locator('.scan-photo').boundingBox();assert.ok(box.height<600&&box.width<=381,JSON.stringify({width,box,url:target.url()}));const image=await target.locator('.scan-photo img').boundingBox();assert.ok(image.height<=box.height+1);}await page.screenshot({path:`artifacts/polish-guard-${width}.png`,fullPage:true});await monitor.screenshot({path:`artifacts/polish-display-${width}.png`,fullPage:true});}
  await scan('ABCDEF01');await expect(monitor.locator('.display-border-green')).toBeVisible();
  await scan('FFFFFFFF');await expect(monitor.locator('.campus-id-red')).toBeVisible();await expect(monitor.getByText('ID NOT REGISTERED',{exact:true})).toBeVisible();
  await context.setOffline(true);await expect(monitor.locator('.display-border-neutral')).toBeVisible();await context.setOffline(false);
  assert.deepEqual(errors,[]);console.log('PASS: first login for four roles, academic editing/filtering, scanner batch deduplication, Other violation, student history, bounded first photo, public borders/privacy, mobile layouts.');
} finally {await browser?.close();if(server)await new Promise(r=>server.close(r));await db.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();}
