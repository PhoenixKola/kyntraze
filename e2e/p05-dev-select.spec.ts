import { expect, test, type Page } from '@playwright/test';
import { shotDir } from './p05-run';
/** P05 D11: the neutral themed drop-down (Beasts Journal, Convergence Practice and Records) floats above its panel and works by mouse, keyboard, type-ahead and controller. MOCKED controller: proves the wiring, never hardware. */
const IDX: Record<string, number> = { A: 0, B: 1, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
type W = Window & { __pad: { on: boolean; axes: number[]; btn: boolean[] } };
async function installPad(page: Page) {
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
}
const tap = async (page: Page, b: string) => {
  await page.evaluate(i => {
    (window as unknown as W).__pad.btn[i] = true;
  }, IDX[b]);
  await page.waitForTimeout(90);
  await page.evaluate(i => {
    (window as unknown as W).__pad.btn[i] = false;
  }, IDX[b]);
  await page.waitForTimeout(80);
};
async function openHistory(page: Page) {
  await page.goto('/');
  await page.getByTestId('quick-play-button').click();
  await page.getByTestId('quick-convergence').click();
  await expect(page.getByTestId('cv-menu')).toBeVisible({ timeout: 20000 });
  await page.getByTestId('cv-records-btn').click();
  await expect(page.getByTestId('cv-records')).toBeVisible();
  await page.getByRole('tab', { name: 'History' }).click();
  return page.getByRole('button', { name: /^Difficulty:/ });
}

test('mouse: the list floats above the page inside the viewport, a pick updates the value and returns focus', async ({ page }) => {
  const trigger = await openHistory(page);
  await trigger.click();
  const list = page.getByRole('listbox', { name: 'Difficulty' });
  await expect(list).toBeVisible();
  expect(await list.evaluate(el => el.parentElement === document.body)).toBe(true);
  const box = (await list.boundingBox())!,
    vp = page.viewportSize()!;
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
  await expect(list.getByRole('option', { name: 'All' })).toBeFocused();
  await page.screenshot({ path: `${shotDir('select')}/cv-history-open.png` });
  await list.getByRole('option', { name: 'Adept' }).click();
  await expect(list).toHaveCount(0);
  await expect(page.getByTestId('cv-hist-diff')).toHaveValue('adept');
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAccessibleName('Difficulty: Adept');
  await trigger.click();
  await page.mouse.click(5, 5);
  await expect(list).toHaveCount(0);
  await expect(page.getByTestId('cv-hist-diff')).toHaveValue('adept');
});

test('keyboard: Enter opens on the current value, letters jump, Escape closes without a change, the screen behind never moves', async ({
  page,
}) => {
  const trigger = await openHistory(page);
  await trigger.focus();
  await page.keyboard.press('Enter');
  const list = page.getByRole('listbox', { name: 'Difficulty' });
  await expect(list.getByRole('option', { name: 'All' })).toBeFocused();
  await page.keyboard.press('a');
  await expect(list.getByRole('option', { name: 'Adept' })).toBeFocused();
  await page.keyboard.press('a');
  await expect(list.getByRole('option', { name: 'Ascendant' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(page.getByTestId('cv-records')).toBeVisible();
  await expect(page.getByTestId('cv-hist-diff')).toHaveValue('all');
  await expect(trigger).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(list.getByRole('option', { name: 'All' })).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('cv-hist-diff')).toHaveValue('ascendant');
});

test('controller: A opens the list as the pad root, D-pad moves within it, B closes, left / right on the closed control steps the value', async ({
  page,
}) => {
  await installPad(page);
  const trigger = await openHistory(page);
  await page.evaluate(() => {
    (window as unknown as W).__pad.on = true;
  });
  await expect(page.getByTestId('pad-badge')).toBeVisible();
  await trigger.focus();
  await tap(page, 'A');
  const list = page.getByRole('listbox', { name: 'Difficulty' });
  await expect(list.getByRole('option', { name: 'All' })).toBeFocused();
  await tap(page, 'DOWN');
  await tap(page, 'DOWN');
  await expect(list.getByRole('option', { name: 'Adept' })).toBeFocused();
  await tap(page, 'A');
  await expect(list).toHaveCount(0);
  await expect(page.getByTestId('cv-hist-diff')).toHaveValue('adept');
  await expect(page.getByTestId('cv-records')).toBeVisible();
  await tap(page, 'A');
  await expect(list).toBeVisible();
  await tap(page, 'B');
  await expect(list).toHaveCount(0);
  await expect(page.getByTestId('cv-records')).toBeVisible();
  await expect(page.getByTestId('cv-hist-diff')).toHaveValue('adept');
  await trigger.focus();
  await tap(page, 'RIGHT');
  await expect(page.getByTestId('cv-hist-diff')).toHaveValue('ascendant');
  await tap(page, 'LEFT');
  await expect(page.getByTestId('cv-hist-diff')).toHaveValue('adept');
});
