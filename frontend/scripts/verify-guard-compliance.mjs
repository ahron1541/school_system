import {chromium,expect} from '@playwright/test';
import {createServer} from 'vite';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});await server.listen();let browser;
try{
  browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:1100,height:750}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/guard/students/*/cases',route=>route.fulfill({json:{success:true,data:{enabled:true,enforcementEnabled:true,asOf:'2026-11-11T08:00:00+08:00',restrictions:[],cases:[
    {id:'due',description:'Office compliance requirement',contactState:'REQUIRED',effectiveDeadline:'2026-11-18T08:00:00+08:00',canExtend:true},
    {id:'late',description:'Overdue report',contactState:'REQUIRED',effectiveDeadline:'2026-11-10T08:00:00+08:00'},
    {id:'visited',description:'Visited case',contactState:'REQUIRED',visitedAt:'2026-11-10T08:00:00+08:00'}
  ]}}}));
  await page.goto(server.resolvedUrls.local[0]+'scripts/fixtures/compliance.html');
  await expect(page.getByText('7 days remaining',{exact:true})).toBeVisible();
  await expect(page.getByText('Overdue by 1 day',{exact:true})).toBeVisible();
  await expect(page.locator('.guard-compliance-summary')).not.toContainText('Visited case');
  await page.locator('.guard-compliance-summary').getByRole('button',{name:'Review / extend deadline'}).click();
  assert.equal(await page.evaluate(()=>window.openedCase),'due');
  await mkdir('../output/guard-compliance',{recursive:true});
  await page.screenshot({path:'../output/guard-compliance/desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:'../output/guard-compliance/mobile.png',fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('PASS: remaining/overdue compliance, visited exclusion, correct case link, mobile overflow.');
}finally{await browser?.close();await server.close();}
