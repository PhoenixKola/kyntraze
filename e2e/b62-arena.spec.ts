import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page) => {
  await page.goto('/?qa=1');
  await page.getByTestId('arena-sport-button').click();
  await expect(page.getByTestId('ar-home')).toBeVisible();
};

test('title routes to Arena and back, home shows every destination', async ({ page }) => {
  const errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  await open(page);
  for (const t of ['cup', 'online', 'train', 'heroes', 'records']) await expect(page.getByTestId(`ar-tile-${t}`)).toBeVisible();
  await page.getByTestId('ar-back').first().click();
  await expect(page.getByTestId('title-screen')).toBeVisible();
  expect(errs).toEqual([]);
});

test('quick match starts, shows a live HUD and can be quit', async ({ page }) => {
  await open(page);
  await page.getByTestId('ar-quick').click();
  await page.getByTestId('ar-start').click();
  await expect(page.locator('canvas')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(4500);
  await page.keyboard.down('d');
  await page.waitForTimeout(600);
  await page.keyboard.up('d');
  await page.keyboard.press('Escape');
  await expect(page.getByText(/paused/i).first()).toBeVisible();
});

for (const [w, h] of [
  [1920, 1080],
  [1280, 720],
  [960, 540],
  [854, 480],
] as const) {
  test(`home, setup and screens fit ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page);
    const noHScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    expect(await noHScroll()).toBe(true);
    await page.getByTestId('ar-quick').click();
    await expect(page.getByTestId('ar-start')).toBeVisible();
    expect(await noHScroll()).toBe(true);
    await page.getByTestId('ar-back').first().click();
    for (const [t, s] of [
      ['cup', 'ar-cup'],
      ['train', 'ar-train'],
      ['heroes', 'ar-heroes'],
      ['records', 'ar-records'],
    ]) {
      await page.getByTestId(`ar-tile-${t}`).click();
      await expect(page.getByTestId(s)).toBeVisible();
      expect(await noHScroll()).toBe(true);
      await page.getByTestId('ar-back').first().click();
      await expect(page.getByTestId('ar-home')).toBeVisible();
    }
  });
}

test('reduced motion setting does not break the menus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.getByTestId('ar-options-btn').click();
  await page.getByTestId('ar-options-done').click();
  await expect(page.getByTestId('ar-home')).toBeVisible();
});
