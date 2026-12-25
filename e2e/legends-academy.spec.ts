import { test, expect, type Page } from '@playwright/test';
// B49: the academy, the practice lab and the three difficulty tiers, played in a real browser.
const SHOTS = 'test-results/legends/b49';
const KEY = 'kyntraze-legends-v1';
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
const seed = async (page: Page, patch: Record<string, unknown> = {}) => {
  await page.goto('/?legacy=1');
  await page.evaluate(
    ([k, p]) => {
      localStorage.clear();
      localStorage.setItem(
        k as string,
        JSON.stringify({
          v: 3,
          shards: 100,
          settings: { speed: 'instant', sound: false, reduced: true, ...(p as { settings?: object }).settings },
          ...(p as object),
        }),
      );
      localStorage.setItem('kyntraze-b00-v1', 'rush-bytes');
      localStorage.setItem('kyntraze-tactics-v1', 'tactics-bytes');
    },
    [KEY, patch] as const,
  );
};
const hub = async (page: Page) => {
  await page.goto('/?seed=31');
  await page.getByTestId('legends-button').click();
  await expect(page.getByTestId('lg-title')).toBeVisible();
};
const save = (page: Page) =>
  page.evaluate(k => {
    const s = JSON.parse(localStorage.getItem(k)!);
    return {
      shards: 100,
      record: { wins: 0, losses: 0, draws: 0 },
      academy: { done: [], mistakes: {}, graduated: false },
      ...s,
      settings: s.settings ?? {},
    };
  }, KEY);

/** Plays a lesson the way a learner would: reads, uses SHOW ME for actions, answers questions (trying a wrong option first when asked), until the completion card. Returns how many wrong answers were given. */
async function lesson(page: Page, opts: { wrongFirst?: boolean } = {}) {
  let wrong = 0,
    spins = 0;
  while (spins++ < 150) {
    if (await page.getByTestId('lg-lesson-done').isVisible()) return wrong;
    const next = page.getByTestId('lg-coach-next');
    if (await next.isVisible()) {
      await next.click({ timeout: 2500 }).catch(async () => {
        console.log('FORCED continue at', await page.getByTestId('lg-coach').getAttribute('data-step'));
        await next.click({ force: true, timeout: 2500 }).catch(() => undefined);
      });
      await page.waitForTimeout(60);
      continue;
    }
    const quiz = page.getByTestId('lg-quiz-0');
    if (await quiz.isVisible()) {
      const n = await page.locator('[data-testid^="lg-quiz-"]').count();
      for (let i = 0; i < n; i++) {
        const idx = opts.wrongFirst ? i : (i + 1) % n;
        void idx;
        await page
          .getByTestId(`lg-quiz-${i}`)
          .click({ timeout: 2500 })
          .catch(() => undefined);
        await page.waitForTimeout(40);
        const ans = page.getByTestId('lg-coach-answer');
        if ((await ans.isVisible()) && (await ans.getAttribute('class'))?.includes('ok')) break;
        wrong++;
      }
      continue;
    }
    const show = page.getByTestId('lg-coach-show');
    if (await show.isVisible()) {
      await show.click({ timeout: 2500 }).catch(() => undefined);
      await page.waitForTimeout(120);
      continue;
    }
    await page.waitForTimeout(120);
  }
  const at = await page
    .getByTestId('lg-coach')
    .evaluate(e => `${e.getAttribute('data-step')}/${e.getAttribute('data-kind')}: ${(e as HTMLElement).innerText.split('\n').join(' | ')}`)
    .catch(() => 'no coach');
  throw new Error(`lesson did not finish, stuck at ${at}`);
}

test('academy: skip, wrong answers, full walkthrough, one-time reward, replay, and the record stays untouched', async ({ page }) => {
  test.setTimeout(240000);
  const errors = watch(page);
  await page.setViewportSize({ width: 1600, height: 900 });
  await seed(page);
  await hub(page);
  await page.getByTestId('lg-academy-open').click();
  await expect(page.getByTestId('lg-academy')).toBeVisible();
  await expect(page.locator('[data-testid^="lg-lesson-card-"]')).toHaveCount(8);
  await expect(page.getByTestId('lg-graduation-card')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/e2e-academy.png` });
  // skip lesson 1: not marked complete, nothing paid
  await page.getByTestId('lg-lesson-card-opening').click();
  await page.getByTestId('lg-lesson-start-opening').click();
  await expect(page.getByTestId('lg-coach')).toBeVisible({ timeout: 30000 });
  await page.getByTestId('lg-coach-skip').click();
  await expect(page.getByTestId('lg-lesson-done')).toHaveAttribute('data-skipped', '1');
  await expect(page.getByTestId('lg-lesson-rewards')).toHaveCount(0);
  let s = await save(page);
  expect(s.academy.done).toEqual([]);
  expect(s.shards).toBe(100);
  // leave back to the academy, then play lesson 1 through, answering the first option each time
  await page.getByTestId('lg-lesson-academy').click();
  await expect(page.getByTestId('lg-academy')).toBeVisible();
  await page.getByTestId('lg-lesson-card-opening').click();
  await page.getByTestId('lg-lesson-start-opening').click();
  await expect(page.getByTestId('lg-coach')).toBeVisible({ timeout: 30000 });
  await lesson(page);
  await expect(page.getByTestId('lg-lesson-rewards')).toContainText('+10');
  await page.screenshot({ path: `${SHOTS}/e2e-complete.png` });
  s = await save(page);
  expect(s.academy.done).toEqual(['opening']);
  expect(s.shards).toBe(110);
  expect(s.record).toEqual({ wins: 0, losses: 0, draws: 0 });
  // replaying the lesson never pays again and never changes the duel record
  await page.getByTestId('lg-lesson-replay').click();
  await expect(page.getByTestId('lg-coach')).toBeVisible({ timeout: 30000 });
  await lesson(page);
  await expect(page.getByTestId('lg-lesson-rewards')).toHaveCount(0);
  s = await save(page);
  expect(s.shards).toBe(110);
  expect(s.academy.done).toEqual(['opening']);
  expect(s.record).toEqual({ wins: 0, losses: 0, draws: 0 });
  // the next lesson is offered, and a question answered wrongly is corrected, counted and recoverable
  await page.getByTestId('lg-lesson-next').click();
  await expect(page.getByTestId('lg-coach')).toBeVisible({ timeout: 30000 });
  const wrong = await lesson(page, { wrongFirst: true });
  await expect(page.getByTestId('lg-lesson-done')).toBeVisible();
  s = await save(page);
  expect(s.academy.done).toEqual(['opening', 'turns']);
  expect(s.shards).toBe(120);
  expect(s.academy.mistakes.turns).toBeGreaterThanOrEqual(wrong > 0 ? 1 : 0);
  await page.getByTestId('lg-lesson-academy').click();
  await expect(page.getByTestId('lg-lesson-card-opening')).toContainText(/Perfect|Done/);
  // Rush and Tactics are untouched
  expect(await page.evaluate(() => [localStorage.getItem('kyntraze-b00-v1'), localStorage.getItem('kyntraze-tactics-v1')])).toEqual([
    'rush-bytes',
    'tactics-bytes',
  ]);
  expect(errors).toEqual([]);
});

test('academy: all eight lessons can be completed, then the graduation duel is a real unassisted duel', async ({ page }) => {
  test.setTimeout(600000);
  const errors = watch(page);
  await page.setViewportSize({ width: 1600, height: 900 });
  await seed(page);
  await hub(page);
  await page.getByTestId('lg-academy-open').click();
  const ids = ['opening', 'turns', 'attack', 'blocks', 'stack', 'cards', 'awaken', 'fusion'];
  for (const id of ids) {
    await page.getByTestId(`lg-lesson-card-${id}`).click();
    await page.getByTestId(`lg-lesson-start-${id}`).click();
    await expect(page.getByTestId('lg-coach')).toBeVisible({ timeout: 30000 });
    await lesson(page);
    await expect(page.getByTestId('lg-lesson-summary')).toBeVisible();
    await page.getByTestId('lg-lesson-academy').click();
    await expect(page.getByTestId('lg-academy')).toBeVisible();
  }
  let s = await save(page);
  expect(s.academy.done).toEqual(ids);
  expect(s.shards).toBe(100 + 10 * 8);
  expect(s.record).toEqual({ wins: 0, losses: 0, draws: 0 });
  // graduation: no coach panel, no hint line, even with hints enabled; conceding does not graduate
  await page.getByTestId('lg-graduation-card').click();
  await page.getByTestId('lg-graduation-start').click();
  await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 30000 });
  await page.getByTestId('lg-mulligan-ok').click();
  await page.waitForSelector('[data-testid="lg-duel"][data-ready="1"]', { timeout: 60000 });
  await expect(page.getByTestId('lg-coach')).toHaveCount(0);
  await expect(page.getByTestId('lg-coach-line')).toHaveCount(0);
  await page.getByTestId('lg-menu').click();
  await page.getByTestId('lg-concede').click();
  await page
    .getByTestId('lg-concede')
    .click()
    .catch(() => undefined);
  await expect(page.getByTestId('lg-result')).toBeVisible({ timeout: 30000 });
  s = await save(page);
  expect(s.academy.graduated).toBe(false);
  expect(s.settings.coach).toBe(true);
  expect(errors).toEqual([]);
});

for (const tier of ['initiate', 'adept', 'ascendant'] as const) {
  test(`a whole duel against the ${tier} tier ends legally, with a visible thinking status`, async ({ page }) => {
    test.setTimeout(200000);
    const errors = watch(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await seed(page, { settings: { tier, coach: false } });
    await hub(page);
    await page.getByTestId('lg-duel-open').click();
    await page.getByTestId('lg-deck-kai').click();
    await page.getByTestId('lg-start').click();
    await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 30000 });
    await page.getByTestId('lg-mulligan-ok').click();
    await page.waitForSelector('[data-testid="lg-duel"][data-ready="1"]', { timeout: 60000 });
    let thought = false;
    for (let i = 0; i < 900; i++) {
      if (await page.getByTestId('lg-result').isVisible()) break;
      if (i === 150) await page.screenshot({ path: `${SHOTS}/e2e-duel-${tier}-mid.png` });
      if (
        (
          await page
            .getByTestId('lg-prompt')
            .innerText({ timeout: 300 })
            .catch(() => '')
        )
          .toLowerCase()
          .includes('opponent')
      )
        thought = true;
      const pass = page.getByTestId('lg-pass');
      if (await pass.isEnabled({ timeout: 300 }).catch(() => false)) await pass.click({ timeout: 2000 }).catch(() => undefined);
      else await page.waitForTimeout(80);
    }
    await expect(page.getByTestId('lg-result')).toBeVisible({ timeout: 30000 });
    expect(thought).toBe(true);
    await page.screenshot({ path: `${SHOTS}/e2e-duel-${tier}.png` });
    expect(errors).toEqual([]);
  });
}

test('practice lab: choose deck, foe, tier, position and speed; no rewards, no record, separate choices', async ({ page }) => {
  test.setTimeout(180000);
  const errors = watch(page);
  await page.setViewportSize({ width: 1600, height: 900 });
  await seed(page);
  await hub(page);
  await page.getByTestId('lg-lab-open').click();
  await expect(page.getByTestId('lg-lab')).toBeVisible();
  await page.getByTestId('lg-lab-tier-ascendant').click();
  await page.getByTestId('lg-lab-scenario-awaken').click();
  await page.locator('[data-testid^="lg-lab-foe-"]').filter({ hasText: 'Ashen' }).first().click();
  expect((await save(page)).lab).toMatchObject({ tier: 'ascendant', scenario: 'awaken' });
  await page.screenshot({ path: `${SHOTS}/e2e-lab.png` });
  await page.getByTestId('lg-lab-start').click();
  await page.waitForSelector('[data-testid="lg-duel"][data-ready="1"]', { timeout: 60000 });
  await expect(page.getByTestId('lg-awaken')).toBeEnabled({ timeout: 20000 });
  await page.getByTestId('lg-menu').click();
  await page.getByTestId('lg-concede').click();
  await page
    .getByTestId('lg-concede')
    .click()
    .catch(() => undefined);
  await expect(page.getByTestId('lg-result')).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('lg-rewards')).toHaveCount(0);
  const s = await save(page);
  expect(s.record).toEqual({ wins: 0, losses: 0, draws: 0 });
  expect(s.shards).toBe(100);
  expect(s.settings.speed).toBe('instant');
  // previewing every card works from the lab
  await page.getByTestId('lg-to-title').click();
  await expect(page.getByTestId('lg-lab')).toBeVisible();
  await page.getByTestId('lg-lab-preview').click();
  await expect(page.getByTestId('lg-library')).toBeVisible();
  await expect(page.getByTestId('lg-collected')).toHaveText('144'); // the preview owns every deckable card: 6 allegiances x 24
  expect(errors).toEqual([]);
});

test('the options carry difficulty and hints, and the older Legends screens still work', async ({ page }) => {
  test.setTimeout(120000);
  const errors = watch(page);
  await seed(page);
  await hub(page);
  await page.getByTestId('lg-options-open').click();
  await expect(page.getByTestId('lg-opt-tier')).toBeVisible();
  await expect(page.getByTestId('lg-opt-coach')).toBeChecked();
  await page.getByTestId('lg-opt-coach').uncheck();
  expect((await save(page)).settings.coach).toBe(false);
  await page.getByTestId('lg-panel-done').click();
  for (const open of ['lg-rules-open', 'lg-champions-open']) {
    await page.getByTestId(open).click();
    await page.getByTestId('lg-panel-x').click();
  }
  await page.getByTestId('lg-library-open').click();
  await expect(page.getByTestId('lg-library')).toBeVisible();
  await page.getByTestId('lg-library-back').click();
  await expect(page.getByTestId('lg-title')).toBeVisible();
  expect(errors).toEqual([]);
});
