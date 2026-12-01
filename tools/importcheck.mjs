/* اختبار استيراد النسخة من الصفحة الرئيسية + لقطة نهائية */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

await mkdir('_final', { recursive: true });
const browser = await chromium.connectOverCDP('http://127.0.0.1:9444');
const context = browser.contexts()[0];
const page = await context.newPage();
await page.setViewportSize({ width: 1440, height: 1120 });
await page.goto('http://127.0.0.1:8123/#/admin', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.auth-card');
await page.evaluate(() => {
  const value = '545454';
  document.querySelectorAll('.pin-cell').forEach((el, i) => { el.value = value[i] || ''; });
  document.getElementById('pin-form').requestSubmit();
});
await page.waitForSelector('.admin-shell');
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(600);
console.log('banner import button:', await page.locator('.banner [data-act="import-json"]').count());
await page.screenshot({ path: '_final/01-dashboard.png' });

await page.setInputFiles('#import-file', '_final/backup.json');
await page.waitForSelector('[data-answer="1"]');
await page.click('[data-answer="1"]');
await page.waitForTimeout(900);
const state = await page.evaluate(() => {
  const db = JSON.parse(localStorage.getItem('iqar.db.v1'));
  return { payments: db.payments.length, demo: db.isDemo, banner: !!document.querySelector('.banner') };
});
console.log('after import from dashboard:', JSON.stringify(state));
await browser.close();
