import {chromium,expect} from '@playwright/test';
import {createServer} from 'vite';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),{offenseReference}=require('../../backend/src/features/violations/offense-reference.js');
const types=[['NO_ID','No ID Card'],['BULLYING','Bullying'],['OTHER','Other']].map(([code,name])=>({code,name,...offenseReference(code)}));
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});await server.listen();let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage(),errors=[],submissions=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{
  const p=new URL(route.request().url()).pathname;let data;
  if(p.endsWith('/types'))data={types};
  else if(p==='/api/students/student')data={id:'student',name:'Test Student',studentNo:'123',course:'Test Program',year:'1'};
  else if(p==='/api/violations'&&route.request().method()==='POST'){submissions.push(route.request().postDataJSON());data={id:'report'};}
  else if(p==='/api/violations/report')data={createdAt:'2026-11-15T00:00:00Z'};
  else throw Error('Unexpected request '+p);
  await route.fulfill({json:{success:true,data}});
 });
 const url=server.resolvedUrls.local[0]+'scripts/fixtures/offense-reference.html';
 await page.goto(url+'?mode=guard');
 await page.getByLabel('Violation type *').selectOption('NO_ID');await expect(page.locator('.offense-reference')).toContainText('Minor');
 await page.getByLabel('Violation type *').selectOption('BULLYING');await expect(page.locator('.offense-reference')).toContainText('Major');
 await page.getByLabel('Violation type *').selectOption('OTHER');await page.getByLabel('Specify violation *').fill('ID hair uniform incident');
 await expect(page.locator('.offense-reference')).toHaveText('For officer review');
 await page.getByLabel('Violation type *').selectOption('NO_ID');
 await mkdir('../output/offense-reference',{recursive:true});
 await page.screenshot({path:'../output/offense-reference/guard.png',fullPage:true});
 await page.getByRole('button',{name:'Submit report',exact:true}).click();await expect(page.getByRole('heading',{name:'Report recorded'})).toBeVisible();
 assert.equal(submissions.length,1);assert.equal(submissions[0].severity,undefined);assert.equal(submissions[0].offenseCode,'NO_ID');
 await page.goto(url+'?mode=officer');await expect(page.getByLabel('Severity',{exact:true})).toHaveValue('MINOR');
 await page.getByRole('button',{name:'Change category'}).click();await page.getByLabel('Violation category',{exact:true}).selectOption('BULLYING');
 await expect(page.getByLabel('Severity',{exact:true})).toHaveValue('MAJOR');
 await page.getByLabel('Violation category',{exact:true}).selectOption('OTHER');await expect(page.getByLabel('Severity',{exact:true})).toHaveValue('');
 await page.getByLabel('Severity',{exact:true}).selectOption('MINOR');await page.getByLabel('Violation category',{exact:true}).selectOption('BULLYING');
 await expect(page.getByLabel('Severity',{exact:true})).toHaveValue('MINOR');await expect(page.getByText(/Your assessment differs/)).toBeVisible();
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:'../output/offense-reference/officer-mobile.png',fullPage:true});
 await page.goto(url+'?mode=saved');await expect(page.getByLabel('Severity',{exact:true})).toHaveValue('MAJOR');
 await expect(page.getByText(/Your assessment differs/)).toBeVisible();assert.deepEqual(errors,[]);
 console.log('PASS: Guard badge/submission, Other, officer suggestions, saved/manual severity preservation and mobile layout.');
}finally{await browser?.close();await server.close();}
