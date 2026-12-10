import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'msedge',headless:true});
const page=await browser.newPage({viewport:{width:1280,height:900}});
const student={id:'11111111-1111-4111-8111-111111111111',name:'Fictional Student',studentNo:'202600001',course:'BS Computer Science',year:'1',section:'A'};
const id='33333333-3333-4333-8333-333333333333',posts=[],errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
 await page.clock.setFixedTime(new Date('2026-11-22T04:00:00Z'));
 await page.route('**/api/**',async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  const reply=data=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data})});
  if(request.method()!=='GET'){
   if(path.endsWith('/read'))return reply({});
   assert.equal(path,'/api/violations');posts.push(request.postDataJSON());
   if(posts.length===1)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false,message:'Temporary test failure'})});
   return reply({id,effectiveDeadline:'2026-11-26T09:00:00Z'});
  }
  if(path==='/api/auth/me')return reply({csrfToken:'test',user:{id:'44444444-4444-4444-8444-444444444444',fullName:'Discipline Officer',role:'DISCIPLINE',active:true,mustChangePassword:false}});
  if(path==='/api/violations/types')return reply({today:'2026-11-22',types:[{code:'NO_ID',name:'No ID Card',referenceSeverity:'MINOR'}]});
  if(path==='/api/violations/recent-students'||path==='/api/violations/students')return reply([student]);
  if(path===`/api/violations/${id}`)return reply({...student,id,studentId:student.id,description:'No ID Card',status:'ACTIVE',createdAt:'2026-11-22T04:00:00Z'});
  if(path.endsWith('/workflow'))return reply({enabled:false});
  if(path==='/api/violations/summary')return reply({pending:1,cleared:0,reported:0,dismissed:0});
  if(path==='/api/students/catalog')return reply({programs:[],majors:{},years:[],sections:[],classifications:[]});
  return reply({records:[],counts:{total:0,pending:0,counted:0},pagination:{page:1,pageSize:20,total:0,totalPages:1}});
 });
 await page.goto('http://127.0.0.1:4000/#violations');
 await page.getByRole('button',{name:'New report',exact:true}).click();
 const form=page.getByRole('dialog',{name:'Report violation',exact:true});
 await form.locator('.recent-scan-student').click();
 await form.getByLabel('Violation type *',{exact:true}).selectOption('NO_ID');
 await form.getByLabel('Remarks',{exact:true}).fill('Fictional officer reporting test.');
 for(let attempt=0;attempt<2;attempt++){
  await form.getByRole('button',{name:'Submit report',exact:true}).click();
  await page.getByRole('button',{name:'Confirm submission',exact:true}).click();
  if(attempt===0){await expect(form).toContainText('Temporary test failure');await expect(page.locator('.report-receipt')).toHaveCount(0);}
 }
 const receipt=page.getByRole('dialog',{name:'Report recorded',exact:true});
 await expect(receipt).toBeVisible();await expect(receipt).toContainText('NEXT STEP FOR YOU');
 await expect(receipt).toContainText('Fictional Student');await expect(receipt).toContainText('No ID Card');
 await expect(receipt).toContainText('Nov 26, 5:00 PM');
 await expect(receipt.locator('[data-initial-focus]')).toBeFocused();
 await page.screenshot({path:'artifacts/officer-report-receipt-light.png',animations:'disabled'});
 await page.evaluate(()=>document.documentElement.dataset.theme='dark');
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:'artifacts/officer-report-receipt-mobile-dark.png',animations:'disabled'});
 await receipt.getByRole('button',{name:'View report',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'Violation record',exact:true})).toContainText('Fictional Student');
 assert.equal(posts.length,2);assert.equal(posts[0].requestId,posts[1].requestId);assert.deepEqual(errors,[]);
 console.log('PASS: Officer report receipt, failed save/retry identity, confirmed deadline, focus, light/dark mobile, View report. No live writes.');
}finally{await browser.close();}
