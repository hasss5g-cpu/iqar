/* لقطات واختبار تفاعلي شامل عبر CDP */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.IQAR_BASE || 'http://127.0.0.1:8123/';
const OUT = process.env.IQAR_SHOTS || '_shots2';
await mkdir(OUT, { recursive: true });

const browser = await chromium.connectOverCDP('http://127.0.0.1:9444');
const context = browser.contexts()[0];
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE.replace(/\/$/, '') }).catch(() => {});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });
page.on('requestfailed', (req) => {
  if (!req.url().includes('fonts.g')) errors.push(`requestfailed: ${req.url()} ${req.failure()?.errorText}`);
});

const shot = async (name, opts = {}) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/${name}.png`, ...opts });
  console.log('shot', name);
};
const go = async (hash, selector) => {
  await page.evaluate((h) => { location.hash = h; }, hash);
  if (selector) await page.waitForSelector(selector, { timeout: 8000 });
  await page.waitForTimeout(350);
};

await page.setViewportSize({ width: 1440, height: 1120 });
await page.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.auth-card');
await page.evaluate(() => document.fonts.ready);
await shot('01-login');

/* رفض رقم سري خاطئ */
await page.evaluate(() => {
  document.querySelectorAll('.pin-cell').forEach((el) => { el.value = '1'; });
  document.getElementById('pin-form').requestSubmit();
});
await page.waitForTimeout(400);
const wrongError = await page.textContent('#pin-error');
console.log('wrong pin message:', wrongError);

/* دخول صحيح */
await page.evaluate(() => {
  const value = '545454';
  document.querySelectorAll('.pin-cell').forEach((el, i) => { el.value = value[i] || ''; });
  document.getElementById('pin-form').requestSubmit();
});
await page.waitForSelector('.admin-shell', { timeout: 8000 });
await page.evaluate(() => document.fonts.ready);
await shot('02-dashboard');

await go('#/admin/properties', '.prop-grid');
await shot('03-properties');

await go('#/admin/tenants', '[data-tenant-row]');
await shot('04-tenants');

const searchCount = await page.evaluate(async () => {
  const input = document.getElementById('tenant-search');
  input.value = 'سارة';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  return [...document.querySelectorAll('[data-tenant-row]')].filter((row) => !row.classList.contains('hidden')).length;
});
console.log('search "سارة" visible rows:', searchCount);
await page.evaluate(() => {
  const input = document.getElementById('tenant-search');
  input.value = '';
  input.dispatchEvent(new Event('input', { bubbles: true }));
});

await go('#/admin/tenant/tn_sara', '.tenant-hero');
await shot('05-tenant-profile');

await go('#/admin/payments', '.month-switcher');
await shot('06-payments');

await page.click('[data-act="month-prev"]');
await page.waitForTimeout(400);
const prevMonthTitle = await page.textContent('.month-switcher .current');
console.log('month after prev:', prevMonthTitle.trim());

await go('#/admin/links', '[data-act="copy-link"]');
await shot('07-links');

/* نسخ رابط مستأجر */
await page.click('[data-act="copy-link"]');
await page.waitForTimeout(900);
const clipboard = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
console.log('clipboard link length:', clipboard.length, 'has hash:', clipboard.includes('#/t/'));

/* فتح رابط المستأجر في تبويب جديد */
const popupPromise = context.waitForEvent('page', { timeout: 6000 }).catch(() => null);
await page.click('[data-act="open-link"]');
const popup = await popupPromise;
if (popup) {
  await popup.waitForLoadState('domcontentloaded').catch(() => {});
  console.log('popup url has tenant page:', popup.url().includes('#/t/'));
  await popup.close();
} else {
  console.log('popup blocked');
}

await go('#/admin/settings', 'form[data-form="settings"]');
await shot('08-settings');

/* تصدير النسخة الاحتياطية */
const downloadPromise = page.waitForEvent('download', { timeout: 6000 }).catch(() => null);
await page.click('[data-act="export-json"]');
const download = await downloadPromise;
console.log('download file:', download ? download.suggestedFilename() : 'none');

/* كشف المستأجر العام (رابط مشفر) */
const publicUrl = await page.evaluate(async () => {
  const core = await import('./assets/core.js');
  const db = JSON.parse(localStorage.getItem('iqar.db.v1'));
  const tenant = db.tenants.find((t) => t.name.includes('سارة'));
  const property = db.properties.find((p) => p.id === tenant.propertyId);
  const payload = core.buildTenantPayload(tenant, property, db.payments, db.settings);
  const encoded = await core.encodePayload(payload);
  return `${location.origin}${location.pathname}#/t/${tenant.publicId}/${encoded}`;
});
await page.goto(publicUrl, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.public-hero');
await page.evaluate(() => document.fonts.ready);
console.log('public link length:', publicUrl.length, 'desktop overflow:', await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
await shot('09-tenant-public');

/* جوال */
const mobile = await context.newPage();
mobile.on('pageerror', (err) => errors.push(`mobile pageerror: ${err.message}`));
await mobile.setViewportSize({ width: 390, height: 844 });
await mobile.goto(publicUrl, { waitUntil: 'domcontentloaded' });
await mobile.waitForSelector('.public-hero');
await mobile.evaluate(() => document.fonts.ready);
await mobile.waitForTimeout(500);
await mobile.screenshot({ path: `${OUT}/10-tenant-public-mobile.png`, fullPage: true });
console.log('mobile public overflow:', await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));

await mobile.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await mobile.waitForSelector('.auth-card');
await mobile.evaluate(() => document.fonts.ready);
await mobile.waitForTimeout(300);
await mobile.screenshot({ path: `${OUT}/11-login-mobile.png`, fullPage: true });

await mobile.evaluate(() => {
  const value = '545454';
  document.querySelectorAll('.pin-cell').forEach((el, i) => { el.value = value[i] || ''; });
  document.getElementById('pin-form').requestSubmit();
});
await mobile.waitForSelector('.admin-shell');
await mobile.evaluate(() => document.fonts.ready);
await mobile.waitForTimeout(500);
await mobile.screenshot({ path: `${OUT}/12-dashboard-mobile.png`, fullPage: true });
console.log('mobile dashboard overflow:', await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));

await mobile.click('[data-act="nav-open"]');
await mobile.waitForTimeout(400);
await mobile.screenshot({ path: `${OUT}/13-mobile-nav.png` });
await mobile.close();

/* تسجيل دفعة من ملف المستأجر + سند */
await go('#/admin/tenant/tn_sara', '.tenant-hero');
await page.click('.tenant-hero-actions [data-act="add-payment"]');
await page.waitForSelector('#payment-form');
await shot('14-payment-modal');
const before = await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.db.v1')).payments.length);
await page.click('.modal-foot button[data-mode="receipt"]');
await page.waitForSelector('.receipt-sheet', { timeout: 8000 });
await shot('15-receipt');
const after = await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.db.v1')).payments.length);
console.log('payment added:', before, '->', after);
const receiptId = await page.textContent('.receipt-sub');
console.log('receipt meta:', receiptId.trim());
await page.keyboard.press('Escape');

/* إعادة تحميل للتأكد من حفظ البيانات */
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.admin-shell');
const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.db.v1')).payments.length);
console.log('after reload payments:', persisted);

console.log('errors:', JSON.stringify(errors, null, 2));
await browser.close();
