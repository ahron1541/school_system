import {createServer} from 'vite';
import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
const server=await createServer({server:{host:'127.0.0.1',port:0,open:false}});
await server.listen();
const browser=await chromium.launch({channel:'msedge',headless:true});
const page=await browser.newPage();let submitted;
let state={version:1,status:'ACTIVE',reportedOffenseCode:'NO_ID',reportedDescription:'No ID Card',restrictions:[],events:[],contactState:'REQUIRED',visitedAt:null,enforcementEnabled:true};
try{
 await page.route('**/api/**',async route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{success:true,data:route.request().url().endsWith('/types')?{types:[{code:'NO_ID',name:'No ID Card',referenceSeverity:'MINOR'}]}:state}});
  submitted=route.request().postDataJSON();
  state={...state,version:2,judgment:submitted.judgment,status:'CLEARED',classification:'NON_VIOLATION',contactState:'RETIRED',visitedAt:new Date().toISOString()};
  await route.fulfill({json:{success:true,data:state}});
 });
 await page.goto(server.resolvedUrls.local[0]+'scripts/fixtures/suspension-workflow.html');
 await page.getByRole('radio',{name:'Contested',exact:true}).check();
 await expect(page.getByRole('radio',{name:'Reported',exact:true})).toHaveCount(0);
 await page.getByLabel('Remarks *',{exact:true}).fill('Fictional non-violation assessment.');
 await expect(page.getByRole('button',{name:'Save decision',exact:true})).toBeDisabled();
 await page.getByRole('checkbox',{name:'Student personally visited the office'}).check();
 await page.getByRole('button',{name:'Save decision',exact:true}).click();
 const confirmation=page.getByRole('dialog',{name:'Save this judgment?',exact:true});
 await expect(confirmation).toContainText('Contested');
 await expect(confirmation).toContainText('Completed / cleared');
 assert.equal(submitted,undefined);
 await confirmation.getByRole('button',{name:'Save judgment',exact:true}).click();
 await expect(page.getByText('Judgment saved successfully',{exact:true})).toBeVisible();
 assert.equal(submitted.judgment,'REPORTED');assert.equal(submitted.confirmOfficeVisit,true);
 console.log('PASS: Contested display name, original Reported payload, office visit prerequisite, confirmation and server-confirmed success.');
}finally{await browser.close();await server.close();}
