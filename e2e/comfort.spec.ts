import { expect, test, type Page } from '@playwright/test';

const QA = '/?seed=11&qa=1',
  ALL = '/?qa=1&unlock=all';
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));
const enter = async (page: Page, url: string, button: string) => {
  await page.goto(url);
  await page.getByTestId(button).click({ timeout: 90_000 });
};
const SIZES = [
  [1280, 720],
  [640, 360],
] as const;

test('a tournament goes on where it was left, and a sale can be taken back', async ({ page }) => {
  const t = (id: string) => page.getByTestId(id);
  await enter(page, QA, 'convergence-button');
  await expect(t('cv-resume-run')).toHaveCount(0);
  await t('cv-play').click();
  await t('cv-start').click();
  await page.locator('[data-testid="cv-phase"][data-phase="prep"]').waitFor({ timeout: 60_000 });
  await t('cv-offer-0').click();
  const seat = () =>
    page.evaluate(() => {
      const m = (window as unknown as { __CV_MATCH__: { match: { round: number; seats: Record<string, unknown>[] } } }).__CV_MATCH__.match,
        { aether, pieces, bench, shop } = m.seats[0];
      return JSON.stringify({ round: m.round, aether, pieces, bench, shop });
    });
  await expect.poll(seat).toContain('"pieces":{"');
  const had = await seat();
  await t('cv-bench-0').locator('button').click();
  await page.keyboard.press('s');
  await expect.poll(seat).not.toBe(had);
  await page.keyboard.press('z');
  await expect.poll(seat).toBe(had);
  await t('cv-pause').click();
  await t('cv-pause-leave').click();
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await enter(page, QA, 'convergence-button');
    await t('cv-resume-run').click();
    await page.locator('[data-testid="cv-phase"][data-phase="prep"]').waitFor({ timeout: 60_000 });
    expect(await seat()).toBe(had);
  }
});

test('a relic in hand names the units it suits', async ({ page }) => {
  await enter(page, QA, 'convergence-button');
  await page.getByTestId('cv-play').click();
  await page.getByTestId('cv-start').click();
  await page.locator('[data-testid="cv-phase"][data-phase="prep"]').waitFor({ timeout: 60_000 });
  await page.getByTestId('cv-offer-0').click();
  await page.getByTestId('cv-offer-1').click();
  await page.evaluate(async () => {
    const at = '/src/convergence/core/match.ts',
      { grantRelic } = await import(/* @vite-ignore */ at),
      q = (window as unknown as { __CV_MATCH__: { match: { seats: { pieces: Record<string, { def: string }> }[] }; refresh: () => void } })
        .__CV_MATCH__,
      fit = '/src/convergence/core/fit.ts',
      relics = '/src/convergence/content/relics.ts',
      { roleFit } = await import(/* @vite-ignore */ fit),
      { RELIC } = await import(/* @vite-ignore */ relics),
      own = Object.values(q.match.seats[0].pieces);
    const id = Object.keys(RELIC).find(r => own.some(p => roleFit(r, p.def) > 0));
    grantRelic(q.match, q.match.seats[0], id);
    q.refresh();
  });
  if (!(await page.getByTestId('cv-inv-0').isVisible())) await page.keyboard.press('i');
  await page.getByTestId('cv-inv-0').click();
  await expect(page.getByTestId('cv-fits')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('fits.png') });
  await page.getByTestId('cv-fits').locator('button').first().click();
  await expect(page.getByTestId('cv-inv-0')).toHaveCount(0);
});

test('a duel goes on where it was left', async ({ page }) => {
  test.setTimeout(240_000);
  const t = (id: string) => page.getByTestId(id);
  await enter(page, QA, 'legends-button');
  await t('lg-duel-open').click();
  await t('lg-deck-kai').click();
  await t('lg-start').click();
  await t('lg-mulligan-ok').click();
  type Hook = {
    __LG_QA__?: {
      ctl: { view: { round: number; priority: number }; busy: boolean; over: boolean; act: (a: unknown) => void };
      think: (v: unknown, o: unknown) => { action: unknown };
      legalActions: (v: unknown, s: number) => unknown[];
    };
  };
  await page.waitForFunction(
    () => {
      const q = (window as unknown as Hook).__LG_QA__;
      if (!q) return false;
      const v = q.ctl.view;
      if (v.round >= 3 && !q.ctl.busy && v.priority === 0) return true;
      if (!q.ctl.busy && !q.ctl.over && v.priority === 0 && q.legalActions(v, 0).length)
        q.ctl.act(q.think(v, { tier: 'initiate', seed: 7 }).action);
      return false;
    },
    undefined,
    { timeout: 180_000, polling: 150 },
  );
  const view = () =>
    page.evaluate(() => {
      const v = (window as unknown as Hook).__LG_QA__!.ctl.view as unknown as Record<string, unknown>;
      return JSON.stringify([v.round, v.priority, v.players, v.me, v.foe]);
    });
  const had = await view();
  await enter(page, QA, 'legends-button');
  await t('lg-resume-duel').click();
  await page.waitForFunction(() => (window as unknown as Hook).__LG_QA__?.ctl.view);
  expect(await view()).toBe(had);
});

test('a Rush run goes on where it was left', async ({ page }) => {
  await page.goto('/?seed=123&qa=1');
  await page.getByTestId('play-button').click({ timeout: 90_000 });
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('start-run').click();
  await page.getByTestId('hud').waitFor({ timeout: 60_000 });
  // a run of three seconds or less is not kept, by the game's own clock
  await page.waitForFunction(
    () => ((window as unknown as { __KYNT_QA__?: { sim: () => { time: number } } }).__KYNT_QA__?.sim().time ?? 0) > 3.2,
  );
  await page.keyboard.press('Escape');
  await page.getByTestId('pause-later').click();
  await page.getByTestId('nexus-continue').click();
  await page.getByTestId('hud').waitFor({ timeout: 60_000 });
  await expect(page.getByTestId('hud')).toBeVisible();
});

test('the timing trainer keeps count, and a gear set can be saved', async ({ page }) => {
  await enter(page, ALL, 'tactics-button');
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-drill').click();
  await page.getByTestId('tx-drill-panel').waitFor({ timeout: 60_000 });
  const blows = () =>
    page.evaluate(() => (window as unknown as { __TX_QA__: { ctl: { drill: { blows: number } } } }).__TX_QA__.ctl.drill.blows);
  await expect.poll(blows, { timeout: 40_000 }).toBeGreaterThan(1);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await enter(page, ALL, 'tactics-button');
    await page.getByTestId('tx-continue').click();
    await page.getByTestId('tx-open-menu').click({ timeout: 60_000 });
    const set = page.getByTestId(width === 1280 ? 'tx-set-0' : 'tx-set-1');
    await set.click();
    await expect(set).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(400);
    await page.screenshot({ path: test.info().outputPath(`sets-${width}.png`) });
  }
});

test('the ball goes back to the saved place in Arena free practice', async ({ page }) => {
  await enter(page, ALL, 'arena-sport-button');
  await page.getByTestId('ar-tile-train').click();
  await page.getByTestId('ar-drill-free').click();
  type Hook = { __arena?: { session: { match: { phase: string; core: { x: number }; players: { x: number }[] } } } };
  await page.waitForFunction(() => (window as unknown as Hook).__arena?.session.match.phase === 'live', undefined, { timeout: 60_000 });
  const x = () => page.evaluate(() => (window as unknown as Hook).__arena!.session.match.players[0].x);
  await page.getByTestId('ar-ball-save').click();
  const at = await x();
  await page.keyboard.down('d');
  await expect.poll(async () => Math.abs((await x()) - at)).toBeGreaterThan(100);
  await page.keyboard.up('d');
  await page.keyboard.press('Backspace');
  await expect.poll(async () => Math.abs((await x()) - at)).toBeLessThan(30);
});

test('text size and colours chosen once hold in every game', async ({ page }) => {
  await page.goto(ALL);
  await page.getByTestId('settings-button').click({ timeout: 90_000 });
  await page.getByTestId('settings-tab-access').click();
  await page.getByTestId('opt-large-text').click({ force: true });
  await page.getByTestId('opt-sight-deutan').click();
  for (const button of ['tactics-button', 'legends-button', 'convergence-button', 'arena-sport-button', 'beasts-button']) {
    await enter(page, ALL, button);
    await expect(page.locator('html')).toHaveAttribute('data-text', 'large');
    expect(await page.evaluate(() => document.documentElement.style.filter)).toContain('kz-sight');
  }
});
