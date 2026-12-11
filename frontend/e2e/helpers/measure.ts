/**
 * expectBox(locator, [x, y, width, height], tol?) — check a layout by MEASURING it (testing skill, "Measure
 * the layout"), not by a screenshot or a "no sideways scroll" check alone. The numbers are the box a
 * scenario's anchor gives (the journey explorer records x,y,width,height at a width and mode); each side
 * must be within `tol` pixels (3 by default):
 *
 *   await expectBox(page.getByTestId('places-list'), [16, 120, 358, 480]);
 *   await expectBox(page.getByTestId('profile-card'), [16, 96, 358, null]);   // height not asserted
 *
 * Pass `null` for a side the test must not assert. A box that holds GENERATED text (a random name, email
 * or mobile in a proportional font) changes size with that text — it can wrap onto a second line. Either
 * give that text a fixed visible width in the test data, or pass `null` for the height it changes.
 *
 * The explorer measures in a headless browser, whose scroll bars take no width; a headed Chrome's classic
 * bar takes about 15 px off a page taller than the window. `hideScrollBars(page)` makes the two match.
 * fullstack-skill-pack:generated
 */
import type { Locator, Page } from '@playwright/test';
import { expect } from '../fixtures/cdp-test.js';

export type Box = [x: number | null, y: number | null, width: number | null, height: number | null];
const SIDES = ['x', 'y', 'width', 'height'] as const;

export async function expectBox(target: Locator, want: Box, tol = 3): Promise<void> {
  await expect(target).toBeVisible();
  const box = await target.boundingBox();
  expect(box, 'the element has a box').not.toBeNull();
  const got = [box!.x, box!.y, box!.width, box!.height].map((n) => Math.round(n));
  want.forEach((w, i) => {
    if (w === null) return;
    const side = SIDES[i];
    expect(Math.abs((got[i] ?? Number.NaN) - w), `${side}: got ${got.join(',')}, want ${want.join(',')}`)
      .toBeLessThanOrEqual(tol);
  });
}

/** Hide the window's scroll bars (Chrome over CDP), as the explorer's headless browser draws them: over the
 *  page, taking no width. Returns the CDP session; `detach()` it to bring the bars back. */
export async function hideScrollBars(page: Page) {
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setScrollbarsHidden', { hidden: true });
  return session;
}
