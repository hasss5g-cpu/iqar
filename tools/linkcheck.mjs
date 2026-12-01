/* التحقق من رابط مستأجر مشفر على الموقع الحي */
import { chromium } from 'playwright';

const link = process.env.IQAR_TENANT_LINK;
if (!link) throw new Error('IQAR_TENANT_LINK مطلوب');
const browser = await chromium.connectOverCDP('http://127.0.0.1:9444');
const context = browser.contexts()[0];
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForSelector('.public-hero', { timeout: 30000 });
console.log('name:', (await page.textContent('.public-hero-id h1')).trim());
console.log('verdict:', (await page.textContent('.verdict-title')).trim());
console.log('table title:', (await page.locator('.card-head h3').last().textContent()).trim());
console.log('local tenants:', await page.evaluate(() => JSON.parse(localStorage.getItem('iqar.db.v1') || '{}').tenants?.map((t) => t.publicId).join(',') || 'none'));
console.log('url length:', link.length);

await page.goto(link.split('/z')[0], { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(800);
console.log('without payload shows missing:', (await page.textContent('.empty h3')).trim());
console.log('errors:', JSON.stringify(errors));
await browser.close();
