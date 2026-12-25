import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './td-run';

/* Pass D2 evidence: Kai's airborne combat in a real Rush run (Gloam, seed 22). For each transformed form: take off, auto strikes in the air (FlyStrike per beat), one
   air-mode cast that keeps the flight (FlyBrace / FlyThrow) and one ground-required move that comes down honestly on the same tick (FlyDive, no slam). */
const TAG = process.env.TD_TAG ?? 'wip';
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
type Q = {
  __KYNT_QA__: {
    spawn: (k: string, dx?: number, dy?: number) => void;
    heroScreen: () => { x: number; y: number };
    heroPose: () => { clip?: string; frame?: unknown };
  };
};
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
    's.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.arenaHazard.nextAt = 1e9; const p = s.player; p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.attackClock = 1e9; p.x = 900; p.y = 760; p.drive = 100; s.apexUnlocked = true; s.cometUnlocked = true;',
  );
  await page.waitForTimeout(800);
}
async function crop(page: Page, dir: string, name: string) {
  const c = await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.heroScreen());
  await page.screenshot({
    path: join(dir, `${name}.png`),
    clip: { x: Math.max(0, c.x - 200), y: Math.max(0, c.y - 190), width: 400, height: 300 },
  });
}
const state = (page: Page) =>
  sim(
    page,
    'const p = s.player; return { flyT: +p.flyT.toFixed(3), cast: s.cast && s.cast.kind, form: p.form, slams: (s.events || []).filter(e => e.kind === "fly_slam").length, pose: window.__KYNT_QA__.heroPose() };',
  );
const CASTS: Record<number, { air: string; airHold?: number; ground: string }> = {
  1: { air: 'KeyQ', ground: 'KeyV' },
  2: { air: 'KeyR', ground: 'KeyQ' },
  3: { air: 'KeyE', airHold: 450, ground: 'KeyR' },
};

for (const form of [1, 2, 3] as const)
  test(`Kai airborne combat, form ${form}: air strikes, an air cast, a land-to-cast move`, async ({ page }) => {
    test.skip(!!process.env.TD_PART && process.env.TD_PART !== 'air');
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await boot(page);
    const dir = shotDir(TAG, `air-f${form}`),
      log: Record<string, unknown> = {};
    await sim(
      page,
      `s.player.form = ${form}; s.player.drive = 100; s.player.qCooldown = 0; s.player.beamCooldown = 0; s.player.sphereCooldown = 0; s.player.cometCooldown = 0; s.player.dragonCooldown = 0; s.player.riftCooldown = 0; s.player.reversalCooldown = 0; s.player.sigCd = 0;`,
    );
    await page.waitForTimeout(600);
    await page.evaluate(() => {
      const Q = (window as unknown as Q).__KYNT_QA__;
      for (const [k, x, y] of [
        ['pursuer', 120, 0],
        ['pursuer', 150, 50],
        ['bruiser', 200, -20],
      ] as const)
        Q.spawn(k, x, y);
    });
    await sim(page, 'for (const e of s.enemies) { e.attackCd = 1e9; e.damage = 0; e.speed = 0; e.hp = e.maxHp = 1e6; }');
    {
      const c = await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.heroScreen());
      await page.mouse.move(c.x + 160, c.y + 30);
    }
    await page.keyboard.down('AltLeft');
    await page.waitForTimeout(450);
    await page.keyboard.up('AltLeft');
    await page.waitForTimeout(300);
    log.lifted = await state(page);
    await crop(page, dir, '00-hover');
    await sim(page, 's.player.attackClock = 0;');
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(110);
      await crop(page, dir, `01-strike-${i}`);
    }
    log.strikes = await state(page);
    await sim(page, 's.player.attackClock = 1e9;');
    await page.waitForTimeout(200);
    const c = CASTS[form];
    if (c.airHold) {
      await page.keyboard.down(c.air);
      await page.waitForTimeout(c.airHold);
      await crop(page, dir, '02-aircast-hold');
      log.airHold = await state(page);
      await page.keyboard.up(c.air);
    } else await page.keyboard.press(c.air);
    for (const ms of [60, 200, 380]) {
      await page.waitForTimeout(ms === 60 ? 60 : ms - 60);
      await crop(page, dir, `03-aircast-${ms}`);
    }
    log.airCast = await state(page);
    await page
      .waitForFunction(() => !(window as unknown as { __KYNT_QA__: { sim: () => { cast: unknown } } }).__KYNT_QA__.sim().cast, undefined, {
        timeout: 8000,
      })
      .catch(() => undefined);
    const before = await state(page);
    log.beforeGround = before;
    if ((before as { flyT: number }).flyT <= 0) {
      await page.keyboard.down('AltLeft');
      await page.waitForTimeout(450);
      await page.keyboard.up('AltLeft');
      await page.waitForTimeout(300);
      log.reLift = await state(page);
    }
    await page.keyboard.press(c.ground);
    for (const ms of [40, 110, 200, 400]) {
      await page.waitForTimeout(ms === 40 ? 40 : 70);
      await crop(page, dir, `04-ground-${ms}`);
    }
    log.groundCast = await state(page);
    log.errors = errors;
    report(`air-f${form}-${TAG}.json`, log);
    expect(errors).toEqual([]);
  });
