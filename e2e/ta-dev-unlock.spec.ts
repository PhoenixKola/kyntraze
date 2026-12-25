import { test, expect } from '@playwright/test';
import { shotDir } from './ta-run';

/* Pass A5: ?unlock=all in the real Rush UI. Every hero's every appearance is selectable, the rival Veteran tier and codex open, the Archives outfits equip,
   every preview screen says it is a preview, and the normal profile in the same browser keeps its locks and is never written by the preview. */
const dir = () => shotDir(process.env.TA_TAG ?? 'wip', 'unlock');

test('unlock-all preview opens every Rush choice and leaves the normal profile alone', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('ta-seeded')) {
      sessionStorage.setItem('ta-seeded', '1');
      localStorage.setItem('kyntraze-b00-v1', JSON.stringify({ version: 1, hero: 'ren', settings: {} }));
    }
  });
  await page.goto('/?unlock=all');
  const normalBefore = await page.evaluate(() => localStorage.getItem('kyntraze-b00-v1'));
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await expect(page.getByTestId('preview-badge')).toBeVisible();
  const cards = await page.locator('[data-testid^="hero-card-"]').evaluateAll(els => els.map(e => (e as HTMLElement).dataset.testid!));
  expect(cards.length).toBeGreaterThanOrEqual(5);
  for (const c of cards) {
    await page.getByTestId(c).click();
    await page.waitForTimeout(150);
    const forms = page.locator('.hs-forms .hs-form');
    expect(await forms.count(), c).toBeGreaterThan(1);
    expect(await page.locator('.hs-forms .hs-form.sealed').count(), `${c} has a sealed appearance in preview`).toBe(0);
    await forms.last().click();
    await expect(page.locator('.hs-info b')).not.toHaveText(/Locked appearance/);
  }
  await page.screenshot({ path: `${dir()}/heroes.png` });
  await page.getByTestId('mode-open').click();
  await page.getByTestId('mode-rival_hunt').click();
  await expect(page.getByTestId('tier-veteran')).toBeEnabled();
  await page.getByTestId('tier-veteran').click();
  await page.getByTestId('rival-codex-open').click();
  await expect(page.getByTestId('rival-codex')).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir()}/rival-codex.png` });
  await page.getByTestId('codex-close').click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.goto('/?unlock=all');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-archives').click();
  await expect(page.getByTestId('archives')).toBeVisible();
  await expect(page.getByTestId('preview-badge')).toBeVisible();
  await page.getByTestId('arc-cosmetics').click();
  await page.waitForTimeout(300);
  const equip = page.locator('[data-testid^="equip-"]:not([disabled])');
  expect(await equip.count()).toBeGreaterThan(0);
  await page.screenshot({ path: `${dir()}/archives.png` });
  expect(await page.evaluate(() => localStorage.getItem('kyntraze-b00-v1'))).toBe(normalBefore);

  await page.goto('/?legacy=1');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await expect(page.getByTestId('preview-badge')).toHaveCount(0);
  await expect(page.locator('.hs-forms .hs-form.sealed').first(), 'a fresh normal profile keeps its locks').toBeVisible();
  await page.screenshot({ path: `${dir()}/normal-heroes.png` });
});
