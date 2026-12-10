import {chromium} from '@playwright/test';
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {parseEnv} from 'node:util';
import {randomUUID,randomBytes} from 'node:crypto';
const require=createRequire(new URL('../../backend/package.json',import.meta.url));
const {Client}=require('pg'),bcrypt=require('bcryptjs');
const {createDatabase}=require('./src/database/client'),{createApp}=require('./src/app/app');
const env=parseEnv(await readFile(new URL('../../backend/.env',import.meta.url),'utf8'));
const admin=new Client({connectionString:env.DATABASE_URL});await admin.connect();
const schema='test_mobile_audit_'+randomUUID().replaceAll('-','');
await admin.query('CREATE SCHEMA '+schema);
const url=new URL(env.DATABASE_URL);url.searchParams.set('options','-c search_path='+schema);
const db=createDatabase(url.toString());let server,browser;
const results=[],errors=[],failures=[],output='artifacts/mobile-audit';
await mkdir(output,{recursive:true});
try{
 const dir=new URL('../../backend/src/database/migrations/',import.meta.url);
 for(const file of(await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.query(await readFile(new URL(file,dir),'utf8'));
 const password=randomBytes(20).toString('hex');
 for(const role of ['ADMIN','GUARD','REGISTRAR','DISCIPLINE'])await db.query('INSERT INTO users(id,username,full_name,role,password_hash) VALUES($1,$2,$3,$4,$5)',[randomUUID(),role.toLowerCase(),'Audit '+role,role,await bcrypt.hash(password,4)]);
 await db.query("INSERT INTO students(id,student_no,full_name,course,year_level,section) VALUES($1,'209900001','Fictional Long Student Name For Layout Review','Bachelor of Science in Information Technology','2','A')",[randomUUID()]);
 const origins=[];
 server=createApp({serveFrontend:true,appOrigins:origins,deviceKey:randomBytes(32).toString('hex'),adminScannerKey:randomBytes(32).toString('hex'),gateEnabled:true,deviceId:'gate-01',schoolSessionStart:'00:00',schoolSessionEnd:'23:59',gateDuplicateSeconds:5,disciplinaryWorkflowEnabled:true},{db}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;origins.push(base);
 browser=await chromium.launch({channel:'msedge',headless:true});
 for(const role of ['ADMIN','GUARD','REGISTRAR','DISCIPLINE']){
  const context=await browser.newContext({viewport:{width:1440,height:900},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',reducedMotion:'reduce'}),page=await context.newPage();
  page.on('pageerror',e=>errors.push({role,url:page.url(),message:e.message}));
  await page.goto(base);await page.getByLabel('Username',{exact:true}).fill(role.toLowerCase());await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.getByRole('navigation',{name:'Main navigation'}).waitFor();
  const links=await page.getByRole('navigation',{name:'Main navigation'}).locator('a[href^="#"]').evaluateAll(nodes=>nodes.map(n=>({href:n.getAttribute('href'),label:n.innerText})));
  for(const link of links){
   await page.evaluate(hash=>location.hash=hash,link.href);await page.waitForTimeout(600);
   for(const [width,height] of [[360,800],[390,844],[430,932],[768,1024],[844,390],[1440,900]])for(const theme of ['light','dark']){
    await page.setViewportSize({width,height});await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);await page.waitForTimeout(80);
    const measurement=await page.evaluate(()=>{
     const visible=el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
     const controls=[...document.querySelectorAll('main button,main input,main select,main textarea')].filter(visible);
     return {pageOverflow:document.documentElement.scrollWidth>innerWidth+1,smallTargets:controls.filter(e=>{const r=e.getBoundingClientRect();return r.height<44||r.width<44;}).slice(0,12).map(e=>({label:e.getAttribute('aria-label')||e.innerText||e.name,height:Math.round(e.getBoundingClientRect().height),width:Math.round(e.getBoundingClientRect().width)})),alerts:[...document.querySelectorAll('main [role=alert]')].filter(visible).map(e=>e.innerText)};
    });
    results.push({role,page:link.label,route:link.href,width,height,theme,...measurement});
    if(width===390||(width===1440&&theme==='light'))await page.screenshot({path:`${output}/${role}-${link.href.slice(1)}-${width}-${theme}.png`,animations:'disabled'});
   }
  }
  await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Open navigation',exact:true}).click();await page.getByRole('navigation',{name:'Main navigation'}).waitFor();
  console.log(role+': '+links.length+' pages checked; phone menu opened.');await context.close();
 }
}catch(error){failures.push(error.message);process.exitCode=1;console.error(error.message);}
finally{
 await writeFile(output+'/results.json',JSON.stringify({results,errors,failures},null,2));
 await browser?.close();if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
 await db.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();
 console.log(JSON.stringify({checks:results.length,overflow:results.filter(r=>r.pageOverflow).length,consoleErrors:errors.length,failures}));
}
