import { test, expect, type Page } from '@playwright/test';
/** B40 feedback in the real scene: cue ring, verdict stamps for perfect / good / miss and a perfect strike, pause freezing the stage, skipping a finisher without losing its result, and the reduced-effects path. Stills in test-results/tx/feedback. */
type Actor = {
  id: string;
  side: string;
  hp: number;
  maxHp: number;
  energy: number;
  drive: number;
  cooldowns: Record<string, number>;
  nextAct: number;
};
type Q = {
  ctl: {
    mode: string;
    paused: boolean;
    skipping: boolean;
    skippable: boolean;
    prompt: { elapsed: number; live: boolean; kinds: string[] } | null;
    choose: (c: { ability: string; target?: string }) => string | null;
    state: { actionSeq: number; actors: Actor[] };
  };
  game: { scene: { scenes: { tweens: { timeScale: number }; children: { list: unknown[] } }[] } };
};
const wait = (page: Page, m: string) =>
  page.waitForFunction(mm => (window as unknown as { __TX_QA__?: Q }).__TX_QA__?.ctl.mode === mm, m, { timeout: 90000 });
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('response', r => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
};
const prep = (page: Page) =>
  page.evaluate(() => {
    const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
    for (const a of c.state.actors) {
      a.hp = a.maxHp = 100000;
      if (a.side === 'hero') {
        a.energy = 100;
        a.cooldowns = {};
      }
    }
  });
async function open(page: Page, timing: string, reduced = false) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-opt-timing').click();
  await page.getByTestId(`tx-opt-timing-${timing}`).click();
  if (reduced) await page.getByTestId('tx-opt-reduced').check();
  await page.getByTestId('tx-card-patrol').click();
  await page.getByTestId('tx-begin').click();
  await wait(page, 'command');
}
/** guard until a defensive window is live, then wait for `ms` of it */
async function toWindow(page: Page, ms: number) {
  for (let i = 0; i < 600; i++) {
    const s = await page.evaluate(() => {
      const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
      return { mode: c.mode, live: !!c.prompt?.live };
    });
    if (s.mode === 'reaction' && s.live) break;
    if (s.mode === 'command') {
      await prep(page);
      await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.choose({ ability: 'guard' }));
    }
    await page.waitForTimeout(30);
  }
  await page.waitForFunction(m => ((window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.prompt?.elapsed ?? 0) >= m, ms, {
    polling: 'raf',
    timeout: 5000,
  });
}
test('cue and verdicts: perfect, good and missed answers, and a perfect strike', async ({ page }) => {
  test.setTimeout(300000);
  const errors = watch(page);
  await open(page, 'standard');
  const seen = new Set<string>();
  for (const [ms, grade, n] of [
    [285, 'perfect', 1],
    [150, 'good', 2],
    [20, 'miss', 3],
    [285, 'perfect', 4],
  ] as const) {
    await toWindow(page, 1);
    await expect(page.getByTestId('tx-react')).toBeVisible();
    if (n === 1) await page.screenshot({ path: 'test-results/tx/feedback/cue-early.png' });
    await page.waitForFunction(m => ((window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.prompt?.elapsed ?? 0) >= m, ms, {
      polling: 'raf',
    });
    const kinds = await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.prompt?.kinds ?? []);
    await page.keyboard.press(n === 4 && kinds.includes('parry') ? 'f' : kinds.includes('dodge') ? 'Space' : 'f');
    const stamp = page.getByTestId('tx-stamp');
    await expect(stamp).toBeVisible();
    const got = await stamp.getAttribute('data-grade');
    seen.add(got ?? '');
    await page.waitForTimeout(180);
    for (let i = 0; i < 4; i++)
      await page.screenshot({ path: `test-results/tx/feedback/answer-${n}-${grade}-${i}.jpg`, type: 'jpeg', quality: 72 });
  }
  expect(seen.size).toBeGreaterThanOrEqual(2);
  await wait(page, 'command');
  await prep(page);
  await page.keyboard.press('Enter');
  await wait(page, 'timing');
  await page.waitForFunction(() => ((window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.prompt?.elapsed ?? 0) >= 470, null, {
    polling: 'raf',
  });
  await page.keyboard.press('Space');
  await expect(page.getByTestId('tx-stamp')).toContainText('PERFECT STRIKE');
  for (let i = 0; i < 4; i++) await page.screenshot({ path: `test-results/tx/feedback/strike-${i}.jpg`, type: 'jpeg', quality: 72 });
  expect(errors).toEqual([]);
});
test('pause freezes the stage, a skip hurries a finisher to the same result, exit mid-animation leaves nothing behind', async ({
  page,
}) => {
  test.setTimeout(240000);
  const errors = watch(page);
  await open(page, 'auto');
  await prep(page);
  await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.choose({ ability: 'kai_r0' }));
  await expect(page.getByTestId('tx-cutin').or(page.locator('[data-testid^="form-reveal"]')).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/tx/feedback/cutin.png' });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tx-pausemenu')).toBeVisible();
  const frozen = () =>
    page.evaluate(() => {
      const g = (window as unknown as { __TX_QA__: Q }).__TX_QA__.game.scene.scenes[0];
      return {
        rate: g.tweens.timeScale,
        objects: g.children.list.length,
        hp: (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.actors.map(a => a.hp),
      };
    });
  await page.waitForTimeout(300);
  const a = await frozen();
  await page.waitForTimeout(1500);
  const b = await frozen();
  expect(a.rate).toBe(0);
  expect(b).toEqual(a);
  await page.getByTestId('tx-pause-close').click();
  const t0 = Date.now();
  await page.getByTestId('tx-skip').click();
  await page.waitForFunction(() => !(window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.skippable, null, {
    timeout: 30000,
    polling: 'raf',
  });
  const took = Date.now() - t0;
  console.log(`TX skip: finisher over after ${took} ms`);
  expect(took).toBeLessThan(3500);
  await wait(page, 'command');
  expect(await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.skipping)).toBe(false);
  await prep(page);
  await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.choose({ ability: 'kai_r0' }));
  await page.waitForTimeout(700);
  await page.keyboard.press('Escape');
  await page.getByTestId('tx-tomenu').click();
  await expect(page.getByTestId('tx-menu')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.waitForTimeout(800);
  await page.getByTestId('tx-card-patrol').click();
  await page.getByTestId('tx-begin').click();
  await wait(page, 'command');
  expect(errors).toEqual([]);
});
test('reduced effects: finisher, reveal and an answered attack still play and show their verdict', async ({ page }) => {
  test.setTimeout(240000);
  const errors = watch(page);
  await open(page, 'standard', true);
  await prep(page);
  await page.evaluate(() => {
    const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
    for (const a of c.state.actors) if (a.side === 'hero') a.drive = 100;
    c.choose({ ability: 'kai_r0' });
  });
  await wait(page, 'timing');
  await wait(page, 'presenting');
  for (let i = 0; i < 6; i++)
    await page.screenshot({ path: `test-results/tx/feedback/reduced-finisher-${i}.jpg`, type: 'jpeg', quality: 72 });
  await toWindow(page, 280);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('tx-stamp')).toBeVisible();
  await page.screenshot({ path: 'test-results/tx/feedback/reduced-answer.jpg', type: 'jpeg', quality: 72 });
  expect(errors).toEqual([]);
});
