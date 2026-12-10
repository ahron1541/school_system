import {createServer} from 'vite';
import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {mkdir,readFile} from 'node:fs/promises';
const server=await createServer({plugins:[{name:'backup-fixture',configureServer(s){s.middlewares.use('/__backup',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__backup','<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/scripts/fixtures/reporting.jsx"></script></body></html>'));});}}],server:{host:'127.0.0.1',port:0}});
await server.listen();const browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage();
let state='running',fail=true,posts=0;const errors=[];page.on('pageerror',e=>errors.push(e.message));
const archive=gzipSync('fictional backup transport fixture');
await page.route('**/api/system/backups/download**',async route=>{
 const url=new URL(route.request().url());
 if(route.request().method()==='POST'){posts++;return route.fulfill({status:202,json:{success:true,data:{id:'fixture'}}});}
 if(url.pathname.endsWith('/file')){
  await new Promise(r=>setTimeout(r,400));
  if(fail)return route.fulfill({status:500,json:{success:false,message:'Fixture transfer failed. Retry download.'}});
  return route.fulfill({body:archive,headers:{'Content-Type':'application/gzip','Content-Length':String(archive.length),'Content-Disposition':'attachment; filename="cvsu-backup-fixture.tar.gz"'}});
 }
 return route.fulfill({json:{success:true,data:{state,stage:'dumping',createdAt:Date.now()-10000}}});
});
try{
 await mkdir('artifacts/backup',{recursive:true});
 await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/__backup?backup');
 await page.getByLabel('Confirm your password').fill('fictional-password');await page.getByRole('button',{name:'Prepare download'}).click();
 await expect(page.getByText('Copying database records and photos',{exact:true})).toBeVisible();
 await expect(page.getByRole('progressbar')).not.toHaveAttribute('value');assert.equal(posts,1);
 for(const width of [390,1440])for(const theme of ['light','dark']){await page.setViewportSize({width,height:900});await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);await page.waitForTimeout(250);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:'artifacts/backup/'+width+'-'+theme+'.png'});}
 state='ready';await expect(page.getByRole('button',{name:'Download backup archive'})).toBeVisible({timeout:6000});
 await page.getByRole('button',{name:'Download backup archive'}).click();await expect(page.getByRole('progressbar')).toBeVisible();
 await expect(page.getByText('Fixture transfer failed. Retry download.')).toBeVisible();await expect(page.getByText(/Backup received and handed/)).toHaveCount(0);
 fail=false;const event=page.waitForEvent('download');await page.getByRole('button',{name:'Download backup archive'}).click();const download=await event;
 assert.equal(download.suggestedFilename(),'cvsu-backup-fixture.tar.gz');assert.deepEqual(await readFile(await download.path()),archive);
 await expect(page.getByText(/Backup received and handed/)).toBeVisible();assert.equal(posts,1);assert.deepEqual(errors,[]);
 console.log('PASS: preparation stages, indeterminate progress, transfer error/retry, actual gzip download, duplicate protection, mobile and themes.');
}finally{await browser.close();await server.close();}
