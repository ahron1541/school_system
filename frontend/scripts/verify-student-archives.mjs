import {chromium,expect} from '@playwright/test';
import {createServer} from 'vite';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});await server.listen();let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const semester={id:'22222222-2222-4222-8222-222222222222',name:'1st Semester 2099-2100',active:true};
 const previous={id:'33333333-3333-4333-8333-333333333333',name:'2nd Semester 2098-2099',active:false};
 const student={id:'11111111-1111-4111-8111-111111111111',name:'Fictional Practice Student',nameParts:{lastName:'Student',givenName:'Fictional Practice'},studentNo:'209900001',course:'BSIT',year:'2',section:'A',active:false,uid:'AABBCCDD'};
 let archived=false,mutations=0,fail=true;const requestIds=[];
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;let data;
  if(p.endsWith('/archive-options'))data={enabled:true,semesters:[semester,previous]};
  else if(p.endsWith('/catalog'))data={programs:['BSIT'],majors:{},years:['2'],sections:['A'],classifications:['Regular']};
  else if(p.endsWith('/directory')){const wantsArchived=url.searchParams.get('archiveState')==='archived';const items=wantsArchived===archived?[{...student,...(archived?{archive:{id:'44444444-4444-4444-8444-444444444444',semester_id:semester.id,semester_name:semester.name,archived_at:'2099-01-01T00:00:00Z',archived_by_name:'Fictional Administrator'}}:{})}]:[];data={items,total:items.length,page:1,pages:1,pageSize:20,options:{}};}
  else if(req.method()==='POST'){mutations++;requestIds.push(req.postDataJSON().requestId);if(fail){fail=false;return route.fulfill({status:503,json:{success:false,message:'Archive request could not be confirmed. Retry.'}});}archived=!p.endsWith('/restore');data={id:'44444444-4444-4444-8444-444444444444'};}
  else data=[];
  await route.fulfill({json:{success:true,data}});
 });
 const url=server.resolvedUrls.local[0]+'scripts/fixtures/student-workflow.html?mode=list-ADMIN';
 await page.goto(url);await expect(page.getByRole('cell',{name:'Not enrolled',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Actions for STUDENT, FICTIONAL PRACTICE'}).click();
 await page.getByRole('button',{name:'Archive Student',exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText(semester.name);await expect(page.getByRole('dialog')).toContainText('209900001');
 await page.getByRole('button',{name:'Archive Student',exact:true}).last().click();await expect(page.getByRole('alert')).toContainText('could not be confirmed');
 await expect(page.getByRole('dialog')).toBeVisible();
 await page.getByRole('button',{name:'Archive Student',exact:true}).last().click();await expect(page.locator('.success-notice [role=status]')).toContainText('Student Archived Successfully');assert.equal(requestIds[0],requestIds[1]);
 await page.getByRole('button',{name:'Archived Students',exact:true}).click();await expect(page.getByRole('cell',{name:'Fictional Administrator',exact:false})).toBeVisible();
 await mkdir('../output/student-archives',{recursive:true});
 for(const width of [1366,390]){await page.setViewportSize({width,height:900});await page.screenshot({path:`../output/student-archives/archive-${width}.png`,fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Page should not overflow horizontally');}
 await page.setViewportSize({width:1366,height:900});await page.getByRole('button',{name:'Actions for STUDENT, FICTIONAL PRACTICE'}).click();await page.getByRole('button',{name:'Restore Student',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('Enrollment, RFID assignment, and disciplinary records will not change');
 await page.getByRole('button',{name:'Restore Student',exact:true}).last().click();await expect(page.locator('.success-notice [role=status]')).toContainText('Student Restored Successfully');
 await page.getByRole('button',{name:'Student List',exact:true}).click();await expect(page.getByRole('cell',{name:'Not enrolled',exact:true})).toBeVisible();
 await page.getByLabel('Academic Year',{exact:true}).selectOption('2098-2099');await page.getByLabel('Semester',{exact:true}).selectOption(previous.id);await expect(page.getByLabel('Semester',{exact:true})).toHaveValue(previous.id);
 assert.equal(mutations,3);assert.deepEqual(errors,[]);
 console.log('PASS: archive/restore, failed save retry ID, semester filters, preserved non-enrollment, desktop/mobile screenshots');
}finally{await browser?.close();await server.close();}
