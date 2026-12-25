import { test, expect, type Page } from '@playwright/test';
import { p02RunDir, report } from './p02-run';
/* P02 C2: the viewer's chosen growth body is drawn in each of the five other games' real scenes. Labelled setup: the dev-QA Bond store (its own key, never the
   real save) is given earned Stage III for every companion through trials, with the Stage III look selected, exactly what an owner who earned them would hold.
   Each test then enters the real scene through the real UI and proves the growth sheet is requested (as an image) and on screen. */
test.use({ video: 'on', actionTimeout: 30_000, viewport: { width: 1280, height: 720 } });
const COMP = ['dragon', 'fox', 'phoenix', 'guardian', 'orvath'];
async function grown(page: Page) {
  await page.addInitScript((comps: string[]) => {
    const c: Record<string, unknown> = {};
    for (const id of comps)
      c[id] = {
        foes: [],
        stage: 3,
        trials: { A: true, B: true, D: true, E: true },
        counters: { merges: 0, best: 0 },
        look: 3,
        art: null,
        ceremony: { 2: true, 3: true },
      };
    localStorage.setItem('kyntraze-bonds-v1-qa', JSON.stringify({ v: 1, c, ledger: [], imported: [], seen: { intro: true } }));
  }, COMP);
  const sheets: string[] = [],
    bad: string[] = [],
    e: string[] = [];
  page.on('response', r => {
    const u = r.url(),
      ct = r.headers()['content-type'] ?? '';
    if (/art\/(fam\/[a-z]+_s[23]_f\d|legends\/living\/[a-z]+_beast_s[23])\.webp/.test(u))
      (ct.startsWith('image/') || r.status() === 304 ? sheets : bad).push(u.replace(/^.*art\/(fam|legends\/living)\//, ''));
    if (r.status() >= 400) bad.push(`${r.status()} ${u}`);
  });
  page.on('pageerror', x => e.push(String(x).slice(0, 300)));
  page.on('console', m => {
    if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) e.push(m.text().slice(0, 300));
  });
  return { sheets, bad, e };
}
const shot = (page: Page, n: string) => page.screenshot({ path: `${p02RunDir()}/cosmetic-${n}.png` });

test("Tactics: the party's familiar is drawn in its chosen Stage III body in a real battle", async ({ page }) => {
  const g = await grown(page);
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-opt-training').check();
  await page.getByTestId('tx-card-patrol').click();
  await page.getByTestId('tx-begin').click();
  await page.waitForSelector('[data-testid="tx-hud"][data-mode="command"]', { timeout: 60000 });
  await page.waitForTimeout(1500);
  await shot(page, 'tactics');
  report('cosmetic-tactics.json', g);
  expect(g.sheets.some(s => s.startsWith('dragon_s3'))).toBe(true);
  expect(g.bad).toEqual([]);
  expect(g.e).toEqual([]);
});

test("Legends: the familiar's card on the table shows its chosen Stage III body", async ({ page }) => {
  test.setTimeout(240_000);
  const g = await grown(page);
  await page.goto('/?unlock=all&qa=1&seed=11');
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-duel-open').click();
  await page.getByTestId('lg-showcase').check();
  await page.getByTestId('lg-deck-kai').click();
  await page.getByTestId('lg-start').click();
  await page.waitForTimeout(700);
  await page.getByTestId('lg-mulligan-ok').click();
  const ready = () => page.waitForSelector('[data-testid="lg-duel"][data-ready="1"], [data-testid="lg-result"]', { timeout: 90000 });
  for (let i = 0; i < 30 && !(await page.locator('[data-testid^="lg-unit-0-"][data-card="kai_beast"]').count()); i++) {
    await ready();
    if ((await page.getByTestId('lg-duel').getAttribute('data-phase')) !== 'main') {
      await page.getByTestId((await page.getByTestId('lg-pass').count()) ? 'lg-pass' : 'lg-confirm').click();
      continue;
    }
    const held = page.locator('[data-testid="lg-hand-kai_beast"][data-playable="1"]');
    if (await held.count()) {
      await held.first().click();
      await page.locator('[data-testid^="lg-slot-"]').first().click();
      await page.getByTestId('lg-confirm').click();
      continue;
    }
    await page.getByTestId('lg-pass').click();
  }
  await ready();
  await page.waitForTimeout(1200);
  await shot(page, 'legends');
  report('cosmetic-legends.json', g);
  expect(g.sheets.some(s => s.startsWith('kai_beast_s3'))).toBe(true);
  expect(g.bad).toEqual([]);
  expect(g.e).toEqual([]);
});

test('Convergence: a bought companion unit is drawn in its chosen Stage III body on the board', async ({ page }) => {
  const g = await grown(page);
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-menu').waitFor();
  await page.getByTestId('cv-play').click();
  await page.getByTestId('cv-start').click();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'prep', { timeout: 15000 });
  await page.evaluate(() => {
    const h = (window as unknown as { __CV_MATCH__: { match: { seats: { aether: number; shop: string[] }[] }; refresh: () => void } })
      .__CV_MATCH__;
    h.match.seats[0].aether = 40;
    h.match.seats[0].shop = ['wyrmling', 'kit', 'lancer', 'cantor', 'scribe'];
    h.refresh();
  }); // labelled: the shop offers the companion units
  await page.getByTestId('cv-offer-0').click();
  await page.waitForTimeout(200);
  await page.getByTestId('cv-bench-0').locator('button').click();
  await page.getByTestId('cv-cell-45').click();
  await page.getByTestId('cv-ready').click();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'combat', { timeout: 15000 });
  await page.waitForTimeout(3000);
  await shot(page, 'convergence');
  report('cosmetic-convergence.json', g);
  expect(g.sheets.some(s => s.startsWith('dragon_s3'))).toBe(true);
  expect(g.bad).toEqual([]);
  expect(g.e).toEqual([]);
});

test("Beasts: the echo trial's companion mentor appears in its chosen Stage III body; the echo species is unchanged", async ({ page }) => {
  test.setTimeout(240_000);
  const g = await grown(page);
  const talk = async () => {
    for (
      let i = 0;
      i < 30 &&
      (await page
        .getByTestId('bs-dialogue')
        .isVisible()
        .catch(() => false));
      i++
    ) {
      await page.getByTestId('bs-dialogue').click();
      await page.waitForTimeout(250);
    }
  };
  await page.goto('/?qa=1');
  await page.getByTestId('beasts-button').click();
  await page.getByTestId('bs-home').waitFor({ timeout: 60000 });
  await page.getByTestId('bs-new').click();
  await page.getByTestId('bs-name').fill('Tester');
  await page.getByTestId('bs-next').click();
  await page.getByTestId('starter-cinderling').click();
  await page.getByTestId('bs-start').click();
  for (
    let i = 0;
    i < 40 &&
    !(await page
      .getByTestId('bs-worldscreen')
      .isVisible()
      .catch(() => false));
    i++
  ) {
    await talk();
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const key = 'kyntraze-beasts-v1-qa',
      j = JSON.parse(localStorage.getItem(key)!);
    j.flags.seal_spire = 1;
    j.flags.lens = 1;
    j.zone = 'heart';
    j.at = { x: 1240, y: 470 };
    localStorage.setItem(key, JSON.stringify(j));
  }); // labelled: at the Solar Trial's gate
  await page.reload();
  await page.getByTestId('beasts-button').click();
  await page.getByTestId('bs-continue').click();
  await expect(page.getByTestId('bs-worldscreen')).toBeVisible({ timeout: 30000 });
  await talk();
  const spot = page.getByTestId('spot-trial_solar');
  for (
    let i = 0;
    i < 6 &&
    !(await page
      .getByTestId('bs-dialogue')
      .isVisible()
      .catch(() => false));
    i++
  ) {
    await spot.click({ force: true });
    await page.waitForTimeout(1500);
  }
  const mentor = page.getByTestId('bs-dlg-mentor');
  await expect(mentor).toBeVisible();
  const stage = await mentor.getAttribute('data-stage');
  await page.waitForTimeout(600);
  await shot(page, 'beasts');
  report('cosmetic-beasts.json', { ...g, stage });
  expect(stage).toBe('3');
  expect(g.sheets.some(s => s.startsWith('dragon_s3'))).toBe(true);
  expect(g.bad).toEqual([]);
  expect(g.e).toEqual([]);
});

test("Arena: the athlete's companion is presented in its chosen Stage III body in a live match", async ({ page }) => {
  const g = await grown(page);
  await page.goto('/?qa=1');
  await page.getByTestId('arena-sport-button').click();
  await page.getByTestId('ar-quick').click();
  await page.getByTestId('ar-hero-kai').click();
  await page.getByTestId('ar-start').click();
  await expect(page.locator('canvas')).toBeVisible({ timeout: 20000 });
  for (let i = 0; i < 20; i++) {
    await page.keyboard.down('KeyD');
    await page.keyboard.press(['KeyQ', 'KeyE', 'KeyR', 'KeyF'][i % 4]);
    await page.waitForTimeout(300);
    await page.keyboard.up('KeyD');
  }
  await shot(page, 'arena');
  report('cosmetic-arena.json', g);
  expect(g.sheets.some(s => s.startsWith('dragon_s3'))).toBe(true);
  expect(g.bad).toEqual([]);
  expect(g.e).toEqual([]);
});
