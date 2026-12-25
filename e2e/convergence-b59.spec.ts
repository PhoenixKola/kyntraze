import { test, expect, type Page } from '@playwright/test';
/** B59: home, setup, Academy, records and a full tournament driven through the real UI. Evidence stays in test-results/convergence/b59/. */
const dir = 'test-results/convergence/b59';
test.use({ viewport: { width: 1600, height: 900 } });
const errs = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', x => e.push(String(x)));
  page.on('console', m => {
    if (m.type() === 'error' && !/WebSocket|favicon/.test(m.text())) e.push(m.text());
  });
  return e;
};
const open = async (page: Page, q = '?qa=1&seed=77') => {
  await page.goto(`/${q}`);
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-menu').waitFor();
};

test('home, setup, academy hub, records and compendium render', async ({ page }) => {
  const e = errs(page);
  await open(page);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${dir}/home.png` });
  await page.getByTestId('cv-play').click();
  await page.getByTestId('cv-setup').waitFor();
  await page.getByTestId('cv-adv').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/setup.png` });
  await page.getByTestId('cv-setup-back').click();
  await page.getByTestId('cv-academy-btn').click();
  await page.getByTestId('cv-academy').waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/academy.png` });
  await page.getByTestId('cv-lesson-recruit').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dir}/academy-intro.png` });
  await page.getByTestId('cv-academy-back').click();
  await page.getByTestId('cv-records-btn').click();
  await page.getByTestId('cv-records').waitFor();
  for (const t of ['Overview', 'History', 'Badges', 'Cosmetics', 'Save file']) {
    await page.getByRole('tab', { name: new RegExp(t) }).click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${dir}/records-${t.toLowerCase()}.png` });
  }
  expect(e).toEqual([]);
});

/** Plays the human seat through the real UI: buys what is affordable, fields bench units, picks the first reward, readies, skips fights. */
async function drive(page: Page, opts: { maxMs: number; skip: boolean; onRound?: (round: number) => Promise<void> }) {
  page.setDefaultTimeout(2500);
  const t0 = Date.now();
  let lastRound = 0;
  const cells = [38, 37, 39, 36, 40, 31, 30, 32, 29, 33, 41, 35, 34, 28];
  while (Date.now() - t0 < opts.maxMs) {
    if (
      await page
        .getByTestId('cv-over')
        .isVisible()
        .catch(() => false)
    )
      return 'over';
    const phase = await page
      .getByTestId('cv-phase')
      .getAttribute('data-phase')
      .catch(() => null);
    if (process.env.B59_LOG)
      console.log(
        `${Math.round((Date.now() - t0) / 1000)}s phase=${phase} round=${await page
          .getByTestId('cv-round')
          .textContent()
          .catch(() => '?')}`,
      );
    if (
      await page
        .getByTestId('cv-choice')
        .isVisible()
        .catch(() => false)
    ) {
      await page
        .getByTestId('cv-choice-0')
        .click()
        .catch(() => {});
      continue;
    }
    if (
      await page
        .getByTestId('cv-out')
        .isVisible()
        .catch(() => false)
    ) {
      await page
        .getByTestId('cv-out-skip')
        .click()
        .catch(() => {});
      continue;
    }
    if (phase === 'prep') {
      const round = Number(await page.getByTestId('cv-round').textContent());
      if (round !== lastRound) {
        lastRound = round;
        await opts.onRound?.(round);
      }
      const L = (m: string) => {
        if (process.env.B59_LOG) console.log(`  ${Math.round((Date.now() - t0) / 1000)}s ${m}`);
      };
      for (let i = 0; i < 5; i++) {
        const o = page.getByTestId(`cv-offer-${i}`);
        if ((await o.getAttribute('aria-disabled').catch(() => 'true')) !== 'true' && (await o.getAttribute('data-def'))) {
          await o.click().catch(() => {});
          await page.waitForTimeout(40);
          if (
            await page
              .getByTestId('cv-choice')
              .isVisible()
              .catch(() => false)
          )
            break;
        }
      }
      L('bought');
      for (let b = 0; b < 9; b++) {
        const fm = /(\d+)\/(\d+) FIELDED/.exec(
          (await page
            .getByTestId('cv-ready')
            .textContent()
            .catch(() => '')) ?? '',
        );
        if (fm && fm[1] === fm[2]) break;
        const slot = page.getByTestId(`cv-bench-${b}`);
        if (!(await slot.count())) break;
        if (!(await slot.getAttribute('class'))?.includes('has')) continue;
        await slot
          .locator('button')
          .click({ force: true })
          .catch(err => L(`bench click fail ${String(err).slice(0, 300)}`));
        let tries = 0;
        for (const c of cells) {
          if (tries++ > 3) break;
          const cell = page.getByTestId(`cv-cell-${c}`);
          if (!(await cell.count())) continue;
          await cell.click({ force: true, timeout: 1500 }).catch(err => L(`cell ${c} fail ${String(err).slice(0, 400)}`));
          L(`cell ${c} done`);
          await page.waitForTimeout(60);
          if (!(await (await slot.getAttribute('class'))?.includes('has'))) break;
        }
      }
      L('placed');
      await page
        .getByTestId('cv-ready')
        .click()
        .catch(() => {});
      await page.waitForTimeout(150);
    } else if (phase === 'combat' || phase === 'replay') {
      if (opts.skip)
        await page
          .getByTestId('cv-ctl-skip')
          .click({ timeout: 1500 })
          .catch(() => {});
      else await page.waitForTimeout(500);
    } else if (phase === 'result') {
      await page
        .getByTestId('cv-next')
        .click({ timeout: 1500 })
        .catch(() => {});
    } else await page.waitForTimeout(200);
  }
  return 'timeout';
}

for (const diff of ['initiate', 'adept', 'ascendant'] as const)
  test(`full real tournament vs ${diff}`, async ({ page }) => {
    if (process.env.B59_SHORT) test.setTimeout(100000);
    test.setTimeout(1500000);
    const e = errs(page);
    await open(page, `?qa=1&seed=${diff === 'initiate' ? 101 : diff === 'adept' ? 102 : 103}`);
    await page.getByTestId('cv-play').click();
    await page.getByTestId(`cv-diff-${diff}`).click();
    await page.getByTestId('cv-start').click();
    await page.getByTestId('cv-phase').waitFor();
    const r = await drive(page, {
      maxMs: process.env.B59_SHORT ? 80000 : 1400000,
      skip: true,
      onRound: async n => {
        if (n === 3) {
          await page.screenshot({ path: `${dir}/${diff}-prep-r3.png` });
          const sc = page.getByTestId('cv-scout-1');
          if (await sc.count()) {
            await sc.click();
            await page.waitForTimeout(300);
            await page.screenshot({ path: `${dir}/${diff}-scout.png` });
            await page
              .getByTestId('cv-scout-return')
              .click()
              .catch(() => {});
          }
        }
      },
    });
    expect(r).toBe('over');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${dir}/${diff}-over.png` });
    await expect(page.getByTestId('cv-progress')).toBeVisible();
    await page.getByTestId('cv-over-exit').click();
    await page.getByTestId('cv-menu').waitFor();
    expect(Number(await page.getByTestId('cv-rec-played').textContent())).toBe(1);
    expect(e).toEqual([]);
  });

test('compendium reference tabs and practice picker', async ({ page }) => {
  const e = errs(page);
  await open(page);
  await page.getByTestId('cv-compendium-btn').click();
  await page.getByTestId('cv-compendium').waitFor();
  for (const t of ['Traits', 'Relics', 'Doctrines', 'Rules', 'Encounters']) {
    await page.getByRole('tab', { name: t }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/comp-${t.toLowerCase()}.png` });
  }
  await page.getByRole('tab', { name: 'Relics' }).click();
  await expect(page.locator('[data-testid^=cv-lore-card-]')).toHaveCount(16);
  await page.getByRole('tab', { name: 'Units' }).click();
  await page.getByTestId('cv-comp-zoom').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/comp-viewer.png` });
  await page.getByTestId('cv-zoom-close').click();
  await page.getByTestId('cv-comp-back').click();
  await page.getByTestId('cv-practice-btn').click();
  await page.getByTestId('cv-practice').waitFor();
  await page.getByTestId('cv-pal-search').fill('zzzz');
  await expect(page.getByText('No unit matches that search.')).toBeVisible();
  await page.getByTestId('cv-pal-search').fill('');
  await page.getByTestId('cv-pr-preset-heroes').click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${dir}/practice.png` });
  await expect(page.getByText(/never counts toward your records/i)).toBeVisible();
  await page.getByTestId('cv-pr-run').click();
  await page.getByTestId('cv-ctl-skip').click();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'done', { timeout: 60000 });
  await page.getByTestId('cv-leave').click();
  await page.getByTestId('cv-menu').waitFor();
  expect(Number(await page.getByTestId('cv-rec-played').textContent())).toBe(0);
  expect(e).toEqual([]);
});

test('academy: lesson 1 completes on real goals; skip, retry and the awakening fixture work', async ({ page }) => {
  test.setTimeout(400000);
  const e = errs(page);
  await open(page);
  page.setDefaultTimeout(8000);
  await page.getByTestId('cv-academy-btn').click();
  await page.getByTestId('cv-lesson-recruit').click();
  await page.getByTestId('cv-lesson-start').click();
  await page.getByTestId('cv-coach').waitFor();
  await expect(page.getByTestId('cv-coach')).toHaveAttribute('data-goal', 'buy');
  for (let i = 0; i < 5; i++) {
    const o = page.getByTestId(`cv-offer-${i}`);
    if ((await o.getAttribute('aria-disabled')) !== 'true' && (await o.getAttribute('data-def'))) {
      await o.click();
      break;
    }
  }
  await expect(page.getByTestId('cv-coach')).not.toHaveAttribute('data-goal', 'buy');
  await page.getByTestId('cv-bench-0').locator('button').click({ force: true });
  await page.waitForTimeout(300);
  await page.getByTestId('cv-cell-38').click({ force: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/lesson1-coach.png` });
  await page.getByTestId('cv-ready').click();
  await page
    .getByTestId('cv-ctl-skip')
    .click({ timeout: 60000 })
    .catch(() => {});
  await page.getByTestId('cv-lesson-done').waitFor({ timeout: 90000 });
  await page.screenshot({ path: `${dir}/lesson1-done.png` });
  await page.getByTestId('cv-lesson-hub').click();
  await expect(page.getByTestId('cv-academy-sum')).toContainText('1');
  for (const id of ['formation', 'economy', 'traits', 'awakening', 'loop']) {
    await page.getByTestId(`cv-lesson-${id}`).click();
    await page.getByTestId('cv-lesson-start').or(page.getByTestId('cv-awaken-start')).first().click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${dir}/lesson-${id}.png` });
    if (id === 'formation') {
      await page.getByTestId('cv-lesson-retry').click();
      await page.waitForTimeout(500);
      await expect(page.getByTestId('cv-coach')).toHaveAttribute('data-goal', 'front');
      await page.getByTestId('cv-lesson-skip').click();
      await page.waitForTimeout(800);
    }
    await page.getByRole('button', { name: 'Academy', exact: true }).first().click();
    await page.getByTestId('cv-academy').waitFor();
  }
  expect(e).toEqual([]);
});
