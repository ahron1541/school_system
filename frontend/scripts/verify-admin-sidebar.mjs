import {chromium,expect} from '@playwright/test';

// Isolated UI fixtures: no real accounts or backend records are changed.
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try {
  for(const role of ['ADMIN','GUARD','DISCIPLINE']) {
    const context=await browser.newContext();
    const page=await context.newPage();
    await page.route('**/api/**',route=>{
      if(new URL(route.request().url()).pathname==='/api/auth/me')return route.fulfill({json:{success:true,data:{user:{id:'sidebar-test',fullName:'Sidebar Test',role},csrfToken:'fixture'}}});
      return route.fulfill({status:503,json:{success:false,message:'Read-only sidebar fixture'}});
    });
    await page.goto('http://127.0.0.1:4000/#account');
    const nav=page.getByRole('navigation',{name:'Main navigation'});
    await expect(nav).toBeVisible();
    await expect(nav.locator('a[href="#guard"]')).toHaveCount(role==='GUARD'?1:0);
    await expect(nav.locator('a[href="#violations"]')).toHaveCount(role==='ADMIN'?0:1);
    await expect(nav.locator('a[href="#activity"]')).toHaveCount(role==='DISCIPLINE'?0:1);
    await expect(nav.locator('a[href="#students"]')).toHaveCount(1);
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'Open navigation',exact:true}).click();
    await expect(nav).toBeVisible();
    await expect(nav.locator('a[href="#violations"]')).toHaveCount(role==='ADMIN'?0:1);
    console.log(role+': desktop/mobile sidebar passed');
    await context.close();
  }
} finally {await browser.close();}
