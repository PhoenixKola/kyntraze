import { test, expect, type Page } from '@playwright/test';
/** B57 Fracture Convergence acceptance: shop gallery, merge, relics, choices, traits, compendium. Evidence goes in test-results/convergence/b57/. */
const dir = 'test-results/convergence/b57';
async function open(page: Page, w = 1920, h = 1080, q = '') {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(`/?seed=11&qa=1${q}`);
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-menu').waitFor();
}
async function trial(page: Page) {
  await page.getByTestId('cv-play').click();
  await page.getByTestId('cv-start').click();
  await page.getByTestId('cv-trial').waitFor();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'prep', { timeout: 15000 });
}

test('shop gallery and planning look', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page);
  await trial(page);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${dir}/plan-1080.png` });
  await page.getByTestId('cv-offer-0').hover();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dir}/shop-hover.png` });
  await page.getByTestId('cv-offer-0').click();
  await page.waitForTimeout(600);
  await page.getByTestId('cv-bench-0').locator('button').click();
  await page.getByTestId('cv-cell-45').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/placed-1080.png` });
  expect(errors).toEqual([]);
});

test('compendium', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page);
  await page.getByTestId('cv-compendium-btn').click();
  await page.getByTestId('cv-compendium').waitFor();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${dir}/compendium.png` });
  await expect(page.getByTestId('cv-comp-count')).toContainText('34 of 34'); // B66 added Astra and the Leviathan
  await page.getByTestId('cv-comp-search').fill('choir');
  await expect(page.getByTestId('cv-comp-count')).not.toContainText('34 of 34');
  await page.screenshot({ path: `${dir}/compendium-search.png` });
  expect(errors).toEqual([]);
});

type Hook = { match: import('../src/convergence/core/match').Match; refresh: () => void };
const hook = (page: Page, fn: string) =>
  page.evaluate(async code => {
    const mod = await import('/src/convergence/core/match.ts');
    const h = (window as unknown as { __CV_MATCH__: Hook }).__CV_MATCH__;
    const r = new Function('mod', 'm', `return (${code})(mod, m)`)(mod, h.match);
    h.refresh();
    return r;
  }, fn);

test('merge three copies, equip, traits, choices and timeout auto-choice', async ({ page }) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await open(page);
  await trial(page);
  await page.waitForTimeout(1500);
  // three Sky Lancers merge into one Rank 2 unit (with the shop forced for the test)
  await hook(page, `(mod, m) => { const s = m.seats[0]; s.aether = 60; s.shop = ['lancer','lancer','lancer','cantor','scribe']; }`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/shop-merge-hint.png` });
  await page.getByTestId('cv-offer-0').click();
  await page.waitForTimeout(150);
  await page.getByTestId('cv-offer-1').click();
  await page.waitForTimeout(150);
  await expect(page.getByTestId('cv-offer-2')).toHaveClass(/merge/);
  await page.getByTestId('cv-offer-2').click();
  await page.waitForTimeout(600);
  const ranks = await hook(page, `(mod, m) => Object.values(m.seats[0].pieces).map(p => p.def + ':' + p.rank)`);
  expect(ranks).toEqual(['lancer:2']);
  // place it, buy a cantor + scribe (Aetherfall) and see the trait panel
  await page.getByTestId('cv-bench-0').locator('button').click();
  await page.getByTestId('cv-cell-45').click();
  await page.getByTestId('cv-offer-3').click();
  await page.waitForTimeout(200);
  await page.getByTestId('cv-bench-0').locator('button').click();
  await page.getByTestId('cv-cell-46').click();
  await expect(page.locator('[data-trait="Aetherfall"].cv-trow')).toHaveAttribute('data-count', '2');
  await page.locator('[data-trait="Aetherfall"].cv-trow').hover();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/trait-popover.png` });
  // relics: grant two, select, preview, equip, unequip
  await hook(page, `(mod, m) => { mod.grantRelic(m, m.seats[0], 'hunters_scope'); mod.grantRelic(m, m.seats[0], 'bulwark_plate'); }`);
  await page.getByTestId('cv-inv-0').click();
  await page.getByTestId('cv-cell-45').hover();
  await expect(page.getByTestId('cv-eqprev')).toBeVisible();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${dir}/relic-preview.png` });
  await page.getByTestId('cv-cell-45').click();
  await page.waitForTimeout(200);
  expect(await hook(page, `(mod, m) => Object.values(m.seats[0].pieces).find(p => p.def === 'lancer').gear.length`)).toBe(1);
  await page.getByTestId('cv-cell-45').click();
  await page.getByRole('tab', { name: /RELICS/ }).click();
  await page.screenshot({ path: `${dir}/inspector-gear.png` });
  await page.getByTestId('cv-unequip-0').click();
  expect(await hook(page, `(mod, m) => m.seats[0].inventory.length`)).toBe(2);
  // doctrine choice by key
  await hook(
    page,
    `(mod, m) => { m.seats[0].pending.push({ kind: 'doctrine', round: 3, options: ['frugal_tithe', 'hardened_ranks', 'kinship'] }); }`,
  );
  await expect(page.getByTestId('cv-choice')).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/doctrine-choice.png` });
  await page.keyboard.press('2');
  await expect(page.getByTestId('cv-choice')).toHaveCount(0);
  await expect(page.getByTestId('cv-doctrines')).toBeVisible();
  expect(await hook(page, `(mod, m) => m.seats[0].doctrines`)).toEqual(['hardened_ranks']);
  // a reward pending is auto-resolved when planning ends (first option)
  await hook(
    page,
    `(mod, m) => { m.seats[0].pending.push({ kind: 'reward', neutral: 'stray_patrol', options: [{ kind: 'relic', relic: 'piercer' }, { kind: 'aether', n: 2 }] }); }`,
  );
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/reward-choice.png` });
  await page.getByTestId('cv-choice-1').click();
  await page.getByTestId('cv-ready').click();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'combat', { timeout: 15000 });
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${dir}/combat-mid.png` });
  expect(errors).toEqual([]);
});
