import { test, expect } from '@playwright/test';
import { report, p01cRunDir } from './p01c-run';
/* A27: is the universal title's Quick Play control inside the viewport and clickable without scrolling? */
const SIZES: [number, number][] = [
  [1280, 720],
  [1366, 768],
  [1280, 800],
  [1920, 1080],
  [1024, 640],
  [800, 600],
];
test('Quick Play on the universal title is fully visible and reachable', async ({ page }) => {
  const out: Record<string, unknown> = {};
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?seed=3');
    const b = page.getByTestId('quick-play-button');
    await expect(b).toBeVisible();
    await expect(page.getByTestId('play-button')).toBeVisible();
    await page.waitForTimeout(6000);
    await page.waitForFunction(
      () =>
        document
          .getAnimations()
          .filter(a => a.playState === 'running' && (a.effect as KeyframeEffect | null)?.getComputedTiming().iterations !== Infinity)
          .length === 0,
      undefined,
      { timeout: 20_000 },
    );
    const r = await b.evaluate(el => {
      const q = el.getBoundingClientRect(),
        cx = q.left + q.width / 2,
        cy = q.top + q.height / 2,
        top = document.elementFromPoint(cx, Math.min(cy, innerHeight - 1));
      return {
        top: Math.round(q.top),
        bottom: Math.round(q.bottom),
        left: Math.round(q.left),
        right: Math.round(q.right),
        vh: innerHeight,
        vw: innerWidth,
        scrollY: scrollY,
        docH: document.documentElement.scrollHeight,
        hit: !!top && (top === el || el.contains(top)),
      };
    });
    out[`${w}x${h}`] = r;
    await page.screenshot({ path: `${p01cRunDir()}/title-${w}x${h}.png` });
  }
  report('title-quickplay.json', out);
  for (const [k, r] of Object.entries(out) as [
    string,
    { bottom: number; vh: number; right: number; vw: number; hit: boolean; top: number },
  ][]) {
    expect(r.bottom, k).toBeLessThanOrEqual(r.vh);
    expect(r.right, k).toBeLessThanOrEqual(r.vw);
    expect(r.top, k).toBeGreaterThanOrEqual(0);
    expect(r.hit, k).toBe(true);
  }
});
