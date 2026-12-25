import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './tc-run';

/* Pass C6 evidence: Kai Stillfire Apex Primal Overdrive = the body-bound Dragon Incarnation. Boots a real Rush run (Gloam, seed 22), enters Form III, fills the
   Overdrive meter and presses G for real, then frames Kai at native scale and 3x through entry, quiet idle in four facings, moving turns, dash, flight, attacks
   and natural expiry. TC_TAG names the folder; TC_REDUCED=1 captures with Reduced Effects. */
const TAG = process.env.TC_TAG ?? 'wip';
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
const pose = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __KYNT_QA__: { heroPose: () => { inc: unknown; x: number; y: number } } }).__KYNT_QA__.heroPose(),
  );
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
    's.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.arenaHazard.nextAt = 1e9; const p = s.player; p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.attackClock = 1e9; p.x = 900; p.y = 760; p.form = 3; p.drive = 100; s.apexUnlocked = true; s.cometUnlocked = true;',
  );
  await page.waitForTimeout(1500);
}
/** a crop centred on Kai (screen space from the camera), at 1x and 3x */
async function shot(page: Page, dir: string, name: string, lift = 0) {
  const c = await page.evaluate(() => {
    const w = window as unknown as { __KYNT_QA__: { heroScreen?: () => { x: number; y: number } } };
    if (w.__KYNT_QA__.heroScreen) return w.__KYNT_QA__.heroScreen();
    // baseline builds have no heroScreen: hero feet from heroPose through the camera, lifted to the body middle
    const q = window as unknown as {
        __KYNT_QA__: {
          heroPose: () => { x: number; y: number };
          scene: () => { cameras: { main: { worldView: { x: number; y: number }; zoom: number } } };
        };
      },
      h = q.__KYNT_QA__.heroPose(),
      cam = q.__KYNT_QA__.scene().cameras.main;
    return { x: (h.x - cam.worldView.x) * cam.zoom, y: (h.y - 45 - cam.worldView.y) * cam.zoom };
  });
  const cx = c?.x ?? 640,
    cy = c?.y ?? 360,
    clip = { x: Math.max(0, cx - 170), y: Math.max(0, cy - 120 - lift), width: 340, height: 320 + lift };
  await page.screenshot({ path: join(dir, `${name}.png`), clip });
}
test('Stillfire Dragon Incarnation: entry, idle, facings, motion, attacks, expiry', async ({ page }) => {
  test.skip(!!process.env.TC_PART && process.env.TC_PART !== 'main');
  test.setTimeout(300_000);
  if (process.env.TC_REDUCED) await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page);
  const dir = shotDir(TAG, process.env.TC_REDUCED ? 'reduced' : 'normal'),
    log: Record<string, unknown> = {};
  await shot(page, dir, '00-before');
  log.before = await pose(page);
  await sim(page, 's.player.odMeter = 100;');
  await page.keyboard.press('KeyG');
  for (const t of [80, 250, 450, 700, 900, 1100, 1500]) {
    await page.waitForTimeout(t === 80 ? 80 : 180);
    await shot(page, dir, `01-entry-${t}`);
  }
  log.entry = await pose(page);
  await page.waitForTimeout(600);
  await shot(page, dir, '02-idle-a');
  await page.waitForTimeout(700);
  await shot(page, dir, '02-idle-b');
  for (const [k, f] of [
    ['KeyD', 'east'],
    ['KeyA', 'west'],
    ['KeyW', 'north'],
    ['KeyS', 'south'],
  ] as const) {
    await page.keyboard.down(k);
    await page.waitForTimeout(260);
    await shot(page, dir, `03-move-${f}`);
    await page.keyboard.up(k);
    await page.waitForTimeout(420);
    await shot(page, dir, `04-idle-${f}`);
    log[`idle-${f}`] = await pose(page);
  }
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(120);
  await page.keyboard.press('ShiftLeft');
  await page.waitForTimeout(90);
  await shot(page, dir, '05-dash');
  await page.waitForTimeout(200);
  await page.keyboard.up('KeyD');
  await shot(page, dir, '05-dash-after');
  await page.evaluate(() =>
    (window as unknown as { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void } }).__KYNT_QA__.spawn('pursuer', 50, 0),
  );
  await sim(page, 'for (const e of s.enemies) { e.attackCd = 1e9; e.damage = 0; e.hp = e.maxHp = 1e6; } s.player.attackClock = 0;');
  for (const t of [120, 240, 360, 480]) {
    await page.waitForTimeout(120);
    await shot(page, dir, `06-auto-${t}`);
  }
  log.auto = await pose(page);
  await sim(page, 'for (const e of s.enemies) e.hp = 0; s.player.attackClock = 1e9;');
  await page.waitForTimeout(300);
  await page.keyboard.press('AltLeft');
  await page.waitForTimeout(500);
  await shot(page, dir, '07-fly', 140);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(400);
  await shot(page, dir, '07-fly-move', 140);
  log.fly = await pose(page);
  await page.keyboard.up('KeyD');
  await page.keyboard.press('AltLeft');
  await page.waitForTimeout(700);
  await page.waitForFunction(
    () => {
      const w = window as unknown as { __KYNT_QA__: { sim: () => { player: { odT: number } } } };
      return w.__KYNT_QA__.sim().player.odT <= 1.0;
    },
    undefined,
    { timeout: 15_000 },
  );
  for (const t of [200, 500, 800, 1100, 1500, 2000]) {
    await page.waitForTimeout(t === 200 ? 200 : 300);
    await shot(page, dir, `08-expiry-${t}`);
  }
  log.after = await pose(page);
  report(`inc-${TAG}-${process.env.TC_REDUCED ? 'reduced' : 'normal'}.json`, log);
});

/** 20-30 s showcase takes (record with TA_VIDEO=1). Overdrive runs its natural 10 s in each take; nothing extends it. Take A: merge, quiet idle, four facings,
    moving turns, strikes, dash, natural expiry and the single reform. Take B: merge, flight in several directions, landing, strikes, natural expiry. */
for (const take of ['a', 'b'] as const)
  test(`Stillfire Dragon Incarnation: showcase take ${take}`, async ({ page }) => {
    test.skip(process.env.TC_PART !== 'film');
    test.setTimeout(300_000);
    await boot(page);
    const dir = shotDir(TAG, 'film-' + take),
      errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    const foes = async () => {
      await page.evaluate(() => {
        const Q = (window as unknown as { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void } }).__KYNT_QA__;
        for (const [k, x, y] of [
          ['pursuer', 60, 0],
          ['pursuer', -70, 20],
          ['bruiser', 40, 60],
        ] as const)
          Q.spawn(k, x, y);
      });
      await sim(page, 'for (const e of s.enemies) { e.attackCd = 1e9; e.damage = 0; e.hp = e.maxHp = 1e6; } s.player.attackClock = 0;');
    };
    await sim(page, 's.player.odMeter = 100; s.player.attackClock = 1e9;');
    await page.waitForTimeout(800);
    const t0 = Date.now();
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(1600);
    await page.screenshot({ path: join(dir, '1-merged.png') });
    if (take === 'a') {
      await page.waitForTimeout(1400);
      for (const [k, ms] of [
        ['KeyD', 600],
        ['KeyS', 500],
        ['KeyA', 600],
        ['KeyW', 500],
      ] as const) {
        await page.keyboard.down(k);
        await page.waitForTimeout(ms);
        await page.keyboard.up(k);
        await page.waitForTimeout(250);
      }
      await page.screenshot({ path: join(dir, '2-turns.png') });
      await foes();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: join(dir, '3-strikes.png') });
      await sim(page, 'for (const e of s.enemies) e.hp = 0; s.player.attackClock = 1e9;');
      await page.keyboard.down('KeyA');
      await page.waitForTimeout(150);
      await page.keyboard.press('ShiftLeft');
      await page.waitForTimeout(400);
      await page.keyboard.up('KeyA');
    } else {
      await page.keyboard.press('AltLeft');
      await page.waitForTimeout(800);
      for (const [k, ms] of [
        ['KeyD', 700],
        ['KeyW', 500],
        ['KeyA', 800],
        ['KeyS', 400],
      ] as const) {
        await page.keyboard.down(k);
        await page.waitForTimeout(ms);
        await page.keyboard.up(k);
        await page.waitForTimeout(200);
      }
      await page.screenshot({ path: join(dir, '2-flight.png') });
      await page.keyboard.press('AltLeft');
      await page.waitForTimeout(900);
      await foes();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: join(dir, '3-strikes.png') });
      await sim(page, 'for (const e of s.enemies) e.hp = 0; s.player.attackClock = 1e9;');
    }
    await page.waitForFunction(
      () => (window as unknown as { __KYNT_QA__: { sim: () => { player: { odT: number } } } }).__KYNT_QA__.sim().player.odT <= 0,
      undefined,
      { timeout: 15_000 },
    );
    const odMs = Date.now() - t0;
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(dir, '4-expired.png') });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: join(dir, '5-reformed.png') });
    report(`inc-film-${take}-${TAG}.json`, { odMs, end: await pose(page), errors });
    expect(errors).toEqual([]);
  });

/** co-op: Ren P1 + Kai P2; the partner renderer carries the same incarnation (P2 keys: arrows move, Backslash = Overdrive) */
test('Stillfire Dragon Incarnation: co-op partner', async ({ page }) => {
  test.skip(process.env.TC_PART !== 'coop');
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: 'ren', settings: {} })));
  await page.goto('/?seed=22&qa=1&unlock=all&arena=gloam&hero=ren');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId('coop-local').click();
  await page.getByTestId('coop-kai').click();
  await page.getByTestId('mode-confirm').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2000);
  await sim(
    page,
    `s.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.apexUnlocked = true; s.cometUnlocked = true; const P = s.party;
    for (let i = 0; i < 2; i++) { const p = P.cur === i ? s.player : P.slots[i].bag.player; p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.attackClock = 1e9; p.x = 860 + i * 90; p.y = 780; p.drive = 100; if (i === 1) { p.form = 3; p.odMeter = 100; } const b = P.slots[i].bag; if (b && P.cur !== i) { b.apexUnlocked = true; b.cometUnlocked = true; } }`,
  );
  await page.waitForTimeout(1200);
  const dir = shotDir(TAG, 'coop');
  await page.screenshot({ path: join(dir, '0-before.png') });
  await page.keyboard.press('Backslash');
  for (const t of [400, 1200, 2200]) {
    await page.waitForTimeout(t === 400 ? 400 : t === 1200 ? 800 : 1000);
    await page.screenshot({ path: join(dir, `1-od-${t}.png`) });
  }
  for (const [k, n] of [
    ['ArrowRight', 'east'],
    ['ArrowUp', 'north'],
    ['ArrowLeft', 'west'],
  ] as const) {
    await page.keyboard.down(k);
    await page.waitForTimeout(350);
    await page.keyboard.up(k);
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(dir, `2-${n}.png`) });
  }
  const st = await page.evaluate(() => {
    const sc = (
      window as unknown as {
        __KYNT_QA__: { scene: () => { partnerRenderer: { debugPose: () => { inc: unknown; texture: string } } | null } };
      }
    ).__KYNT_QA__.scene();
    return sc.partnerRenderer?.debugPose() ?? null;
  });
  report(`inc-coop-${TAG}.json`, { partner: st, errors });
  expect(errors).toEqual([]);
});
