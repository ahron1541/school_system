import {chromium,expect} from '@playwright/test';
import {createServer} from 'vite';
import {mkdir} from 'node:fs/promises';
import {createCanvas} from '@napi-rs/canvas';
import assert from 'node:assert/strict';
const capture=process.argv.includes('--capture');
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});await server.listen();let browser;
const student={id:'11111111-1111-4111-8111-111111111111',name:'Alex Demo Santos',nameParts:{lastName:'Santos',givenName:'Alex',middleName:'Demo'},studentNo:'209900001',course:'BS Information Technology',year:'2',section:'A',active:true,photo:'/manual-demo-photo.png'};
const canvas=createCanvas(240,300),g=canvas.getContext('2d');g.fillStyle='#e5eee9';g.fillRect(0,0,240,300);g.fillStyle='#205e4b';g.font='bold 24px sans-serif';g.textAlign='center';g.fillText('DEMO',120,140);g.fillText('PHOTO',120,172);const photo=canvas.toBuffer('image/png');
try{
 browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'}),errors=[],mutations=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/manual-demo-photo.png',r=>r.fulfill({contentType:'image/png',body:photo}));
 await page.route('**/api/**',async r=>{
 const p=new URL(r.request().url()).pathname;if(!['GET','HEAD'].includes(r.request().method())){mutations.push(p);return r.fulfill({status:403,json:{success:false,message:'Read-only manual fixture'}});}let data;
 if(p==='/api/students/catalog')data={programs:[student.course],majors:{},years:['1','2','3','4'],sections:['A'],classifications:['Regular']};
 else if(p==='/api/students/directory')data={items:[student],total:1,pages:1,page:1,pageSize:20,options:{}};
 else if(p==='/api/students/'+student.id)data=student;
 else if(p==='/api/entry-logs/scan-history')data={items:[{id:'1',person:student,scannedAt:'2026-11-19T00:30:00Z',direction:'IN',result:'ENTRY_RECORDED',gate:'gate-01'},{id:'2',person:student,scannedAt:'2026-11-19T00:20:00Z',direction:null,result:'ENTRY_REJECTED_INACTIVE',gate:'gate-01',message:'Not enrolled in current semester'},{id:'3',person:null,scannedAt:'2026-11-19T00:10:00Z',direction:null,result:'ID_NOT_REGISTERED',gate:'gate-01'}],total:3};
 else if(p==='/api/violations')data={records:[],total:0};
 else if(p==='/api/guard-directory')data=[{id:'22222222-2222-4222-8222-222222222222',fullName:'Demo Guard',active:true}];
 else throw Error('Unexpected manual fixture request '+p);
 return r.fulfill({json:{success:true,data}});
 });
 const url=server.resolvedUrls.local[0]+'scripts/fixtures/manual.html?';
 if(capture){
 await mkdir('public/manual',{recursive:true});
 for(const mode of ['students','add','edit','scan','display','logs','report']){
  await page.goto(url+'mode='+mode);
  if(mode==='students')await expect(page.getByText('SANTOS, ALEX DEMO',{exact:true})).toBeVisible();
  if(mode==='add'){await page.getByLabel('Student picture',{exact:true}).setInputFiles({name:'demo.png',mimeType:'image/png',buffer:photo});await page.getByLabel('Given name *',{exact:true}).fill('Alex');await page.getByLabel('Last name *',{exact:true}).fill('Santos');}
  if(mode==='edit')await expect(page.getByAltText('Student picture preview')).toBeVisible();
  if(mode==='report'){await expect(page.getByText('Alex Demo Santos',{exact:true})).toBeVisible();await page.locator('select').first().selectOption('NO_ID');}
  await page.waitForTimeout(450);
  const surface=mode==='edit'||mode==='report'?page.locator('dialog[open]'):page.locator('main');
  // Numbered callouts are added only to isolated example DOM, never to production UI.
  await surface.evaluate((root,mode)=>{const selectors=mode==='students'?['input[type=search],input','tbody tr']:mode==='add'?['input[type=file]','input']:mode==='edit'?['.student-sections','.photo-frame']:mode==='report'?['select','textarea']:['.scan-photo,tbody tr','h2,thead'];let number=0;for(const selector of selectors){const el=root.querySelector(selector);if(!el)continue;const rect=el.getBoundingClientRect();const base=root.getBoundingClientRect();const dot=document.createElement('span');dot.textContent=String(++number);dot.setAttribute('data-example-callout','');Object.assign(dot.style,{position:'absolute',left:Math.max(0,rect.left-base.left-8)+'px',top:Math.max(0,rect.top-base.top-10)+'px',width:'24px',height:'24px',borderRadius:'50%',background:'#8d3b17',color:'white',font:'bold 13px sans-serif',display:'grid',placeItems:'center',zIndex:'100',border:'2px solid white'});root.style.position='relative';root.append(dot);}},mode);
  await surface.screenshot({path:'public/manual/'+mode+'.png'});
 }
 }
 await mkdir('../output/manual',{recursive:true});
 for(const role of ['ADMIN','GUARD','REGISTRAR','DISCIPLINE']){
  await page.goto(url+'mode=help&role='+role+'&page='+(role==='DISCIPLINE'?'violations':'students'));
  await page.getByLabel('Unfinished note').fill('Preserve this draft');
  await page.getByRole('button',{name:'Help',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'User manual',exact:true});await expect(dialog).toBeVisible();
  await expect(page.getByRole('heading',{name:role==='DISCIPLINE'?'Review and decide a case':'Find a student and view history',exact:true})).toBeVisible();
  if(role==='GUARD'||role==='REGISTRAR')await expect(dialog.getByRole('button',{name:'Manage staff accounts',exact:true})).toHaveCount(0);
  await page.getByLabel('Search the manual').fill('zznotawordzz');await expect(page.getByText('No matching topics for your role.')).toBeVisible();await page.getByRole('button',{name:'Clear search',exact:true}).click();
  await page.getByRole('button',{name:'Filipino',exact:true}).click();await expect(page.getByRole('dialog',{name:'Gabay sa paggamit',exact:true})).toBeVisible();
  await page.getByLabel('Hanapin sa gabay').fill('RFID');await expect(page.locator('.manual-sidebar nav button').first()).toBeVisible();
  await page.keyboard.press('Escape');await expect(page.locator('.manual-dialog')).toHaveCount(0);await expect(page.getByLabel('Unfinished note')).toHaveValue('Preserve this draft');await expect(page.getByRole('button',{name:'Help',exact:true})).toBeFocused();
  await page.getByRole('button',{name:'Help',exact:true}).click();await expect(page.getByRole('dialog',{name:'Gabay sa paggamit',exact:true})).toBeVisible();await page.getByRole('button',{name:'English',exact:true}).click();await page.keyboard.press('Escape');
 }
 await page.goto(url+'mode=help&role=ADMIN');await page.getByRole('button',{name:'Help',exact:true}).click();
 await page.getByRole('button',{name:'Enlarge example',exact:true}).click();await expect(page.getByRole('dialog',{name:'Example screen',exact:true})).toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('.manual-zoom')).toHaveCount(0);await expect(page.locator('.manual-dialog')).toBeVisible();
 await page.screenshot({path:'../output/manual/desktop.png'});
 await page.getByRole('button',{name:'Close manual',exact:true}).focus();await page.keyboard.press('Shift+Tab');assert.ok(await page.evaluate(()=>document.activeElement.closest('.manual-dialog')!==null));
 await page.getByRole('button',{name:'Filipino',exact:true}).click();await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Mga paksa',exact:true}).click();await page.getByRole('button',{name:'Magdagdag ng estudyante',exact:true}).click();
 assert.equal(await page.locator('.manual-reader').evaluate(el=>el.scrollWidth>el.clientWidth),false);await page.screenshot({path:'../output/manual/mobile.png'});
 await page.keyboard.press('Escape');
 await page.setViewportSize({width:1280,height:900});await page.goto(url+'mode=add');await page.getByLabel('Given name *',{exact:true}).fill('Unsaved');await page.getByRole('button',{name:'Help',exact:true}).click();await page.getByRole('button',{name:'English',exact:true}).click();await page.getByRole('button',{name:'Add a student',exact:true}).click();await expect(page.getByRole('button',{name:'Guided tour',exact:true})).toBeDisabled();await page.keyboard.press('Escape');await expect(page.getByLabel('Given name *',{exact:true})).toHaveValue('Unsaved');
 await page.goto(url+'mode=edit');await page.getByRole('button',{name:'Help for this form',exact:true}).click();await expect(page.getByRole('dialog',{name:'User manual',exact:true})).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByRole('dialog',{name:'Edit student',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Help for this form',exact:true})).toBeFocused();
 await page.goto(url+'mode=students');await page.getByRole('button',{name:'Help',exact:true}).click();await page.getByRole('button',{name:'Filipino',exact:true}).click();await page.getByRole('button',{name:'Gabay sa aktuwal na screen',exact:true}).click();await expect(page.locator('[data-tutorial-panel]')).toContainText('Maghanap');await page.keyboard.press('Escape');await expect(page.locator('[data-tutorial-panel]')).toHaveCount(0);
 await page.route('**/manual/students.png',r=>r.fulfill({status:404,body:''}));await page.reload();await page.getByRole('button',{name:'Help',exact:true}).click();await expect(page.getByRole('dialog',{name:'Gabay sa paggamit',exact:true})).toBeVisible();await expect(page.getByText('Hindi makita ang larawan. Maaari pa ring sundin ang mga hakbang sa ibaba.')).toBeVisible();await page.evaluate(()=>document.documentElement.dataset.theme='dark');await page.screenshot({path:'../output/manual/dark-fallback.png'});await page.keyboard.press('Escape');
 assert.deepEqual(mutations,[],'Reading help and capturing examples must never mutate data');assert.deepEqual(errors,[]);console.log('PASS: role access, bilingual search/tour, language persistence, focus/escape, nested form help, draft preservation, mobile layout, image fallback, zero mutations.');
}finally{await browser?.close();await server.close();}
