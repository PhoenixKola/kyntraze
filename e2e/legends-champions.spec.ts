import { test, expect, type Page } from '@playwright/test';
// Each champion grows and fuses in a real duel against the computer (the ?unlock=all showcase), using only on-screen controls.
const SHOTS = 'test-results/legends/b45';
const duel = (page: Page) => page.getByTestId('lg-duel');
const ready = (page: Page) =>
  page.waitForSelector('[data-testid="lg-duel"][data-ready="1"], [data-testid="lg-result"]', { timeout: 90000 });
const TOPS = { kai: 'kai_f3', ren: 'ren_f2', sora: 'sora_f2', vex: 'vex_f2' } as const;

/** opponents whose decks hold nothing that returns a champion to hand, and whom a player that never blocks outlives */
const OPPONENT = { kai: 'sora', ren: 'sora', sora: 'kai', vex: 'sora' } as const;
/** Plays a hand card into the first open slot (and a target if it asks). */
async function deploy(page: Page, card: string): Promise<boolean> {
  const held = page.locator(`[data-testid="lg-hand-${card}"][data-playable="1"]`);
  if (!(await held.count())) return false;
  await held.first().click();
  await page.locator('[data-testid^="lg-slot-"]').first().click();
  if (await page.getByTestId('lg-confirm').isDisabled()) await page.locator('.lg-unit.targetable').first().click();
  await page.getByTestId('lg-confirm').click();
  return true;
}

for (const hero of ['kai', 'ren', 'sora', 'vex'] as const) {
  test(`${hero}: summon, awaken to the highest form, fuse and watch the familiar return`, async ({ browser, baseURL }) => {
    test.setTimeout(240000);
    const context = await browser.newContext({
        baseURL,
        viewport: { width: 1280, height: 720 },
        recordVideo: { dir: 'test-results/pw/video', size: { width: 1280, height: 720 } },
      }),
      page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' || m.text().includes('[legends]')) errors.push(m.text());
    });
    page.on('response', r => {
      if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
    });
    await page.goto('/?unlock=all&seed=11');
    await page.getByTestId('legends-button').click();
    await page.getByTestId('lg-duel-open').click();
    await page.getByTestId('lg-opponent').click();
    await page.getByTestId(`lg-opponent-${OPPONENT[hero]}`).click();
    await page.getByTestId('lg-showcase').check();
    await page.getByTestId(`lg-deck-${hero}`).click();
    await page.getByTestId('lg-start').click();
    await expect(page.getByTestId('lg-showcase-note')).toBeVisible();
    await page.waitForTimeout(700);
    await page.getByTestId('lg-mulligan-ok').click();
    const champion = page.locator(`[data-testid^="lg-unit-0-"][data-card="${hero}_champion"]`),
      fused = page.getByTestId('lg-fused-0');
    let merged = false,
      returned = false,
      shot = '';
    for (let step = 0; step < 80 && !returned; step++) {
      await ready(page);
      if (await page.getByTestId('lg-result').count()) break;
      const form = (await champion.count()) ? await champion.getAttribute('data-form') : '';
      if (form && form !== shot) {
        shot = form;
        if (form === `${hero}_champion`) await expect(page.getByTestId('lg-tracker-0').locator('> b')).toHaveText('READY');
        await page.screenshot({ path: `${SHOTS}/${hero}-${form}.png` });
      }
      if (merged && !(await fused.count())) {
        returned = true;
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${SHOTS}/${hero}-returned.png` });
        break;
      }
      if ((await duel(page).getAttribute('data-phase')) !== 'main') {
        await page.getByTestId((await page.getByTestId('lg-pass').count()) ? 'lg-pass' : 'lg-confirm').click();
        await page.waitForTimeout(250);
        continue;
      }
      if (!form && (await deploy(page, `${hero}_champion`))) continue;
      const beastOut = await page.locator(`[data-testid^="lg-unit-0-"][data-card="${hero}_beast"]`).count();
      if (form && !beastOut && !merged && (await deploy(page, `${hero}_beast`))) continue;
      if (await page.getByTestId('lg-awaken').count()) {
        await page.keyboard.press('w');
        await page.getByTestId('lg-confirm').click();
        await page.waitForTimeout(1000);
        await page.screenshot({ path: `${SHOTS}/${hero}-awakening-${step}.png` });
        continue;
      }
      if (await page.getByTestId('lg-fuse').count()) {
        expect(form).toBe(TOPS[hero]);
        await page.getByTestId('lg-fuse').click();
        await page.getByTestId('lg-confirm').click();
        merged = true;
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${SHOTS}/${hero}-merging.png` });
        await ready(page);
        await expect(fused).toBeVisible();
        await expect(champion).toHaveAttribute('data-form', `${hero}_od`);
        await page.screenshot({ path: `${SHOTS}/${hero}-overdrive.png` });
        continue;
      }
      await page.getByTestId('lg-pass').click();
      await page.waitForTimeout(250);
    }
    expect(merged, 'fused').toBe(true);
    expect(returned, 'familiar returned').toBe(true);
    await expect(champion, 'the champion survived').toHaveAttribute('data-form', TOPS[hero]);
    await expect(page.locator(`[data-testid^="lg-unit-0-"][data-card="${hero}_beast"]`)).toHaveCount(1);
    await page.getByTestId('lg-tracker-0').click();
    await expect(page.getByTestId('lg-chain-modal')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/${hero}-chain-in-duel.png` });
    await page.getByTestId('lg-chain-x').click();
    expect(errors).toEqual([]);
    const video = page.video();
    await context.close();
    await video?.saveAs(`${SHOTS}/${hero}-duel.webm`);
  });
}
