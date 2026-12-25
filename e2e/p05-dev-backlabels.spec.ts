import { expect, test, type Page } from '@playwright/test';
import { shotDir } from './p05-run';
/** P05 D05: each game's top-level Back says truthfully where it returns (the title or the Living Nexus) and fits its header at small sizes. */
const HOME: Record<string, string> = {
  rush: 'nexus-hub',
  tactics: 'tx-menu',
  legends: 'lg-title',
  convergence: 'cv-menu',
  beasts: 'bs-home',
  arena: 'ar-home',
};
const BACK: Record<string, string> = {
  rush: 'nexus-back',
  tactics: 'tx-back',
  legends: 'lg-back',
  convergence: 'cv-back',
  beasts: 'bs-exit',
  arena: 'ar-back',
};
const city = (page: Page) => page.waitForSelector('[data-testid=nexus-city][data-ready="1"]', { timeout: 30000 });
const inside = async (page: Page, id: string) => {
  const b = (await page.getByTestId(id).boundingBox())!,
    v = page.viewportSize()!;
  return b.x >= 0 && b.y >= 0 && b.x + b.width <= v.width + 0.5 && b.y + b.height <= v.height + 0.5;
};
const fits = (page: Page, id: string) => page.getByTestId(id).evaluate(el => el.scrollWidth <= el.clientWidth + 1);

for (const [w, h] of [
  [1280, 720],
  [640, 360],
] as const)
  test(`from the title at ${w}x${h}: every home says "Back to the title" and returns there`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    for (const g of Object.keys(HOME)) {
      await page.getByTestId('quick-play-button').click();
      await page.getByTestId(`quick-${g}`).click();
      await expect(page.getByTestId(HOME[g])).toBeVisible({ timeout: 20000 });
      const back = page.getByTestId(BACK[g]);
      await expect(back).toBeVisible();
      expect((await back.getAttribute('aria-label')) ?? (await back.innerText())).toMatch(/back to the title/i);
      expect(await inside(page, BACK[g])).toBe(true);
      expect(await fits(page, BACK[g])).toBe(true);
      await page.screenshot({ path: `${shotDir('back')}/title-${g}_${w}x${h}.png` });
      await back.click();
      await expect(page.getByTestId('title-screen')).toBeVisible();
      await expect(page.getByTestId(`quick-${g}`)).toBeFocused({ timeout: 10000 });
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('quick-play')).toHaveCount(0);
    }
  });

test('from the Living Nexus at 640x360: every home says "Back to the Living Nexus"', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?qa=1');
  await page.getByTestId('nexus-city-button').click();
  await city(page);
  await page.waitForTimeout(1300);
  if (await page.getByTestId('dialogue').count()) await page.keyboard.press('Escape');
  for (const g of Object.keys(HOME)) {
    await page.keyboard.press('q');
    await page.getByTestId(`quick-${g}`).click();
    await expect(page.getByTestId(HOME[g])).toBeVisible({ timeout: 20000 });
    const back = page.getByTestId(BACK[g]);
    expect((await back.getAttribute('aria-label')) ?? (await back.innerText())).toMatch(/back to the living nexus/i);
    expect(await inside(page, BACK[g])).toBe(true);
    expect(await fits(page, BACK[g])).toBe(true);
    await page.screenshot({ path: `${shotDir('back')}/city-${g}_640x360.png` });
    await back.click();
    await city(page);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('quick-play')).toHaveCount(0);
  }
});
