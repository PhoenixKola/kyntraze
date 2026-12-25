import { test, expect, type Page } from '@playwright/test';
/** Fracture Tactics: whole encounters played through the real UI with real key presses (timed dodges and parries included), no forced outcomes. Stills in test-results/tx (gitignored). */
type Q = {
  ctl: {
    mode: string;
    prompt: { elapsed: number; live: boolean; kind: string; kinds: string[] } | null;
    result: { outcome: string; turns: number } | null;
    state: {
      active: string | null;
      actors: { id: string; hp: number; ko: boolean; drive: number; energy: number; form: number; cooldowns: Record<string, number> }[];
      stats: { perfects: number };
    };
    display: { actors: Record<string, { hp: number }> };
    settings: { timing: string };
  };
};
const snap = (page: Page) =>
  page.evaluate(() => {
    const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl,
      a = c.state.active ? c.state.actors.find(x => x.id === c.state.active) : null;
    return {
      mode: c.mode,
      el: c.prompt?.elapsed ?? 0,
      live: !!c.prompt?.live,
      kinds: c.prompt?.kinds ?? [],
      pk: c.prompt?.kind ?? '',
      drive: a?.drive ?? 0,
      energy: a?.energy ?? 0,
      form: a?.form ?? 0,
      cds: a?.cooldowns ?? {},
      outcome: c.result?.outcome ?? null,
      hp: a?.hp ?? 0,
      perfects: c.state.stats.perfects,
    };
  });
const open = async (page: Page, id: string, opts: { training?: boolean; timing?: string } = {}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await expect(page.getByTestId('tx-menu')).toBeVisible();
  if (opts.training) await page.getByTestId('tx-opt-training').check();
  if (opts.timing) {
    await page.getByTestId('tx-opt-timing').click();
    await page.getByTestId(`tx-opt-timing-${opts.timing}`).click();
  }
  await page.getByTestId(`tx-card-${id}`).click();
  await page.getByTestId('tx-begin').click();
  await page.waitForSelector('[data-testid="tx-hud"][data-mode="command"]', { timeout: 60000 });
};
/** opens the technique arc and casts the n-th one that can be cast */
const tech = async (page: Page, n = 0) => {
  if (!(await page.getByRole('region', { name: 'Techniques' }).isVisible())) await page.keyboard.press('q');
  const can = page.locator('[data-testid="tx-techs"] [data-testid^="tx-tech-"]:not(.locked)'),
    c = await can.count();
  if (c) await can.nth(Math.min(n, c - 1)).click();
  else {
    await page.keyboard.press('Backspace');
    await page.keyboard.press('1');
  }
};
/** a sensible human-ish policy driven only through keys */
async function play(page: Page, shots: Record<string, string> = {}, limit = 60000) {
  let shotReaction = false,
    shotTransform = false,
    last = '';
  for (let i = 0; i < limit; i++) {
    const s = await snap(page);
    if (s.mode === 'over') return s;
    if (s.mode === 'reaction' && s.live && s.el >= 275) {
      if (!shotReaction && shots.reaction) {
        shotReaction = true;
        await page.screenshot({ path: shots.reaction });
      }
      await page.keyboard.press(s.kinds.includes('parry') && i % 3 === 0 ? 'f' : 'Space');
      await page.waitForTimeout(40);
      continue;
    }
    if (s.mode === 'timing' && s.el >= 495) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(40);
      continue;
    }
    if (s.mode === 'command') {
      const key = `${s.form}:${Math.round(s.energy)}:${Math.round(s.drive)}:${i}`;
      if (key === last) {
        await page.waitForTimeout(20);
        continue;
      }
      last = key;
      if (s.form === 0 && s.drive >= 65) {
        await page.keyboard.press('f');
        await page.getByTestId('tx-form-1').click();
        shotTransform = true;
        if (shots.transform) {
          await page.waitForTimeout(900);
          await page.screenshot({ path: shots.transform });
        }
        continue;
      }
      if (s.hp > 0 && s.energy >= 22 && s.form === 0 && !(s.cds.kai_r0 > 0) && s.energy >= 38) {
        await tech(page, 2);
        continue;
      }
      if (s.form === 1 && s.energy >= 35 && !(s.cds.kai_v1 > 0)) {
        await tech(page, 3);
        continue;
      }
      if (s.form === 1 && s.energy >= 26) {
        await tech(page);
        continue;
      }
      if (s.energy < 15 && s.form === 0) {
        await page.keyboard.press('4');
        continue;
      }
      await page.keyboard.press('Enter');
      await page.waitForTimeout(60);
      continue;
    }
    await page.waitForTimeout(12);
  }
  void shotTransform;
  throw new Error('battle did not finish');
}

test('Hollow Patrol: a full ordinary encounter by keyboard, organic Drive, real timing prompts', async ({ page }) => {
  test.setTimeout(420000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await open(page, 'patrol');
  const r = await play(page, { reaction: 'test-results/tx/10-reaction.png', transform: 'test-results/tx/11-transform.png' });
  await expect(page.getByTestId('tx-results')).toBeVisible();
  await page.screenshot({ path: 'test-results/tx/12-results.png' });
  expect(['won', 'lost']).toContain(r.outcome);
  expect(errors).toEqual([]);
});

test('Fracture Warden: a full boss fight in training mode (Flarebound), phase change, retry', async ({ page }) => {
  test.setTimeout(480000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await open(page, 'warden', { training: true });
  await page.screenshot({ path: 'test-results/tx/20-warden.png' });
  const r = await play(page, { reaction: 'test-results/tx/21-reaction.png', transform: 'test-results/tx/22-flarebound.png' });
  await expect(page.getByTestId('tx-results')).toBeVisible();
  await page.screenshot({ path: 'test-results/tx/23-results.png' });
  expect(['won', 'lost']).toContain(r.outcome);
  await page.getByTestId('tx-retry').click();
  await page.waitForSelector('[data-testid="tx-hud"][data-mode="command"]', { timeout: 60000 });
  await expect(page.getByTestId('tx-results')).toHaveCount(0);
  expect(errors).toEqual([]);
});
