/* التحقق من طباعة سند القبض (CSS الطباعة) */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

await mkdir('_final', { recursive: true });
const browser = await chromium.connectOverCDP('http://127.0.0.1:9444');
const context = browser.contexts()[0];
const page = await context.newPage();
await page.setViewportSize({ width: 794, height: 1000 });
await page.goto('http://127.0.0.1:8123/#/admin', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.auth-card');
await page.evaluate(() => {
  const value = '545454';
  document.querySelectorAll('.pin-cell').forEach((el, i) => { el.value = value[i] || ''; });
  document.getElementById('pin-form').requestSubmit();
});
await page.waitForSelector('.admin-shell');
await page.evaluate(() => { location.hash = '#/admin/tenant/tn_sara'; });
await page.waitForSelector('[data-act="receipt"]');
await page.click('[data-act="receipt"]');
await page.waitForSelector('.receipt-sheet');
await page.evaluate(() => {
  const sheet = document.querySelector('#modal-root .receipt-sheet');
  document.getElementById('print-area').innerHTML = sheet.outerHTML;
});
await page.emulateMedia({ media: 'print' });
await page.waitForTimeout(300);
await page.screenshot({ path: '_final/07-print-receipt.png', fullPage: true });
await page.pdf({ path: '_final/receipt.pdf', format: 'A4', printBackground: true, margin: { top: '0', bottom: '0', left: '0', right: '0' } });
console.log('print screenshot + pdf saved');
await browser.close();
