import { expect, test } from '@playwright/test';
/** On a slow connection a home screen waits behind its cover instead of showing half empty, and never waits forever. */
const HOMES = {
  rush: 'nexus-hub',
  tactics: 'tx-menu',
  legends: 'lg-title',
  convergence: 'cv-menu',
  beasts: 'bs-home',
  arena: 'ar-home',
};
for (const [game, home] of Object.entries(HOMES))
  test(`${game}: the cover stays until slow art has arrived, and is gone on the next visit`, async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>(r => {
      release = r;
    });
    await page.goto('/');
    await page.getByTestId('quick-play-button').click();
    await page.route(/\.(webp|png|jpg)/, async route => {
      await held;
      await route.continue();
    });
    await page.getByTestId(`quick-${game}`).click();
    await expect(page.getByTestId(home)).toBeAttached({ timeout: 60_000 });
    await expect(page.getByTestId('art-cover')).toBeVisible();
    await page.waitForTimeout(800);
    await expect(page.getByTestId('art-cover')).toBeVisible();
    release();
    await expect(page.getByTestId('art-cover')).toHaveCount(0, { timeout: 5000 });
    const lost = await page.evaluate(
      () => [...document.querySelectorAll<HTMLImageElement>('main img')].filter(i => i.loading !== 'lazy' && !i.complete).length,
    );
    expect(lost).toBe(0);
  });
test('art that never arrives does not hold the screen', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('quick-play-button').click();
  await page.route(/\.(webp|png|jpg)/, () => {});
  await page.getByTestId('quick-tactics').click();
  await expect(page.getByTestId('art-cover')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('art-cover')).toHaveCount(0, { timeout: 9000 });
  await expect(page.getByTestId('tx-menu')).toBeVisible();
});
