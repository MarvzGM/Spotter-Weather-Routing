// GPS drive mode (plan T8b/T9; AC22): Playwright's fake geolocation puts the driver at the start of the recommended
// route and its clock says how early or late they are. The real fixture plan is rewritten only in its drive-mode
// weather (`checkpoint_hours`): each checkpoint of the recommended route gets its own cell whose planned hour is High
// with strong winds and whose next hour is High with heavy rain, so a one-hour delay moves the alert onto rain.
import { expect, forEachScreen, isoIn, openPlanned, rewritePlan, test, tripQuery, type Json } from './helpers/app';

const HOUR = 3_600_000;
const shot = (name: string) => `e2e/.shots/${name}.png`;

type Drive = { departMs: number; start: [number, number] };

/** Give each checkpoint of the recommended route its own cell: planned hour = strong winds, next hour = heavy rain. */
function weatherAhead(reply: Json, drive: Drive, o: { windowEndsAfterHours?: number } = {}) {
  const ch = reply.checkpoint_hours;
  const start = Date.parse(ch.start);
  const route = reply.routes.find((r: Json) => r.id === reply.recommended_id);
  for (const c of route.checkpoints) {
    const i = Math.round((Date.parse(c.eta) - start) / HOUR);
    const bytes = new Uint8Array(ch.hours * 2);
    if (i >= 0 && i < ch.hours) { bytes[2 * i] = 3; bytes[2 * i + 1] = 1; }
    if (i + 1 >= 0 && i + 1 < ch.hours) { bytes[2 * i + 2] = 3; bytes[2 * i + 3] = 2; }
    c.cell = ch.cells.length;
    ch.cells.push([c.lat, c.lon]);
    ch.data.push(Buffer.from(bytes).toString('base64'));
  }
  const first = route.checkpoints[0];
  drive.departMs = Date.parse(first.eta);
  drive.start = [first.lat, first.lon];
  if (o.windowEndsAfterHours !== undefined) {
    // The window ends this many hours after the first checkpoint ahead's planned hour.
    const i1 = Math.round((Date.parse(route.checkpoints[1].eta) - start) / HOUR);
    ch.hours = i1 + o.windowEndsAfterHours;
  }
}

forEachScreen(({ width, mode }) => {
  async function startDriving(page: import('@playwright/test').Page, context: import('@playwright/test').BrowserContext,
    lateByHours: number, o: { windowEndsAfterHours?: number } = {}) {
    const drive: Drive = { departMs: 0, start: [0, 0] };
    await rewritePlan(page, (reply) => weatherAhead(reply, drive, o));
    await openPlanned(page, tripQuery({ mode, leave: isoIn(2) }));
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: drive.start[0], longitude: drive.start[1] });
    await page.clock.setFixedTime(drive.departMs + lateByHours * HOUR);
    await page.getByRole('region', { name: 'Answer' }).getByRole('button', { name: 'Start' }).click();
    const card = page.getByRole('region', { name: 'Driving' });
    await expect(card.locator('[data-part="drive-left"]')).toHaveText(/^[\d,]+ mi left · arrive /);
    await expect(page.locator('[data-part="you"]')).toBeVisible();
    return card;
  }

  test('on time: the dot, miles left and the strong-wind alert 25 miles ahead, then End', async ({ page, context }) => {
    const card = await startDriving(page, context, 0);
    await expect(card).toContainText('Driving Route A');
    await expect(card).toContainText('Strong winds in 25 miles. Stop at the next rest area.');
    await page.screenshot({ path: shot(`drive-${width}-${mode}`) });
    await card.getByRole('button', { name: 'End' }).click();
    await expect(page.getByRole('region', { name: 'Answer' })).toBeVisible();
  });

  test('an hour late: the same checkpoint is re-timed onto the next hour, so the alert says heavy rain', async ({ page, context }) => {
    const card = await startDriving(page, context, 1);
    await expect(card).toContainText('Heavy rain in 25 miles. Stop at the next rest area.');
    await expect(card).not.toContainText('Strong winds');
  });

  test('late past the window\'s last hour: asks to plan again instead of using an old hour', async ({ page, context }) => {
    const card = await startDriving(page, context, 3, { windowEndsAfterHours: 3 });
    await expect(card).toContainText('Plan again for current weather');
    await expect(card).not.toContainText('Stop at the next rest area.');
    await expect(card.getByRole('button', { name: 'Plan again' })).toBeVisible();
  });

  test('started 2 h before the planned time: the early-start line with Plan again, and no weather alert', async ({ page, context }) => {
    const card = await startDriving(page, context, -2);
    await expect(card).toContainText("You're starting before your planned time — plan again from now for current weather");
    await expect(card).not.toContainText('Stop at the next rest area.');
    await card.getByRole('button', { name: 'Plan again' }).click();
    await expect(page.getByRole('region', { name: 'Answer' })).toBeVisible();
  });

  test('location denied: a plain note and the routes stay', async ({ page, context }) => {
    // Playwright cannot click the browser's own "Block" on the location prompt (an ungranted request just waits),
    // so the page's geolocation answers the way a blocked prompt does: error code 1, PERMISSION_DENIED.
    await context.clearPermissions();
    await page.addInitScript(() => {
      const denied = { code: 1, message: 'User denied Geolocation', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 };
      const geo = navigator.geolocation;
      geo.getCurrentPosition = (_ok, fail) => { setTimeout(() => fail?.(denied as GeolocationPositionError), 0); };
      geo.watchPosition = (_ok, fail) => { setTimeout(() => fail?.(denied as GeolocationPositionError), 0); return 1; };
      geo.clearWatch = () => {};
    });
    await openPlanned(page, tripQuery({ mode, leave: isoIn(2) }));
    await page.getByRole('region', { name: 'Answer' }).getByRole('button', { name: 'Start' }).click();
    await expect(page.getByText("Location is off, so drive mode can't follow you. Your routes are still here.")).toBeVisible();
    await expect(page.getByRole('region', { name: 'Answer' })).toBeVisible();
    await expect(page.locator('[data-part="you"]')).toHaveCount(0);
  });
});
