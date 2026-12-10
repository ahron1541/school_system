import {chromium,expect} from '@playwright/test';
import {createServer} from 'vite';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';

const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});
await server.listen();let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:800}}),errors=[];let role='ADMIN';
 page.setDefaultNavigationTimeout(120000);
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  window.routeTransitions=0;
  window.filterAnimations=0;
  const animate=Element.prototype.animate;
  Element.prototype.animate=function(...args){if(this.matches('.student-academic-panel'))window.filterAnimations++;return animate.apply(this,args);};
  const original=document.startViewTransition?.bind(document);
  if(original)document.startViewTransition=(...args)=>{window.routeTransitions++;return original(...args);};
  window.EventSource=class extends EventTarget{
   constructor(){super();this.timer=setTimeout(()=>this.dispatchEvent(new MessageEvent('gate',{data:JSON.stringify({scan:null,device:{connection:'offline'},totals:{entries:0,uniqueStudents:0,alerts:0},recent:[],semester:{name:'First Semester'}})})),80);}
   close(){clearTimeout(this.timer);}
  };
 });
 await page.route('**/api/**',async route=>{
  const url=new URL(route.request().url()),p=url.pathname,q=url.searchParams;let data;
  if(p==='/api/auth/me')data={user:{id:'test-admin',role,fullName:'Test Administrator',username:'admin'},csrfToken:'test'};
  else if(p==='/api/students')return route.fulfill({status:503,json:{success:false,message:'Auxiliary list unavailable'}});
  else if(p==='/api/students/catalog')data={programs:['BS Computer Science'],majors:{},years:['1'],sections:['A'],classifications:['Regular']};
  else if(p==='/api/students/directory'){
   await new Promise(resolve=>setTimeout(resolve,350));
   data={items:Array.from({length:20},(_,i)=>({id:String(i),name:'Sample Student '+i,studentNo:'202600'+String(i).padStart(3,'0'),course:'BS Computer Science',year:'1',section:'A',active:true})),total:100,page:Number(q.get('page')||1),pages:5,pageSize:20,options:{}};
  }
  else if(p==='/api/system/status')data={api:{state:'connected'},database:{state:'connected'},device:{state:'offline'}};
  else if(p==='/api/entry-logs/history')data={items:[],total:0,page:1,limit:25};
  else if(p==='/api/entry-logs/summary')data={entries:0,uniqueStudents:0,historicalExits:0,alerts:0,bins:[0,0,0,0,0,0]};
  else if(p==='/api/semesters')data=[{id:'term',name:'First Semester / A.Y. 2026-2027',active:true}];
  else if(p==='/api/semesters/summary')data={semester:{id:'term',name:'First Semester'},unvalidated:0};
  else if(p==='/api/mis-semesters')data={enabled:true,semesters:[]};
  else if(p==='/api/system/backups')data={history:[],retention:30};
  else if(p==='/api/violations/summary')data=q.has('period')?{overview:{pending:0,reports:0,students:0,range:{from:'2026-11-01',to:'2026-11-30'},types:[],programs:[]}}:{pending:0,unread:0,reports:[]};
  else if(p==='/api/violations/action-notifications')data={total:0,records:[]};
  else if(p==='/api/gate/recent')data={items:[],next:null};
  else throw Error('Unexpected API '+p);
  await route.fulfill({json:{success:true,data}});
 });
 await page.goto(server.resolvedUrls.local[0]+'#overview');
 await expect(page.getByRole('heading',{name:'Overview',exact:true})).toBeVisible();
 // Deterministic scroll space even for empty pages; navigation must reset it.
 await page.addStyleTag({content:'#main-content{min-height:1800px}'});
 for(const [route,heading] of [['students','Student List'],['validation','ID Validation'],['guard','Guard post'],['system','System management'],['overview','Overview'],['students','Student List']]){
  await page.evaluate(()=>window.scrollTo(0,850));
  assert.ok(await page.evaluate(()=>scrollY)>500);
  await page.locator('nav a[href="#'+route+'"]').click();
  await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
  if(route==='system')await expect(page.getByRole('tab',{name:'Backups',exact:true})).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(()=>scrollY),0,'Late data must not restore the old scroll position');
  assert.equal(await page.locator('#main-content').evaluate(node=>getComputedStyle(node).outlineStyle),'none','Navigation must not outline the entire page');
 }
 await page.locator('#main-content').focus();
 await page.keyboard.press('Tab');
 assert.ok(await page.evaluate(()=>{const node=document.activeElement;const style=getComputedStyle(node);return node!==document.querySelector('#main-content')&&node.matches(':focus-visible')&&((style.outlineStyle!=='none'&&parseFloat(style.outlineWidth)>0)||style.boxShadow!=='none');}),'Keyboard controls must retain a visible focus indicator');
 assert.equal(await page.evaluate(()=>window.routeTransitions),0,'Module navigation must not fade page snapshots');
 const toolbar=page.locator('.student-record-toolbar');
 await expect(toolbar).toBeVisible();
 await expect(page.getByRole('region',{name:'Students table'})).toBeVisible();
 await page.evaluate(()=>{window.savedToolbar=document.querySelector('.student-record-toolbar');window.scrollTo(0,180);});
 await page.getByRole('group',{name:'RFID status',exact:true}).getByRole('button',{name:'Not registered',exact:true}).evaluate(node=>node.click());
 await page.waitForTimeout(700);
 assert.equal(await page.evaluate(()=>scrollY),180,'Filtering must preserve page position');
 assert.equal(await page.evaluate(()=>window.savedToolbar===document.querySelector('.student-record-toolbar')),true,'Toolbar must stay mounted');
 await page.evaluate(()=>history.back());
 await page.waitForTimeout(300);
 assert.equal(await page.evaluate(()=>scrollY),180,'Filter history must not reset page position');
 await page.evaluate(()=>history.back());
 await expect(page.getByRole('heading',{name:'Overview',exact:true})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.evaluate(()=>window.scrollTo(0,800));
 await page.locator('nav a[href="#students"]').click();
 await expect(toolbar).toBeVisible();await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
 await mkdir('../output/navigation-stability',{recursive:true});
 await page.screenshot({path:'../output/navigation-stability/students.png'});
 // Registration is a child route: browser Back and explicit return both keep the parent list.
 await page.getByRole('button',{name:'Add student',exact:true}).click();
 await expect(page).toHaveURL(/#students\/add$/);
 await expect(page.getByRole('heading',{name:'Add student',exact:true})).toBeVisible();
 await page.goBack();
 await expect(page.getByRole('heading',{name:'Student List',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Add student',exact:true}).click();
 await page.getByLabel('Given name *',{exact:true}).fill('Routing Test');
 await page.goBack();
 await expect(page.getByRole('dialog',{name:'Leave student registration?'})).toBeVisible();
 await page.getByRole('button',{name:'Keep editing',exact:true}).click();
 await expect(page).toHaveURL(/#students\/add$/);
 await expect(page.getByLabel('Given name *',{exact:true})).toHaveValue('Routing Test');
 await page.goBack();
 await page.getByRole('button',{name:'Leave registration',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Student List',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Resume draft',exact:true}).click();
 await expect(page).toHaveURL(/#students\/add$/);
 await page.getByRole('button',{name:'Students',exact:true}).click();
 await page.getByRole('button',{name:'Leave registration',exact:true}).click();
 await expect(page).toHaveURL(/#students$/);
 await expect(page.getByRole('heading',{name:'Student List',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Help',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'User manual',exact:true})).toBeVisible();
 await page.evaluate(()=>{location.hash='overview';});
 await expect(page.getByRole('dialog',{name:'User manual',exact:true})).toBeHidden();
 await expect(page).toHaveURL(/#students$/);
 await expect(page.getByRole('heading',{name:'Student List',exact:true})).toBeVisible();
 role='REGISTRAR';await page.reload();
 await expect(page.getByRole('heading',{name:'Student List',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Add student',exact:true}).click();
 await expect(page).toHaveURL(/#students\/add$/);
 await page.getByRole('button',{name:'Students',exact:true}).click();
 if(await page.getByRole('button',{name:'Leave registration',exact:true}).isVisible())await page.getByRole('button',{name:'Leave registration',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Student List',exact:true})).toBeVisible();
 role='GUARD';await page.emulateMedia({reducedMotion:'no-preference'});
 await page.reload();
 await expect(page.getByRole('region',{name:'Student filters',exact:true})).toBeVisible();
 assert.equal(await page.evaluate(()=>window.filterAnimations),0,'Initially open filters must not fade out and return');
 await page.getByRole('button',{name:/More filters/}).click();
 await expect(page.getByRole('region',{name:'Student filters',exact:true})).toBeHidden();
 assert.ok(await page.evaluate(()=>window.filterAnimations)>0,'User-triggered disclosure still animates');
 assert.deepEqual(errors,[]);
 console.log('PASS: cross-module top reset, late data, stable filters despite auxiliary errors, same-page filtering/history scroll, back navigation and reduced motion.');
}finally{await browser?.close();await server.close();}
