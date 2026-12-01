/* فحص نهائي للنسخة الحية */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = 'https://hasss5g-cpu.github.io/iqar/';
const TENANT = process.env.IQAR_TENANT_LINK;
await mkdir('_shots-final', { recursive: true });
const browser = await chromium.connectOverCDP('http://127.0.0.1:9444');
const context = browser.contexts()[0];
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForSelector('.auth-card', { timeout: 30000 });
console.log('root loads login:', await page.title());
const assets = await page.evaluate(async () => {
  const sw = await (await fetch('./sw.js')).text();
  const css = await (await fetch('./assets/theme.css')).text();
  return {
    cache: (sw.match(/iqar-v[\d.]+/) || ['?'])[0],
    toastLeft: css.includes('inset-inline-end: 22px'),
    printPad: css.includes('padding: 14mm 12mm'),
    logoCss: css.includes('background: linear-gradient(150deg, #14806a'),
  };
});
console.log('assets:', JSON.stringify(assets));

await page.evaluate(() => {
  const value = '545454';
  document.querySelectorAll('.pin-cell').forEach((el, i) => { el.value = value[i] || ''; });
  document.getElementById('pin-form').requestSubmit();
});
await page.waitForSelector('.admin-shell');
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(700);
await page.screenshot({ path: '_shots-final/dashboard.png' });
console.log('admin accessible, KPI:', (await page.textContent('.kpi-value')).trim());

if (TENANT) {
  await page.goto(TENANT, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('.public-hero', { timeout: 30000 });
  console.log('tenant link:', (await page.textContent('.public-hero-id h1')).trim(), '|', (await page.textContent('.verdict-title')).trim());
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  await page.screenshot({ path: '_shots-final/tenant.png' });
}
console.log('errors:', JSON.stringify(errors));
await browser.close();
