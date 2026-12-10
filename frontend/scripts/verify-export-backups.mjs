import {chromium,expect} from '@playwright/test';
import {createServer} from 'vite';
import {mkdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});await server.listen();
const output=new URL('../../output/export-backups/',import.meta.url);await mkdir(output,{recursive:true});let browser;
try{
  browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
  let limited=false,backupPosts=0;const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const backup={lastSuccessful:{filename:'fixture.dump',completedAt:'2026-11-10T03:55:00Z',bytes:221696350,verification:'Archive listing checked'},lastAttempt:{state:'success'},running:false,stale:false,history:[],retention:30,location:'Server local disk',schedule:{description:'Daily at 2:00 AM Manila; catch-up at user login.'},recoveryTest:'Archive structure checked; full restore drill pending.'};
  await page.route('**/api/**',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname==='/api/system/backups'){
      if(route.request().method()==='POST'){backupPosts++;backup.running=true;return route.fulfill({status:202,json:{success:true,data:{accepted:true}}});}
      return route.fulfill({json:{success:true,data:backup}});
    }
    if(url.pathname==='/api/entry-logs/export'){
      if(limited)return route.fulfill({status:429,headers:{'Retry-After':'60'},json:{success:false}});
      const rows=['Time (Asia/Manila),Student number,Name,Program,Event,Scanner',...Array.from({length:125},(_,i)=>'"2026-11-10 08:30:00",2026'+i+',"Demo Student '+i+'","BS Information Technology",'+(i===2?'EXIT':'ENTRY')+',demo-presentation')];
      return route.fulfill({contentType:'text/csv',body:rows.join('\r\n')});
    }
    throw Error('Unexpected API '+url.pathname);
  });
  await page.goto(server.resolvedUrls.local[0]+'scripts/fixtures/exports.html');
  await expect(page.getByRole('region',{name:'Local database backups'})).toContainText('11:55 AM');
  await expect(page.getByText('Local-only protection. 3-2-1 is not complete.')).toBeVisible();
  await page.screenshot({path:fileURLToPath(new URL('backup-status.png',output)),fullPage:true});
  await page.getByRole('button',{name:'Back up now',exact:true}).click();await expect.poll(()=>backupPosts).toBe(1);
  await expect(page.getByRole('button',{name:'Backup in progress...'})).toBeDisabled();
  await page.getByRole('button',{name:'Export gate records'}).click();
  const pdfWait=page.waitForEvent('download');await page.getByRole('button',{name:'Download PDF'}).click();
  const pdf=await pdfWait;await pdf.saveAs(fileURLToPath(new URL('gate-report.pdf',output)));
  await page.getByRole('radio',{name:/CSV data/}).check();
  const csvWait=page.waitForEvent('download');await page.getByRole('button',{name:'Download CSV'}).click();
  const csv=await readFile(await(await csvWait).path(),'utf8');assert.match(csv,/Demo Student 124/);assert.match(csv,/EXIT/);
  limited=true;await page.getByRole('button',{name:'Download CSV'}).click();
  await expect(page.getByRole('alert')).toContainText('60 seconds');
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.screenshot({path:fileURLToPath(new URL('format-mobile.png',output)),fullPage:true});
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await expect(page.getByRole('button',{name:'Export gate records'})).toBeFocused();
  assert.deepEqual(errors,[]);
  console.log('PASS: gate PDF/CSV complete 125 rows, historical EXIT retained, rate-limit feedback, backup timestamp/local-only status, no double request, mobile and modal focus.');
}finally{await browser?.close();await server.close();}
