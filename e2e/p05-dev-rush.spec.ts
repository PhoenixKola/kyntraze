import { expect, test, type Page } from '@playwright/test';
import { shotDir } from './p05-run';
/** P05 M5 Rush interface: hero select (D07), hub copy (D08), at the sizes the owner reviews. */

async function hub(page: Page, w: number, h: number, q = '') {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(`/${q}`);
  await page.getByTestId('quick-play-button').click();
  await page.getByTestId('quick-rush').click();
  await expect(page.getByTestId('nexus-hub')).toBeVisible({ timeout: 30000 });
}
const clipped = (page: Page, sel: string) =>
  page
    .locator(sel)
    .evaluateAll(els =>
      els
        .filter(el => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
        .map(el => el.textContent?.trim() ?? ''),
    );

for (const [w, h] of [
  [1280, 720],
  [960, 540],
  [640, 360],
] as const)
  test(`hero select at ${w}x${h}: loadout values, hints, form names and the form caption are never cut`, async ({ page }) => {
    await hub(page, w, h);
    await page.getByTestId('nexus-heroes').click();
    await expect(page.getByTestId('start-run')).toBeVisible();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${shotDir('rush')}/heroselect_${w}x${h}.png` });
    expect(await clipped(page, '.hs-row.hs-tile b, .hs-row.hs-tile small, .hs-form b, .hs-form small')).toEqual([]);
    const forms = page.locator('.hs-forms .hs-form'),
      n = await forms.count(),
      tops = new Set<number>();
    const seed = (await page.getByRole('textbox', { name: 'Run seed' }).boundingBox())!,
      dep = (await page.getByTestId('start-run').boundingBox())!;
    expect(seed.y + seed.height).toBeLessThanOrEqual(dep.y + 1);
    for (let i = 0; i < n; i++) tops.add(Math.round((await forms.nth(i).boundingBox())!.y));
    expect(tops.size).toBe(1);
  });

for (const [w, h] of [
  [1280, 720],
  [640, 360],
] as const)
  test(`local co-op partner row at ${w}x${h}: every hero on one row, none cut`, async ({ page }) => {
    await hub(page, w, h);
    await page.getByTestId('nexus-modes').click();
    await page.getByTestId('coop-local').click();
    const row = page.locator('.ms-pheroes'),
      cards = row.locator('[data-testid^="coop-"]');
    await expect(cards).toHaveCount(5);
    const ys = new Set<number>();
    for (let i = 0; i < 5; i++) {
      const b = (await cards.nth(i).boundingBox())!;
      ys.add(Math.round(b.y));
      expect(b.x + b.width).toBeLessThanOrEqual(w);
    }
    expect(ys.size).toBe(1);
    await page.screenshot({ path: `${shotDir('rush')}/coop-partner_${w}x${h}.png` });
  });

test('hub copy: Chronicles names what it holds (all five runners), not a stale roster count', async ({ page }) => {
  await hub(page, 1280, 720);
  await expect(page.getByTestId('nexus-hub')).toContainText('Five runners, chapter by chapter');
  await expect(page.getByTestId('nexus-hub')).not.toContainText('The story of the four runners');
});
