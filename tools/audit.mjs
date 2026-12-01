/* فحص التخطيط والاستجابة */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:8123/';
await mkdir('_final', { recursive: true });
const browser = await chromium.connectOverCDP('http://127.0.0.1:9444');
const context = browser.contexts()[0];
const page = await context.newPage();
await page.setViewportSize({ width: 1440, height: 1120 });
await page.goto(`${BASE}#/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.auth-card');
await page.evaluate(() => {
  const value = '545454';
  document.querySelectorAll('.pin-cell').forEach((el, i) => { el.value = value[i] || ''; });
  document.getElementById('pin-form').requestSubmit();
});
await page.waitForSelector('.admin-shell');

const measure = async () => page.evaluate(() => {
  const sb = document.querySelector('.sidebar')?.getBoundingClientRect();
  const foot = document.querySelector('.side-foot')?.getBoundingClientRect();
  const note = document.querySelector('.side-note')?.getBoundingClientRect();
  const nav = document.querySelector('.side-nav');
  return {
    vw: innerWidth,
    vh: innerHeight,
    docOverflow: document.documentElement.scrollWidth - innerWidth,
    sidebarBottom: sb ? Math.round(sb.bottom) : null,
    footBottom: foot ? Math.round(foot.bottom) : null,
    noteBottom: note ? Math.round(note.bottom) : null,
    navScrollable: nav ? nav.scrollHeight > nav.clientHeight + 1 : null,
  };
});

for (const width of [1440, 1280, 1024, 900, 768, 600, 430, 390, 360]) {
  await page.setViewportSize({ width, height: 900 });
  await page.waitForTimeout(250);
  console.log(width, JSON.stringify(await measure()));
}

await page.setViewportSize({ width: 768, height: 1000 });
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.admin-shell');
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.screenshot({ path: '_final/06-tablet.png', fullPage: true });

/* فحص أزرار بلا نص */
const unlabeled = await page.evaluate(() => [...document.querySelectorAll('button')]
  .filter((b) => !b.textContent.trim() && !b.getAttribute('aria-label') && !b.getAttribute('title'))
  .length);
console.log('unlabeled buttons:', unlabeled);

await browser.close();
