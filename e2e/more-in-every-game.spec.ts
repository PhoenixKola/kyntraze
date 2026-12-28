import { expect, test, type Locator, type Page } from '@playwright/test';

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
const box = async (l: Locator) => {
  const b = (await l.boundingBox())!;
  return { l: b.x, t: b.y, r: b.x + b.width, b: b.y + b.height };
};
/** waits for windows that slide in to come to rest */
const inWindow = (page: Page, l: Locator) =>
  expect(async () => {
    const b = await box(l),
      { width, height } = page.viewportSize()!;
    expect(b.l).toBeGreaterThanOrEqual(0);
    expect(b.t).toBeGreaterThanOrEqual(0);
    expect(b.r).toBeLessThanOrEqual(width);
    expect(b.b).toBeLessThanOrEqual(height);
  }).toPass({ timeout: 5000 });
const SIZES = [
  [1280, 720],
  [640, 360],
] as const;

test('Rush: an offered card names its recipe, the tracker counts the same, and the run is judged and listed', async ({ page }) => {
  type State = {
    [k: string]: unknown;
    upgradeStacks: Record<string, number>;
    player: Record<string, number>;
    enemies: unknown[];
    nextId: number;
  };
  type W = Window & { __KYNT_QA__: { sim: () => State; grantXp: () => void } };
  const t = (id: string) => page.getByTestId(id);
  await enter(page, QA, 'play-button');
  await t('nexus-heroes').click();
  await t('start-run').click();
  await expect(t('hud')).toBeVisible({ timeout: 60_000 });
  await page.waitForFunction(() => Boolean((window as unknown as W).__KYNT_QA__));
  await page.evaluate(() => {
    const q = (window as unknown as W).__KYNT_QA__;
    q.sim().upgradeStacks.reach = 2;
    q.grantXp();
  });
  await expect(t('level-up')).toBeVisible();
  await page.evaluate(() => {
    (window as unknown as W).__KYNT_QA__.sim().upgradeOffers = ['widelance', 'echo', 'pulse'];
  });
  await expect(t('recipe-widelance')).toContainText('1 of 3');
  await expect(t('recipe-echo')).toContainText('Recipe complete');
  await expect(t('recipe-pulse')).toHaveCount(0);
  await page.waitForTimeout(700);
  await page.keyboard.press('1');
  await expect(t('hud-recipes').locator('li', { hasText: 'Solar Rupture' })).toContainText('1/3');
  await page.evaluate(() => {
    const s = (window as unknown as W).__KYNT_QA__.sim(),
      { x, y } = s.player;
    Object.assign(s, { spawnTimer: 1e9, time: 400, kills: 321 });
    Object.assign(s.player, { hp: 1, invulnerable: 0 });
    const still = {
      radius: 16,
      damage: 30,
      speed: 0,
      touchCooldown: 0,
      attackCd: 99,
      aimX: 1,
      aimY: 0,
      mode: 'move',
      modeT: 1,
      stagger: 0,
    };
    s.enemies.push({ id: s.nextId++, kind: 'pursuer', x, y, hp: 9999, maxHp: 9999, ...still });
  });
  await expect(t('result-record')).toHaveText('First score with this hero here', { timeout: 20_000 });
  await enter(page, QA, 'play-button');
  await t('nexus-archives').click();
  await t('arc-records').click();
  await t('rec-last').click();
  await expect(t('last-runs').locator('tbody tr')).toHaveCount(1);
  await expect(t('last-runs')).toContainText('Today');
});
test('Tactics: one key gives the last command again', async ({ page }) => {
  const t = (id: string) => page.getByTestId(id),
    mode = () => t('tx-hud').getAttribute('data-mode');
  await enter(page, ALL, 'tactics-button');
  await t('tx-tab-practice').click();
  await page.locator('[data-testid^="tx-card-"]').first().click();
  await t('tx-begin').click();
  await expect.poll(mode, { timeout: 60_000 }).toBe('command');
  await expect(t('tx-again')).toHaveCount(0);
  await expect(async () => {
    const m = await mode();
    if (m === 'command' && !(await t('tx-again').count())) await page.keyboard.press('Enter');
    else if (m !== 'command') await page.keyboard.press('Tab');
    await expect(t('tx-again')).toContainText('Again', { timeout: 250 });
  }).toPass({ timeout: 60_000 });
  await page.keyboard.press('g');
  await expect.poll(mode).not.toBe('command');
});
for (const [width, height] of SIZES)
  test(`Convergence at ${width}x${height}: one key fields the bench, and a unit card shows whole with its free copies`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const t = (id: string) => page.getByTestId(id);
    await enter(page, QA, 'convergence-button');
    await t('cv-play').click();
    await t('cv-start').click();
    await page.locator('[data-testid="cv-phase"][data-phase="prep"]').waitFor({ timeout: 60_000 });
    await t('cv-offer-0').click();
    await expect(t('cv-bench-0').locator('button')).toBeVisible();
    await t('cv-offer-2').hover();
    await expect(t('cv-supply')).toContainText('may still come');
    await inWindow(page, page.locator('.cv-tip'));
    await page.mouse.move(width / 2, height / 2);
    await page.keyboard.press('f');
    await expect(t('cv-field')).toContainText('1/');
  });
for (const [width, height] of SIZES)
  test(`Arena at ${width}x${height}: full time gives one tip with its drill, and nothing covers anything`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    type W = Window & { __arena?: { session: { match: { phase: string; clock: number; score: number[] } } } };
    const t = (id: string) => page.getByTestId(id),
      live = () => page.waitForFunction(() => (window as unknown as W).__arena?.session.match.phase === 'live', null, { timeout: 60_000 });
    await enter(page, ALL, 'arena-sport-button');
    await t('ar-quick').or(t('ar-tile-quick')).or(t('ar-play')).first().click();
    await t('ar-start').click();
    await live();
    await page.evaluate(() => {
      const m = (window as unknown as W).__arena!.session.match;
      m.score[1] = 4;
      m.clock = 0.5;
    });
    await expect(t('ar-advice')).toBeVisible({ timeout: 40_000 });
    await expect(t('ar-other-level')).toBeVisible();
    await page.waitForTimeout(1500);
    const table = await box(page.locator('.am-full table')),
      tip = await box(t('ar-advice')),
      foot = await box(page.locator('.am-full > footer'));
    expect(table.b).toBeLessThanOrEqual(tip.t + 1);
    expect(tip.b).toBeLessThanOrEqual(foot.t + 1);
    await inWindow(page, t('ar-menu'));
    await t('ar-advice-drill').click();
    await live();
  });
test('Legends: a deck can be completed with cards you own', async ({ page }) => {
  const t = (id: string) => page.getByTestId(id);
  await enter(page, '/?qa=1', 'legends-button');
  await t('lg-title').getByRole('button', { name: 'Collection' }).click();
  await t('lg-tab-decks').click();
  await t('lg-deck-new').click();
  await t('lg-side-sora').click();
  await t('lg-editor-fill').click();
  await expect(t('lg-editor-status')).toContainText('30/40 Ready to duel');
  await t('lg-editor-fill').click();
  await expect(t('lg-editor-status')).toContainText('40/40 Ready to duel');
});
for (const [width, height] of SIZES)
  test(`Beasts at ${width}x${height}: you choose who leaves the team and which technique is forgotten`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    type C = { uid: string; moves: string[]; known: string[] };
    type J = { team: C[]; storage: C[] };
    type W = Window & { __BS_QA__: { journal: () => J; give: (k: string, n: number) => void } };
    const t = (id: string) => page.getByTestId(id),
      journal = () => page.evaluate(() => (window as unknown as W).__BS_QA__.journal());
    await enter(page, '/?qa=1', 'beasts-button');
    await t('bs-new').click({ timeout: 60_000 });
    await t('bs-name').fill('Tester');
    await t('bs-next').click();
    await t('starter-cinderling').click();
    await t('bs-start').click();
    await expect(t('bs-worldscreen')).toBeVisible({ timeout: 60_000 });
    await expect(async () => {
      if (await t('bs-dialogue').isVisible()) await t('bs-dialogue').click();
      await expect(t('bs-dialogue')).toBeHidden({ timeout: 400 });
    }).toPass();
    await page.evaluate(async () => {
      const at = '/src/beasts/core/progress.ts',
        { makeCreature, TEAM_MAX } = await import(/* @vite-ignore */ at),
        q = (window as unknown as W).__BS_QA__,
        j = q.journal();
      while (j.team.length < TEAM_MAX) j.team.push(makeCreature(j, 'cinderling', 10 + j.team.length, 'gift'));
      j.storage.push(makeCreature(j, 'dewfin', 22, 'gift'));
      q.give('seal_great', 1);
    });
    const had = await journal(),
      fresh = had.storage[0].uid;
    await page.keyboard.press('p');
    await t('storage').getByRole('button').first().click();
    await t('to-team').click();
    await inWindow(page, page.getByRole('dialog'));
    await t('swap-2').click();
    await expect.poll(async () => (await journal()).team.map(c => c.uid)).toEqual(had.team.map((c, i) => (i === 2 ? fresh : c.uid)));
    expect((await journal()).storage.map(c => c.uid)).toEqual([had.team[2].uid]);
    const c = (await journal()).team[2],
      next = c.known.find(m => !c.moves.includes(m))!;
    expect(c.moves).toHaveLength(4);
    await t(`known-${next}`).click();
    await inWindow(page, page.getByRole('dialog'));
    await t('forget-1').click();
    await expect.poll(async () => (await journal()).team[2].moves).toEqual(c.moves.map((m, i) => (i === 1 ? next : m)));
  });
