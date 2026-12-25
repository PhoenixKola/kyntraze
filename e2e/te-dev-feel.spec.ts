import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir } from './te-run';

/** Feel pass evidence (Kai, Classic Rush): perfect dodge slow-mo and counter, ultimate cinematic, kill variants, the run rhythm's banners and champion, and the music's intensity stem. */
type Q = {
  __KYNT_QA__: {
    spawn: (k: string, dx?: number, dy?: number) => void;
    heroScreen: () => { x: number; y: number };
    audio: () => { musicLog: string[]; started: string[] };
  };
};
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
const spawn = (page: Page, k: string, dx: number, dy: number) =>
  page.evaluate(([k, dx, dy]) => (window as unknown as Q).__KYNT_QA__.spawn(k, dx, dy), [k, dx, dy] as const);
const events = (page: Page, kind: string) =>
  sim(page, `return s.abilityEvents.filter(e => e.kind === '${kind}').length;`) as Promise<number>;

test('kai: perfect dodge, counter, ult cinematic, kills, rhythm, music layer', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() =>
    localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: 'kai', settings: {}, unlocks: { cometheart: true } })),
  );
  await page.goto('/?qa=1&ascend=1&seed=22');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  const card = page.getByTestId('hero-card-kai');
  if (await card.count()) await card.click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2500);
  const dir = shotDir(process.env.TE_TAG ?? 'feel', 'kai');
  await sim(
    page,
    's.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.arenaHazard.nextAt = 1e9; const p = s.player; p.hp = p.maxHp = 1e6; p.nextXp = 1e9;',
  );

  // perfect dodge: a shot lands inside the dash's i-frames
  await spawn(page, 'pursuer', 90, 0);
  await spawn(page, 'pursuer', -90, 20);
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await page.waitForTimeout(40);
  await sim(
    page,
    'const p = s.player; p.dashRemaining = Math.max(p.dashRemaining, 0.2); p.invulnerable = Math.max(p.invulnerable, 0.25); s.enemyShots.push({ id: 99001, x: p.x, y: p.y, vx: 0, vy: 0, ttl: 0.5, damage: 5, radius: 14 });',
  ); // the page round-trip is longer than the 0.22 s dash
  await page.waitForTimeout(120);
  await page.screenshot({ path: join(dir, 'dodge-slowmo.png') });
  expect(await events(page, 'kai_dodge')).toBeGreaterThan(0);
  await page
    .waitForFunction(
      () =>
        (window as unknown as { __KYNT_QA__: { sim: () => { abilityEvents: { kind: string }[] } } }).__KYNT_QA__
          .sim()
          .abilityEvents.some(e => e.kind === 'kai_counter'),
      null,
      { timeout: 4000 },
    )
    .catch(() => undefined);
  await page.screenshot({ path: join(dir, 'counter.png') });
  const counters = await sim(page, 'return (s.hx.pd?.n ?? 0) + s.abilityEvents.filter(e => e.kind === "kai_counter").length;');

  // kills: a crowd and heavy hits (launch / dissolve ghosts)
  for (let i = 0; i < 10; i++) await spawn(page, 'pursuer', Math.cos(i) * 110, Math.sin(i) * 90);
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(260);
  await page.screenshot({ path: join(dir, 'kills-a.png') });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(dir, 'kills-b.png') });

  // ultimate cinematic: push-in, freeze, release
  for (let i = 0; i < 6; i++) await spawn(page, 'bruiser', 140 + i * 10, -60 + i * 25);
  await sim(page, 's.b22.ult.unlocked = true; s.b22.ult.charge = 1e9; s.b22.ult.cd = 0;');
  await page.waitForTimeout(200);
  await page.keyboard.press('KeyR');
  for (const ms of [300, 600, 900, 900]) {
    await page.waitForTimeout(ms);
    await page.screenshot({ path: join(dir, `ult-${ms}-${Date.now() % 1000}.png`) });
  }
  const ults = await sim(page, 'return s.b22.ev.filter(e => e.kind === "ult_start").length;');

  // rhythm: a swarm surge banner, an elite pack, a champion and the music stem
  await sim(page, 's.enemies.length = 0; s.spawnTimer = 0; s.nextFlanker = 0; s.time = 96;');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(dir, 'rhythm-swarm.png') });
  const swarm = await sim(page, 'return [s.announce?.id ?? "", s.plan.id, s.phase, s.encounter.forced, s.time.toFixed(1)].join(" ");');
  await sim(page, 's.time = 241;');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(dir, 'rhythm-champion.png') });
  const champ = await sim(page, 'return s.enemies.filter(e => e.ex?.champ).length;');
  const audio = await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.audio());
  console.log(
    JSON.stringify({
      counters,
      ults,
      swarm,
      champ,
      musicLog: audio.musicLog.slice(-12),
      started: audio.started.filter(n => /kill|hit_|dodge|counter/.test(n)).slice(-20),
    }),
  );
  expect(ults).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
