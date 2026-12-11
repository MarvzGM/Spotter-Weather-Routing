import { createRequire } from 'node:module';
const require = createRequire(new URL('../../../package.json', import.meta.url));
const { chromium } = require('@playwright/test');
const base = 'http://127.0.0.1:8765/docs/design/weather-routing-design-assets/options/';
const out = '/private/tmp/claude-502/s/342212744749/scratchpad/shots/';
const jobs = [];
for (const o of ['a','b','c','d','e']) for (const mode of ['light','dark']) jobs.push({o, mode});
const browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const errors = [];
async function run(job){
  const page = await browser.newPage({ viewport: { width: 1840, height: 960 } });
  page.on('console', m => { if (m.type()==='error') errors.push(`${job.o}/${job.mode}: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`${job.o}/${job.mode}: ${e.message}`));
  await page.goto(`${base}${job.o}/index.html?mode=${job.mode}`);
  await page.waitForFunction(() => window.__maps && window.__maps.length===2 && window.__maps.every(m => m.loaded() && m.getLayer('line')), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}${job.o}-${job.mode}.png`, fullPage: true });
  await page.close();
}
const queue = [...jobs]; const t0 = Date.now();
await Promise.all([0,1].map(async () => { while (queue.length) { const j = queue.shift(); try { await run(j); } catch (e) { errors.push(`${j.o}/${j.mode}: ${e.message.split('\n')[0]}`); } } }));
await browser.close();
console.log(`shots: ${jobs.length} in ${((Date.now()-t0)/1000).toFixed(0)} s`);
console.log(errors.length ? errors.join('\n') : 'console errors: none');
