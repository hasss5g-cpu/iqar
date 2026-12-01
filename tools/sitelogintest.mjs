/* اختبار: تفعيل سحابي تلقائي ثم الدخول من جهاز آخر بالرقم السري فقط */
import { chromium } from 'playwright';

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
  await p.waitForSelector('.admin-shell', { timeout: 30000 });
};

await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.auth-card');
await login(page);

/* ابدأ ببيانات فارغة ثم أضف عقاراً حقيقياً */
await page.waitForSelector('[data-act="clear-demo"]');
await page.click('[data-act="clear-demo"]');
await page.waitForSelector('[data-answer="1"]');
await page.click('[data-answer="1"]');
await page.waitForTimeout(800);
await page.click('[data-act="add-property"]');
await page.waitForSelector('#property-form');
await page.fill('#property-form input[name="name"]', 'شقة سطح المكتب');
await page.click('.modal-foot button[type="submit"]');
await page.waitForTimeout(5000);

const cfg = await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.cloud.v1') || 'null'));
console.log('auto cloud config:', cfg ? cfg.vaultId.slice(0, 10) : 'NONE');
const siteId = '127-0-0-1-8123';
const site = await fetch(`https://iqar-sync.bn-sport-alhasan.workers.dev/site/${siteId}/status`).then((r) => r.json()).catch((e) => ({ error: e.message }));
console.log('site status:', JSON.stringify(site));
console.log('local props:', await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.db.v1')).properties.map((p) => p.name)));

/* جهاز جديد: مسح كل شيء ثم فتح الرابط العادي وإدخال الرقم السري فقط */
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.auth-card');
await page.waitForTimeout(800);
await login(page);
await page.waitForTimeout(1000);
const props = await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.db.v1')).properties.map((p) => p.name));
const cfg2 = await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.cloud.v1') || 'null'));
console.log('new device props:', JSON.stringify(props));
console.log('new device config:', cfg2 ? cfg2.vaultId.slice(0, 10) : 'NONE');
await page.screenshot({ path: '_final/16-sitelogin.png' });
console.log('errors:', JSON.stringify(errors));
await browser.close();
