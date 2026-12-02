import { chromium } from 'playwright';

const BASE = 'http://localhost:8127/';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9444');
const context = browser.contexts()[0];
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.auth-card');
await page.evaluate(() => {
  const value = '545454';
  document.querySelectorAll('.pin-cell').forEach((el, i) => { el.value = value[i] || ''; });
  document.getElementById('pin-form').requestSubmit();
});
await page.waitForSelector('.admin-shell');
await page.waitForTimeout(600);

const dueDays = await page.evaluate(() => [...new Set(JSON.parse(localStorage.getItem('iqar.db.v1')).tenants.map((t) => t.dueDay))]);
console.log('tenant due days:', JSON.stringify(dueDays));

await page.evaluate(() => { location.hash = '#/admin/tenant/tn_sara'; });
await page.waitForSelector('.tenant-hero');
const facts = await page.locator('.fact-grid .fact').allTextContents();
console.log('rent fact:', facts.find((f) => f.includes('الإيجار الشهري')));
await page.click('.tenant-hero-actions [data-act="edit-tenant"]');
await page.waitForSelector('#tenant-form');
console.log('form due static:', (await page.textContent('#tenant-form .static-value')).trim());
await page.screenshot({ path: '_final/23-tenant-due-day1.png' });
await page.click('.modal-foot [data-close="1"]');
await page.waitForTimeout(300);

await page.evaluate(() => { location.hash = '#/admin/payments'; });
await page.waitForSelector('.table');
await page.waitForTimeout(300);
const tableText = await page.locator('body').textContent();
console.log('due date present 1 Oct:', tableText.includes('1 أكتوبر 2026'));
console.log('due date present 5 Oct:', tableText.includes('5 أكتوبر 2026'));
await page.screenshot({ path: '_final/24-payments-due-day1.png' });
console.log('errors:', JSON.stringify(errors));
await browser.close();

