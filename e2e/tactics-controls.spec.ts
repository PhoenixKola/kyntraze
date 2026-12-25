import { test, expect, type Page } from '@playwright/test';
/** The battle controls: one press per command, a target that is always chosen and remembered, hold and release on a list, a click on the foe, and a window that closes on the real blow. */
type Q = {
  ctl: {
    mode: string;
    prompt: { live: boolean; elapsed: number; centre: number; met?: unknown } | null;
    state: {
      active: string | null;
      actionSeq: number;
      events: { t: string; ability?: string; targets?: string[]; actor?: string; timing?: string }[];
      actors: { id: string; side: string; hp: number; maxHp: number; energy: number; cooldowns: Record<string, number> }[];
    };
  };
};
const wait = (page: Page, m: string) =>
  page.waitForFunction(mm => (window as unknown as { __TX_QA__?: Q }).__TX_QA__?.ctl.mode === mm, m, { timeout: 60000 });
const aimed = (page: Page) => page.locator('[data-testid="tx-targets"] button.on').getAttribute('data-testid');
const last = (page: Page) =>
  page.evaluate(() =>
    [...(window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.events].reverse().find(e => e.t === 'action' && e.actor === 'h0'),
  );
const strong = (page: Page) =>
  page.evaluate(() => {
    for (const a of (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.actors) {
      a.hp = a.maxHp = 90000;
      a.cooldowns = {};
      if (a.side === 'hero') a.energy = 100;
    }
  });
/** plays foe turns with no answers until the hero is up again */
const myTurn = async (page: Page) => {
  await page.waitForFunction(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.mode !== 'command', null, { timeout: 5000 });
  await wait(page, 'command');
  await strong(page);
};
async function open(page: Page) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-card-patrol').click();
  await page.getByTestId('tx-begin').click();
  await wait(page, 'command');
  await strong(page);
  await expect(page.getByTestId('tx-rail')).toBeVisible();
}
test('one press attacks the chosen foe, the choice is remembered, and the blow is judged when it lands', async ({ page }) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page);
  const a = await aimed(page);
  await page.keyboard.press('ArrowRight');
  const b = await aimed(page);
  expect(b).not.toBe(a);
  const foe = b!.replace('tx-target-', '');
  await page.keyboard.press('Space');
  await wait(page, 'timing');
  expect(
    await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.actionSeq),
    'nothing resolves before the blow',
  ).toBe(0);
  await page.waitForFunction(
    () => {
      const p = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.prompt;
      return !!p?.live && p.elapsed >= p.centre - 15;
    },
    null,
    { polling: 'raf' },
  );
  await page.keyboard.press('Space');
  await expect(page.getByTestId('tx-stamp')).toContainText('PERFECT STRIKE');
  await myTurn(page);
  expect(await last(page)).toMatchObject({ ability: 'kai_attack0', targets: [foe], timing: 'perfect' });
  expect(await aimed(page)).toBe(b);
  // a click on another foe strikes it
  const other = page.locator(`[data-testid="tx-targets"] button:not([data-testid="${b}"])`).first(),
    id = (await other.getAttribute('data-testid'))!.replace('tx-target-', '');
  await other.click();
  await myTurn(page);
  expect(await last(page)).toMatchObject({ ability: 'kai_attack0', targets: [id] });
  expect(errors).toEqual([]);
});
test('techniques: a tap opens the list, holding the key and letting go casts, and the list opens on the last one', async ({ page }) => {
  test.setTimeout(150000);
  await open(page);
  await page.keyboard.press('q');
  await expect(page.getByTestId('tx-techs')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tx-rail')).toBeVisible();
  await expect(page.getByTestId('tx-pausemenu')).toHaveCount(0);
  await page.keyboard.down('q');
  await expect(page.getByTestId('tx-techs')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  const picked = await page.locator('[data-testid="tx-techs"] [aria-current="true"]').getAttribute('data-testid');
  await page.waitForTimeout(320);
  await page.keyboard.up('q');
  await myTurn(page);
  expect(`tx-tech-${(await last(page))!.ability}`).toBe(picked);
  await page.keyboard.press('q');
  expect(await page.locator('[data-testid="tx-techs"] [aria-current="true"]').getAttribute('data-testid')).toBe(picked);
  await page.keyboard.press('q');
  await myTurn(page);
  expect(`tx-tech-${(await last(page))!.ability}`).toBe(picked);
});
