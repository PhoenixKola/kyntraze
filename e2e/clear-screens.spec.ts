import { expect, test, type Locator, type Page } from '@playwright/test';

interface Seat {
  tier: number;
  form: number;
  formT: number;
  resonance: number;
}
interface W {
  __arena?: { session: { match: { phase: string; players: Seat[] } } };
  __BS_QA__: { lead(id: string, level: number): Promise<void>; wild(id: string, level: number): Promise<void> };
}
test.beforeEach(({ page }) => page.setDefaultTimeout(30_000));
const enter = async (page: Page, url: string, button: string) => {
  await page.goto(url);
  await page.getByTestId(button).click({ timeout: 60_000 });
};
test('Arena: the highest awakening comes back, and the finisher says what to press', async ({ page }) => {
  test.setTimeout(120_000);
  const t = (id: string) => page.getByTestId(id);
  await enter(page, '/?qa=1&unlock=all', 'arena-sport-button');
  await t('ar-club').click();
  await expect(t('ar-home')).toHaveCount(0);
  await t('ar-back').click();
  await t('ar-quick').click();
  await t('ar-start').or(t('ar-dock')).first().waitFor();
  if (await t('ar-start').count()) await t('ar-start').click();
  await page.waitForFunction(() => (window as unknown as W).__arena?.session.match.phase === 'live', null, { timeout: 60_000 });
  const seat = (v: Partial<Seat>) =>
    page.evaluate(q => void Object.assign((window as unknown as W).__arena!.session.match.players[0], q), v);
  await seat({ tier: 3, form: 0, formT: 0, resonance: 45 });
  await expect(t('ar-awaken')).toContainText(/Awaken (4|5|6)\d%/);
  await seat({ resonance: 100 });
  await expect(t('ar-awaken')).toHaveAttribute('data-hot', '1');
  await page.keyboard.press('f');
  await expect(t('ar-awaken')).toContainText('Ready your finisher');
  await page.keyboard.press('f');
  await expect(t('ar-awaken')).toContainText('Strike now');
});
test('Convergence: every relic in the list can be read and chosen', async ({ page }) => {
  await enter(page, '/?qa=1&unlock=all', 'convergence-button');
  await page.getByTestId('cv-practice-btn').click();
  await page.locator('.relic .ts-btn').click();
  const rows = page.locator('.ts-list [role="option"]');
  await expect(rows.nth(3)).toBeVisible();
  const cut = await rows.evaluateAll(els =>
    els
      .filter((e, i) => {
        const r = e.getBoundingClientRect(),
          next = els[i + 1]?.getBoundingClientRect();
        return e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1 || (next && next.top < r.bottom - 1);
      })
      .map(e => e.textContent),
  );
  expect(cut).toEqual([]);
  await rows.filter({ hasText: 'Bulwark Plate' }).click();
  await expect(page.locator('.relic .ts-btn')).toContainText('Bulwark Plate');
});
test('Tactics: the wheel turns the training options from anywhere in the panel', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 640 });
  await enter(page, '/?qa=1&unlock=all', 'tactics-button');
  await page.getByTestId('tx-tab-practice').click();
  const panel = page.locator('.tm-train aside');
  await panel.locator('.kz-row').first().hover();
  await page.mouse.wheel(0, 200);
  await expect.poll(() => panel.evaluate(e => e.scrollTop)).toBeGreaterThan(20);
});
test('Beasts: a command note never covers the other commands', async ({ page }) => {
  test.setTimeout(120_000);
  const t = (id: string) => page.getByTestId(id);
  await enter(page, '/?qa=1', 'beasts-button');
  await t('bs-new').click();
  await t('bs-name').fill('Tester');
  await t('bs-next').click();
  await t('starter-cinderling').click();
  await t('bs-start').click();
  await t('bs-worldscreen').waitFor();
  await page.evaluate(() => {
    const q = (window as unknown as W).__BS_QA__;
    return q.lead('cinderling', 12).then(() => q.wild('dewfin', 10));
  });
  await page.locator('.bs-dock[data-ready]').waitFor({ timeout: 60_000 });
  const acts = page.locator('.bs-acts .bs-act');
  await page.setViewportSize({ width: 640, height: 360 });
  await clear(acts);
  await page.setViewportSize({ width: 1366, height: 768 });
  await clear(acts);
});
const clear = async (acts: Locator) => {
  for (let i = 0; i < (await acts.count()); i++) {
    await acts.nth(i).hover();
    const covered = await acts.nth(i).evaluate(e => {
      const tip = e.querySelector('.bs-tip')!.getBoundingClientRect();
      return [...document.querySelectorAll('.bs-acts .bs-act, .bs-acts .bs-key')].filter(
        o => o.getClientRects().length > 0 && o.getBoundingClientRect().top < tip.bottom - 1,
      ).length;
    });
    expect(covered).toBe(0);
  }
};
test('Rush: the records stand on their own plates and the back button can be read under the pointer', async ({ page }) => {
  await page.goto('/?qa=1');
  await page.getByTestId('play-button').waitFor({ timeout: 60_000 });
  await page.evaluate(() => {
    const run = (runs: number, wins: number, bestScore: number, bestSeconds: number) => ({
      runs,
      wins,
      bestSeconds,
      bestScore,
      bestKills: 412,
      bestCycle: 0,
      bestLevel: 14,
    });
    const key = 'kyntraze-b00-v1-qa',
      save = JSON.parse(localStorage.getItem(key) ?? '{"version":1}');
    save.b22 = {
      ...save.b22,
      v: 1,
      records: { 'rival_hunt|ren|gloam|1': run(3, 1, 5615, 107), 'classic|kai|ashen|1': run(4, 2, 5013, 71) },
    };
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();
  await page.getByTestId('play-button').click({ timeout: 60_000 });
  await page.getByTestId('nexus-archives').click();
  await page.getByTestId('arc-records').click();
  await expect(page.locator('.rec-top strong')).toHaveText('5,615');
  await expect(page.locator('.rec-pane .lib-board tbody tr')).toHaveCount(2);
  const back = page.locator('.b29-back');
  await back.hover();
  await expect(back).toHaveCSS('color', 'rgb(28, 18, 4)');
});
