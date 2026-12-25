import { expect, test, type Page } from '@playwright/test';
/** P05 M2 overlay contract: Settings returns focus to its opener, nested Settings over the hub pause closes one layer per Escape, an unplugged controller stops the walker, and the city reports real image-cache counts. MOCKED controller. */
type W = Window & {
  __pad: { on: boolean; axes: number[]; btn: boolean[] };
  __nexus?: { rt: { stats: () => { images: number } }; state: () => { pos: [number, number] } };
};
const city = (page: Page) => page.waitForSelector('[data-testid=nexus-city][data-ready="1"]', { timeout: 30000 });
async function enterCity(page: Page) {
  await page.goto('/?qa=1');
  await page.getByTestId('nexus-city-button').click();
  await city(page);
  await page.waitForTimeout(1300);
  if (await page.getByTestId('dialogue').count()) await page.keyboard.press('Escape');
  await expect(page.getByTestId('dialogue')).toHaveCount(0);
}

test('title Settings: focus moves in, Escape closes it and focus returns to the Settings button', async ({ page }) => {
  await page.goto('/');
  const btn = page.getByTestId('settings-button');
  await btn.click();
  const menu = page.getByTestId('settings-menu');
  await expect(menu).toBeVisible();
  expect(await menu.evaluate(el => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(btn).toBeFocused();
});

test('city: Settings opened from the hub pause closes first, then the pause, one Escape each, with focus returned each time', async ({
  page,
}) => {
  await enterCity(page);
  await page.keyboard.press('Escape');
  const pause = page.getByTestId('hub-pause');
  await expect(pause).toBeVisible();
  await page.getByTestId('pause-settings').click();
  await expect(page.getByTestId('settings-menu')).toBeVisible();
  await page.keyboard.press('q');
  await expect(page.getByTestId('quick-play')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-menu')).toHaveCount(0);
  await expect(pause).toBeVisible();
  await expect(page.getByTestId('pause-settings')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(pause).toHaveCount(0);
  await expect(page.getByTestId('nexus-city')).toBeVisible();
});

test('city: unplugging a controller mid-walk stops the avatar; the image cache reports what it holds', async ({ page }) => {
  await page.addInitScript(() => {
    const st = { on: false, axes: [0, 0, 0, 0], btn: Array(17).fill(false) };
    (window as unknown as W).__pad = st;
    navigator.getGamepads = () =>
      st.on
        ? [
            {
              index: 0,
              id: 'Mock Xbox Controller (STANDARD GAMEPAD)',
              connected: true,
              mapping: 'standard',
              axes: st.axes,
              buttons: st.btn.map(p => ({ pressed: p, touched: p, value: p ? 1 : 0 })),
              timestamp: 0,
            } as unknown as Gamepad,
            null,
            null,
            null,
          ]
        : [null, null, null, null];
  });
  await enterCity(page);
  expect(await page.evaluate(() => (window as unknown as W).__nexus!.rt.stats().images)).toBeGreaterThan(0);
  const x = () => page.evaluate(() => (window as unknown as W).__nexus!.state().pos[0]);
  await page.evaluate(() => {
    const p = (window as unknown as W).__pad;
    p.on = true;
    p.axes = [1, 0, 0, 0];
  });
  await page.waitForTimeout(500);
  const a = await x();
  await page.waitForTimeout(300);
  expect(await x()).toBeGreaterThan(a + 20);
  await page.evaluate(() => {
    (window as unknown as W).__pad.on = false;
  });
  await page.waitForTimeout(200);
  const b = await x();
  await page.waitForTimeout(500);
  expect(Math.abs((await x()) - b)).toBeLessThan(2);
});
