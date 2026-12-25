import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir } from './te-run';

/** The perfect dodge and counter of every hero in a real run, and the danger warnings of ordinary foes, at two window sizes. */
type Q = {
  __KYNT_QA__: {
    spawn: (k: string, dx?: number, dy?: number) => void;
    sim: () => never;
    enemyStats: () => { tele: number };
    audio: () => { started: string[] };
  };
};
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
async function start(page: Page, hero: string, w = 1280, h = 720) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width: w, height: h });
  await page.addInitScript(
    h => localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: h, settings: { pauseOnBlur: false } })),
    hero,
  );
  await page.goto('/?qa=1&ascend=1&seed=22');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2000);
  await sim(
    page,
    's.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.arenaHazard.nextAt = 1e9; const p = s.player; p.hp = p.maxHp = 1e6; p.nextXp = 1e9;',
  );
  return errors;
}
for (const hero of ['kai', 'ren', 'sora', 'vex', 'astra'])
  test(`${hero}: dashing through an attack opens the counter`, async ({ page }) => {
    const errors = await start(page, hero),
      kind = hero === 'kai' ? 'kai' : 'hero';
    for (const [x, y] of [
      [190, 0],
      [215, -45],
      [-60, 50],
    ])
      await page.evaluate(([x, y]) => (window as unknown as Q).__KYNT_QA__.spawn('bruiser', x, y), [x, y]);
    await sim(
      page,
      'for (const e of s.enemies) { e.hp = e.maxHp = 1e5; } window.__seen = new Set(); const f = () => { for (const e of s.abilityEvents) window.__seen.add(e.kind); requestAnimationFrame(f); }; f();',
    );
    await page.keyboard.down('KeyD');
    await page.keyboard.press('Space', { delay: 60 });
    await page.keyboard.up('KeyD');
    await sim(
      page,
      'const p = s.player; p.dashRemaining = Math.max(p.dashRemaining, 0.2); p.invulnerable = Math.max(p.invulnerable, 0.25); s.enemyShots.push({ id: 99001, x: p.x, y: p.y, vx: 0, vy: 0, ttl: 0.5, damage: 5, radius: 14 });',
    ); // the page round-trip is longer than the dash
    const has = (k: string) =>
      page.waitForFunction(k => (window as unknown as { __seen: Set<string> }).__seen.has(k), k, { timeout: 5000 });
    await has(`${kind}_dodge`);
    await has(`${kind}_counter`);
    await page.screenshot({ path: join(shotDir('dodge'), `${hero}.png`) });
    if (hero === 'vex' || hero === 'astra') await has('hero_counter_after');
    expect((await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.audio().started)).includes('perfect_dodge')).toBe(true);
    expect(errors).toEqual([]);
  });
for (const [w, h] of [
  [1280, 720],
  [640, 360],
])
  test(`warnings show for ordinary foes and one off screen (${w}x${h})`, async ({ page }) => {
    const errors = await start(page, 'sora', w, h);
    for (const [k, x, y] of [
      ['pursuer', -60, 10],
      ['bruiser', 80, 40],
      ['ranged', 200, -90],
      ['cantor', -220, -80],
      ['ranged', 60, -420],
    ] as const)
      await page.evaluate(([k, x, y]) => (window as unknown as Q).__KYNT_QA__.spawn(k as string, x as number, y as number), [k, x, y]);
    await sim(
      page,
      'const at = s.enemies.map(e => [e.x, e.y]); const f = () => { s.enemies.forEach((e, i) => { const p = s.player, d = Math.hypot(p.x - e.x, p.y - e.y); [e.x, e.y] = at[i]; e.hp = e.maxHp; e.stagger = 0; e.mode = "windup"; e.modeT = 0.2; e.aimX = (p.x - e.x) / d; e.aimY = (p.y - e.y) / d; }); requestAnimationFrame(f); }; f();',
    );
    await page.waitForFunction(() => (window as unknown as Q).__KYNT_QA__.enemyStats().tele === 5);
    await page.waitForTimeout(200);
    await page.screenshot({ path: join(shotDir('dodge'), `warnings-${w}.png`) });
    expect(errors).toEqual([]);
  });
