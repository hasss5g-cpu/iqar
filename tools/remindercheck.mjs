/* اختبار رسالة التذكير التفصيلية + وضوح الجوال */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

await mkdir('_final', { recursive: true });
const BASE = 'http://localhost:8126/';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9444');
const context = browser.contexts()[0];
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const login = async (p) => {
  await p.evaluate(() => {
    const value = '545454';
    document.querySelectorAll('.pin-cell').forEach((el, i) => { el.value = value[i] || ''; });
    document.getElementById('pin-form').requestSubmit();
  });
  await p.waitForSelector('.admin-shell', { timeout: 30000 });
};

await page.setViewportSize({ width: 1440, height: 1100 });
await page.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.auth-card');
await login(page);
await page.evaluate(() => { location.hash = '#/admin/tenant/tn_sara'; });
await page.waitForSelector('.tenant-hero');
await page.evaluate(() => document.fonts.ready);

const popupPromise = context.waitForEvent('page', { timeout: 10000 }).catch(() => null);
await page.click('[data-act="remind"]');
const popup = await popupPromise;
if (popup) {
  await popup.waitForTimeout(1500);
  const text = new URL(popup.url()).searchParams.get('text') || '';
  console.log('--- reminder ---');
  console.log(text);
  console.log('--- end ---');
  console.log('has details:', text.includes('تفاصيل الأشهر غير المسددة'));
  console.log('has legal:', text.includes('الإجراءات النظامية'));
  await popup.close();
} else {
  console.log('no popup');
}

/* معاينة القالب في الإعدادات */
await page.evaluate(() => { location.hash = '#/admin/settings'; });
await page.waitForSelector('#template-preview');
await page.waitForTimeout(400);
await page.screenshot({ path: '_final/17-settings-reminder.png' });

/* جوال */
const mobile = await context.newPage();
await mobile.setViewportSize({ width: 390, height: 844 });
await mobile.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await mobile.waitForSelector('.auth-card');
await mobile.evaluate(() => document.fonts.ready);
await mobile.waitForTimeout(300);
await mobile.screenshot({ path: '_final/18-login-mobile-large.png', fullPage: true });
await login(mobile);
await mobile.evaluate(() => document.fonts.ready);
await mobile.waitForTimeout(500);
await mobile.screenshot({ path: '_final/19-dashboard-mobile-large.png', fullPage: true });
console.log('dashboard overflow:', await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
await mobile.evaluate(() => { location.hash = '#/admin/tenant/tn_sara'; });
await mobile.waitForSelector('.tenant-hero');
await mobile.waitForTimeout(400);
await mobile.screenshot({ path: '_final/20-tenant-mobile-large.png', fullPage: true });
console.log('tenant overflow:', await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
await mobile.evaluate(() => { location.hash = '#/admin/settings'; });
await mobile.waitForSelector('form[data-form="settings"]');
await mobile.waitForTimeout(400);
await mobile.screenshot({ path: '_final/21-settings-mobile-large.png', fullPage: true });
console.log('settings overflow:', await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
console.log('errors:', JSON.stringify(errors));
await browser.close();
