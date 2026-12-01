/* اختبار زر إلغاء السداد: الشهر / الدفعة / سند القبض */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

await mkdir('_final', { recursive: true });
const BASE = 'http://127.0.0.1:8123/';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9444');
const context = browser.contexts()[0];
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.setViewportSize({ width: 1440, height: 1120 });
await page.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.auth-card');
await page.evaluate(() => {
  const value = '545454';
  document.querySelectorAll('.pin-cell').forEach((el, i) => { el.value = value[i] || ''; });
  document.getElementById('pin-form').requestSubmit();
});
await page.waitForSelector('.admin-shell');
await page.evaluate(() => document.fonts.ready);

/* جدول الدفعات */
await page.evaluate(() => { location.hash = '#/admin/payments'; });
await page.waitForSelector('[data-act="cancel-month"]');
await page.waitForTimeout(400);
const cancelMonths = await page.locator('[data-act="cancel-month"]').count();
console.log('cancel-month buttons:', cancelMonths);
await page.screenshot({ path: '_final/08-cancel-buttons.png' });

const before = await page.evaluate(() => {
  const db = JSON.parse(localStorage.getItem('iqar.db.v1'));
  return db.payments.filter((p) => p.tenantId === 'tn_ahmad' && p.period === '2026-12').length;
});
await page.click('[data-act="cancel-month"][data-tenant="tn_ahmad"]');
await page.waitForSelector('[data-answer="1"]');
const confirmText = await page.textContent('.modal-body .confirm-text');
console.log('confirm text:', confirmText.trim());
await page.click('[data-answer="1"]');
await page.waitForTimeout(900);
const after = await page.evaluate(() => {
  const db = JSON.parse(localStorage.getItem('iqar.db.v1'));
  return db.payments.filter((p) => p.tenantId === 'tn_ahmad' && p.period === '2026-12').length;
});
console.log('month payments after cancel:', before, '->', after);
const rowStatus = await page.locator('tr', { hasText: 'أحمد عبدالله الشمري' }).textContent();
console.log('row now has "لم يسدد":', rowStatus.includes('لم يسدد'));

/* ملف المستأجر: إلغاء دفعة واحدة */
await page.evaluate(() => { location.hash = '#/admin/tenant/tn_ahmad'; });
await page.waitForSelector('.tenant-hero');
const beforeCount = await page.locator('[data-act="delete-payment"]').count();
await page.click('[data-act="delete-payment"]');
await page.waitForSelector('[data-answer="1"]');
await page.click('[data-answer="1"]');
await page.waitForTimeout(800);
const afterCount = await page.locator('[data-act="delete-payment"]').count();
console.log('tenant payment rows after single cancel:', beforeCount, '->', afterCount);

/* إلغاء من سند القبض */
await page.click('[data-act="receipt"]');
await page.waitForSelector('.receipt-sheet');
const receiptCancel = await page.locator('.modal-foot [data-act="delete-payment"]').count();
console.log('cancel in receipt footer:', receiptCancel);
await page.click('.modal-foot [data-act="delete-payment"]');
await page.waitForSelector('[data-answer="1"]');
await page.click('[data-answer="1"]');
await page.waitForTimeout(800);
const afterReceipt = await page.locator('[data-act="delete-payment"]').count();
console.log('tenant payment rows after receipt cancel:', afterReceipt);

console.log('errors:', JSON.stringify(errors));
await browser.close();
