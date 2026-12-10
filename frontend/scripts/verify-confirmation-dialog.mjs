import {createServer} from 'vite';
import {chromium, expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';

const server = await createServer({plugins:[{
  name:'confirmation-preview',
  configureServer(server) {
    server.middlewares.use('/__confirmation-preview', async (req, res, next) => {
      try {
        const html = await server.transformIndexHtml('/__confirmation-preview', '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Confirmation dialog preview</title></head><body><div id="root"></div><script type="module" src="/scripts/fixtures/confirmation-dialog.jsx"></script></body></html>');
        res.setHeader('Content-Type','text/html');res.end(html);
      } catch (error) { next(error); }
    });
  },
}], server:{host:'127.0.0.1',port:0}});
await server.listen();
const browser = await chromium.launch({channel:'msedge',headless:true});
const page = await browser.newPage({viewport:{width:1280,height:734}});
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const dialog = page.locator('.confirmation-dialog');
const open = kind => page.getByRole('button',{name:`Open ${kind} confirmation`}).click();
const screenshot = async name => page.screenshot({path:`artifacts/confirmation-${name}.png`,animations:'disabled'});
async function fits() {
  assert.ok(await dialog.evaluate(element => {
    const box = element.getBoundingClientRect();
    const footer = element.querySelector('.modal-footer').getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight + 1 && footer.bottom <= box.bottom + 1 && element.scrollWidth <= element.clientWidth;
  }), 'Dialog and footer fit the viewport');
}
try {
  await mkdir('artifacts',{recursive:true});
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__confirmation-preview`);
  await open('guard');
  await expect(page.getByRole('alertdialog',{name:'Submit this report?'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Submit this report?'})).toBeFocused();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => window.fixtureCalls),0);
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('button',{name:'Submit report',exact:true})).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.locator('.modal-header button')).toBeFocused();
  assert.equal(await dialog.evaluate(element => document.getElementById(element.getAttribute('aria-describedby'))?.textContent.includes("You can't edit")),true);
  await fits();
  await expect(dialog.locator('.photo-fallback')).toBeVisible();
  await dialog.locator('.modal-header h2').focus();
  await screenshot('guard-desktop');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Open guard confirmation'})).toBeFocused();

  await open('guard');
  await page.getByRole('button',{name:'Submit report',exact:true}).evaluate(button => {button.click();button.click();});
  await expect(page.getByRole('button',{name:'Submitting...',exact:true})).toBeDisabled();
  await expect(dialog.locator('.confirmation-back')).toBeDisabled();
  await expect(dialog.locator('.modal-header button')).toBeDisabled();
  assert.equal(await page.evaluate(() => window.fixtureCalls),1);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await page.evaluate(() => window.rejectFixture(new Error('The server is unavailable. Try again.')));
  await expect(page.getByRole('alert')).toContainText('The server is unavailable');
  await expect(dialog.locator('blockquote')).toHaveText('DAAFAFS');
  await page.getByRole('button',{name:'Try again',exact:true}).click();
  await expect(page.getByRole('button',{name:'Submitting...',exact:true})).toBeDisabled();
  assert.equal(await page.evaluate(() => window.fixtureCalls),2);
  await page.evaluate(() => window.resolveFixture());
  await expect(dialog).toHaveCount(0);

  await open('officer');
  await expect(page.getByRole('dialog',{name:'Save this judgment?'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Save this judgment?'})).toBeFocused();
  await fits();await screenshot('officer-desktop');
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);

  await page.setViewportSize({width:390,height:844});
  await open('guard');await fits();await screenshot('guard-mobile');
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
  await page.getByRole('checkbox').check();await open('guard');
  await fits();
  assert.ok(await dialog.locator('blockquote p').evaluate(element => element.clientHeight <= parseFloat(getComputedStyle(element).lineHeight) * 3 + 1),'Remarks clamp to three lines');
  await expect(dialog.locator('.photo-fallback')).toBeVisible();
  await screenshot('long-mobile');
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(() => {document.documentElement.dataset.theme='dark';});
  await open('officer');await fits();
  assert.equal(await dialog.evaluate(element => getComputedStyle(element).animationName),'none');
  await screenshot('dark-mobile');
  assert.deepEqual(errors,[]);
  console.log('PASS: desktop/mobile layout, heading focus, focus trap/return, Escape, double-submit lock, pending state, failure/retry, missing photo, long content, dark theme and reduced motion.');
} finally {
  await browser.close();await server.close();
}
