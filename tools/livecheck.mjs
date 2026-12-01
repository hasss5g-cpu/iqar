/* تحقق من النسخة الحية على GitHub Pages */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const URL = process.env.IQAR_LIVE || 'https://hasss5g-cpu.github.io/iqar/';
const OUT = '_shots-live';
await mkdir(OUT, { recursive: true });
const browser = await chromium.connectOverCDP('http://127.0.0.1:9444');
const context = browser.contexts()[0];
const page = await context.newPage();
const errors = [];
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });

await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto(`${URL}#/admin`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForSelector('.auth-card', { timeout: 30000 });
await page.evaluate(() => document.fonts.ready);
console.log('live login loaded, title:', await page.title());
await page.screenshot({ path: `${OUT}/live-login.png` });

await page.evaluate(() => {
  const value = '545454';
  document.querySelectorAll('.pin-cell').forEach((el, i) => { el.value = value[i] || ''; });
  document.getElementById('pin-form').requestSubmit();
});
await page.waitForSelector('.admin-shell', { timeout: 30000 });
console.log('live admin loaded:', await page.textContent('.topbar-title h1'));
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/live-dashboard.png` });

const publicUrl = await page.evaluate(async () => {
  const core = await import('./assets/core.js');
  const db = JSON.parse(localStorage.getItem('iqar.db.v1'));
  const tenant = db.tenants.find((t) => t.name.includes('سارة'));
  const property = db.properties.find((p) => p.id === tenant.propertyId);
  const encoded = await core.encodePayload(core.buildTenantPayload(tenant, property, db.payments, db.settings));
  return `${location.origin}${location.pathname}#/t/${tenant.publicId}/${encoded}`;
});
console.log('live public link length:', publicUrl.length);
await page.goto(publicUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForSelector('.public-hero', { timeout: 30000 });
console.log('live tenant page:', (await page.textContent('.public-hero-id h1')).trim());
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/live-tenant.png` });

console.log('errors:', JSON.stringify(errors));
await browser.close();
