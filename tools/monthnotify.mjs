/* اختبار زر إشعار واتساب في جدول الدفعات */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

await mkdir('_final', { recursive: true });
const browser = await chromium.connectOverCDP('http://127.0.0.1:9444');
const context = browser.contexts()[0];
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.setViewportSize({ width: 1440, height: 1120 });
await page.goto('http://127.0.0.1:8123/#/admin', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.auth-card');
await page.evaluate(() => {
  const value = '545454';
  document.querySelectorAll('.pin-cell').forEach((el, i) => { el.value = value[i] || ''; });
  document.getElementById('pin-form').requestSubmit();
});
await page.waitForSelector('.admin-shell');
await page.evaluate(() => { location.hash = '#/admin/payments'; });
await page.waitForSelector('[data-act="notify-month"]');
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
console.log('notify buttons:', await page.locator('[data-act="notify-month"]').count());
await page.screenshot({ path: '_final/14-payments-notify.png' });

const popupPromise = context.waitForEvent('page', { timeout: 10000 }).catch(() => null);
await page.locator('[data-act="notify-month"]').first().click();
const popup = await popupPromise;
let receiptUrl = '';
if (popup) {
  await popup.waitForTimeout(1500);
  const text = new URL(popup.url()).searchParams.get('text') || '';
  receiptUrl = (text.match(/https?:\/\/\S+#\/r\/\S+/) || [''])[0];
  const receiptId = (receiptUrl.split('#/r/')[1] || '');
  console.log('popup:', new URL(popup.url()).host);
  console.log('thanks:', text.includes('نشكركم على سدادكم'));
  console.log('receipt link:', Boolean(receiptUrl), '| id:', receiptId, '| len:', receiptId.length, '| url len:', receiptUrl.length);
  console.log(text.split('\n').slice(0, 8).join(' | '));
  await popup.close();
} else {
  console.log('no popup');
}

if (receiptUrl) {
  const receipt = await context.newPage();
  await receipt.setViewportSize({ width: 900, height: 1000 });
  await receipt.goto(receiptUrl, { waitUntil: 'domcontentloaded' });
  await receipt.waitForSelector('.receipt-sheet');
  console.log('receipt thanks:', (await receipt.textContent('.receipt-thanks')).trim());
  await receipt.screenshot({ path: '_final/15-receipt-thanks.png' });
  await receipt.close();
}
console.log('errors:', JSON.stringify(errors));
await browser.close();
