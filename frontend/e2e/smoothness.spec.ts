// Measured smoothness (plan T9; AC27; learnings-smooth-scroll §1): with the CPU slowed 4× (CDP
// Emulation.setCPUThrottlingRate, Chromium only) drag the heatmap slider and run a 60 s simulated drive, recording
// every frame's length with requestAnimationFrame and a Chrome trace of the same span (DroppedFrame count cited).
// Pass bar: at most 5 % of frames over 33 ms. Runs are noisy, so each flow is measured twice and both runs must pass.
// In WebKit (`npm run e2e:safari`) the same flows run without the CDP measurement.
import type { CDPSession, Page } from '@playwright/test';
import { expect, isoIn, openPlanned, rewritePlan, test, tripQuery, type Json } from './helpers/app';

const SCREENS = { 'phone 390 × 680': { width: 390, height: 680 }, 'computer 1280': { width: 1280, height: 800 } } as const;
const BAR = 0.05;
const DRIVE_S = 60;

type Measure = { frames: number; slow: number; share: number; dropped: number | null };

async function startFrames(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __recording: boolean };
    w.__frames = [];
    w.__recording = true;
    let last = performance.now();
    const tick = (t: number) => {
      if (!w.__recording) return;
      w.__frames.push(t - last);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame((t) => { last = t; requestAnimationFrame(tick); });
  });
}

async function stopFrames(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __recording: boolean };
    w.__recording = false;
    return w.__frames;
  });
}

async function startTrace(cdp: CDPSession) {
  await cdp.send('Tracing.start', {
    categories: 'devtools.timeline,disabled-by-default-devtools.timeline.frame',
    transferMode: 'ReturnAsStream',
  });
}

async function stopTrace(cdp: CDPSession): Promise<number> {
  const done = new Promise<string>((resolve) => cdp.once('Tracing.tracingComplete', (e) => resolve(e.stream as string)));
  await cdp.send('Tracing.end');
  const stream = await done;
  let text = '';
  for (;;) {
    const chunk = await cdp.send('IO.read', { handle: stream });
    text += chunk.base64Encoded ? Buffer.from(chunk.data, 'base64').toString('utf8') : chunk.data;
    if (chunk.eof) break;
  }
  await cdp.send('IO.close', { handle: stream });
  const parsed = JSON.parse(text) as { traceEvents?: { name: string }[] } | { name: string }[];
  const events = Array.isArray(parsed) ? parsed : parsed.traceEvents ?? [];
  return events.filter((e) => e.name === 'DroppedFrame').length;
}

/** Run `flow` while recording frames (and, in Chromium, a trace); returns the frame figures. */
async function measure(page: Page, cdp: CDPSession | null, flow: () => Promise<void>): Promise<Measure> {
  if (cdp) await startTrace(cdp);
  await startFrames(page);
  await flow();
  const frames = await stopFrames(page);
  const dropped = cdp ? await stopTrace(cdp) : null;
  const slow = frames.filter((d) => d > 33).length;
  return { frames: frames.length, slow, share: frames.length ? slow / frames.length : 1, dropped };
}

/** Drag the slider's thumb from 0 h to 48 h and back, one small step at a time. */
async function dragSlider(page: Page) {
  const range = page.getByRole('slider', { name: 'Hours after departure' });
  const box = (await range.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 4, y);
  await page.mouse.down();
  for (let i = 0; i <= 60; i++) await page.mouse.move(box.x + 4 + ((box.width - 8) * i) / 60, y);
  for (let i = 60; i >= 0; i--) await page.mouse.move(box.x + 4 + ((box.width - 8) * i) / 60, y);
  await page.mouse.up();
}

for (const [name, size] of Object.entries(SCREENS)) {
  test.describe(name, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize(size); });

    test('the heatmap slider and a 60 s drive stay smooth with the CPU slowed 4×', async ({ page, context, browserName }) => {
      test.setTimeout(6 * 60_000);
      const geometry: [number, number][] = [];
      await rewritePlan(page, (reply: Json) => {
        const route = reply.routes.find((r: Json) => r.id === reply.recommended_id);
        geometry.splice(0, geometry.length, ...route.geometry);
      });
      await openPlanned(page, tripQuery({ leave: isoIn(1) }));

      const cdp = browserName === 'chromium' ? await context.newCDPSession(page) : null;
      if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

      // Slider: turn on weather over time, then drag the hour back and forth.
      await page.getByRole('button', { name: 'Map layers' }).click();
      await page.getByRole('switch', { name: 'Weather over time (0–48 h)' }).click();
      if (size.width < 768) await page.getByRole('button', { name: 'Map layers' }).click();
      const slider = page.getByRole('group', { name: 'Weather over time' });
      await expect(slider).toContainText('(+0 h)');
      const sliderRuns = [await measure(page, cdp, () => dragSlider(page)), await measure(page, cdp, () => dragSlider(page))];
      await expect(slider).toContainText('(+0 h)');

      // Drive: follow the route for 60 s, a new position every half second, the camera following the driver.
      await context.grantPermissions(['geolocation']);
      await context.setGeolocation({ latitude: geometry[0]![0], longitude: geometry[0]![1] });
      await page.getByRole('region', { name: 'Answer' }).getByRole('button', { name: 'Start' }).click();
      const card = page.getByRole('region', { name: 'Driving' });
      await expect(card.locator('[data-part="drive-left"]')).toHaveText(/mi left/);
      const steps = DRIVE_S * 2;
      const drive = (from: number) => async () => {
        for (let i = 1; i <= steps; i++) {
          const [lat, lon] = geometry[Math.min(geometry.length - 1, from + i)]!;
          await context.setGeolocation({ latitude: lat, longitude: lon });
          await page.waitForTimeout(500);
        }
      };
      const half = Math.floor(steps / 2);
      const driveRuns = [await measure(page, cdp, drive(0)), await measure(page, cdp, drive(half))];
      await expect(card.locator('[data-part="drive-left"]')).toHaveText(/mi left/);
      await expect(page.locator('[data-part="you"]')).toBeVisible();

      const report = { screen: name, browser: browserName, slider: sliderRuns, drive: driveRuns };
      console.log(`smoothness ${JSON.stringify(report)}`);
      await test.info().attach('smoothness.json', { body: JSON.stringify(report, null, 2), contentType: 'application/json' });
      if (!cdp) return; // WebKit: the flows ran; no CDP measurement there.
      for (const run of [...sliderRuns, ...driveRuns]) {
        expect(run.frames, 'frames recorded').toBeGreaterThan(30);
        expect(run.share, `share of frames over 33 ms (${run.slow}/${run.frames})`).toBeLessThanOrEqual(BAR);
      }
    });
  });
}
