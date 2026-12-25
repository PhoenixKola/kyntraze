import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './td-run';

/* Pass D5 evidence: Kai's three reveals, first and repeat, from real F presses in a Rush run (Gloam, seed 22). Fixture (labelled): Drive and the per-run "seen" counters
   are set before each press so the first / repeat variant is the one under test; the commit, freeze and timings are the sim's own. Frames follow the sim's cinema clock. */
const TAG = process.env.TD_TAG ?? 'wip';
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
type Q = { __KYNT_QA__: { heroScreen: () => { x: number; y: number } } };
async function boot(page: Page) {
  await page.goto('/?qa=1&unlock=all&seed=22&arena=gloam');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('hero-card-kai').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2200);
  await sim(
    page,
    's.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.arenaHazard.nextAt = 1e9; const p = s.player; p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.attackClock = 1e9; p.x = 900; p.y = 760; s.apexGate = 0;',
  );
  await page.waitForTimeout(500);
}
async function crop(page: Page, dir: string, name: string) {
  const c = await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.heroScreen());
  await page.screenshot({
    path: join(dir, `${name}.png`),
    clip: { x: Math.max(0, c.x - 220), y: Math.max(0, c.y - 200), width: 440, height: 300 },
  });
}
const cin = (page: Page) =>
  sim(
    page,
    'const c = s.cinema; return { form: s.player.form, drive: Math.round(s.player.drive), cin: c && { t: +c.t.toFixed(2), first: c.first, to: c.to, committed: c.committed, broke: c.broke, dur: c.dur }, phase: s.phase };',
  );
async function back(page: Page) {
  await sim(page, 's.player.drive = 0;');
  await page.waitForFunction(
    () => (window as unknown as { __KYNT_QA__: { sim: () => { player: { form: number } } } }).__KYNT_QA__.sim().player.form === 0,
    undefined,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(900);
}

test('Kai reveals: Solar Ignition, Storm Descent and Absolute Stillness, first and repeat', async ({ page }) => {
  test.skip(!!process.env.TD_PART && process.env.TD_PART !== 'reveal');
  test.setTimeout(400_000);
  if (process.env.TD_REDUCED) await page.emulateMedia({ reducedMotion: 'reduce' });
  if (process.env.TD_REDUCED)
    await page.addInitScript(() =>
      localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: 'kai', settings: { reducedEffects: true } })),
    ); // the game's own Reduced Effects setting
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await boot(page);
  const log: Record<string, unknown> = {};
  for (const [name, setup, times] of [
    [
      'flare',
      's.apexUnlocked = false; s.cometUnlocked = false; s.player.drive = 70; s.player.formCooldown = 0;',
      [40, 120, 250, 420, 650, 900],
    ],
    [
      'comet',
      's.apexUnlocked = false; s.cometUnlocked = true; s.player.drive = 100; s.player.formCooldown = 0; s.selector.pick = 2;',
      [200, 700, 1300, 1600, 1850, 2200, 2700],
    ],
    [
      'apex',
      's.apexUnlocked = true; s.cometUnlocked = true; s.player.drive = 100; s.player.formCooldown = 0; s.selector.pick = 3;',
      [300, 900, 1500, 1950, 2300, 2650, 3300, 3800],
    ],
  ] as const)
    for (const round of ['first', 'repeat'] as const) {
      const dir = shotDir(TAG, process.env.TD_REDUCED ? 'reveal-reduced' : 'reveal', `${name}-${round}`);
      if (round === 'first') await sim(page, 's.cometSeen = 0; s.apexSeen = 0;');
      await sim(page, setup);
      await page.waitForTimeout(250);
      await page.keyboard.press('KeyF');
      if (name !== 'flare') {
        await page.waitForTimeout(120);
        await page.keyboard.press('KeyF');
      }
      const t0 = Date.now(),
        seq: unknown[] = [];
      const ts = round === 'first' ? times : times.filter(t => t <= (name === 'flare' ? 500 : 1400));
      for (const ms of ts) {
        const w = ms - (Date.now() - t0);
        if (w > 0) await page.waitForTimeout(w);
        await crop(page, dir, `t${String(ms).padStart(4, '0')}`);
        seq.push({ ms, ...((await cin(page)) as object) });
      }
      await page.waitForTimeout(400);
      seq.push({ settled: await cin(page) });
      log[`${name}-${round}`] = seq;
      await back(page);
    }
  log.errors = errors;
  report(`reveal-${TAG}-${process.env.TD_REDUCED ? 'reduced' : 'normal'}.json`, log);
  expect(errors).toEqual([]);
});
