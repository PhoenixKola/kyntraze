import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './td-run';

/* Pass D3 evidence: Stillfire Transcendence in a real Rush run (Gloam, seed 22). Kai enters Form III, the two feats are granted through the QA hook (the real earning path is
   covered by src/tests/target-d/transcendence.test.ts), the first G fuses Primal Overdrive and the second G transcends. Frames across the 2.35 s timeline, the HUD states,
   and the ordinary Dragonbreaker at the same scale for comparison. TD_TAG names the folder; TD_REDUCED=1 captures with Reduced Effects. */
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
    's.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.arenaHazard.nextAt = 1e9; const p = s.player; p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.attackClock = 1e9; p.x = 900; p.y = 760; p.form = 3; p.drive = 100; s.apexUnlocked = true; s.cometUnlocked = true; s.b22.ult.unlocked = true; s.b22.ult.charge = 100; s.b22.ult.cd = 0;',
  );
  await page.waitForTimeout(1200);
}
const foes = (page: Page) =>
  page.evaluate(() => {
    const Q = (window as unknown as Q).__KYNT_QA__;
    for (const [k, x, y] of [
      ['bruiser', 130, 0],
      ['pursuer', 170, 40],
      ['pursuer', 150, -50],
      ['pursuer', 260, 10],
      ['bruiser', 360, 20],
    ] as const)
      Q.spawn(k, x, y);
  });
const freeze = (page: Page) =>
  sim(page, 'for (const e of s.enemies) { e.attackCd = 1e9; e.damage = 0; e.speed = 0; e.hp = e.maxHp = 1e6; }');
async function wide(page: Page, dir: string, name: string) {
  const c = await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.heroScreen());
  await page.screenshot({
    path: join(dir, `${name}.png`),
    clip: { x: Math.max(0, Math.min(1280 - 760, c.x - 240)), y: Math.max(0, Math.min(720 - 420, c.y - 220)), width: 760, height: 420 },
  });
}
const hud = (page: Page, dir: string, name: string) =>
  page.screenshot({ path: join(dir, `${name}.png`), clip: { x: 340, y: 520, width: 600, height: 200 } });

test('Stillfire Transcendence: eligibility, second G, the full timeline, spend and reform', async ({ page }) => {
  test.skip(!!process.env.TD_PART && process.env.TD_PART !== 'trans');
  test.setTimeout(300_000);
  if (process.env.TD_REDUCED) await page.emulateMedia({ reducedMotion: 'reduce' });
  if (process.env.TD_REDUCED)
    await page.addInitScript(() =>
      localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: 'kai', settings: { reducedEffects: true } })),
    ); // the game's own Reduced Effects setting
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await boot(page);
  const dir = shotDir(TAG, process.env.TD_REDUCED ? 'trans-reduced' : 'trans'),
    log: Record<string, unknown> = {};
  await sim(page, 's.player.odMeter = 100;');
  await page.keyboard.press('KeyG');
  await page.waitForTimeout(400);
  await hud(page, dir, '00-hud-feats-0');
  await sim(page, 's.b22.ult.tx.evade = true;');
  await page.waitForTimeout(150);
  await hud(page, dir, '01-hud-feats-1');
  await sim(page, 's.b22.ult.tx.contact = true;');
  await page.waitForTimeout(700);
  await hud(page, dir, '02-hud-ready');
  await foes(page);
  await freeze(page);
  await page.waitForTimeout(300);
  {
    const c = await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.heroScreen());
    await page.mouse.move(c.x + 320, c.y + 40);
  } // the incision follows the real aim: put the cursor on the line of foes
  log.ready = await sim(page, 'return { fam: s.fam && s.fam.mode, odT: s.player.odT, tx: JSON.parse(JSON.stringify(s.b22.ult.tx)) };');
  await page.keyboard.press('KeyG');
  const t0 = Date.now();
  await page.waitForTimeout(60);
  log.start = await sim(
    page,
    'const a = s.b22.ult.act; return a && { variant: a.variant, tx: a.tx, ty: a.ty, len: a.len, dir: [a.dirX, a.dirY] };',
  );
  for (const ms of [100, 300, 520, 640, 900, 1180, 1450, 1700, 1790, 1950, 2200, 2500, 3200]) {
    const w = ms - (Date.now() - t0);
    if (w > 0) await page.waitForTimeout(w);
    await wide(page, dir, `10-t${String(ms).padStart(4, '0')}`);
    if (ms === 1450) await hud(page, dir, '03-hud-active');
  }
  log.after = await sim(
    page,
    'return { act: s.b22.ult.act, odT: s.player.odT, cd: s.b22.ult.cd, spent: s.b22.ult.tx.spent, fam: s.fam && s.fam.mode, form: s.player.form };',
  );
  await page.waitForTimeout(1500);
  await hud(page, dir, '04-hud-spent');
  await wide(page, dir, '11-reformed');
  log.reformed = await sim(page, 'return s.fam && s.fam.mode;');
  // a third G press in a later Overdrive is refused with its reason
  await sim(page, 's.player.odMeter = 100; s.b22.ult.charge = 100; s.b22.ult.cd = 0;');
  await page.keyboard.press('KeyG');
  await page.waitForTimeout(1200);
  await page.keyboard.press('KeyG');
  await page.waitForTimeout(200);
  await hud(page, dir, '05-hud-deny');
  log.deny = await sim(page, 'return s.b22.ult.tx.deny;');
  // the ordinary Dragonbreaker at the same scale (R stays Dragonbreaker)
  await sim(page, 's.player.odT = 0; s.b22.ult.charge = 100; s.b22.ult.cd = 0; s.b22.ult.act = null;');
  await page.waitForTimeout(600);
  await page.keyboard.press('KeyR');
  const t1 = Date.now();
  await page.waitForTimeout(60);
  log.dragonbreaker = await sim(
    page,
    'const a = s.b22.ult.act; return { act: a && { id: a.id, variant: a.variant ?? null }, cast: s.cast && s.cast.kind, hx: !!s.hx.act, cinema: !!s.cinema, fly: s.player.flyT, dash: s.player.dashRemaining, u: { ...s.b22.ult, tx: 0 } };',
  );
  for (const ms of [520, 950, 1350, 1760]) {
    const w = ms - (Date.now() - t1);
    if (w > 0) await page.waitForTimeout(w);
    await wide(page, dir, `20-dragonbreaker-t${ms}`);
  }
  log.errors = errors;
  report(`trans-${TAG}-${process.env.TD_REDUCED ? 'reduced' : 'normal'}.json`, log);
  expect(errors).toEqual([]);
});
