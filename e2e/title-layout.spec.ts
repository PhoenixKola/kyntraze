import { test, expect } from '@playwright/test';

const VIEWPORTS = [
  [640, 360],
  [960, 540],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1080],
  [3440, 1440],
] as const;

/** B63 universal title: the dock (brand, Enter the Nexus, Quick Play, utilities) stays on screen, never overlaps and never overflows. */
for (const [w, h] of VIEWPORTS) {
  test(`universal title: dock fits and does not overlap at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await expect(page.getByTestId('title-screen')).toBeVisible();
    await page.waitForTimeout(4200); // the intro plays for about 3.5 s
    const boxes = await page.evaluate(() =>
      [
        '.nxt-brand',
        '[data-testid=enter-nexus-button]',
        '[data-testid=quick-play-button]',
        '[data-testid=settings-button]',
        '[data-testid=archives-button]',
        '[data-testid=credits-button]',
      ].map(s => {
        const e = document.querySelector(s);
        const b = e!.getBoundingClientRect();
        return { s, l: b.left, t: b.top, r: b.right, b: b.bottom };
      }),
    );
    for (const b of boxes) {
      expect(b.l, b.s).toBeGreaterThanOrEqual(-0.5);
      expect(b.r, b.s).toBeLessThanOrEqual(w + 0.5);
      expect(b.t, b.s).toBeGreaterThanOrEqual(-0.5);
      expect(b.b, b.s).toBeLessThanOrEqual(h + 0.5);
    }
    const hit = (a: (typeof boxes)[0], k: (typeof boxes)[0]) => a.l < k.r - 1 && a.r > k.l + 1 && a.t < k.b - 1 && a.b > k.t + 1;
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) expect(hit(boxes[i], boxes[j]), `${boxes[i].s} overlaps ${boxes[j].s}`).toBe(false);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= document.documentElement.clientWidth &&
          document.documentElement.scrollHeight <= document.documentElement.clientHeight,
      ),
    ).toBe(true);
  });
}
