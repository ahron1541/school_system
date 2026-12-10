import {chromium,expect} from '@playwright/test';
import {createServer} from 'vite';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});await server.listen();
const output=new URL('../../output/table-ui/',import.meta.url);await mkdir(output,{recursive:true});
let browser;
try{
  browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[],queries=[];
  let slowDirectory=false;
  await page.addInitScript(()=>{window.resultFades=[];const animate=Element.prototype.animate;Element.prototype.animate=function(frames,options){if(this.tagName==='TBODY')window.resultFades.push({frames,options});return animate.call(this,frames,options);};});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',async route=>{
    const u=new URL(route.request().url()),p=u.pathname.slice(4),q=u.searchParams;queries.push(u.pathname+u.search);
    const size=Number(q.get('pageSize')||q.get('limit')||20),current=Number(q.get('page')||1),total=5000;
    const items=Array.from({length:size},(_,i)=>({id:String((current-1)*size+i),name:(q.get('search')||(current===2?'Student With A Much Longer Family Name':'Student'))+' '+String(i).padStart(2,'0'),studentNo:'2026'+String(i).padStart(5,'0'),course:current===2?'Bachelor of Science in Business Administration with a long program description':'BS Information Technology',uid:current===2?'TEST-RFID':null,year:'4',section:'A',active:current!==2}));
    let data;
    if(p==='/students/directory')data={items,total,page:current,pages:Math.ceil(total/size),pageSize:size,options:{courses:[],years:[],sections:[]}};
    else if(p==='/students/catalog')data={programs:['BS Information Technology'],majors:{},years:['1','2','3','4'],sections:['A','B'],classifications:['Regular']};
    else if(p==='/violations/types')data={today:'2026-11-09',types:[]};
    else if(p==='/violations/summary')data={pending:20,cleared:0,reported:0,dismissed:0};
    else if(p==='/violations')data={records:items.map(r=>({...r,studentId:r.id,status:'ACTIVE',description:'Uniform',createdAt:'2026-11-09T01:00:00Z',reportedBy:'Guard',caseClassification:'UNREVIEWED'})),pagination:{total,page:current,pageSize:size,totalPages:Math.ceil(total/size)}};
    else if(p==='/system/activity-log')data={actions:['LOGIN_SUCCESS'],records:items.map(r=>({id:r.id,createdAt:'2026-11-09T01:00:00Z',actor:r.name,action:'LOGIN_SUCCESS'})),pagination:{total,page:current,pageSize:size,totalPages:Math.ceil(total/size)}};
    else if(p==='/entry-logs/history')data={items:items.map(r=>({id:r.id,person:r,direction:'IN',time:'17:09',gate:'Gate'})),total,page:current,limit:size};
    else if(p==='/users')data={accounts:items.map(r=>({...r,fullName:r.name,username:r.studentNo,role:'GUARD',activeSessions:0})),pagination:{total,page:current,totalPages:Math.ceil(total/size)}};
    else throw Error('Unexpected API '+p);
    if(slowDirectory&&p==='/students/directory')await new Promise(resolve=>setTimeout(resolve,350));
    await route.fulfill({json:{success:true,data}});
  });
  const started=performance.now();
  await page.goto(server.resolvedUrls.local[0]+'scripts/fixtures/tables.html');
  await expect(page.getByRole('region',{name:'Students table'})).toBeVisible();
  const firstTableMs=Math.round(performance.now()-started);
  const save=async name=>page.screenshot({path:new URL(name,output).pathname.replace(/^\/(\w:)/,'$1')});
  if(process.env.BEFORE){await save('students-before.png');console.log('Captured baseline.');}
  else{
    await expect(page.getByRole('heading',{name:'Student Records',exact:true})).toBeVisible();
    await page.emulateMedia({reducedMotion:'no-preference'});
    const geometry=()=>page.locator('.student-record-toolbar').evaluate(node=>[...node.querySelectorAll('fieldset button'),node.querySelector('.student-filter-toggle'),document.querySelector('[aria-label="Students table"]')].map(element=>{const r=element.getBoundingClientRect();return [r.x,r.y,r.width];}));
    const baseline=await geometry();slowDirectory=true;
    for(const [group,choice] of [['RFID status','Registered'],['RFID status','Not registered'],['Enrollment','Enrolled'],['Enrollment','Not enrolled'],['RFID status','All'],['Enrollment','All']]){
      await page.getByRole('group',{name:group,exact:true}).getByRole('button',{name:choice,exact:true}).click();
      await expect(page.getByRole('region',{name:'Students table'})).toHaveAttribute('aria-busy','true');
      assert.equal(await page.locator('[aria-label="Students table"] table').evaluate(node=>getComputedStyle(node).opacity),'1');
      await expect(page.getByRole('region',{name:'Students table'})).toHaveAttribute('aria-busy','false');
      const next=await geometry();
      next.forEach((rect,i)=>rect.forEach((n,j)=>assert.ok(Math.abs(n-baseline[i][j])<1,`${group}: control/table geometry shifted`)));
    }
    assert.equal(await page.evaluate(()=>window.resultFades.length),6);
    assert.ok(await page.evaluate(()=>window.resultFades.every(({frames,options})=>options.duration===180&&frames.every(frame=>!('transform' in frame)))));
    const fadeCount=await page.evaluate(()=>window.resultFades.length);
    await page.getByRole('button',{name:'Refresh students',exact:true}).click();
    await expect(page.getByRole('region',{name:'Students table'})).toHaveAttribute('aria-busy','true');
    await expect(page.getByRole('region',{name:'Students table'})).toHaveAttribute('aria-busy','false');
    assert.equal(await page.evaluate(()=>window.resultFades.length),fadeCount,'Same-query refresh must not replay fade');
    slowDirectory=false;await page.emulateMedia({reducedMotion:'reduce'});
    console.log('PASS: quick-filter geometry remains stable, loaded rows stay visible and undimmed during delayed requests.');
    await save('students-after.png');
    const columns=()=>page.locator('[aria-label="Students table"] th').evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();return [r.x,r.width];}));
    const firstColumns=await columns();
    await page.getByRole('navigation',{name:'Table pagination top'}).getByRole('button',{name:'Next page'}).click();
    await expect(page.getByRole('navigation',{name:'Table pagination bottom'})).toContainText('Page 2');
    (await columns()).forEach((rect,i)=>rect.forEach((n,j)=>assert.ok(Math.abs(n-firstColumns[i][j])<1,'Column shifted with different page content')));
    console.log('PASS: student columns stay aligned across long names/programs and Registered/Not registered values.');
    assert.equal(await page.evaluate(()=>window.resultFades.length),fadeCount,'Reduced-motion page change must not animate');
    const searchStarted=performance.now();
    await page.getByRole('combobox',{name:'Search student records'}).fill('Maria');
    await expect(page.getByRole('option',{name:/Maria 00/})).toBeVisible();
    console.log('Mock API timings: first table '+firstTableMs+'ms; debounced suggestions '+Math.round(performance.now()-searchStarted)+'ms. Not a live database benchmark.');
    await page.getByRole('combobox',{name:'Search student records'}).press('ArrowDown');
    await page.getByRole('combobox',{name:'Search student records'}).press('Enter');
    await expect(page.getByRole('combobox',{name:'Search student records'})).toHaveValue('202600000');
    await page.getByRole('combobox',{name:'Program',exact:true}).selectOption('BS Information Technology');
    await expect(page.getByRole('button',{name:'Remove Program filter'})).toBeVisible();
    await page.getByRole('button',{name:'Remove Program filter'}).click();
    await expect(page.getByRole('button',{name:'Remove Program filter'})).toHaveCount(0);
    await page.getByRole('columnheader',{name:'Student',exact:true}).getByRole('button').click();
    await expect(page.getByRole('columnheader',{name:'Student',exact:true})).toHaveAttribute('aria-sort','descending');
    await expect.poll(()=>queries.some(q=>q.includes('sortBy=name')&&q.includes('sortDirection=desc'))).toBe(true);
    const table=page.getByRole('region',{name:'Students table'});
    await expect.poll(()=>table.evaluate(e=>e.scrollHeight>e.clientHeight)).toBe(true);
    await table.evaluate(e=>e.scrollTop=200);
    assert.ok(await table.evaluate(e=>Math.abs(e.querySelector('th').getBoundingClientRect().top-e.getBoundingClientRect().top)<4));
    for(const [fixture,region] of (process.env.FIRST?[]:[['Cases fixture','Violation records'],['Logs fixture','Recorded activities'],['Gate fixture','Gate activity table'],['Accounts fixture','Staff accounts']])){
      await page.getByRole('button',{name:fixture,exact:true}).click();
      await expect(page.getByRole('region',{name:region,exact:true})).toBeVisible();
      await page.getByRole('navigation',{name:'Table pagination top'}).getByRole('button',{name:'Next page'}).click();
      await expect(page.getByRole('navigation',{name:'Table pagination bottom'})).toContainText('Page 2');
      if(fixture==='Gate fixture')await expect(page.getByRole('region',{name:region}).getByText('5:09 PM').first()).toBeVisible();
      if(fixture==='Cases fixture'){
        await expect(page.locator('.incident-filter-aside')).toBeHidden();
        await page.getByRole('button',{name:/^Filters/}).click();
        await page.getByRole('button',{name:'Minor',exact:true}).click();
        await expect(page.getByRole('button',{name:'Remove Severity filter'})).toBeVisible();
        await expect(page.getByRole('navigation',{name:'Table pagination bottom'})).toContainText('Page 1');
      }else if(fixture!=='Gate fixture'){
        await page.getByRole('button',{name:/^Filters/}).click();
        const field=fixture==='Logs fixture'?'Action':'Role',value=fixture==='Logs fixture'?'LOGIN_SUCCESS':'GUARD';
        await page.getByRole('combobox',{name:field,exact:true}).selectOption(value);
        await page.getByRole('button',{name:'Apply filters',exact:true}).click();
        await expect(page.getByRole('navigation',{name:'Table pagination bottom'})).toContainText('Page 1');
        await expect(page.getByRole('button',{name:'Remove '+field+' filter'})).toBeVisible();
      }
      await page.getByRole('region',{name:region,exact:true}).scrollIntoViewIfNeeded();
      await save(fixture.split(' ')[0].toLowerCase()+'-table.png');
    }
    await page.getByRole('button',{name:'Students fixture',exact:true}).click();
    await page.setViewportSize({width:390,height:844});await save('students-mobile.png');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.getByRole('region',{name:'Students table'}).scrollIntoViewIfNeeded();await save('students-mobile-table.png');
    await page.evaluate(()=>document.documentElement.dataset.theme='dark');await save('students-dark.png');
    await page.getByRole('region',{name:'Student filters',exact:true}).scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await save('student-filters-mobile.png');
    await page.getByLabel('Year level',{exact:true}).selectOption('2');
    await page.getByLabel('Year level',{exact:true}).press('Escape');
    await expect(page.getByRole('region',{name:'Student filters',exact:true})).toBeHidden();
    await expect(page.getByRole('button',{name:/More filters/})).toBeFocused();
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.getByRole('button',{name:/More filters/}).click();
    await expect(page.getByRole('region',{name:'Student filters',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Enrolled',exact:true}).click();
    await page.getByLabel('Year level',{exact:true}).selectOption('2');
    await expect(page.getByRole('button',{name:'Enrolled',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect.poll(()=>queries.some(query=>query.includes('status=active')&&query.includes('year=2'))).toBe(true);
    await page.setViewportSize({width:1440,height:1000});
    await page.getByRole('button',{name:'Cases fixture',exact:true}).click();
    await expect(page.locator('.incident-filter-aside')).toBeHidden();
    await expect(page.getByRole('button',{name:/^Filters/})).toHaveAttribute('aria-expanded','false');
    await page.getByRole('button',{name:/^Filters/}).click();
    await expect(page.locator('.incident-filter-aside')).toBeVisible();
    await page.locator('.incident-filter-aside').evaluate(node=>Promise.all(node.getAnimations().map(animation=>animation.finished.catch(()=>{}))));
    await save('cases-filters-open.png');
    await page.getByRole('button',{name:'Hide filters',exact:true}).click();
    await expect(page.locator('.incident-filter-aside')).toBeHidden();
    assert.deepEqual(errors,[]);console.log('PASS: mocked 5,000-record tables, role title, shared pagination, keyboard suggestions, removable filters, sticky scrolling and mobile overflow. Requests: '+queries.length);
  }
}finally{await browser?.close();await server.close();}
