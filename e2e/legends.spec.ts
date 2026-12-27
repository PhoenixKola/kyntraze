import { test, expect, type Page } from '@playwright/test';
// Fracture Legends: real clicks and keys. The QA hook is used only to set up a position the test then plays.
type Q = { ctl: { state: Record<string, unknown> & { players: Record<string, unknown>[] }; load: (s: unknown) => void } };
const SHOTS = 'test-results/legends';
const ready = (page: Page) =>
  page.waitForSelector('[data-testid="lg-duel"][data-ready="1"], [data-testid="lg-result"]', { timeout: 60000 });
async function open(page: Page, url = '/?seed=4242') {
  await page.goto(url);
  await page.getByTestId('legends-button').click();
  await expect(page.getByTestId('lg-title')).toBeVisible();
  await page.getByTestId('lg-duel-open').click();
  await page.getByTestId('lg-deck-kai').click();
  await page.getByTestId('lg-start').click();
  await expect(page.getByTestId('lg-mulligan')).toBeVisible();
}
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('response', r => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
};

test('keyboard duel: mulligan, play, pass, skip, menu and leaving cleanly', async ({ page }) => {
  test.setTimeout(120000);
  const errors = watch(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?legacy=1');
  await page.evaluate(() => localStorage.clear());
  // find an opening that holds the one-cost unit and lets you act first
  for (let seed = 1; seed < 40; seed++) {
    await open(page, `/?seed=${seed}`);
    if ((await page.getByTestId('lg-open-n_walker').count()) && (await page.getByText('You hold the first attack.').count())) break;
  }
  await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled();
  await page.getByTestId('lg-mulligan-ok').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('lg-mulligan')).toHaveCount(0);
  await expect(page.locator('[data-testid^="lg-hand-"]')).toHaveCount(4);
  await ready(page);
  // pick it by number, choose a slot, confirm with Enter
  const cards = await page.locator('[data-testid^="lg-hand-"]').evaluateAll(list => list.map(e => e.getAttribute('data-testid')));
  const at = cards.indexOf('lg-hand-n_walker');
  expect(at).toBeGreaterThanOrEqual(0);
  await page.keyboard.press(String(at + 1));
  await page.getByTestId('lg-slot-0').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('lg-confirm')).toBeEnabled();
  await page.getByTestId('lg-confirm').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('lg-unit-0-0')).toBeVisible();
  await page.keyboard.press('s');
  await ready(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('lg-pause')).toBeVisible();
  await page.getByTestId('lg-pause-options').click();
  await page.getByTestId('lg-opt-speed').click();
  await page.getByTestId('lg-opt-speed-instant').click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('lg-pause')).toHaveCount(0);
  const round = await page.getByTestId('lg-duel').getAttribute('data-round');
  for (let i = 0; i < 12 && (await page.getByTestId('lg-duel').getAttribute('data-round')) === round; i++) {
    await ready(page);
    if ((await page.getByTestId('lg-duel').getAttribute('data-phase')) === 'block') await page.getByTestId('lg-confirm').click();
    else await page.keyboard.press('p');
    await page.waitForTimeout(350);
  }
  expect(await page.getByTestId('lg-duel').getAttribute('data-round')).not.toBe(round);
  await page.getByTestId('lg-menu').click();
  await page.getByTestId('lg-concede').click();
  await page.getByTestId('lg-concede').click();
  await expect(page.getByTestId('lg-result')).toHaveAttribute('data-outcome', 'lost');
  await page.getByTestId('lg-to-title').click();
  await expect(page.getByTestId('lg-title')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.getByTestId('lg-back').click();
  await expect(page.getByTestId('legends-button')).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('kyntraze-t')))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a response turns a predicted loss into survival', async ({ page }) => {
  test.setTimeout(120000);
  const errors = watch(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page);
  await page.waitForTimeout(600);
  await page.getByTestId('lg-mulligan-ok').click();
  await ready(page);
  await page.evaluate(() => {
    const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
      s = structuredClone(c.state) as Q['ctl']['state'];
    const unit = (iid: number, card: string, owner: number) => ({
      iid,
      card,
      owner,
      slot: 1,
      damage: 0,
      atk: 0,
      hp: 0,
      roundAtk: 0,
      roundHp: 0,
      keywords: card === 'ren_hammer' ? { breach: 'permanent' } : {},
      exhausted: owner === 1,
      relic: null,
      marks: {},
      guard: 0,
      form: 0,
      overdrive: false,
      progress: {},
      hurtBy: [],
      uses: {},
    });
    Object.assign(s.players[0], {
      core: 3,
      energy: 3,
      maxEnergy: 3,
      reserve: 0,
      hand: [{ iid: 900, card: 'kai_guard' }],
      units: [null, unit(701, 'n_walker', 0), null, null, null],
      field: null,
    });
    Object.assign(s.players[1], { energy: 0, hand: [], units: [null, unit(702, 'ren_hammer', 1), null, null, null], field: null });
    Object.assign(s, {
      revision: 500,
      round: 5,
      phase: 'block',
      priority: 0,
      token: 1,
      tokenUsed: true,
      initiator: 1,
      stack: [],
      attack: { side: 1, lanes: [{ attacker: 702, blocker: null, blocked: false }] },
    });
    c.load(s);
  });
  await expect(page.getByTestId('lg-core-0')).toContainText('LETHAL');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/save-1-lethal.png` });
  await page.getByTestId('lg-unit-1-1').click();
  await page.getByTestId('lg-unit-0-1').click();
  await expect(page.getByTestId('lg-core-0')).toContainText('LETHAL');
  await page.getByTestId('lg-confirm').click();
  await ready(page);
  await expect(page.getByTestId('lg-duel')).toHaveAttribute('data-phase', 'window');
  await page.getByTestId('lg-hand-kai_guard').click();
  await page.getByTestId('lg-unit-0-1').click();
  await page.screenshot({ path: `${SHOTS}/save-2-response.png` });
  await page.getByTestId('lg-confirm').click();
  await page.waitForSelector('[data-testid="lg-duel"][data-phase="main"][data-ready="1"]', { timeout: 60000 });
  await expect(page.getByTestId('lg-core-0')).toContainText('3');
  await expect(page.getByTestId('lg-result')).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/save-3-survived.png` });
  expect(errors).toEqual([]);
});

for (const [w, h] of [
  [960, 540],
  [640, 360],
]) {
  test(`title, rules and opening hand fit at ${w}x${h}`, async ({ page }) => {
    const errors = watch(page);
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?legacy=1');
    await page.getByTestId('legends-button').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/title-${w}.png` });
    for (const id of ['lg-duel-open', 'lg-library-open', 'lg-champions-open', 'lg-rules-open', 'lg-options-open', 'lg-back'])
      await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
    await page.getByTestId('lg-rules-open').click();
    await page.screenshot({ path: `${SHOTS}/rules-${w}.png` });
    await page.getByTestId('lg-panel-x').click();
    await page.getByTestId('lg-duel-open').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/decks-${w}.png` });
    for (const d of ['kai', 'ren', 'sora', 'vex']) {
      await page.getByTestId(`lg-deck-${d}`).scrollIntoViewIfNeeded();
      await expect(page.getByTestId(`lg-deck-${d}`)).toBeInViewport({ ratio: 0.6 });
    }
    await page.getByTestId('lg-panel-x').click();
    await page.getByTestId('lg-champions-open').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/champions-${w}.png` });
    await expect(page.getByTestId('lg-panel-x')).toBeInViewport({ ratio: 1 });
    await page.getByTestId('lg-panel-x').click();
    await page.getByTestId('lg-duel-open').click();
    await page.getByTestId('lg-deck-vex').click();
    await page.getByTestId('lg-start').click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${SHOTS}/opening-${w}.png` });
    await expect(page.getByTestId('lg-mulligan-ok')).toBeInViewport({ ratio: 1 });
    expect(errors).toEqual([]);
  });
}

test('?unlock=all shows its badge and writes only its own store', async ({ page }) => {
  await page.goto('/?unlock=all');
  await page.evaluate(() => localStorage.clear());
  await open(page, '/?unlock=all&seed=7');
  await page.getByTestId('lg-mulligan-ok').click();
  await ready(page);
  await page.getByTestId('lg-menu').click();
  await page.getByTestId('lg-leave').click();
  await expect(page.getByTestId('lg-unlocked')).toBeVisible();
  const keys = await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('kyntraze-legends')));
  expect(keys).toContain('kyntraze-legends-v1-unlockall');
  expect(keys.filter(k => !/-unlockall(\.bak)?$/.test(k))).toEqual([]);
});

test('the title shows all four champion chains with their conditions', async ({ page }) => {
  const errors = watch(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?legacy=1');
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-champions-open').click();
  for (const [hero, forms] of [
    ['kai', 3],
    ['ren', 2],
    ['sora', 2],
    ['vex', 2],
  ] as const) {
    await page.getByTestId(`lg-tab-${hero}`).click();
    await expect(page.getByTestId(`lg-chain-${hero}`).getByRole('radio')).toHaveCount(forms + 3);
    await expect(page.getByTestId(`lg-chain-${hero}_od`)).toBeVisible();
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${SHOTS}/b45/chain-${hero}.png` });
  }
  expect(errors).toEqual([]);
});

test('a mixed deck can be chosen and starts a duel with its art', async ({ page }) => {
  const errors = watch(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?seed=31');
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-duel-open').click();
  await expect(page.locator('.lm-box.pick')).toHaveCount(5); // five champion starters since B66 (Astra)
  await page.getByTestId('lg-dtab-mixed').click();
  await page.getByTestId('lg-deck-solar_ash').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/b46-decks.png` });
  await page.getByTestId('lg-practice').check();
  await page.getByTestId('lg-deck-solar_ash').click();
  await page.getByTestId('lg-start').click();
  await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 30000 });
  await page.screenshot({ path: `${SHOTS}/b46-opening.png` });
  await page.getByTestId('lg-mulligan-ok').click();
  await ready(page);
  await expect(page.locator('.lg-art.pending')).toHaveCount(0);
  expect(errors).toEqual([]);
});
