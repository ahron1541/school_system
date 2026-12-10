const {randomUUID}=require('node:crypto');
const {readdir,readFile}=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const {Client}=require('pg');
const {createDatabase}=require('../src/database/client');
const {createApp}=require('../src/app/app');
const {sign}=require('../src/features/gate/device-security');
async function main(){
  const admin=new Client({connectionString:process.env.DATABASE_URL});await admin.connect();
  const schema='test_gate_load_'+randomUUID().replaceAll('-','');await admin.query('CREATE SCHEMA '+schema);
  const url=new URL(process.env.DATABASE_URL);url.searchParams.set('options','-c search_path='+schema);
  const db=createDatabase(url.toString());let server,browser;
  try {
    const dir=path.join(__dirname,'../src/database/migrations');for(const name of(await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.query(await readFile(path.join(dir,name),'utf8'));
    const actor=randomUUID(),term=randomUUID();await db.query("INSERT INTO users(id,username,full_name,role,password_hash) VALUES($1,'load.test','Load Test','ADMIN','test')",[actor]);
    await db.query('INSERT INTO semesters(id,name,active,created_by) VALUES($1,$2,true,$3)',[term,'Load test semester',actor]);
    for(let i=0;i<650;i++)await db.query("INSERT INTO students(id,student_no,full_name,course,year_level,rfid_uid) VALUES($1,$2,$3,'IT','1',$4)",[randomUUID(),'LOAD-'+i,'Load Student '+i,(i+1).toString(16).padStart(8,'0').toUpperCase()]);
    const realtime=process.argv.includes('--realtime'),live=process.argv.includes('--live'),clockStart=performance.now(),schoolStart=realtime?Date.now():Date.parse('2026-10-05T00:00:00.000Z');
    let now=new Date(schoolStart);const clock=()=>realtime?new Date(schoolStart+performance.now()-clockStart):now;
    const origins=[];
    const config={gateEnabled:true,deviceId:'gate-01',deviceKey:'d'.repeat(64),schoolSessionStart:'00:00',schoolSessionEnd:'23:59',serveFrontend:live,appOrigins:origins};
    const app=createApp(config,{db,clock});server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
    const base='http://127.0.0.1:'+server.address().port,route='/api/entry-logs/scan';
    origins.push(base);
    let guard,display,uiErrors=[];
    if(live){
      const password=randomUUID()+randomUUID();
      await db.query('UPDATE users SET password_hash=$1 WHERE id=$2',[await require('bcryptjs').hash(password,4),actor]);
      const {createRequire}=require('node:module');
      const {chromium}=createRequire(path.resolve(__dirname,'../../frontend/package.json'))('@playwright/test');
      browser=await chromium.launch({channel:'msedge',headless:true});
      const context=await browser.newContext({viewport:{width:1440,height:900}});
      guard=await context.newPage();guard.on('pageerror',error=>uiErrors.push(error.message));
      await guard.goto(base+'/#guard');await guard.getByLabel('Username',{exact:true}).fill('load.test');await guard.getByLabel('Password',{exact:true}).fill(password);await guard.getByRole('button',{name:'Sign in',exact:true}).click();
      await guard.getByRole('heading',{name:'Guard post',exact:true}).waitFor();
      display=await context.newPage();display.on('pageerror',error=>uiErrors.push(error.message));await display.goto(base+'/?display=1');
    }
    async function send(index){const card=index<500?index%100:index;const body=JSON.stringify({scanMode:'ENTRY_ONLY_V1',deviceId:config.deviceId,eventId:randomUUID(),uid:(card+1).toString(16).padStart(8,'0').toUpperCase(),occurredAt:clock().toISOString()}),stamp=String(Date.now()),start=performance.now();const res=await fetch(base+route,{signal:AbortSignal.timeout(8000),method:'POST',headers:{'Content-Type':'application/json','X-Device-ID':config.deviceId,'X-Timestamp':stamp,'X-Signature':sign(config.deviceKey,'POST',route,stamp,body)},body});const result=await res.json();assert.equal(res.status,201,JSON.stringify(result));assert.equal(result.data.eventType,'ENTRY',`Scan ${index}: ${JSON.stringify(result)}`);if(index%50===0){const retry=await fetch(base+route,{signal:AbortSignal.timeout(8000),method:'POST',headers:{'Content-Type':'application/json','X-Device-ID':config.deviceId,'X-Timestamp':stamp,'X-Signature':sign(config.deviceKey,'POST',route,stamp,body)},body});assert.equal(retry.status,200);assert.equal((await retry.json()).data.duplicate,true);}return performance.now()-start;}
    async function phase(label,start,count,interval,advance){
      const began=performance.now(),memory=process.memoryUsage().rss,times=[],running=[],failures=[];
      for(let i=0;i<count;i++){
        const wait=began+i*interval-performance.now();if(wait>0)await new Promise(r=>setTimeout(r,wait));
        if(interval&&performance.now()-(began+i*interval)>10000){failures.push(new Error('Test scheduling interrupted for more than 10 seconds; refusing an artificial catch-up burst.'));}
        if(failures.length)break;
        if(advance)now=new Date(+now+3600);
        // Observe failures immediately, then drain in-flight requests before database cleanup.
        const job=send(start+i).then(ms=>times.push(ms)).catch(error=>failures.push(error));running.push(job);
        if(advance&&!interval)await job;
        if(i&&i%100===0)console.log(label+': '+i+'/'+count);
      }
      await Promise.all(running);if(failures.length)throw new AggregateError(failures,label+' failed');
      if(live){await guard.locator('.guard-totals').waitFor();assert.deepEqual(uiErrors,[]);}
      times.sort((a,b)=>a-b);assert.ok(times[Math.floor(count*.95)]<(advance?750:1500),'p95 latency target exceeded');console.log(JSON.stringify({phase:label,requests:count,elapsedSeconds:(performance.now()-began)/1000,meanMs:times.reduce((a,b)=>a+b,0)/count,p95Ms:times[Math.floor(count*.95)],p99Ms:times[Math.floor(count*.99)],errors:0,rssDeltaMiB:(process.memoryUsage().rss-memory)/1048576}));
    }
    await phase(process.argv.includes('--realtime')?'500 scans over 30 minutes':'500 scans accelerated over simulated 30 minutes',0,500,process.argv.includes('--realtime')?3600:0,true);
    await phase('5 requests per second',500,50,200,false);
    await phase('10 requests per second',550,100,100,false);
    assert.equal((await db.query('SELECT count(*)::int n FROM entry_logs')).rows[0].n,650);
    assert.equal((await db.query('SELECT count(*)::int n FROM student_presence')).rows[0].n,0);
    assert.equal((await db.query('SELECT 1 FROM scan_events e JOIN students s ON s.id=e.student_id WHERE e.uid<>s.rfid_uid')).rowCount,0);
    assert.equal((await db.query('SELECT count(DISTINCT student_id)::int n FROM entry_logs')).rows[0].n,250);
    assert.equal((await db.query("SELECT 1 FROM student_presence p JOIN scan_events e ON e.id=p.last_gate_event_id WHERE p.student_id<>e.student_id OR e.result->>'eventType'<>'ENTRY'")).rowCount,0);
    if(live){
      const {expect}=require('node:module').createRequire(path.resolve(__dirname,'../../frontend/package.json'))('@playwright/test');
      await expect(guard.locator('.guard-totals dd').nth(0)).toHaveText('650');
      await expect(guard.locator('.guard-totals dd').nth(1)).toHaveText('250');
      await expect(display.locator('.public-entry-result strong')).toHaveText('ENTRY RECORDED');
      await expect(guard.locator('.scan-identity h2')).toHaveText('Load Student 649');
      await expect(display.locator('.scan-details h2')).toHaveText('Load');
      assert.deepEqual(uiErrors,[]);console.log('PASS: Guard and public monitor stayed connected through the soak and bursts, with final totals and private/public identities verified.');
    }
    console.log('PASS: 650 entries, 250 unique students, repeated entries and idempotent retries, no presence writes. Isolated test data only.');
  }finally{await browser?.close();if(server)await new Promise(r=>server.close(r));await db.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
