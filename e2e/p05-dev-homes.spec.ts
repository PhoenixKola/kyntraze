import { expect, test, type Page } from '@playwright/test';
import { shotDir } from './p05-run';
/** P05 M6: each game's home at the owner's review sizes: nothing spills out of its tile or off the screen sideways (D17 and its siblings). */
const HOME: Record<string, string> = {
  tactics: 'tx-menu',
  legends: 'lg-title',
  convergence: 'cv-menu',
  beasts: 'bs-home',
  arena: 'ar-home',
};
async function open(page: Page, g: string, w: number, h: number) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/');
  await page.getByTestId('quick-play-button').click();
  await page.getByTestId(`quick-${g}`).click();
  await expect(page.getByTestId(HOME[g])).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(1800);
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

for (const [w, h] of [
  [1280, 720],
  [854, 480],
  [640, 360],
] as const) {
  test(`convergence home at ${w}x${h}: every tile's text stays inside its tile`, async ({ page }) => {
    await open(page, 'convergence', w, h);
    await page.screenshot({ path: `${shotDir('homes')}/convergence_${w}x${h}.png` });
    const spill = await page.locator('.cm-door').evaluateAll(ts =>
      ts
        .filter(t => {
          const a = t.getBoundingClientRect(),
            b = t.querySelector('span')!.getBoundingClientRect();
          return b.top < a.top - 1 || b.bottom > a.bottom + 1;
        })
        .map(t => t.getAttribute('data-testid')),
    );
    expect(spill).toEqual([]);
    const title = (await page.locator('.cm-logo').boundingBox())!,
      tiles = (await page.locator('.cm-hive').boundingBox())!;
    expect(title.y + title.height).toBeLessThanOrEqual(tiles.y + 1);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  });
  for (const g of ['tactics', 'legends', 'beasts', 'arena'])
    test(`${g} home at ${w}x${h}: no sideways overflow`, async ({ page }) => {
      await open(page, g, w, h);
      await page.screenshot({ path: `${shotDir('homes')}/${g}_${w}x${h}.png` });
      expect(await sideways(page)).toBeLessThanOrEqual(0);
      // the way back is a real control inside the screen: 32 px tall at desktop size, never under WCAG 2.2's 24 px minimum on compact screens (Esc / B also go back)
      const back = page.getByRole('button', { name: /back to the title/i }).first(),
        b = (await back.boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(w >= 1280 ? 32 : 24);
      expect(b.y + b.height).toBeLessThanOrEqual(h);
    });
}
