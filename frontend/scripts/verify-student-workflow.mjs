import {chromium,expect} from '@playwright/test';
import {createServer} from 'vite';
import {mkdir} from 'node:fs/promises';
import {createCanvas} from '@napi-rs/canvas';
import assert from 'node:assert/strict';
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false,headers:{'Content-Security-Policy':"img-src 'self' data: blob:"}}});await server.listen();let browser;
const canvas=createCanvas(300,500),ctx=canvas.getContext('2d');ctx.fillStyle='#218864';ctx.fillRect(0,0,300,500);ctx.fillStyle='#ffffff';ctx.fillRect(40,40,220,420);const png=canvas.toBuffer('image/png');
try{
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));let posts=0,failUpload=true,logError=false,photo=png;const sorts=[];
 await page.route('**/test-photo.png*',r=>r.fulfill({contentType:'image/png',body:photo}));
 await page.route('**/api/**',async r=>{
  const p=new URL(r.request().url()).pathname;let data;
  if(p==='/api/students/catalog')data={programs:['BSIT'],majors:{},years:['1','2','3','4'],sections:['A'],classifications:['Regular']};
  else if(p==='/api/students/directory'){sorts.push(new URL(r.request().url()).searchParams.get('sortBy'));data={items:[{id:'s',name:'Haein Arsula Cha',nameParts:{lastName:'Cha',givenName:'Haein',middleName:'Arsula'},studentNo:'202735221',photo:'/test-photo.png',course:'BSIT',year:'2',active:true}],total:1,pages:1,page:1,pageSize:20,options:{}};}
  else if(p.endsWith('/photo')){
   if(r.request().method()==='PUT'){if(failUpload){failUpload=false;return r.fulfill({status:500,json:{success:false,message:'Upload failed'}});}data={photo:'/test-photo.png'};}
   else return r.fulfill({contentType:'image/png',body:png});
  }else if(p.startsWith('/api/students')){if(r.request().method()==='POST')posts++;data={id:'11111111-1111-4111-8111-111111111111',name:'Haein Arsula Cha',studentNo:'202735221'};}
  else if(p==='/api/entry-logs/scan-history'){
   if(logError)return r.fulfill({status:503,json:{success:false,message:'Server temporarily unavailable'}});
   data={items:[{id:'1',person:{id:'s',name:'Haein Arsula Cha',nameParts:{lastName:'Cha',givenName:'Haein',middleName:'Arsula'},studentNo:'202735221',photo:'/test-photo.png'},scannedAt:'2026-11-19T00:00:00Z',direction:null,result:'ENTRY_REJECTED_INACTIVE',gate:'gate-01',message:'Not enrolled'},{id:'2',person:null,scannedAt:'2026-11-19T00:01:00Z',direction:null,result:'ID_NOT_REGISTERED',gate:'gate-01'}],total:2};
  }else data=[];
  return r.fulfill({json:{success:true,data}});
 });
 const url=server.resolvedUrls.local[0]+'scripts/fixtures/student-workflow.html?mode=';
 await page.goto(url+'notice');await page.getByRole('button',{name:'Dismiss success notification'}).focus();await page.waitForTimeout(5200);await expect(page.getByRole('status')).toBeVisible();await page.evaluate(()=>document.activeElement.blur());await page.mouse.move(1000,700);await expect(page.getByRole('status')).toHaveCount(0,{timeout:6500});
 await page.goto(url+'create');await page.getByLabel('Student picture',{exact:true}).setInputFiles({name:'portrait.png',mimeType:'image/png',buffer:png});await expect(page.getByAltText('Student picture preview')).toBeVisible();
 await page.getByLabel('Given name *',{exact:true}).fill('Haein');await page.getByLabel('Last name *',{exact:true}).fill('Cha');await page.getByRole('button',{name:'Continue',exact:true}).click();
 await page.getByLabel('Student ID *',{exact:true}).fill('202735221');await page.getByLabel('Course / program *',{exact:true}).selectOption('BSIT');await page.getByLabel('Year level *',{exact:true}).selectOption('2');
 for(let i=0;i<3;i++)await page.getByRole('button',{name:'Continue',exact:true}).click();
 await expect(page.getByAltText('Student photo for review')).toBeVisible();await page.getByRole('button',{name:'Create student',exact:true}).click();await expect(page.getByRole('alert')).toContainText('photo was not uploaded');
 await page.getByRole('button',{name:'Save student',exact:true}).click();await expect(page.getByAltText('Created student photo')).toBeVisible();assert.equal(posts,1);
 await mkdir('../output/student-workflow',{recursive:true});
 for(const width of [1366,390]){
  await page.setViewportSize({width,height:900});
  const image=page.getByAltText('Created student photo');
  await expect.poll(()=>image.evaluate(i=>i.naturalWidth)).toBeGreaterThan(0);
  const box=await image.boundingBox();assert.ok(box.width<=120&&box.height<=160,'Success photo must remain within its fixed frame');
  await page.screenshot({path:`../output/student-workflow/success-${width}.png`,fullPage:true});
 }
 await page.setViewportSize({width:1366,height:900});
 await page.goto(url+'edit');await expect(page.getByAltText('Student picture preview')).toBeVisible();await page.getByLabel('Student picture',{exact:true}).setInputFiles({name:'replacement.png',mimeType:'image/png',buffer:png});await expect(page.getByAltText('Student picture preview')).toHaveAttribute('src',/^blob:/);
 await mkdir('../output/student-workflow',{recursive:true});await page.screenshot({path:'../output/student-workflow/edit.png'});
 await page.goto(url+'logs');await expect(page.getByText('CHA, HAEIN ARSULA',{exact:true})).toBeVisible();await expect(page.getByRole('cell',{name:'No entry recorded',exact:true}).first()).toBeVisible();await expect(page.getByText('ID not registered',{exact:true})).toBeVisible();await page.screenshot({path:'../output/student-workflow/logs.png'});
 logError=true;await page.reload();await expect(page.getByRole('heading',{name:'Unable to load gate activity'})).toBeVisible();logError=false;await page.getByRole('button',{name:'Retry',exact:true}).last().click();await expect(page.getByText('CHA, HAEIN ARSULA',{exact:true})).toBeVisible();
 for(const role of ['ADMIN','GUARD','DISCIPLINE']){await page.goto(url+'list-'+role);await expect(page.getByText('CHA, HAEIN ARSULA',{exact:true})).toBeVisible();await expect(page.locator('tbody img')).toBeVisible();}assert.ok(sorts.every(s=>s==='lastName'));
 for(const width of [1366,390])for(const [w,h] of [[300,500],[300,300],[500,300]]){const c=createCanvas(w,h),g=c.getContext('2d');g.fillStyle='#218864';g.fillRect(0,0,w,h);g.fillStyle='#ffffff';g.fillRect(20,20,w-40,h-40);photo=c.toBuffer('image/png');await page.setViewportSize({width,height:900});await page.goto(url+'photos');const photos=page.locator('.scan-photo img');await expect(photos).toHaveCount(2);for(const image of await photos.all()){await expect(image).toBeVisible();assert.equal(await image.evaluate(i=>getComputedStyle(i).objectFit),'contain');assert.ok(await image.evaluate(i=>i.naturalWidth>0));}await page.screenshot({path:`../output/student-workflow/photos-${width}-${w}x${h}.png`,fullPage:true});}
 assert.deepEqual(errors,[]);console.log('PASS: feedback, preview/review/success, partial upload retry, scan rows/errors, desktop/mobile photo fit');
}finally{await browser?.close();await server.close();}
