import { test, expect, type Page } from '@playwright/test';
// MOCKED controller: navigator.getGamepads is replaced by a scriptable standard-mapped pad. This proves the wiring, never hardware.
const IDX: Record<string, number> = { A: 0, B: 1, X: 2, Y: 3, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
type W = Window & {
  __pad: { axes: number[]; btn: boolean[] };
  __TXW_QA__?: { ctl: { ready: boolean; pos: [number, number]; request: string | null; near: string | null } };
  __TX_QA__?: { ctl: { mode: string } };
};
async function install(page: Page) {
  await page.addInitScript(() => {
    const st = { axes: [0, 0, 0, 0], btn: Array(17).fill(false) };
    (window as unknown as W).__pad = st;
    navigator.getGamepads = () => [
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
    ];
  });
}
const hold = (page: Page, b: string, down: boolean) =>
  page.evaluate(
    ([d, i]) => {
      (window as unknown as W).__pad.btn[i as number] = d as boolean;
    },
    [down, IDX[b]],
  );
const tap = async (page: Page, b: string, ms = 110) => {
  await page.waitForTimeout(150); // a screen ignores a button that is already down on its first frame
  await hold(page, b, true);
  await page.waitForTimeout(ms);
  await hold(page, b, false);
  await page.waitForTimeout(320);
};
const stick = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([a, b]) => {
      (window as unknown as W).__pad.axes = [a, b, 0, 0];
    },
    [x, y],
  );
const focused = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.testid ?? '');
const world = (page: Page) => page.waitForFunction(() => (window as unknown as W).__TXW_QA__?.ctl.ready === true, null, { timeout: 60000 });

test('controller only: title, new game, story, walking, menus, travel and a battle', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await install(page);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/?qa=1');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?qa=1');
  await page.waitForTimeout(900);
  await tap(page, 'DOWN');
  await page.getByTestId('tactics-button').focus();
  expect(await focused(page)).toBe('tactics-button');
  await tap(page, 'A');
  await expect(page.getByTestId('tx-menu')).toBeVisible();
  await page.waitForTimeout(500);
  // new game dialog: B backs out without leaving Tactics, drop-downs change with left and right
  expect(await focused(page)).toBe('tx-newgame');
  await tap(page, 'A');
  await expect(page.getByTestId('tx-new-confirm')).toBeVisible();
  await tap(page, 'B');
  await expect(page.getByTestId('tx-new-confirm')).toHaveCount(0);
  await expect(page.getByTestId('tx-menu')).toBeVisible();
  await page.waitForTimeout(300);
  await page.getByTestId('tx-newgame').focus();
  await tap(page, 'A');
  await page.getByTestId('tx-opt-timing').focus();
  await tap(page, 'RIGHT');
  await tap(page, 'RIGHT');
  await expect(page.getByTestId('tx-opt-timing')).toHaveAttribute('data-value', 'auto');
  // the open list: up / down stay inside it, A picks, B closes only the list
  const timing = page.getByTestId('tx-opt-timing');
  await tap(page, 'A');
  await expect(page.getByTestId('tx-opt-timing-auto')).toBeFocused();
  await tap(page, 'DOWN');
  await expect(page.getByTestId('tx-opt-timing-auto')).toBeFocused();
  await tap(page, 'UP');
  await tap(page, 'A');
  await expect(timing).toHaveAttribute('data-value', 'extended');
  await expect(timing).toBeFocused();
  await tap(page, 'A');
  await tap(page, 'B');
  await expect(page.getByTestId('tx-opt-timing-auto')).toHaveCount(0);
  await expect(page.getByTestId('tx-new-confirm')).toBeVisible();
  await tap(page, 'RIGHT');
  await expect(timing).toHaveAttribute('data-value', 'auto');
  await page.getByTestId('tx-new-confirm').focus();
  await tap(page, 'A');
  await expect(page.getByTestId('tx-story')).toBeVisible();
  await tap(page, 'B');
  await expect(page.getByTestId('tx-chapter')).toBeVisible();
  await tap(page, 'A');
  await world(page);
  await page.waitForTimeout(500);
  const from = await page.evaluate(() => [...(window as unknown as W).__TXW_QA__!.ctl.pos]);
  await stick(page, 0, -1);
  await page.waitForTimeout(800);
  await stick(page, 0, 0);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as W).__TXW_QA__!.ctl.pos[1])).toBeLessThan(from[1] - 60);
  await tap(page, 'START');
  await expect(page.getByTestId('tx-campmenu')).toBeVisible();
  await tap(page, 'DOWN');
  await page.getByTestId('tx-tab-options').focus();
  await tap(page, 'A');
  const relaxed = page.getByTestId('tx-opt-timing-extended'),
    auto = page.getByTestId('tx-opt-timing-auto');
  await auto.focus();
  await tap(page, 'LEFT');
  await expect(relaxed).toBeFocused();
  await tap(page, 'A');
  await expect(relaxed).toHaveAttribute('aria-checked', 'true');
  await tap(page, 'RIGHT');
  await expect(auto).toBeFocused();
  await tap(page, 'A');
  await expect(auto).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('tx-campmenu')).toBeVisible();
  await tap(page, 'B');
  await expect(page.getByTestId('tx-campmenu')).toHaveCount(0);
  // walk to the gate (the walk itself is shortened), A on the thing opens the map and does not also confirm something on it
  await page.evaluate(() => {
    (window as unknown as W).__TXW_QA__!.ctl.request = 'gate';
  });
  await expect(page.getByTestId('tx-worldmap')).toBeVisible({ timeout: 30000 });
  await tap(page, 'B');
  await expect(page.getByTestId('tx-worldmap')).toHaveCount(0);
  await page.waitForTimeout(300);
  await tap(page, 'A');
  await expect(page.getByTestId('tx-worldmap')).toBeVisible();
  await expect(page.getByTestId('tx-world')).toHaveAttribute('data-area', 'nexus');
  await page.waitForTimeout(300);
  await tap(page, 'A');
  await expect(page.getByTestId('tx-world')).toHaveAttribute('data-area', 'gloam', { timeout: 20000 });
  await page.waitForTimeout(900);
  await tap(page, 'B');
  await world(page);
  await page.evaluate(() => {
    (window as unknown as W).__TXW_QA__!.ctl.request = 'fight:patrol';
  });
  await expect(page.getByTestId('tx-plate')).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(400);
  await tap(page, 'A');
  await expect(page.getByTestId('tx-partyselect')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.getByTestId('tx-hero-kai')).toHaveAttribute('aria-pressed', 'true');
  await tap(page, 'START');
  await page.waitForFunction(() => (window as unknown as W).__TX_QA__?.ctl.mode === 'command', null, { timeout: 60000 });
  await page.waitForTimeout(400);
  const aimed = () => page.locator('[data-testid="tx-targets"] button.on').getAttribute('data-testid');
  await tap(page, 'DOWN');
  await expect(page.getByTestId('tx-cmd-techs')).toHaveAttribute('aria-current', 'true');
  await tap(page, 'UP');
  await expect(page.locator('.tb-pad.a')).toBeVisible();
  const first = await aimed();
  await tap(page, 'RIGHT');
  if ((await page.locator('[data-testid="tx-targets"] button').count()) > 1) expect(await aimed()).not.toBe(first);
  await tap(page, 'X');
  await expect(page.getByTestId('tx-techs')).toBeVisible();
  await tap(page, 'B');
  await expect(page.getByTestId('tx-rail')).toBeVisible();
  await tap(page, 'A');
  await page.waitForFunction(() => (window as unknown as W).__TX_QA__?.ctl.mode !== 'command', null, { timeout: 10000 });
  await page.waitForTimeout(600);
  await tap(page, 'START');
  await expect(page.getByTestId('tx-pausemenu')).toBeVisible();
  await tap(page, 'B');
  await expect(page.getByTestId('tx-pausemenu')).toHaveCount(0);
  expect(errors).toEqual([]);
});
