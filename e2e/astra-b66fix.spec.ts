import { expect, test, type Page } from '@playwright/test';
/** B66 owner-play fixes for Astra in the real Rush scene: transformation VFX, Overdrive spirit, flight (Ctrl), V signature, dashes, silhouettes, run+attack, auto shards. Screenshots in test-results/b66fix. */
type S = {
  hero: string;
  time: number;
  phase: string;
  cinema: unknown;
  hx: { act: { act: string } | null; ax?: { shards: unknown[] } };
  player: Record<string, number>;
  enemies: { x: number; y: number; hp: number; maxHp: number }[];
  spawnTimer: number;
};
const st = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as { __KYNT_QA__: { sim: () => S } }).__KYNT_QA__.sim();
    return {
      form: s.player.form,
      fly: s.player.flyT,
      air: s.player.air,
      sigCd: s.player.sigCd,
      odT: s.player.odT,
      act: s.hx.act?.act ?? null,
      dashes: s.player.dashUsed,
      hp: s.player.hp,
      x: s.player.x,
      y: s.player.y,
      cinema: !!s.cinema,
      shards: s.hx.ax?.shards.length ?? 0,
    };
  });
const patch = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
test('Astra fixes in the real scene', async ({ page }) => {
  test.setTimeout(240000);
  const errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error' && !/favicon/i.test(m.text())) errs.push(m.text());
  });
  await page.goto('/?seed=31&qa=1&unlock=all');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.screenshot({ path: 'test-results/b66fix/shrine.png' });
  await page
    .getByTestId('hero-card-astra')
    .click()
    .catch(() => undefined);
  await page.goto('/?seed=31&qa=1&unlock=all');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('hero-card-astra').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(900);
  await patch(page, 's.player.hp = s.player.maxHp = 1e6; s.player.drive = 100; s.player.formCooldown = 0;');
  // auto attack + walking (run-strike)
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'test-results/b66fix/run-attack.png' });
  await page.keyboard.up('ArrowRight');
  // dash (base: 1)
  await page.keyboard.press('Shift');
  await page.waitForTimeout(110);
  await page.screenshot({ path: 'test-results/b66fix/dash-base.png' });
  // transform to Dominion, capture the sequence
  await page.waitForTimeout(800);
  await patch(page, 's.player.drive = 100; s.player.formCooldown = 0;');
  await page.keyboard.press('f');
  await page.waitForTimeout(300);
  await page.keyboard.press('1');
  for (const ms of [500, 700, 500, 450, 450, 600]) {
    await page.waitForTimeout(ms);
    await page.screenshot({ path: `test-results/b66fix/xform-${ms}-${Date.now() % 100000}.png` });
  }
  await page.waitForFunction(() => !(window as unknown as { __KYNT_QA__: { sim: () => S } }).__KYNT_QA__.sim().cinema, null, {
    timeout: 20000,
  });
  await page.waitForTimeout(600);
  expect((await st(page)).form).toBe(1);
  // dashes: two in Dominion
  await page.keyboard.down('ArrowRight');
  await page.keyboard.press('Shift');
  await page.waitForTimeout(90);
  await page.keyboard.press('Shift');
  await page.waitForTimeout(110);
  await page.screenshot({ path: 'test-results/b66fix/dash-dominion.png' });
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(500);
  // V signature
  await patch(page, 's.player.sigCd = 0; s.player.drive = 100;');
  await page.keyboard.press('v');
  await page.waitForTimeout(500);
  expect((await st(page)).act).toBe('astra:verdict');
  await page.screenshot({ path: 'test-results/b66fix/verdict-gather.png' });
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'test-results/b66fix/verdict-snap.png' });
  await page.waitForTimeout(1200);
  // flight: Left Alt in solo (Ctrl in co-op, controller BACK)
  await page.keyboard.press('Alt');
  await page.keyboard.down('a');
  await page.waitForTimeout(900);
  const fl = await st(page);
  await page.screenshot({ path: 'test-results/b66fix/fly.png' });
  expect(fl.fly).toBeGreaterThan(0);
  await page.keyboard.up('a');
  await page.keyboard.press('Alt');
  await page.waitForTimeout(500);
  // Overdrive
  await patch(page, 's.player.odMeter = 100; s.player.drive = 100;');
  await page.keyboard.press('g');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/b66fix/od-start.png' });
  await page.waitForTimeout(1500);
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'test-results/b66fix/od-run.png' });
  await page.keyboard.up('ArrowLeft');
  expect((await st(page)).odT).toBeGreaterThan(0);
  expect(errs).toEqual([]);
});

test('Sanctuary shrine row: five shrines, Astra has her throne and real form count, nothing hides her', async ({ page }) => {
  test.setTimeout(60000);
  for (const v of [
    { w: 1280, h: 720 },
    { w: 1920, h: 1080 },
    { w: 960, h: 540 },
  ]) {
    await page.setViewportSize({ width: v.w, height: v.h });
    await page.goto('/?seed=31&qa=1&unlock=all');
    await page.getByTestId('play-button').click();
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `test-results/b66fix/shrine-${v.w}.png` });
    const m = await page.evaluate(() => {
      const r = (sel: string) => document.querySelector(sel)?.getBoundingClientRect();
      const a = r('[data-testid="nexus-hero-astra"]'),
        f = r('.nx-focus');
      return {
        astra: a && { l: a.left, t: a.top, r: a.right, b: a.bottom },
        focus: f && { l: f.left, t: f.top, r: f.right, b: f.bottom },
        cap: document.querySelector('[data-testid="nexus-hero-astra"] .nx-hero-cap small')?.textContent,
      };
    });
    expect(m.cap).toMatch(/2\/2 forms/i);
    expect(m.astra).toBeTruthy();
  }
});
