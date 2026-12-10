import {chromium,expect} from '@playwright/test';
import {createServer} from 'vite';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});await server.listen();
const output=new URL('../../output/student-instant/',import.meta.url);await mkdir(output,{recursive:true});
let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'}),queries=[],errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{
  const url=new URL(route.request().url()),q=url.searchParams;let data;
  if(url.pathname==='/api/auth/me')data={user:{id:'guard-test',role:'GUARD',fullName:'Gate Guard',username:'guard'},csrfToken:'fixture'};
  else if(url.pathname==='/api/students')data=[];
  else if(url.pathname==='/api/students/catalog')data={programs:['BS Computer Science','BS Information Technology'],majors:{},years:['1','2','3','4'],sections:['A','B','C'],classifications:['Regular','Irregular']};
  else if(url.pathname==='/api/students/directory'){
   queries.push(url.search);const size=Number(q.get('pageSize')||20),current=Number(q.get('page')||1);
   data={items:Array.from({length:size},(_,i)=>({id:String(i),studentNo:'202603'+String(i).padStart(3,'0'),name:i?'Aaron Aguilar':'Aaron Abad',course:'BS Computer Science',year:'2',section:'C',classification:'Regular',active:true})),page:current,pages:251,pageSize:size,total:5016,options:{}};
  }else throw Error('Unexpected API '+url.pathname);
  await route.fulfill({json:{success:true,data}});
 });
 await page.goto(server.resolvedUrls.local[0]+'#students');
 await expect(page.getByRole('region',{name:'Students table'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Apply filters',exact:true})).toHaveCount(0);
 await page.getByRole('combobox',{name:'Program',exact:true}).selectOption('BS Computer Science');
 await expect.poll(()=>queries.some(q=>new URLSearchParams(q).get('course')==='BS Computer Science')).toBe(true);
 await page.getByRole('combobox',{name:'Year level',exact:true}).selectOption('2');
 await page.getByRole('group',{name:'RFID status',exact:true}).getByRole('button',{name:'Not registered',exact:true}).click();
 await expect(page.getByRole('button',{name:/More filters/})).toContainText('3');
 await page.getByRole('button',{name:/More filters/}).click();
 await expect(page.getByRole('region',{name:'Student filters',exact:true})).toBeHidden();
 await expect(page.getByRole('button',{name:'Remove Program filter'})).toBeVisible();
 await page.getByRole('button',{name:'Remove Program filter'}).click();
 await expect(page.getByRole('button',{name:/More filters/})).toContainText('2');
 await page.getByRole('button',{name:'Clear all',exact:true}).click();
 await expect(page.getByLabel('Active filters')).toHaveCount(0);
 await page.getByRole('button',{name:/More filters/}).click();
 for(const [width,height,theme] of [[1920,1080,'light'],[1366,900,'light'],[900,900,'light'],[390,844,'light'],[1366,900,'dark']]){
  await page.setViewportSize({width,height});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  const overflow=await page.evaluate(()=>({viewport:innerWidth,width:document.documentElement.scrollWidth,items:[...document.querySelectorAll('body *')].filter(el=>el.getBoundingClientRect().right>innerWidth+2).slice(0,12).map(el=>({class:el.className,width:el.getBoundingClientRect().width}))}));console.log(width,overflow);assert.ok(overflow.width<=width+1,'page overflow');
  const boxes=await page.locator('.student-record-toolbar').evaluate(node=>[...node.children].map(child=>{const r=child.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom};}));
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];assert.ok(!(a.x<b.right-1&&a.right>b.x+1&&a.y<b.bottom-1&&a.bottom>b.y+1),'toolbar overlap');}
  await page.screenshot({path:new URL(`students-${width}-${theme}.png`,output).pathname.replace(/^\/(\w:)/,'$1'),fullPage:true});
 }
 assert.deepEqual(errors,[]);console.log('PASS: actual App shell, instant filtering, chips, badge, Clear all, hidden filters, no overlapping toolbar at 1920/1366/900/390, light/dark. Mocked data only.');
}finally{await browser?.close();await server.close();}
