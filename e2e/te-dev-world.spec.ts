import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir } from './te-run';

/** World feel evidence (Classic Rush): enemy motion sheets in three views, particles on hits and kills, the screen grade (storm, low HP, death) and shockwave ripples; Astra's new event visuals. */
type Q = { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void; scene: () => unknown } };
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
const scene = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const sc = window.__KYNT_QA__.scene(); ' + f + ' })()') as never);
const spawn = (page: Page, k: string, dx: number, dy: number) =>
  page.evaluate(([k, dx, dy]) => (window as unknown as Q).__KYNT_QA__.spawn(k, dx, dy), [k, dx, dy] as const);
const feel = (page: Page) =>
  scene(page, 'return sc.worldFeel ? sc.worldFeel.stats() : null;') as Promise<{
    sparks: number;
    debris: number;
    dust: number;
    ripples: number;
    active: boolean;
    grade: { sat: number; edgeSat: number; vig: number; tintK: number };
  } | null>;

async function boot(page: Page, hero: string) {
  await page.addInitScript(
    h => localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: h, settings: {}, unlocks: { cometheart: true } })),
    hero,
  );
  await page.goto(`/?qa=1&seed=31${hero === 'kai' ? '' : `&hero=${hero}`}`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  const card = page.getByTestId(`hero-card-${hero}`);
  if (await card.count()) await card.click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2500);
  await sim(
    page,
    's.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.arenaHazard.nextAt = 1e9; const p = s.player; p.hp = p.maxHp = 1e6; p.nextXp = 1e9;',
  );
}

test('world feel: enemy views, particles, grade and ripples', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await boot(page, 'kai');
  const dir = shotDir(process.env.TE_TAG ?? 'world', 'kai');

  // enemies walk in from every side: the sheet's view follows the travel direction
  const kinds = ['pursuer', 'flanker', 'bruiser', 'ranged', 'aegis', 'cantor'];
  for (let i = 0; i < kinds.length; i++) {
    const a = (i / kinds.length) * Math.PI * 2;
    await spawn(page, kinds[i], Math.cos(a) * 260, Math.sin(a) * 200);
  }
  await sim(page, 's.enemies.forEach(e => { e.speed = 70; e.attackCd = 99; });');
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(dir, 'enemies-approach.png') });
  const views = (await scene(
    page,
    `return sc.children.list.filter(o => o.texture && String(o.texture.key).startsWith('enemy-motion-') && o.visible).map(o => [o.texture.key.replace('enemy-motion-', ''), Math.floor(Number(o.frame.name) / 16)]);`,
  )) as [string, number][];
  console.log('views', JSON.stringify(views));
  expect(views.length).toBe(6);
  expect(new Set(views.map(v => v[1])).size).toBeGreaterThanOrEqual(2);

  // attack poses: wind-up and release frames from the new sheets
  await sim(page, 's.enemies.forEach(e => { e.attackCd = 0; e.speed = 70; });');
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(dir, 'enemies-attack.png') });

  // hits and kills: sparks and debris particles
  await sim(page, 's.enemies.length = 0;');
  for (let i = 0; i < 10; i++) await spawn(page, i % 3 ? 'pursuer' : 'bruiser', Math.cos(i) * 110, Math.sin(i) * 90);
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyQ');
  let peak = { sparks: 0, debris: 0 };
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(80);
    const f = await feel(page);
    if (f) peak = { sparks: Math.max(peak.sparks, f.sparks), debris: Math.max(peak.debris, f.debris) };
    if (i === 3) await page.screenshot({ path: join(dir, 'kills-particles.png') });
  }
  console.log('particles', JSON.stringify(peak));
  expect(peak.sparks + peak.debris).toBeGreaterThan(0);

  // dash dust
  await page.keyboard.press('Space');
  await page.waitForTimeout(60);
  const dust = (await feel(page))?.dust ?? 0;
  await page.screenshot({ path: join(dir, 'dash-dust.png') });

  // rift storm grade
  await sim(
    page,
    's.enemies.length = 0; s.rhythm = s.rhythm ?? { cycle: -1, packs: 0, champ: 0, champIds: [], storm: 0, stormUntil: 0, announced: {} }; s.rhythm.stormUntil = s.time + 8;',
  );
  await page.waitForTimeout(1200);
  const storm = await feel(page);
  await page.screenshot({ path: join(dir, 'grade-storm.png') });
  await sim(page, 's.rhythm.stormUntil = 0;');
  await page.waitForTimeout(1500);

  // low HP: edge drain and heartbeat vignette
  await sim(page, 'const p = s.player; p.maxHp = 200; p.hp = 18;');
  await page.waitForTimeout(1200);
  const low = await feel(page);
  await page.screenshot({ path: join(dir, 'grade-lowhp.png') });
  await sim(page, 'const p = s.player; p.hp = p.maxHp = 1e6;');
  await page.waitForTimeout(1500);

  // ultimate: the release ripple
  for (let i = 0; i < 6; i++) await spawn(page, 'bruiser', 140 + i * 10, -60 + i * 25);
  await sim(page, 's.b22.ult.unlocked = true; s.b22.ult.charge = 1e9; s.b22.ult.cd = 0;');
  await page.waitForTimeout(200);
  await page.keyboard.press('KeyR');
  let ripples = 0;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(100);
    const f = await feel(page);
    if (f && f.ripples > ripples) {
      ripples = f.ripples;
      await page.screenshot({ path: join(dir, `ult-ripple-${i}.png`) });
    }
  }

  // bruiser slam ripple
  await sim(page, 's.enemies.length = 0;');
  await spawn(page, 'bruiser', 60, 0);
  await sim(page, 's.enemies.forEach(e => { e.attackCd = 0; e.damage = 0; });');
  let slam = 0;
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(100);
    const f = await feel(page);
    if (f && f.ripples > 0) {
      slam = f.ripples;
      await page.screenshot({ path: join(dir, 'slam-ripple.png') });
      break;
    }
  }

  console.log(JSON.stringify({ dust, storm, low, ripples, slam }));
  expect(storm?.active).toBe(true);
  expect(storm!.grade.tintK).toBeGreaterThan(0.05);
  expect(low!.grade.edgeSat).toBeLessThan(0.8);
  expect(ripples).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('astra: new event visuals render without errors', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await boot(page, 'astra');
  const dir = shotDir(process.env.TE_TAG ?? 'world', 'astra');
  for (let i = 0; i < 6; i++) await spawn(page, 'pursuer', 120 + i * 12, -50 + i * 20);
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(dir, 'volley.png') });
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(200);
  await page.screenshot({ path: join(dir, 'orbit-start.png') });
  await page.waitForTimeout(600);
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(dir, 'horizon-cast.png') });
  const evs = (await sim(page, 'return s.abilityEvents.map(e => e.kind).filter(k => k.startsWith("astra:"));')) as string[];
  console.log(JSON.stringify(evs.slice(-20)));
  expect(evs.some(k => k.endsWith('volley'))).toBe(true);
  expect(errors).toEqual([]);
});
