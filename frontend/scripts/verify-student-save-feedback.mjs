import {chromium,expect} from '@playwright/test';
import {createServer} from 'vite';
import {createCanvas} from '@napi-rs/canvas';
import assert from 'node:assert/strict';
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});await server.listen();let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 let puts=0,uploads=0,failRecord=true,failPhoto=true;const png=createCanvas(100,100).toBuffer('image/png');
 await page.route('**/test-photo.png*',r=>r.fulfill({contentType:'image/png',body:png}));
 await page.route('**/api/**',async r=>{const req=r.request(),p=new URL(req.url()).pathname;let data=[];
  if(p.endsWith('/catalog'))data={programs:['BSIT'],majors:{},years:['1','2','3','4'],sections:['A'],classifications:['Regular']};
  else if(p.endsWith('/photo')&&req.method()==='PUT'){uploads++;if(failPhoto){failPhoto=false;return r.fulfill({status:503,json:{success:false,message:'Photo unavailable'}});}data={photo:'/test-photo.png'};}
  else if(p.startsWith('/api/students/')&&req.method()==='PUT'){puts++;if(failRecord){failRecord=false;return r.fulfill({status:503,json:{success:false,message:'Save unavailable'}});}data={...req.postDataJSON(),id:'11111111-1111-4111-8111-111111111111',changes:{fields:[],rfid:req.postDataJSON().uid?'registered':null}};}
  return r.fulfill({json:{success:true,data}});
 });
 const url=server.resolvedUrls.local[0]+'scripts/fixtures/student-workflow.html?mode=edit';
 await page.goto(url);await expect(page.getByRole('button',{name:'Save changes',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'RFID',exact:true}).click();await page.getByLabel('RFID UID',{exact:true}).fill('AABBCCDD');
 await page.getByRole('button',{name:'Save changes',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Unable to save');assert.equal(await page.evaluate(()=>window.saveMessage),undefined);await expect(page.getByLabel('RFID UID',{exact:true})).toHaveValue('AABBCCDD');
 await page.getByRole('button',{name:'Save changes',exact:true}).click();await expect.poll(()=>page.evaluate(()=>window.saveMessage)).toContain('RFID Registration Successful');
 await page.reload();await page.getByLabel('Student picture',{exact:true}).setInputFiles({name:'sample.png',mimeType:'image/png',buffer:png});
 await page.getByRole('button',{name:'Save changes',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Photo upload failed');const savedPuts=puts;
 await page.getByRole('button',{name:'Save changes',exact:true}).click();await expect.poll(()=>page.evaluate(()=>window.saveMessage)).toContain('Photo');assert.equal(puts,savedPuts,'Photo retry must not resubmit the student');assert.equal(uploads,2);assert.deepEqual(errors,[]);
 console.log('PASS: unchanged Save disabled, failed save keeps UID, confirmed RFID feedback, photo failure and upload-only retry');
}finally{await browser?.close();await server.close();}
