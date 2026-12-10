import {createServer} from 'vite';
import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';

const server=await createServer({plugins:[{name:'mobile-table-preview',configureServer(server){
 server.middlewares.use('/__mobile-tables',async(req,res,next)=>{
  try{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__mobile-tables','<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/scripts/fixtures/mobile-tables.jsx"></script></body></html>'));}catch(error){next(error);}
 });
}}],server:{host:'127.0.0.1',port:0}});
await server.listen();
const browser=await chromium.launch({channel:'msedge',headless:true});
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await mkdir('artifacts/mobile-tables',{recursive:true});
 await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__mobile-tables`);
 const table=page.getByRole('table',{name:'Student records'});
 for(const width of [360,390,430,720])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:844});await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
  assert.ok(await table.evaluate(t=>t.scrollWidth<=t.clientWidth+1),'Table fits without sideways scrolling');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Page fits');
  await expect(table.locator('td[data-mobile-identity=true]')).toHaveCount(1);
  assert.equal(await table.evaluate(t=>getComputedStyle(t).display),'block');
  await page.screenshot({path:`artifacts/mobile-tables/${width}-${theme}.png`,fullPage:true});
 }
 await page.getByRole('button',{name:'Student',exact:true}).click();
 await expect(page.getByRole('columnheader',{name:'Student',exact:true})).toHaveAttribute('aria-sort','descending');
 await page.getByRole('button',{name:'Next page'}).click();
 await expect(table).toContainText('209900002');
 await expect(table.locator('td[data-mobile-identity=true]')).toContainText('FICTIONAL SECOND STUDENT');
 await page.getByRole('button',{name:'View details'}).click();await expect(page.getByRole('status')).toHaveText('Profile opened');
 await page.setViewportSize({width:1440,height:900});assert.equal(await table.evaluate(t=>getComputedStyle(t).display),'table');
 await page.screenshot({path:'artifacts/mobile-tables/desktop.png'});
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({media:'print'});
 assert.equal(await table.evaluate(t=>getComputedStyle(t).display),'table','Printing retains table layout');
 assert.deepEqual(errors,[]);console.log('PASS: mobile fit, themes, labels, sorting, pagination, actions, desktop and print.');
}finally{await browser.close();await server.close();}
