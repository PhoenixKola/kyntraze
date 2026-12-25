import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir } from './te-run';

/** Audit pass evidence: the Rush HUD at 1280x720 and a mixed crowd (contact shadows, elite rings, hit numbers). TE_HERO picks the hero, TE_ARENA the arena. */
const HERO = process.env.TE_HERO ?? 'kai';
type Q = { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void; heroScreen: () => { x: number; y: number } } };
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);

test(`${HERO}: HUD and crowd readability`, async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(
    h => localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: h, settings: {}, unlocks: { cometheart: true } })),
    HERO,
  );
  await page.goto(`/?qa=1&ascend=1&seed=22${process.env.TE_ARENA ? `&arena=${process.env.TE_ARENA}` : ''}`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  const card = page.getByTestId(`hero-card-${HERO}`);
  if (await card.count()) await card.click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2500);
  const dir = shotDir(process.env.TE_TAG ?? 'audit', `${HERO}${process.env.TE_ARENA ? '-' + process.env.TE_ARENA : ''}`);
  await page.screenshot({ path: join(dir, 'hud-start.png') });
  for (const n of ['idle-a', 'idle-b']) {
    const c = await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.heroScreen());
    await page.screenshot({ path: join(dir, `${n}.png`), clip: { x: c.x - 60, y: c.y - 30, width: 120, height: 140 } });
    await page.waitForTimeout(1150);
  }
  await sim(
    page,
    's.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.arenaHazard.nextAt = 1e9; const p = s.player; p.hp = p.maxHp = 1e6;',
  );
  const ring: [string, number, number][] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    ring.push(['pursuer', Math.cos(a) * (110 + (i % 3) * 30), Math.sin(a) * (80 + (i % 3) * 24)]);
  }
  ring.push(['bruiser', 170, -40], ['aegis', -170, 30], ['cantor', 40, -150], ['ranged', -60, 160], ['flanker', 200, 90]);
  for (const [k, dx, dy] of ring)
    await page.evaluate(([k, dx, dy]) => (window as unknown as Q).__KYNT_QA__.spawn(k, dx, dy), [k, dx, dy] as const);
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(dir, 'crowd-0.png') });
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(dir, 'crowd-1.png') });
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(450);
  await page.screenshot({ path: join(dir, 'crowd-q.png') });
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(dir, 'crowd-e.png') });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(dir, 'crowd-2.png') });
  expect(errors).toEqual([]);
});
