import {chromium,expect} from '@playwright/test';
import {createServer} from 'vite';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const server=await createServer({server:{host:'127.0.0.1',port:0}});await server.listen();
let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const student={id:'fixture',name:'Test Student',studentNo:'202600001',course:'BS Computer Science',year:'2',section:'A',active:true,photo:'/images/student-1.jpg'};
 let fail=false;const directoryQueries=[];
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let data;
  if(path==='/api/students/catalog')data={programs:[],majors:{},years:[],sections:[],classifications:[]};
  else if(path==='/api/students/directory'){directoryQueries.push(new URL(route.request().url()).searchParams.get('sortBy'));data={items:[{...student,classification:'Irregular'},{...student,id:'missing',name:'No Photo',photo:null,classification:'New',uid:'AABBCC'}],page:1,pages:1,pageSize:20,total:2,options:{}};}
  else if(path==='/api/students/fixture'){
   if(fail)return route.fulfill({status:500,json:{success:false,message:'Test detail unavailable'}});
   data={...student,profile:{contact:{email:'full-detail@example.test'}}};
  }else throw Error('Unexpected API '+path);
  await route.fulfill({json:{success:true,data}});
 });
 const base=server.resolvedUrls.local[0];await page.goto(base+'scripts/fixtures/admin-students.html');
 await expect(page.getByRole('columnheader',{name:'Actions',exact:true})).toBeVisible();
 assert.equal(directoryQueries.at(-1),'lastName');
 await expect(page.getByRole('columnheader')).toHaveCount(6);
 await expect(page.getByText('Irregular',{exact:true})).toBeVisible();
 await expect(page.locator('.student-list-photo img')).toBeVisible();
 await expect(page.locator('.student-list-photo .photo-fallback')).toHaveText('N');
 await page.getByRole('button',{name:'View record for Test Student',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.selected)).toBe('fixture');
 await page.getByRole('button',{name:'Edit Test Student',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.edited?.profile.contact.email)).toBe('full-detail@example.test');
 fail=true;await page.getByRole('button',{name:'Edit Test Student',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('Test detail unavailable');
 fail=false;await page.getByRole('button',{name:'Edit Test Student',exact:true}).click();
 await expect(page.getByRole('alert')).toHaveCount(0);
 await mkdir(new URL('../../output/admin-students/',import.meta.url),{recursive:true});
 await page.screenshot({path:new URL('../../output/admin-students/list.png',import.meta.url).pathname.replace(/^\/(\w:)/,'$1'),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.goto(base+'scripts/fixtures/admin-students.html?role=GUARD');
 await expect(page.getByRole('region',{name:'Students table'})).toBeVisible();
 assert.equal(directoryQueries.at(-1),'name');
 await expect(page.getByRole('columnheader',{name:'Actions',exact:true})).toHaveCount(0);
 await expect(page.locator('.student-list-photo')).toHaveCount(0);
 assert.deepEqual(errors,[]);console.log('PASS: admin photos/fallback, View, full-detail Edit, safe request failure, mobile overflow, Guard unchanged. Mock data only.');
}finally{await browser?.close();await server.close();}
