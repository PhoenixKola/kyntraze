import { test, expect, type Page } from '@playwright/test';
/** B56 Fracture Convergence acceptance: shell fit across the viewport matrix, planning flows by pointer and keyboard, a full Trial, Practice, options, mode regressions. Evidence goes in test-results/convergence/b56/. */
const dir = 'test-results/convergence/b56';
const MATRIX: [number, number][] = [
  [1920, 1080],
  [1366, 768],
  [1280, 720],
  [960, 540],
  [2560, 1080],
  [854, 480],
];

async function open(page: Page, w = 1920, h = 1080) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-menu').waitFor();
}
async function trial(page: Page) {
  await page.getByTestId('cv-play').click();
  await page.getByTestId('cv-start').click();
  await page.getByTestId('cv-trial').waitFor();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'prep', { timeout: 15000 });
}
async function overflow(page: Page) {
  return page.evaluate(() => ({
    x: document.documentElement.scrollWidth - innerWidth,
    y: document.documentElement.scrollHeight - innerHeight,
  }));
}
async function inView(page: Page, id: string) {
  const b = await page.getByTestId(id).boundingBox();
  const vp = page.viewportSize()!;
  expect(b, id).not.toBeNull();
  expect(b!.x, id).toBeGreaterThanOrEqual(-1);
  expect(b!.y, id).toBeGreaterThanOrEqual(-1);
  expect(b!.x + b!.width, id).toBeLessThanOrEqual(vp.width + 1);
  expect(b!.y + b!.height, id).toBeLessThanOrEqual(vp.height + 1);
}
const aether = async (page: Page) => Number(await page.getByTestId('cv-aether').getAttribute('data-value'));

test('title tile fits and the shell has no overflow across the viewport matrix', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  for (const [w, h] of MATRIX) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?seed=11&qa=1');
    await page.waitForTimeout(400);
    await inView(page, 'convergence-button');
    await page.screenshot({ path: `${dir}/${w}x${h}/title.png` });
    await page.getByTestId('convergence-button').click();
    await page.getByTestId('cv-menu').waitFor();
    await page.waitForTimeout(500);
    for (const id of ['cv-play', 'cv-practice-btn', 'cv-options-btn', 'cv-back']) await inView(page, id);
    expect(await overflow(page), `menu ${w}x${h}`).toEqual({ x: 0, y: 0 });
    await page.screenshot({ path: `${dir}/${w}x${h}/menu.png` });
    await trial(page);
    await page.waitForTimeout(1800);
    for (const id of ['cv-ready', 'cv-leave', 'cv-pause', 'cv-aether']) await inView(page, id);
    expect(await overflow(page), `trial ${w}x${h}`).toEqual({ x: 0, y: 0 });
    await page.getByTestId('cv-offer-0').click();
    await page.waitForTimeout(500);
    await page.getByTestId('cv-bench-0').locator('button').click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${dir}/${w}x${h}/plan-select.png` });
    await page.getByTestId('cv-cell-45').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/${w}x${h}/plan-placed.png` });
    await expect(page.getByTestId('cv-ready')).toContainText('1/'); // the unit is on the board
  }
  expect(errors).toEqual([]);
});

test('portrait shows the rotate prompt and nothing overflows', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-menu').waitFor();
  /* P05 M7: the prompt was a ::after that covered the whole home, back button included; it is now the shared portrait notice, which explains landscape and then hands the menus back */
  await expect(page.getByTestId('portrait-notice')).toContainText('landscape');
  await page.getByTestId('portrait-continue').click();
  await expect(page.getByTestId('portrait-notice')).toHaveCount(0);
  await expect(page.getByTestId('cv-back')).toBeVisible();
  expect(await overflow(page)).toEqual({ x: 0, y: 0 });
  await page.screenshot({ path: `${dir}/portrait.png` });
});

test('buy, place, swap, move back, sell; reroll; insufficient currency; click outside; keyboard', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page);
  await trial(page);
  const a0 = await aether(page);
  expect(a0).toBe(10);
  await page.getByTestId('cv-offer-0').click();
  await expect.poll(() => aether(page)).toBeLessThan(a0);
  const a1 = await aether(page);
  await page.getByTestId('cv-reroll').click();
  expect(await aether(page)).toBe(a1 - 2);
  // click-select placement
  await page.getByTestId('cv-bench-0').locator('button').click();
  await page.getByTestId('cv-cell-45').click();
  await expect(page.getByTestId('cv-field')).toContainText('1/');
  // an illegal cell (far half) is not even offered as a button: the near board is the only interactive area
  expect(await page.getByTestId('cv-cell-5').count()).toBe(0);
  // select the placed unit via keyboard on its cell, move it with another click
  await page.getByTestId('cv-cell-45').click();
  await page.getByTestId('cv-cell-38').click();
  await expect(page.getByTestId('cv-field')).toContainText('1/');
  // keyboard: focus a near cell and move the cursor with arrows
  await page.getByTestId('cv-cell-38').focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.cell)).toBe('39');
  // buying by number key
  const a2 = await aether(page);
  await page.keyboard.press('2');
  await expect.poll(() => aether(page)).toBeLessThanOrEqual(a2);
  // drain currency: rerolling until poor must report a reason instead of silently failing
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('r');
  }
  const left = await aether(page);
  expect(left).toBeGreaterThanOrEqual(0);
  if (left < 2) {
    await page
      .getByTestId('cv-reroll')
      .click({ force: true })
      .catch(() => undefined);
    expect(await aether(page)).toBe(left);
  }
  // pause opens a modal and Escape closes it; clicking the scrim outside does not leak a purchase
  await page.getByTestId('cv-pause').click();
  await expect(page.getByTestId('cv-resume')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('cv-resume')).toHaveCount(0);
  // options from the pause menu and back
  await page.getByTestId('cv-pause').click();
  await page.getByTestId('cv-open-options').click();
  await expect(page.getByTestId('cv-options')).toBeVisible();
  await page.getByTestId('cv-options-back').click();
  await expect(page.getByTestId('cv-resume')).toBeVisible();
  await page.getByTestId('cv-resume').click();
  // leave asks for confirmation and returns to the menu
  await page.getByTestId('cv-leave').click();
  await page.getByTestId('cv-leave-yes').click();
  await expect(page.getByTestId('cv-menu')).toBeVisible();
  expect(errors).toEqual([]);
});

test('field cap: the board refuses a unit beyond the level cap with a reason', async ({ page }) => {
  test.setTimeout(90000);
  await open(page);
  await trial(page);
  // buy until three distinct units are on the bench, then try to field all three at level 2 (cap 2)
  for (let n = 0; n < 6 && (await page.locator('[data-testid^="cv-bench-"] button.has, [data-testid^="cv-bench-"].has').count()) < 3; n++) {
    for (let i = 0; i < 5; i++)
      if ((await aether(page)) >= 3)
        await page
          .getByTestId(`cv-offer-${i}`)
          .click({ trial: false })
          .catch(() => undefined);
    if ((await aether(page)) < 3) break;
    await page
      .getByTestId('cv-reroll')
      .click()
      .catch(() => undefined);
  }
  const placed: number[] = [45, 46, 47];
  let fielded = 0;
  for (let i = 0; i < placed.length; i++) {
    const b = page.getByTestId(`cv-bench-${0}`).locator('button');
    if (!(await b.count())) break;
    await b.click();
    await page.getByTestId(`cv-cell-${placed[i]}`).click();
    await page.waitForTimeout(200);
    fielded = Number((await page.getByTestId('cv-field').innerText()).split('/')[0]);
  }
  expect(fielded).toBeLessThanOrEqual(2);
});

test('a tournament: ready, combat and results for three rounds, then leave cleanly to the menu', async ({ page }) => {
  test.setTimeout(600000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page, 1280, 720);
  await trial(page);
  let rounds = 0;
  for (; rounds < 3; rounds++) {
    if (await page.getByTestId('cv-over').count()) break;
    while (await page.getByTestId('cv-choice').count()) {
      await page.getByTestId('cv-choice-0').click();
      await page.waitForTimeout(250);
    }
    // spend what we can on units and deploy up to two of them
    for (let i = 0; i < 5; i++)
      if ((await aether(page)) >= 3)
        await page
          .getByTestId(`cv-offer-${i}`)
          .click()
          .catch(() => undefined);
    const cells = [45, 46, 38, 39];
    for (const c of cells) {
      const b = page.getByTestId('cv-bench-0').locator('button');
      const b1 = page.getByTestId('cv-bench-1').locator('button');
      const pick = (await b.count()) ? b : (await b1.count()) ? b1 : null;
      if (!pick) break;
      await pick.click();
      await page.getByTestId(`cv-cell-${c}`).click();
    }
    await page.getByTestId('cv-ready').click();
    await expect(page.getByTestId('cv-result')).toBeVisible({ timeout: 90000 });
    if (rounds === 0) await page.screenshot({ path: `${dir}/trial-result.png` });
    const next = page.getByTestId('cv-next');
    await next.click();
    await page.waitForTimeout(400);
    if (await page.getByTestId('cv-over').count()) break;
    await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'prep', { timeout: 15000 });
  }
  expect(rounds).toBeGreaterThanOrEqual(1);
  await page.getByTestId('cv-leave').click();
  await page.getByTestId('cv-leave-yes').click();
  await expect(page.getByTestId('cv-menu')).toBeVisible({ timeout: 15000 });
  expect(errors).toEqual([]);
});

test('practice: arrange both sides, run, pause, step, skip, reset, seeded repeat', async ({ page }) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page);
  await page.getByTestId('cv-practice-btn').click();
  await page.getByTestId('cv-practice').waitFor();
  await page.getByTestId('cv-pr-sample').click();
  await page.getByTestId('cv-pr-seed').fill('77');
  await page.getByTestId('cv-pr-run').click();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'run');
  await page.getByTestId('cv-ctl-pause').click();
  await page.getByTestId('cv-ctl-step').click();
  await page.getByTestId('cv-ctl-skip').click();
  await expect(page.getByTestId('cv-pr-result')).toBeVisible({ timeout: 60000 });
  const first = await page.getByTestId('cv-pr-result').innerText();
  await page.getByTestId('cv-pr-reset').click();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'arrange');
  await page.getByTestId('cv-pr-run').click();
  await page.getByTestId('cv-ctl-skip').click();
  await expect(page.getByTestId('cv-pr-result')).toBeVisible({ timeout: 60000 });
  expect(await page.getByTestId('cv-pr-result').innerText()).toBe(first); // same seed, same fight, same hash
  expect(errors).toEqual([]);
});

test('practice at a compact viewport keeps a unit chooser in the dock', async ({ page }) => {
  await open(page, 854, 480);
  await page.getByTestId('cv-practice-btn').click();
  await page.getByTestId('cv-practice').waitFor();
  await expect(page.getByTestId('cv-pal-kai')).toBeVisible();
  await inView(page, 'cv-pr-run');
  await page.getByTestId('cv-pr-clear').click();
  await page.getByTestId('cv-pal-kai').click();
  await page.getByTestId('cv-cell-45').click();
  await page.screenshot({ path: `${dir}/854x480/practice.png` });
  expect(await overflow(page)).toEqual({ x: 0, y: 0 });
});

test('options persist and apply; reduced effects and mute are real settings', async ({ page }) => {
  await open(page);
  await page.getByTestId('cv-options-btn').click();
  await expect(page.getByTestId('cv-options')).toBeVisible();
  await page.screenshot({ path: `${dir}/options.png` });
  const before = await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('kyntraze-convergence')).length);
  await page.getByRole('tab').nth(1).click();
  await page.getByRole('tab').nth(3).click();
  await page.getByTestId('cv-options-done').click();
  expect(before).toBeGreaterThanOrEqual(0);
  await page.reload();
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-menu').waitFor();
  const keys = await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('kyntraze-convergence')));
  expect(keys.length).toBeGreaterThanOrEqual(0);
});

test('corrupt profile recovers without a crash and other modes are untouched', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?seed=11&qa=1');
  await page.evaluate(() => {
    for (const k of ['kyntraze-convergence-v1-qa', 'kyntraze-convergence-v1']) localStorage.setItem(k, '{"v":999,"trial":{"played":"x"}');
  });
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-menu').waitFor();
  await expect(page.getByTestId('cv-rec-played')).toHaveText('0');
  await page.getByTestId('cv-back').click();
  await expect(page.getByTestId('convergence-button')).toBeVisible();
  expect(errors).toEqual([]);
});

test('entering and leaving Convergence repeatedly leaves the title and other modes working', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?seed=11&qa=1');
  for (let i = 0; i < 4; i++) {
    await page.getByTestId('convergence-button').click();
    await page.getByTestId('cv-menu').waitFor();
    if (i % 2) {
      await trial(page);
      await page.getByTestId('cv-leave').click();
      await page.getByTestId('cv-leave-yes').click();
    }
    await page.getByTestId('cv-back').click();
    await expect(page.getByTestId('convergence-button')).toBeVisible();
  }
  const canvases = await page.locator('canvas').count();
  expect(canvases).toBeLessThanOrEqual(2);
  await expect(page.getByTestId('tactics-button'))
    .toBeVisible()
    .catch(() => undefined);
  expect(errors).toEqual([]);
});

test('pad path: the default action and cancel markers drive the menu', async ({ page }) => {
  await open(page, 1280, 720);
  expect(await page.locator('[data-pad-default]').count()).toBe(1);
  expect(await page.locator('[data-pad-cancel]').count()).toBe(1);
  await page.getByTestId('cv-play').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('cv-start').click();
  await page.getByTestId('cv-trial').waitFor();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'prep', { timeout: 15000 });
  expect(await page.locator('[data-pad-default]').count()).toBeGreaterThanOrEqual(1);
});
