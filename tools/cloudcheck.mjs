/* اختبار الحفظ السحابي: تفعيل، رابط موحّد، جهاز جديد، ومزامنة التعديلات */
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

const login = async (p) => {
  await p.evaluate(() => {
    const value = '545454';
    document.querySelectorAll('.pin-cell').forEach((el, i) => { el.value = value[i] || ''; });
    document.getElementById('pin-form').requestSubmit();
  });
  await p.waitForSelector('.admin-shell', { timeout: 15000 });
};

await page.setViewportSize({ width: 1440, height: 1120 });
await page.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.auth-card');
await login(page);
await page.evaluate(() => { location.hash = '#/admin/settings'; });
await page.waitForSelector('[data-act="cloud-enable"]');
console.log('cloud card before:', (await page.textContent('.cloud-card .card-head h3')).trim());

await page.click('[data-act="cloud-enable"]');
await page.waitForSelector('[data-answer="1"]');
await page.click('[data-answer="1"]');
await page.waitForSelector('[data-act="cloud-copy-link"]', { timeout: 20000 });
await page.waitForTimeout(1200);

const cfg = await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.cloud.v1')));
const adminLink = await page.inputValue('.cloud-link-box input');
console.log('vault:', cfg.vaultId.slice(0, 10), '| link has s:', adminLink.includes('?s='));
console.log('chip:', (await page.textContent('[data-sync-chip]')).trim());
await page.screenshot({ path: '_final/09-cloud-settings.png' });

/* التحقق من الخادم مباشرة */
const remote1 = await fetch(`${cfg.endpoint}/vault/${cfg.vaultId}`, { headers: { authorization: `Bearer ${cfg.key}` } }).then((r) => r.json());
console.log('remote tenants:', remote1.data?.tenants?.length, '| payments:', remote1.data?.payments?.length);

/* محاكاة جهاز جديد: مسح كل التخزين ثم فتح الرابط الموحّد */
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.goto(adminLink, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.auth-card', { timeout: 20000 });
await page.waitForTimeout(800);
console.log('after link, url cleaned:', !page.url().includes('?s='));
await login(page);
const tenantsAfterLink = await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.db.v1')).tenants.length);
console.log('new device tenants:', tenantsAfterLink);

/* إضافة عقار على الجهاز الجديد */
await page.evaluate(() => { location.hash = '#/admin/properties'; });
await page.waitForSelector('[data-act="add-property"]');
await page.click('[data-act="add-property"]');
await page.waitForSelector('#property-form');
await page.fill('#property-form input[name="name"]', 'عقار المزامنة السحابية');
await page.click('.modal-foot button[type="submit"]');
await page.waitForTimeout(2500);

const remote2 = await fetch(`${cfg.endpoint}/vault/${cfg.vaultId}`, { headers: { authorization: `Bearer ${cfg.key}` } }).then((r) => r.json());
const names = (remote2.data?.properties || []).map((p) => p.name);
console.log('remote properties:', JSON.stringify(names));
console.log('cloud contains new property:', names.includes('عقار المزامنة السحابية'));

/* إعادة تحميل الصفحة: يجب أن تبقى البيانات من السحابة */
await page.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.admin-shell');
await page.waitForTimeout(600);
const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.db.v1')).properties.map((p) => p.name));
console.log('after reload:', JSON.stringify(persisted));

console.log('errors:', JSON.stringify(errors));
await browser.close();
