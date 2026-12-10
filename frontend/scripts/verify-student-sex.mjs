import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { mkdir } from 'node:fs/promises';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.route('**/api/**', route => route.fulfill({ json: { success: true, data: { programs: [], majors: {}, years: [], sections: [], classifications: [] } } }));
  await page.goto(server.resolvedUrls.local[0] + 'scripts/fixtures/manual.html?mode=add');
  const sex = page.getByRole('combobox', { name: 'Sex', exact: true });
  await expect(sex).toHaveValue('');
  await expect(sex.locator('option')).toHaveText(['Not provided', 'Male', 'Female']);
  await sex.selectOption('Female');
  await expect(sex).toHaveValue('Female');
  await sex.selectOption('Male');
  await expect(sex).toHaveValue('Male');
  await mkdir('../output/student-sex', { recursive: true });
  await page.screenshot({ path: '../output/student-sex/desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await sex.scrollIntoViewIfNeeded();
  await expect(sex).toBeVisible();
  await page.screenshot({ path: '../output/student-sex/mobile.png', fullPage: true });
  console.log('Sex dropdown: blank, Male/Female selection, desktop and mobile passed.');
} finally {
  await browser?.close();
  await server.close();
}
