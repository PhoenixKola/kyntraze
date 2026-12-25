import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './te-run';

/* Pass E evidence: every ability of one hero (TE_HERO, default ren) in each form, cast with real keys and real mouse aim at normal speed.
   Fixture (labelled): QA hooks freeze the director, place a still crowd ahead of the hero with high HP, set the form and clear cooldowns between casts;
   the casts, the charge holds and the damage are real. Frames are timed after each key press and clipped around the hero. */
const HERO = process.env.TE_HERO ?? 'ren';
const TAG = process.env.TE_TAG ?? 'wip';
const FORMS = (process.env.TE_FORMS ?? '0,1,2').split(',').map(Number);
const MOVES = (process.env.TE_MOVES ?? 'auto,q,e,r,v,ult').split(',');
type Ev = { id: number; kind: string; n?: number };
type Q = {
  __KYNT_QA__: {
    spawn: (k: string, dx?: number, dy?: number) => void;
    heroScreen: () => { x: number; y: number };
    sim: () => { abilityEvents: Ev[]; b22: { ev: Ev[] }; hx: { traces?: unknown[] } };
  };
};
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
async function boot(page: Page) {
  if (process.env.TE_REDUCED) await page.emulateMedia({ reducedMotion: 'reduce' }); // TE_REDUCED=1: the browser preference and the game's own Reduced Effects setting
  await page.addInitScript(
    ([h, red]) =>
      localStorage.setItem(
        'kyntraze-b00-v1-qa',
        JSON.stringify({
          version: 1,
          hero: h,
          settings: red ? { reducedEffects: true } : {},
          unlocks: { cometheart: true, stillfire: true, ren: true, sora: true, vex: true, astra: true },
          b22: { v: 1, renF2: true, soraF2: true },
        }),
      ),
    [HERO, !!process.env.TE_REDUCED] as const,
  );
  await page.goto('/?qa=1&ascend=1&seed=22');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  const card = page.getByTestId(`hero-card-${HERO}`);
  if (await card.count()) await card.click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2000);
  await sim(
    page,
    's.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.arenaHazard.nextAt = 1e9; const p = s.player; p.hp = p.maxHp = 1e6; p.invulnerable = 1e9; p.attackClock = 1e9; s.b22.ult.unlocked = true; if (!process.env.TE_FAM) s.run.noFamiliar = true;'.replace(
      'process.env.TE_FAM',
      JSON.stringify(!!process.env.TE_FAM),
    ),
  );
}
async function crowd(page: Page) {
  await sim(page, 's.enemies.length = 0; s.enemyShots.length = 0;');
  await page.evaluate(() => {
    const q = (window as unknown as Q).__KYNT_QA__;
    for (let k = 0; k < 9; k++) q.spawn('pursuer', 90 + (k % 3) * 46, -60 + Math.floor(k / 3) * 60);
    q.spawn('bruiser', 260, 10);
  });
  await sim(page, 'for (const e of s.enemies) { e.hp = e.maxHp = 1e6; e.speed = 0; e.attackCd = 1e9; }');
}
const ready = (page: Page, form: number, ult = false) =>
  sim(
    page,
    `const p = s.player; p.form = ${form}; s.b22.ult.charge = ${ult ? 100 : 0}; p.qCooldown = p.beamCooldown = p.sphereCooldown = p.sigCd = 0; p.drive = 100; p.attackClock = 1e9; p.hp = p.maxHp; s.b22.ult.cd = 0;`,
  );
async function shot(page: Page, dir: string, name: string) {
  const c = await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.heroScreen());
  await page.screenshot({
    path: join(dir, `${name}.png`),
    clip: { x: Math.max(0, Math.min(1280 - 760, c.x - 260)), y: Math.max(0, Math.min(720 - 460, c.y - 250)), width: 760, height: 460 },
  });
}
async function frames(page: Page, dir: string, pre: string, at: number[]) {
  const t0 = Date.now();
  for (const ms of at) {
    const w = ms - (Date.now() - t0);
    if (w > 0) await page.waitForTimeout(w);
    await shot(page, dir, `${pre}-${String(Date.now() - t0).padStart(4, '0')}`);
  }
}
const lastId = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as Q).__KYNT_QA__.sim();
    return Math.max(0, ...s.abilityEvents.map(e => e.id), ...s.b22.ev.map(e => e.id));
  });
const kinds = (page: Page, from: number) =>
  page.evaluate(f => {
    const s = (window as unknown as Q).__KYNT_QA__.sim();
    return [...s.abilityEvents, ...s.b22.ev].filter(e => e.id > f).map(e => e.kind);
  }, from);

for (const form of FORMS)
  test(`${HERO} form ${form}: every move with real input`, async ({ page }) => {
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|WebSocket|ERR_CONNECTION/.test(m.text())) errors.push(m.text());
    });
    await boot(page);
    const dir = shotDir(TAG, `${HERO}-f${form}`);
    const log: Record<string, string[]> = {};
    for (const mv of MOVES) {
      if (mv === 'v' && form === 0) continue;
      await ready(page, form, mv === 'ult');
      await crowd(page);
      await page.waitForTimeout(350);
      const c = await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.heroScreen());
      await page.mouse.move(c.x + 170, c.y + 10);
      await page.waitForTimeout(120);
      const id0 = await lastId(page);
      if (mv === 'auto') {
        await sim(page, 's.player.attackClock = 0;');
        await frames(page, dir, 'auto', [60, 160, 300, 460, 650, 900, 1200, 1500]);
        await sim(page, 's.player.attackClock = 1e9;');
        log.marks = [String(await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.sim().hx.traces?.length ?? 0))];
      } else if (mv === 'v') {
        await page.keyboard.down('KeyV');
        await frames(page, dir, 'v-hold', [150, 500, 900, 1300, 1800]);
        await page.keyboard.up('KeyV');
        await frames(page, dir, 'v-rel', [40, 140, 280, 450, 700, 1000, 1400]);
      } else if (mv === 'e' && HERO === 'sora' && form === 0) {
        await page.keyboard.down('KeyE');
        await frames(page, dir, 'e-hold', [150, 450, 900, 1300]);
        await page.keyboard.up('KeyE');
        await frames(page, dir, 'e-rel', [40, 140, 280, 450, 700, 1000]);
      } else if (mv === 'q' && HERO === 'vex' && form < 2) {
        await page.keyboard.press('KeyQ');
        await page.waitForTimeout(40);
        await sim(
          page,
          'const p = s.player; p.invulnerable = 0; const o = s.enemies[0]; s.enemyShots.push({ id: s.nextId++, x: p.x + 90, y: p.y - 4, vx: -720, vy: 0, ttl: 1, damage: 5, radius: 8, kind: "bolt", owner: o ? o.id : 1 });',
        );
        await frames(page, dir, 'q', [40, 110, 200, 320, 480, 700, 1000]);
        await sim(page, 's.player.invulnerable = 1e9;');
      } // a real incoming shot inside the perfect window
      else if (mv === 'ult') {
        await sim(page, 's.b22.ult.charge = 100; s.b22.ult.cd = 0;');
        await page.keyboard.press('KeyR');
        await frames(page, dir, 'ult', [80, 250, 450, 700, 900, 1050, 1200, 1450, 1800, 2300]);
      } else if (HERO === 'astra' && (mv === 'q' || mv === 'e' || mv === 'r')) {
        // her fields run longer than the default frame window: wells collapse ~3 s in, orbits end at 3.4-4.2 s, the Imperial zone holds 3.2 s
        await page.keyboard.press(`Key${mv.toUpperCase()}`);
        if (mv === 'r') {
          await page.waitForTimeout(500);
          await sim(
            page,
            'const p = s.player; p.invulnerable = 0; for (let k = 0; k < 3; k++) { const o = s.enemies[k]; s.enemyShots.push({ id: s.nextId++, x: p.x + 230, y: p.y - 30 + 30 * k, vx: -260, vy: 0, ttl: 2, damage: 5, radius: 8, kind: "bolt", owner: o ? o.id : 1 }); }',
          );
        } // real ordinary shots crossing the well
        await frames(
          page,
          dir,
          mv,
          mv === 'q'
            ? [60, 300, 650, 900, 1150, 1400, 1800, 2300, 3000]
            : mv === 'e'
              ? [60, 250, 600, 1100, 1800, 2600, 3100, 3300, 3700, 4300]
              : [60, 400, 900, 1500, 2100, 2700, 2950, 3150, 3450, 3900],
        );
        await sim(page, 's.player.invulnerable = 1e9;');
      } else {
        await page.keyboard.press(`Key${mv.toUpperCase()}`);
        await frames(
          page,
          dir,
          mv,
          HERO === 'vex' && mv === 'r' && form === 0
            ? [50, 300, 800, 1500, 2300, 2550, 2700, 2900, 3200]
            : [50, 150, 280, 430, 620, 850, 1150, 1500, 1900],
        );
      } // base Oathbreaker detonates ~2.6 s after the cast
      await page.waitForTimeout(500);
      log[mv] = await kinds(page, id0);
    }
    report(`${HERO}-f${form}-${TAG}.json`, { log, errors });
    expect(errors).toEqual([]);
  });
