import { test, expect, type Page } from '@playwright/test';
/** B58 awakenings and fusion: practice fixtures (heroes start in the final form, matched familiar Bond full) played at 1x with frames and video kept in test-results/convergence/b58/. */
const dir = 'test-results/convergence/b58';
const PAIRS: [string, string][] = [
  ['kai', 'wyrmling'],
  ['ren', 'kit'],
  ['sora', 'fledgling'],
  ['vex', 'guardian'],
];
test.use({
  viewport: { width: 1600, height: 900 },
  video: process.env.B58_VIDEO ? { mode: 'on', size: { width: 1280, height: 720 } } : 'off',
});
async function setup(page: Page, hero: string, fam: string, fixture: 'BASE' | 'FINAL', bond: boolean) {
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-practice-btn').click();
  await page.getByTestId('cv-practice').waitFor();
  await page.getByTestId('cv-pr-clear').click();
  const place = async (def: string, cell: number) => {
    await page.getByTestId(`cv-pal-${def}`).click();
    await page.getByTestId(`cv-cell-${cell}`).click();
  };
  await place(hero, 38);
  await place(fam, 45);
  await place('aegis', 31);
  await place('aegis', 10);
  await place('lancer', 5);
  await place('scribe', 2);
  await page.getByRole('radio', { name: fixture === 'FINAL' ? 'III' : 'Base', exact: true }).click();
  if (bond) await page.getByTestId('cv-pr-bond').check();
}
for (const [hero, fam] of PAIRS)
  test(`fusion fixture: ${hero} + ${fam}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => {
      if (m.type() === 'error') errors.push(m.text());
    });
    // P04: measured, not padded: on Chromium's default software GL (~80 ms a frame) the seven placements take ~16 s and the 1x fight with its frame
    // captures (each capture reads back a fresh frame, ~1.3 s) another ~17 s, so the whole fixture is ~33 s against the 30 s default; with a real GPU it is ~21 s.
    test.setTimeout(90_000);
    await setup(page, hero, fam, 'FINAL', true);
    await page.getByTestId('cv-pr-run').click();
    await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'run');
    for (let i = 0; i < 24; i++) {
      await page.waitForTimeout(i < 14 ? 50 : 700);
      await page.screenshot({
        path: `${dir}/${hero}/f${String(i).padStart(2, '0')}.png`,
        clip: { x: 300, y: 80, width: 1000, height: 720 },
      });
      if ((await page.getByTestId('cv-phase').getAttribute('data-phase')) === 'done') break;
    }
    await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'done', { timeout: 30_000 });
    expect(errors).toEqual([]);
  });

test('form gallery: all 13 forms and the four familiars follow their owner', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-practice-btn').click();
  await page.getByTestId('cv-practice').waitFor();
  await page.getByTestId('cv-pr-clear').click();
  const place = async (def: string, cell: number) => {
    await page.getByTestId(`cv-pal-${def}`).click();
    await page.getByTestId(`cv-cell-${cell}`).click();
  };
  await place('kai', 36);
  await place('wyrmling', 29);
  await place('ren', 38);
  await place('kit', 31);
  await place('sora', 40);
  await place('fledgling', 33);
  await place('vex', 42);
  await place('guardian', 35);
  for (const [i, f] of ['Base', 'I', 'II', 'III'].entries()) {
    await page.getByRole('radio', { name: f, exact: true }).click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${dir}/gallery/form-${i}.png`, clip: { x: 250, y: 300, width: 1100, height: 400 } });
  }
  expect(errors).toEqual([]);
});

test('arena picker applies a real setting and all four arenas render', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-practice-btn').click();
  await page.getByTestId('cv-practice').waitFor();
  await page.getByTestId('cv-pr-sample').click();
  for (const id of ['gloam', 'ashen', 'aether', 'paradox']) {
    await page.getByTestId('cv-pause').click();
    await page.getByRole('tab', { name: 'GRAPHICS' }).click();
    await page.getByTestId(`cv-arena-${id}`).click();
    await expect(page.getByTestId(`cv-arena-${id}`)).toHaveAttribute('aria-checked', 'true');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/arenas/picker-${id}.png` });
    await page.getByTestId('cv-options-back').click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${dir}/arenas/board-${id}.png` });
  }
  expect(errors).toEqual([]);
});

test('report modal pages and compendium awakenings', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-practice-btn').click();
  await page.getByTestId('cv-practice').waitFor();
  await page.getByTestId('cv-pr-clear').click();
  const place = async (def: string, cell: number) => {
    await page.getByTestId(`cv-pal-${def}`).click();
    await page.getByTestId(`cv-cell-${cell}`).click();
  };
  await place('kai', 38);
  await place('wyrmling', 45);
  await place('aegis', 10);
  await place('lancer', 5);
  await page.getByRole('radio', { name: 'III', exact: true }).click();
  await page.getByTestId('cv-pr-bond').check();
  await page.getByTestId('cv-pr-run').click();
  await page.getByTestId('cv-ctl-skip').click();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'done', { timeout: 60000 });
  await page.getByTestId('cv-report-open').click();
  await page.getByTestId('cv-report').waitFor();
  for (const p of ['Damage', 'Support', 'Moments', 'Why']) {
    await page.getByRole('tab', { name: new RegExp(p) }).click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${dir}/report/${p.toLowerCase()}.png` });
  }
  await page.getByTestId('cv-report-close').click();
  await page.getByTestId('cv-leave').click();
  await page.getByTestId('cv-compendium-btn').click();
  await page.getByTestId('cv-compendium').waitFor();
  await page.getByRole('searchbox').fill('Kai');
  await page.getByTestId('cv-unit-kai').click();
  await page.getByTestId('cv-comp-forms').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dir}/report/compendium-kai.png` });
  expect(errors).toEqual([]);
});

const qa = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __CV_QA__?: { scene: { stats(): Record<string, number | boolean> } } }).__CV_QA__?.scene.stats() ?? null,
  );
async function fixtureFight(page: Page, hero = 'kai', fam = 'wyrmling') {
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-practice-btn').click();
  await page.getByTestId('cv-practice').waitFor();
  await page.getByTestId('cv-pr-clear').click();
  const place = async (def: string, cell: number) => {
    await page.getByTestId(`cv-pal-${def}`).click();
    await page.getByTestId(`cv-cell-${cell}`).click();
  };
  await place(hero, 38);
  await place(fam, 45);
  await place('aegis', 10);
  await place('lancer', 5);
  await place('scribe', 2);
  await page.getByRole('radio', { name: 'III', exact: true }).click();
  await page.getByTestId('cv-pr-bond').check();
  await page.getByTestId('cv-pr-run').click();
}
test('lifecycle: pause freezes the fusion, exit mid-fight and replay leave nothing behind', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await fixtureFight(page);
  await page.waitForTimeout(900);
  await page.getByTestId('cv-ctl-pause').click();
  const a = await qa(page);
  await page.waitForTimeout(700);
  const b = await qa(page);
  expect(b?.t).toBe(a?.t);
  expect(a?.playing).toBe(true);
  await page.getByTestId('cv-ctl-pause').click();
  await page.waitForTimeout(500);
  await page.getByTestId('cv-leave').click();
  await page.getByTestId('cv-practice-btn').click();
  await page.getByTestId('cv-practice').waitFor();
  await page.waitForTimeout(500);
  const c = await qa(page);
  expect(c?.playing).toBe(false);
  expect(c?.sprFx).toBe(0);
  expect(c?.labels).toBe(0);
  expect(c?.fx).toBe(0);
  await page.getByTestId('cv-pr-sample').click();
  await page.getByTestId('cv-pr-run').click();
  await page.getByTestId('cv-ctl-skip').click();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'done', { timeout: 60000 });
  await page.getByTestId('cv-pr-reset').click();
  await page.waitForTimeout(500);
  const d = await qa(page);
  expect(d?.sprFx).toBe(0);
  expect(d?.playing).toBe(false);
  expect(errors).toEqual([]);
});

for (const [w, h] of [
  [1280, 720],
  [960, 540],
  [854, 480],
  [2560, 1080],
] as const)
  test(`new UI fits at ${w}x${h}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?seed=11&qa=1');
    await page.getByTestId('convergence-button').click();
    await page.getByTestId('cv-practice-btn').click();
    await page.getByTestId('cv-practice').waitFor();
    const over = () =>
      page.evaluate(() => ({
        x: document.documentElement.scrollWidth - innerWidth,
        y: document.documentElement.scrollHeight - innerHeight,
      }));
    const compact = (await page.getByTestId('cv-pr-setup').count()) > 0,
      sample = async () => {
        if (compact) await page.getByTestId('cv-pr-setup').click();
        await page.getByTestId('cv-pr-sample').click();
        if (await page.getByTestId('cv-pr-setup-close').count()) await page.getByTestId('cv-pr-setup-close').click();
      };
    if (!compact) {
      await page.screenshot({ path: `${dir}/viewport/practice-${w}x${h}.png` });
      const b = await page.getByTestId('cv-pr-fixture').boundingBox();
      const aside = await page.locator('.cm-lab-side.right').boundingBox();
      expect(b!.y + b!.height).toBeLessThanOrEqual(aside!.y + aside!.height + 1);
    } else {
      await page.getByTestId('cv-pr-setup').click();
      await page.getByTestId('cv-pr-form-3').click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${dir}/viewport/practice-${w}x${h}.png` });
      await page.getByTestId('cv-pr-setup-close').click();
    }
    expect(await over()).toEqual({ x: 0, y: 0 });
    await page.getByTestId('cv-pause').click();
    await page.getByRole('tab', { name: 'GRAPHICS' }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${dir}/viewport/arenas-${w}x${h}.png` });
    const card = await page.getByTestId('cv-arena-paradox').boundingBox(),
      vp = page.viewportSize()!;
    expect(card!.y + card!.height).toBeLessThanOrEqual(vp.height + 1);
    await page.getByTestId('cv-options-back').click();
    await sample();
    await page.getByTestId('cv-pr-run').click();
    await page.getByTestId('cv-ctl-skip').click();
    await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'done', { timeout: 60000 });
    await page.getByTestId('cv-report-open').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${dir}/viewport/report-${w}x${h}.png` });
    const m = await page.locator('.cv-win').boundingBox();
    expect(m!.y).toBeGreaterThanOrEqual(-1);
    expect(m!.y + m!.height).toBeLessThanOrEqual(vp.height + 1);
    expect(m!.x + m!.width).toBeLessThanOrEqual(vp.width + 1);
    expect(errors).toEqual([]);
  });
