import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './td-run';

/* Pass D4 evidence: Kai's boss finishers from real kills in a Rush run (Gloam, seed 22). Fixture (labelled): the boss is spawned through the QA hook, held in its last
   phase and its HP lowered before the fight; the kill itself is Kai's real input and real damage. Frames at the boss after the kill, then the results screen. */
const TAG = process.env.TD_TAG ?? 'wip';
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
type Q = { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void; heroScreen: () => { x: number; y: number } } };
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
    's.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.arenaHazard.nextAt = 1e9; const p = s.player; p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.attackClock = 1e9; p.drive = 100; s.apexUnlocked = true; s.cometUnlocked = true; s.b22.ult.unlocked = true;',
  );
  await page.waitForTimeout(600);
}
/** the boss in place, out of its intro, in its last phase, at `frac` of its HP */
async function boss(page: Page, kind: string, frac: number) {
  await page.evaluate(k => (window as unknown as Q).__KYNT_QA__.spawn(k, 150, 0), kind);
  await sim(
    page,
    `const b = s.enemies.find(e => e.kind === '${kind}'); s.enemies = s.enemies.filter(e => e === b || (e.part && e.part.of === b.id)); if (b.ai) { b.ai.invuln = false; b.ai.phase = 2; } b.mode = 'move'; b.modeT = 0; b.attackCd = 1e9; b.speed = 0; b.hp = b.maxHp * ${frac}; s.enemyShots.length = 0;`,
  );
}
async function wide(page: Page, dir: string, name: string) {
  const c = await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.heroScreen());
  await page.screenshot({
    path: join(dir, `${name}.png`),
    clip: { x: Math.max(0, Math.min(1280 - 760, c.x - 200)), y: Math.max(0, Math.min(720 - 440, c.y - 240)), width: 760, height: 440 },
  });
}
const finishLog = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as {
      __KYNT_QA__: {
        sim: () => {
          abilityEvents: { kind: string; n?: number; b?: number; tx?: number }[];
          phase: string;
          bossesDefeated: number;
          kills: number;
        };
      };
    };
    const s = w.__KYNT_QA__.sim();
    return {
      finishes: s.abilityEvents.filter(e => e.kind === 'kai_finish').map(e => ({ form: e.n, src: e.b, final: e.tx })),
      phase: s.phase,
      bosses: s.bossesDefeated,
      kills: s.kills,
    };
  });
async function after(page: Page, dir: string, pre: string) {
  for (const ms of [60, 180, 380, 700, 1200]) {
    await page.waitForTimeout(ms === 60 ? 60 : ms === 180 ? 120 : ms === 380 ? 200 : ms === 700 ? 320 : 500);
    await wide(page, dir, `${pre}-${String(ms).padStart(4, '0')}`);
  }
}

test('intermediate boss: a Cometheart auto kill on the Warden is a short accent and the run goes on', async ({ page }) => {
  test.skip(!!process.env.TD_PART && process.env.TD_PART !== 'finish');
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await boot(page);
  const dir = shotDir(TAG, 'finish-warden');
  await sim(page, 's.player.form = 2;');
  await page.waitForTimeout(500);
  await boss(page, 'warden', 0.004);
  await page.waitForTimeout(200);
  await sim(page, 's.player.attackClock = 0;');
  await page.waitForFunction(
    () => (window as unknown as { __KYNT_QA__: { sim: () => { bossesDefeated: number } } }).__KYNT_QA__.sim().bossesDefeated > 0,
    undefined,
    { timeout: 15_000 },
  );
  await after(page, dir, 'a');
  const log = await finishLog(page);
  report(`finish-warden-${TAG}.json`, { ...log, errors });
  expect(log.finishes.length).toBe(1);
  expect(log.phase).not.toBe('victory');
  expect(errors).toEqual([]);
});

for (const how of ['ult', 'trans'] as const)
  test(`final boss: a ${how === 'ult' ? 'Dragonbreaker' : 'Transcendence incision'} kill on the Null Seraph, then the results`, async ({
    page,
  }) => {
    test.skip(!!process.env.TD_PART && process.env.TD_PART !== 'finish');
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await boot(page);
    const dir = shotDir(TAG, `finish-seraph-${how}`);
    await sim(page, 's.player.form = 3; s.b22.ult.charge = 100; s.b22.ult.cd = 0;');
    await page.waitForTimeout(600);
    if (how === 'trans') {
      await sim(page, 's.player.odMeter = 100;');
      await page.keyboard.press('KeyG');
      await page.waitForTimeout(1100);
      await sim(page, 's.b22.ult.tx.evade = true; s.b22.ult.tx.contact = true;');
    }
    // at this level the two releases deal ~6% of the Seraph and the incision ~10% (all under the 8% / 24% caps), so at 15% the incision is the real last blow
    await boss(page, 'seraph', how === 'trans' ? 0.15 : 0.12);
    await page.waitForTimeout(200);
    {
      const c = await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.heroScreen());
      await page.mouse.move(c.x + 150, c.y + 30);
    }
    await page.keyboard.press(how === 'trans' ? 'KeyG' : 'KeyR');
    await page.waitForFunction(
      () => (window as unknown as { __KYNT_QA__: { sim: () => { bossesDefeated: number } } }).__KYNT_QA__.sim().bossesDefeated > 0,
      undefined,
      { timeout: 15_000 },
    );
    await after(page, dir, 'a');
    const log = await finishLog(page);
    const results = await page
      .getByTestId('results-screen')
      .or(page.locator('[data-testid*="results"]'))
      .first()
      .waitFor({ timeout: 12_000 })
      .then(() => true)
      .catch(() => false);
    await page.screenshot({ path: join(dir, 'b-results.png') });
    report(`finish-seraph-${how}-${TAG}.json`, { ...log, results, errors });
    expect(log.finishes.length).toBe(1);
    expect(log.phase).toBe('victory');
    expect(results).toBe(true);
    expect(errors).toEqual([]);
  });
