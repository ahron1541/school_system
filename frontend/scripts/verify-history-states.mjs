import {chromium,expect} from '@playwright/test';
import {createServer} from 'vite';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});await server.listen();let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1000,height:850}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));let mode='slow',saveFails=true;
 const row={id:'case1',description:'Incomplete School Uniform',status:'ACTIVE',createdAt:'2026-11-15T02:30:00Z',reportedBy:'Gate Guard'};
 await page.route('**/api/**',async route=>{
  const url=new URL(route.request().url());
  if(route.request().method()==='POST'){await route.fulfill({status:saveFails?422:200,json:saveFails?{success:false,message:'Enter a more detailed remark.',error:{code:'INVALID_REMARK'}}:{success:true,data:{}}});return;}
  if(mode==='slow')await new Promise(resolve=>setTimeout(resolve,3500));
  if(['offline','server','denied','expired'].includes(mode)){
   if(mode==='offline'){await route.abort();return;}
   await route.fulfill({status:{server:500,denied:403,expired:401}[mode],json:{success:false,message:'Unavailable'}});return;
  }
  const timeline=url.pathname.includes('/history');
  await route.fulfill({json:{success:true,data:timeline?{records:[{id:'note',action:'REMARK',author:'Discipline Officer',at:row.createdAt,remarks:'Detailed context. '.repeat(30)}],hasMore:false,page:1}:{counts:{total:1,pending:1,cleared:0,dismissed:0,counted:0},records:url.searchParams.get('status')?[]:[row],page:1,pages:1}}});
 });
 const url=server.resolvedUrls.local[0]+'scripts/fixtures/history.html';
 await page.goto(url);await expect(page.getByRole('status',{name:'Loading history'})).toBeVisible();await expect(page.getByText(/Still waiting for the server/)).toBeVisible();
 await expect(page.getByRole('button',{name:'Incomplete School Uniform'})).toBeVisible();mode='ok';
 await page.getByRole('button',{name:'Incomplete School Uniform'}).click();assert.equal(await page.evaluate(()=>window.selectedCase),'case1');
 await mkdir('../output/history-states',{recursive:true});await page.screenshot({path:'../output/history-states/student-desktop.png',fullPage:true});
 mode='server';await page.getByRole('button',{name:'Refresh history',exact:true}).click();await expect(page.getByText('History could not be updated')).toBeVisible();await expect(page.getByRole('button',{name:'Incomplete School Uniform'})).toBeVisible();
 await expect(page.getByText(/Previously loaded records remain readable/)).toBeVisible();await page.getByRole('button',{name:'Use manual refresh'}).click();await expect(page.getByRole('button',{name:'Resume automatic updates'})).toBeVisible();
 mode='denied';await expect(page.getByRole('button',{name:'Retry history'})).toBeEnabled();await page.getByRole('button',{name:'Retry history'}).click();await expect(page.getByText('History access unavailable')).toBeVisible();await expect(page.getByRole('button',{name:'Incomplete School Uniform'})).toHaveCount(0);
 mode='ok';await page.reload();await page.getByLabel('Case status').selectOption('CLEARED');await expect(page.getByText('No cases with this status')).toBeVisible();await page.getByRole('button',{name:'Show all available cases'}).click();await expect(page.getByRole('button',{name:'Incomplete School Uniform'})).toBeVisible();
 mode='expired';await page.getByRole('button',{name:'Refresh history',exact:true}).click();await expect(page.getByText('Your session has expired')).toBeVisible();await expect(page.locator('.history-record-list')).toHaveCount(0);
 mode='ok';await page.goto(url+'?timeline');await expect(page.getByText('Remark added',{exact:true})).toBeVisible();await page.getByText('Read remarks',{exact:true}).click();await expect(page.getByText('Detailed context. '.repeat(30).trim(),{exact:true})).toBeVisible();
 await page.getByLabel('Add remarks (optional)').fill('Test remark');await page.getByRole('button',{name:'Save remark'}).click();await expect(page.getByLabel('Add remarks (optional)')).toHaveAttribute('aria-invalid','true');await expect(page.getByLabel('Add remarks (optional)')).toHaveValue('Test remark');
 saveFails=false;await page.getByLabel('Add remarks (optional)').fill('Corrected detailed remark');await page.getByRole('button',{name:'Save remark'}).click();await expect(page.getByText(/Remark saved. The case status is unchanged/)).toBeVisible();
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.dataset.theme='dark');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'../output/history-states/timeline-mobile-dark.png',fullPage:true});
 assert.deepEqual(errors,[]);console.log('PASS: skeleton/slow, cached server failure, manual mode, 403/401 cache removal, empty reset, timeline, inline validation and save success.');
}finally{await browser?.close();await server.close();}
