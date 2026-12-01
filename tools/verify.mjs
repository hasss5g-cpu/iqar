/* تحقق نهائي شامل + لقطات نهائية */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.IQAR_BASE || 'http://127.0.0.1:8123/';
const OUT = '_final';
await mkdir(OUT, { recursive: true });

const browser = await chromium.connectOverCDP('http://127.0.0.1:9444');
const context = browser.contexts()[0];
const page = await context.newPage();
const errors = [];
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });

const login = async (p) => {
  await p.evaluate(() => {
    const value = '545454';
    document.querySelectorAll('.pin-cell').forEach((el, i) => { el.value = value[i] || ''; });
    document.getElementById('pin-form').requestSubmit();
  });
  await p.waitForSelector('.admin-shell', { timeout: 10000 });
};

await page.setViewportSize({ width: 1440, height: 1120 });
await page.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.auth-card');
await login(page);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/01-dashboard.png` });
console.log('dashboard title:', (await page.textContent('.page-head h2')).trim());

/* رابط مستأجر حقيقي */
const publicUrl = await page.evaluate(async () => {
  const core = await import('./assets/core.js');
  const db = JSON.parse(localStorage.getItem('iqar.db.v1'));
  const tenant = db.tenants.find((t) => t.name.includes('سارة'));
  const property = db.properties.find((p) => p.id === tenant.propertyId);
  const encoded = await core.encodePayload(core.buildTenantPayload(tenant, property, db.payments, db.settings));
  return `${location.origin}${location.pathname}#/t/${tenant.publicId}/${encoded}`;
});
console.log('tenant link length:', publicUrl.length);

/* بيانات غير موجودة محلياً: يثبت أن الرابط يحمل البيانات فعلاً */
const syntheticUrl = await page.evaluate(async () => {
  const core = await import('./assets/core.js');
  const payload = {
    v: 1, i: 'demo-x', n: 'مستأجر تجريبي', p: 'عقار الاختبار', a: 'الرياض', u: 'وحدة 9',
    r: 1500, d: 3, c: 'SAR', g: 3, m: 'إدارة تجريبية', s: '2026-01-01', e: '',
    t: new Date().toISOString(),
    pay: [['2026-10', 1500, '2026-10-03', 1, 'T-1'], ['2026-11', 1500, '2026-11-02', 0, 'T-2']],
  };
  const encoded = await core.encodePayload(payload);
  return `${location.origin}${location.pathname}#/t/demo-x/${encoded}`;
});
const synthetic = await context.newPage();
await synthetic.goto(syntheticUrl, { waitUntil: 'domcontentloaded' });
await synthetic.waitForSelector('.public-hero');
const syntheticName = (await synthetic.textContent('.public-hero-id h1')).trim();
const syntheticPayments = await synthetic.textContent('.card-head h3');
console.log('synthetic payload name:', syntheticName, '| table:', syntheticPayments.trim());
await synthetic.close();

await page.goto(publicUrl, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.public-hero');
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/02-tenant.png` });
console.log('public page name:', (await page.textContent('.public-hero-id h1')).trim());

const mobile = await context.newPage();
await mobile.setViewportSize({ width: 390, height: 844 });
await mobile.goto(publicUrl, { waitUntil: 'domcontentloaded' });
await mobile.waitForSelector('.public-hero');
await mobile.evaluate(() => document.fonts.ready);
await mobile.waitForTimeout(500);
await mobile.screenshot({ path: `${OUT}/03-tenant-mobile.png`, fullPage: true });
await mobile.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await mobile.waitForSelector('.auth-card');
await login(mobile);
await mobile.evaluate(() => document.fonts.ready);
await mobile.waitForTimeout(500);
await mobile.screenshot({ path: `${OUT}/04-dashboard-mobile.png`, fullPage: true });
await mobile.close();

/* تذكير واتساب */
await page.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.admin-shell');
await page.waitForSelector('[data-act="remind"]');
const popupPromise = context.waitForEvent('page', { timeout: 8000 }).catch(() => null);
await page.click('[data-act="remind"]');
const popup = await popupPromise;
if (popup) {
  console.log('whatsapp popup:', popup.url().slice(0, 60), '...');
  await popup.close();
} else {
  console.log('whatsapp popup blocked');
}

/* نسخ احتياطي ثم استيراد */
const downloadPromise = page.waitForEvent('download', { timeout: 8000 });
await page.goto(`${BASE}#/admin/settings`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('[data-act="export-json"]');
await page.click('[data-act="export-json"]');
const download = await downloadPromise;
const backupPath = `${OUT}/backup.json`;
await download.saveAs(backupPath);
console.log('backup saved:', download.suggestedFilename());

const paymentsBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.db.v1')).payments.length);
await page.setInputFiles('#import-file', backupPath);
await page.waitForSelector('[data-answer="1"]');
await page.click('[data-answer="1"]');
await page.waitForTimeout(900);
const paymentsAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.db.v1')).payments.length);
console.log('import payments:', paymentsBefore, '->', paymentsAfter);

/* حفظ الإعدادات */
await page.goto(`${BASE}#/admin/settings`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('form[data-form="settings"]');
await page.fill('input[name="managementName"]', 'إدارة الاختبار');
await page.click('form[data-form="settings"] button[type="submit"]');
await page.waitForTimeout(700);
const savedName = await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.db.v1')).settings.managementName);
console.log('settings saved as:', savedName);

/* مسح البيانات والبدء من جديد */
await page.goto(`${BASE}#/admin/settings`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('[data-act="reset-data"]');
await page.click('[data-act="reset-data"]');
await page.waitForSelector('[data-answer="1"]');
await page.click('[data-answer="1"]');
await page.waitForTimeout(900);
const onboarding = await page.locator('.prop-grid').count();
const storedEmpty = await page.evaluate(() => {
  const db = JSON.parse(localStorage.getItem('iqar.db.v1'));
  return { tenants: db.tenants.length, properties: db.properties.length, demo: db.isDemo };
});
console.log('onboarding card:', onboarding, '| after clear:', JSON.stringify(storedEmpty));
await page.screenshot({ path: `${OUT}/05-onboarding.png` });

await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.admin-shell');
const stillEmpty = await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.db.v1')).tenants.length);
console.log('tenants after reload:', stillEmpty);

console.log('errors:', JSON.stringify(errors, null, 2));
await browser.close();
