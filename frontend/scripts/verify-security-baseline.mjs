import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [], submissions = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/**', route => {
    if (route.request().url().endsWith('/auth/login')) {
      submissions.push(route.request().postDataJSON());
      return route.fulfill({ status: 503, headers: { 'X-Request-ID': 'demo-reference' }, json: { success: false, message: 'Database unavailable.', error: { code: 'DATABASE_UNAVAILABLE' } } });
    }
    return route.fulfill({ status: 401, json: { success: false, message: 'Please sign in.', error: { code: 'NOT_AUTHENTICATED' } } });
  });
  await page.goto(server.resolvedUrls.local[0]);
  const remember = page.getByRole('checkbox', { name: 'Keep me signed in for 7 days' });
  await expect(remember).not.toBeChecked();
  await expect(page.locator('#remember-help')).toContainText('shared school computers');
  await page.getByLabel('Username', { exact: true }).fill('demo.guard');
  await page.getByLabel('Password', { exact: true }).fill('demonstration-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('demo-reference');
  assert.equal(submissions.length, 1);
  assert.equal(submissions[0].remember, false);
  // Remove even the fake credentials before capturing the demonstration.
  await page.getByLabel('Username', { exact: true }).fill('');
  await page.getByLabel('Password', { exact: true }).fill('');
  await mkdir('../output/security-baseline', { recursive: true });
  await page.screenshot({ path: '../output/security-baseline/login-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await expect(remember).toBeVisible();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: '../output/security-baseline/login-mobile.png', fullPage: true });
  assert.deepEqual(errors, []);
  console.log('PASS: shared-computer guidance, unchecked remember-me, mocked 503 reference, desktop/mobile overflow, no runtime errors.');
} finally { await browser?.close(); await server.close(); }
