import {createServer} from 'vite';
import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
async function auditTables(dir){
 let count=0;
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const file=path.join(dir,entry.name);
  if(entry.isDirectory()){count+=await auditTables(file);continue;}
  if(!/\.[jt]sx?$/.test(file))continue;
  const source=await readFile(file,'utf8');
  if(/<table\b/.test(source))assert.ok(['ResponsiveTable.jsx','Loading.jsx'].includes(entry.name),'Record table bypasses shared PDF control: '+file);
  count+=(source.match(/<ResponsiveTable\b/g)||[]).length;
 }
 return count;
}
console.log('PDF-enabled table instances:',await auditTables('src'));
const server=await createServer({plugins:[{name:'table-fixture',configureServer(s){s.middlewares.use('/__tables',async(req,res,next)=>{try{res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml('/__tables','<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/scripts/fixtures/table-updates.jsx"></script></body></html>'));}catch(e){next(e);}});}}],server:{host:'127.0.0.1',port:0}});
await server.listen();
const browser=await chromium.launch({channel:'msedge',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
 await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/__tables');
 await expect(page.getByRole('cell',{name:'21',exact:true})).toBeVisible();
 const report=await page.evaluate(async()=>{const {tableReport}=await import('/src/shared/lib/tableReport.js');return tableReport(document.querySelector('table'));});
 assert.equal(report.sections[0].body[0][0],'21');
 assert.equal(report.sections[0].body[0][1],'209900001');
 assert.ok(!report.sections[0].head.includes('Actions'));
 assert.match(report.scope,/Displayed rows only/);
 const audit=await page.evaluate(async()=>{
  const {tableReport}=await import('/src/shared/lib/tableReport.js');
  const table=document.createElement('table');
  table.innerHTML='<thead><tr><th>Time</th><th>Action</th><th>Record</th><th>Actions</th></tr></thead><tbody><tr><td>Dec 3, 2026</td><td>Judgment saved</td><td>Fictional record</td><td><button>View</button></td></tr></tbody>';
  return tableReport(table);
 });
 assert.deepEqual(audit.sections[0].head,['Time','Action','Record']);
 assert.deepEqual(audit.sections[0].body,[['Dec 3, 2026','Judgment saved','Fictional record']]);
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export displayed rows (PDF)',exact:true}).click();
 const file=await download;assert.match(file.suggestedFilename(),/\.pdf$/);
 assert.equal((await readFile(await file.path())).subarray(0,5).toString(),'%PDF-');
 await expect(page.getByRole('status')).toHaveText('PDF sent to your browser for download.');
 await mkdir('artifacts/table-updates',{recursive:true});
 for(const [width,theme]of [[1440,'light'],[390,'light'],[390,'dark']]){
  await page.setViewportSize({width,height:900});
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  const columns=await page.locator('.record-filter-fields').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
  assert.equal(columns,width>640?2:1);
  await expect(page.getByRole('cell',{name:/^(No\. )?21$/})).toBeVisible();
  if(width===390)assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.screenshot({path:`artifacts/table-updates/${width}-${theme}.png`,fullPage:true});
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: continuous row numbers, unchanged student IDs, PDF download and scope, action exclusion, Admin columns and mobile themes.');
}finally{await browser.close();await server.close();}
