import {chromium,expect} from '@playwright/test';
import {createServer} from 'vite';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});await server.listen();
const output=new URL('../../output/guard-badges/',import.meta.url);await mkdir(output,{recursive:true});let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{window.streams=[];window.EventSource=class extends EventTarget{constructor(){super();window.streams.push(this);}close(){this.closed=true;}};});
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let data;
  if(path==='/api/auth/me')data={user:{id:'fixture',role:'GUARD',fullName:'Gate Guard'},csrfToken:'fixture'};
  else if(path==='/api/students')data=[];
  else if(path==='/api/gate/recent')data={items:[],next:null};
  else if(path.includes('/guard/students/'))data={enabled:true,cases:[],restrictions:[]};
  else throw Error('Unexpected API '+path);
  await route.fulfill({json:{success:true,data}});
 });
 await page.goto(server.resolvedUrls.local[0]+'#guard');
 await expect.poll(()=>page.evaluate(()=>window.streams.some(s=>!s.closed))).toBe(true);
 let id=0;
 for(const theme of ['light','dark'])for(const [tone,label,extra] of [
  ['green','Entry recorded',{direction:'IN'}],
  ['yellow','ID not validated',{direction:'IN',notices:['ID_NOT_VALIDATED']}],
  ['orange','See the Guard',{direction:'IN',notices:['ID_NOT_VALIDATED','REPORT_TO_OFFICE']}],
  ['red','Access denied',{result:'ENTRY_REJECTED_RESTRICTION',status:'blocked'}],
  ['red','Not enrolled this semester',{result:'ENTRY_REJECTED_INACTIVE',status:'blocked',message:'Not enrolled in the current semester. Please see the Guard.'}],
  ['red','ID not registered',{result:'ID_NOT_REGISTERED',person:null}]
 ]){
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  await page.evaluate(({id,extra})=>{
   const now=new Date(Date.now()+id*1000).toISOString();
   window.streams.filter(s=>!s.closed).at(-1).dispatchEvent(new MessageEvent('gate',{data:JSON.stringify({serverTime:now,scan:{id:String(id),receivedAt:now,expiresAt:new Date(Date.parse(now)+12000).toISOString(),notices:[],message:'Backend-confirmed scan',person:{id:'student',name:'Sample Student',studentNo:'202600001',course:'BS Computer Science',year:'2',section:'A'},...extra},device:{connection:'online'},totals:{entries:1,uniqueStudents:1,alerts:0},recent:[],semester:{name:'First Semester'}})}));
  },{id:++id,extra});
  const badge=page.locator('.guard-result-badge');await expect(badge).toHaveText(label);await expect(badge).toHaveClass(new RegExp('--'+tone));
  if(extra.result==='ENTRY_REJECTED_INACTIVE'){
   await expect(page.getByRole('alert')).toContainText('not enrolled in the current semester');
   await page.screenshot({path:new URL(`${theme}-not-enrolled-guard.png`,output).pathname.replace(/^\/(\w:)/,'$1')});
  }
  const contrast=await badge.evaluate(node=>{
   const css=getComputedStyle(node),lum=color=>color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
   const a=lum(css.color),b=lum(css.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  });assert.ok(contrast>=4.5,`${theme} ${tone}: ${contrast}`);
  await badge.screenshot({path:new URL(`${theme}-${id}-${tone}.png`,output).pathname.replace(/^\/(\w:)/,'$1')});
 }
 assert.deepEqual(errors,[]);console.log('PASS: Guard workspace, six result labels and enrollment alert in light/dark, badge text contrast >=4.5:1. Mock SSE only.');
}finally{await browser?.close();await server.close();}
