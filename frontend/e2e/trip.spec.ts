// Planner journeys (plan T9; AC9, AC10, AC21, AC23, AC26, AC11 console sweep): the real Django API in fixture mode
// behind the production build. Each test walks the UI; the reply is rewritten only for states the recorded fixture
// cannot produce (two routes, No Travel everywhere).
import {
  CHICAGO, DENVER, HONOLULU, expect, forEachScreen, isoIn, openPlanned, rewritePlan, test, tripQuery, type Json,
} from './helpers/app';

const shot = (name: string) => `e2e/.shots/${name}.png`;

forEachScreen(({ width, mode }) => {
  test('plans from the form with a picked place, then compares routes and opens checkpoints', async ({ page }) => {
    await page.goto(`/?mode=${mode}`);
    const form = page.getByRole('region', { name: 'Plan a trip' });
    await form.getByLabel('From').fill('Chic');
    const list = page.getByRole('listbox', { name: 'Suggested places' });
    await expect(list.getByRole('option')).toHaveCount(5);
    // Maps-style rows (AC23): the typed letters bold, a grey address line, a round icon tile.
    const first = list.getByRole('option').first();
    await expect(first.locator('b, strong').first()).toHaveText(/chic/i);
    await first.click();
    await expect(form.getByLabel('From')).toHaveValue('Chicago, IL');
    await form.getByLabel('To').fill('Chico');
    await list.getByRole('option', { name: /Chico, CA/ }).click();
    await form.getByRole('button', { name: 'Plan trip' }).click();

    const answer = page.getByRole('region', { name: 'Answer' });
    await expect(answer).toBeVisible();
    await expect(answer.getByRole('heading')).toHaveText('Take Route A, via I-80');
    await expect(answer).toContainText('Safe for your load');
    await expect(answer).toContainText('Has tolls');
    await expect(page.locator('[data-part="bubble"]')).toHaveCount(3);
    await expect(page.getByRole('button', { name: /Route A: 13 h 47 min, Safest · Fastest/ })).toBeVisible();

    await answer.getByRole('button', { name: 'Compare routes' }).click();
    const compare = page.getByRole('region', { name: 'Compare routes' });
    await expect(compare).toContainText('3 truck routes · tap one to show it');
    await expect(compare.getByRole('group')).toHaveCount(3);
    const routeB = compare.getByRole('group', { name: 'Route B' });
    await routeB.getByRole('button', { name: /Show \d+ checkpoints/ }).click();
    await expect(routeB.locator('[data-part="checkpoints"] li').first()).toBeVisible();
    await routeB.locator('.trip-card-pick').click();
    await expect(page.getByRole('button', { name: /^Route B:/ })).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ path: shot(`compare-${width}-${mode}`) });

    await compare.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('region', { name: 'Answer' }).getByRole('heading')).toHaveText('Route B, via I-70');
  });

  test('turns on weather over time and moves the hour with no request per move', async ({ page }) => {
    await openPlanned(page, tripQuery({ mode }));
    await page.getByRole('button', { name: 'Map layers' }).click();
    await page.getByRole('switch', { name: 'Weather over time (0–48 h)' }).click();
    if (width === 'phone') await page.getByRole('button', { name: 'Map layers' }).click();
    const slider = page.getByRole('group', { name: 'Weather over time' });
    const range = slider.getByRole('slider', { name: 'Hours after departure' });
    await expect(slider).toContainText('(+0 h)');
    await expect(page.locator('[data-part="truck"]')).toBeVisible();

    const calls: string[] = [];
    page.on('request', (r) => { if (r.url().includes('/api/')) calls.push(r.url()); });
    const before = await page.locator('[data-part="truck"]').boundingBox();
    await range.fill('9');
    await expect(slider).toContainText('(+9 h)');
    await range.fill('30');
    await expect(slider).toContainText('(+30 h)');
    await expect(range).toHaveAttribute('aria-valuetext', /\(\+30 h\)$/);
    const after = await page.locator('[data-part="truck"]').boundingBox();
    expect(after?.x).not.toBe(before?.x);
    expect(calls).toEqual([]);
    await page.screenshot({ path: shot(`heat-${width}-${mode}`) });
  });
});

test.describe('computer 1280 · light', () => {
  test('Layers recolours the route lines by traffic and back', async ({ page }) => {
    await openPlanned(page, tripQuery());
    await page.getByRole('button', { name: 'Map layers' }).click();
    const layers = page.getByRole('region', { name: 'Map layers' });
    await expect(layers.getByLabel('Weather risk colours')).toContainText('No Travel');
    await layers.getByRole('switch', { name: 'Colour lines by traffic' }).click();
    await expect(layers.getByLabel('Traffic colours')).toContainText('Heavy traffic');
    await layers.getByRole('switch', { name: 'Colour lines by traffic' }).click();
    await expect(layers.getByLabel('Weather risk colours')).toBeVisible();
  });

  test('"How risk is scored" shows the brief\'s table from the server', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'How risk is scored' }).click();
    const dialog = page.getByRole('dialog', { name: 'How risk is scored' });
    await expect(dialog).toContainText('under 25 mph');
    await expect(dialog).toContainText('55 mph or more');
    await expect(dialog).toContainText('over 1.00 in/h');
    await expect(dialog).toContainText('Gusts 45–54 mph and over 30,000 lb: No Travel.');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
  });

  test('form refuses empty fields, a load out of range and the same start and end', async ({ page }) => {
    await page.goto('/');
    const form = page.getByRole('region', { name: 'Plan a trip' });
    await form.getByLabel('Load weight (lb)').fill('99000');
    await form.getByRole('button', { name: 'Plan trip' }).click();
    await expect(form).toContainText('Pick a start from the list.');
    await expect(form).toContainText('Pick a destination from the list.');
    await expect(form).toContainText('Load must be 1,000–80,000 lb.');
    const list = page.getByRole('listbox', { name: 'Suggested places' });
    await form.getByLabel('From').fill('Chic');
    await list.getByRole('option', { name: /Chicago, IL/ }).click();
    await form.getByLabel('To').fill('Chic');
    await list.getByRole('option', { name: /Chicago, IL/ }).click();
    await form.getByLabel('Load weight (lb)').fill('38000');
    await form.getByRole('button', { name: 'Plan trip' }).click();
    await expect(form).toContainText('Pick a destination at least 1 mile from the start.');
    await expect(page.getByRole('region', { name: 'Answer' })).toHaveCount(0);
  });

  test('a place search with no match says so', async ({ page }) => {
    await page.route('**/api/geocode?*', (r) => r.fulfill({ json: [] }));
    await page.goto('/');
    await page.getByRole('region', { name: 'Plan a trip' }).getByLabel('From').fill('Zzzq');
    await expect(page.getByText('No places found in the US. Check the spelling.')).toBeVisible();
  });

  test('the server\'s field error shows on its field (no truck route from Honolulu)', async ({ page, sweep }) => {
    sweep.expect(/400 \(Bad Request\)/);
    await page.goto(`/?${tripQuery({ from: HONOLULU, to: CHICAGO })}`);
    const form = page.getByRole('region', { name: 'Plan a trip' });
    await expect(form).toContainText('No truck route between these places.');
    await expect(page.getByRole('region', { name: 'Answer' })).toHaveCount(0);
  });

  test('a busy service shows Retry, which plans once it answers', async ({ page, sweep }) => {
    sweep.expect(/503 \(Service Unavailable\)/);
    let first = true;
    await page.route('**/api/trips', async (r) => {
      if (first) { first = false; return r.fulfill({ status: 503, json: { error: { code: 'provider_busy', message: 'Weather service is busy — try again in a minute' } } }); }
      return r.fallback();
    });
    await page.goto(`/?${tripQuery()}`);
    const failed = page.locator('[data-part="plan-failed"]');
    await expect(failed).toBeVisible();
    await failed.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByRole('region', { name: 'Answer' })).toBeVisible();
  });

  test('while planning the button says so and a second tap sends nothing more', async ({ page }) => {
    let posts = 0;
    await page.route('**/api/trips', async (r) => { posts++; await new Promise((ok) => setTimeout(ok, 1500)); return r.fallback(); });
    await page.goto('/');
    const form = page.getByRole('region', { name: 'Plan a trip' });
    const list = page.getByRole('listbox', { name: 'Suggested places' });
    await form.getByLabel('From').fill('Chic');
    await list.getByRole('option', { name: /Chicago, IL/ }).click();
    await form.getByLabel('To').fill('Chic');
    await list.getByRole('option', { name: /Chico, CA/ }).click();
    await form.getByRole('button', { name: 'Plan trip' }).click();
    await expect(form.getByRole('button', { name: 'Planning…' })).toBeVisible();
    await form.getByRole('button', { name: 'Planning…' }).click({ force: true });
    await expect(page.getByRole('region', { name: 'Answer' })).toBeVisible();
    expect(posts).toBe(1);
  });

  test('offline shows the notice and the planned routes stay usable', async ({ page, context, sweep }) => {
    // Map tiles cannot load while offline. Chrome names it ERR_INTERNET_DISCONNECTED; WebKit reports each failed tile
    // as "WebKit encountered an internal error" (its console line carries no URL, so it is allowed in this test only).
    sweep.expect(/ERR_INTERNET_DISCONNECTED/);
    sweep.expect(/requestfailed: https:\/\/tiles\.openfreemap\.org\/.* WebKit encountered an internal error/);
    sweep.expect(/^console: Failed to load resource: WebKit encountered an internal error$/);
    await openPlanned(page, tripQuery());
    await expect(page.locator('.maplibregl-canvas')).toBeVisible(); // the lazy map chunk has loaded
    await context.setOffline(true);
    await expect(page.locator('[data-part="offline-notice"]')).toContainText('You are offline');
    await page.getByRole('button', { name: 'Compare routes' }).click();
    await expect(page.getByRole('region', { name: 'Compare routes' }).getByRole('group')).toHaveCount(3);
    await context.setOffline(false);
    await expect(page.locator('[data-part="offline-notice"]')).toHaveCount(0);
  });

  test('every route with a No Travel stretch shows the stop banner with the least-bad route', async ({ page }) => {
    await rewritePlan(page, (reply: Json) => {
      for (const r of reply.routes) { r.miles_by_level.no_travel = 40; r.miles_by_level.low -= 40; }
      reply.all_no_travel = true;
    });
    await openPlanned(page, tripQuery());
    const banner = page.locator('[data-part="all-no-travel"]');
    await expect(banner).toContainText('Every route has a No Travel stretch for 38,000 lb. Route A is the least risky.');
    await expect(page.getByRole('region', { name: 'Answer' })).toContainText('40 mi No Travel for 38,000 lb');
  });

  test('two routes give two cards and the reason there are not three', async ({ page }) => {
    await rewritePlan(page, (reply: Json) => { reply.routes = reply.routes.slice(0, 2); reply.notes = []; });
    await openPlanned(page, tripQuery());
    await expect(page.locator('[data-part="bubble"]')).toHaveCount(2);
    await page.getByRole('button', { name: 'Compare routes' }).click();
    const compare = page.getByRole('region', { name: 'Compare routes' });
    await expect(compare.getByRole('group')).toHaveCount(2);
    await expect(compare.locator('[data-part="fewer-routes"]')).toHaveText('Only two truck routes exist between these places.');
  });

  test('Share copies a /trip link that re-plans the same trip, and a reload re-plans it again', async ({ page, context, browserName }) => {
    // Clipboard permissions exist only in Chromium; WebKit allows a copy from a tap. The copied text is read from a
    // wrapper around writeText (the real copy still happens), so every browser is checked the same way.
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.addInitScript(() => {
      const clip = navigator.clipboard;
      const write = clip.writeText.bind(clip);
      clip.writeText = (text: string) => { (window as unknown as { __copied: string }).__copied = text; return write(text); };
    });
    await openPlanned(page, tripQuery({ to: DENVER }));
    await page.getByRole('button', { name: 'Share' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Link copied' })).toBeVisible();
    const link = await page.evaluate(() => (window as unknown as { __copied: string }).__copied);
    expect(new URL(link).pathname).toBe('/trip');
    expect(new URL(link).searchParams.get('to')).toBe('Denver, CO');

    await page.goto(link);
    await expect(page.getByRole('region', { name: 'Answer' })).toBeVisible();
    await expect(page.locator('[data-part="trip-summary"], .planner-panel').first()).toContainText('Chicago → Denver');
    await page.reload();
    await expect(page.getByRole('region', { name: 'Answer' })).toBeVisible();
  });

  test('a share link whose departure has passed plans from now and says so', async ({ page }) => {
    await page.goto(`/trip?${tripQuery({ leave: isoIn(-72) })}`);
    await expect(page.getByRole('region', { name: 'Answer' })).toBeVisible();
    await expect(page.locator('[data-part="moved-note"]')).toContainText('showing it leaving now with current weather');
  });

  test('a share link with a bad field shows the not-valid page', async ({ page }) => {
    await page.goto(`/trip?${tripQuery({ load: 99000 })}`);
    await expect(page.getByRole('heading', { name: 'Link not valid' })).toBeVisible();
    await expect(page.getByText('This share link is not valid — plan a new trip')).toBeVisible();
    await page.getByRole('link', { name: 'Plan a trip' }).click();
    await expect(page.getByRole('region', { name: 'Plan a trip' })).toBeVisible();
  });
});
