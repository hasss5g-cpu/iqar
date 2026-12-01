/* اختبار إشعار استلام الدفعة ورابط السند العام */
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
await page.evaluate(() => { location.hash = '#/admin/tenant/tn_sara'; });
await page.waitForSelector('[data-act="receipt"]');
await page.click('[data-act="receipt"]');
await page.waitForSelector('.receipt-sheet');
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
console.log('receipt stamp:', (await page.textContent('.receipt-paid')).trim());
console.log('summary cells:', await page.locator('.receipt-sum-cell').count());
await page.screenshot({ path: '_final/11-receipt-modal.png' });

const popupPromise = context.waitForEvent('page', { timeout: 10000 }).catch(() => null);
await page.click('.modal-foot [data-act="send-receipt"]');
const popup = await popupPromise;
let text = '';
let receiptUrl = '';
if (popup) {
  await popup.waitForLoadState('domcontentloaded').catch(() => {});
  await popup.waitForTimeout(1500);
  console.log('popup:', popup.url().slice(0, 70));
  const parsed = new URL(popup.url());
  text = parsed.searchParams.get('text') || '';
  receiptUrl = (text.match(/https?:\/\/\S+#\/r\/\S+/) || [''])[0];
  console.log('message length:', text.length);
  console.log('--- message ---');
  console.log(text.slice(0, 900));
  console.log('--- end ---');
  await popup.close();
} else {
  console.log('no popup');
}

if (receiptUrl) {
  const publicPage = await context.newPage();
  await publicPage.setViewportSize({ width: 1000, height: 1100 });
  await publicPage.goto(receiptUrl, { waitUntil: 'domcontentloaded' });
  await publicPage.waitForSelector('.receipt-sheet');
  await publicPage.evaluate(() => document.fonts.ready);
  await publicPage.waitForTimeout(500);
  console.log('public receipt title:', (await publicPage.textContent('.receipt-title')).trim());
  console.log('public tenant:', (await publicPage.textContent('.receipt-row b')).trim());
  console.log('print button:', await publicPage.locator('[data-receipt-print]').count());
  await publicPage.screenshot({ path: '_final/12-receipt-public.png' });
  await publicPage.setViewportSize({ width: 390, height: 844 });
  await publicPage.waitForTimeout(300);
  await publicPage.screenshot({ path: '_final/13-receipt-public-mobile.png', fullPage: true });
  console.log('mobile overflow:', await publicPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));

  /* إثبات أن السند يعمل دون بيانات محلية */
  await publicPage.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await publicPage.reload({ waitUntil: 'domcontentloaded' });
  await publicPage.waitForSelector('.receipt-sheet');
  console.log('works without local storage:', (await publicPage.textContent('.receipt-title')).trim());
  await publicPage.close();
}

console.log('errors:', JSON.stringify(errors));
await browser.close();
