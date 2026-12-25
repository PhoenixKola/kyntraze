import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { shotDir } from './ta-run';

/* Pass A6 in the real game: three pursuers spawned straight behind the Gloam generator walk around it and reach Kai at normal speed.
   Positions are sampled from the live simulation every 100 ms; no sample may sit inside the generator's footprint (grown by the foe's radius). */
const TAG = process.env.TA_TAG ?? 'wip';
const GEN = { x: 690, y: 465, w: 125, h: 55 };
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);

test('foes walk around the Gloam generator and rejoin the fight', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?qa=1&unlock=all&seed=22&arena=gloam');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('hero-card-kai').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2000);
  expect(await sim(page, 'return s.arenaId;')).toBe('gloam');
  await sim(
    page,
    's.enemies.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.player.hp = s.player.maxHp; s.player.invulnerable = 1e9; s.player.attackClock = 1e9; s.player.x = 752; s.player.y = 640;',
  );
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const Q = (window as unknown as { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void } }).__KYNT_QA__;
    Q.spawn('pursuer', 0, -235);
    Q.spawn('pursuer', -30, -260);
    Q.spawn('bruiser', 30, -270);
  });
  await sim(
    page,
    'for (const e of s.enemies) { e.attackCd = 1e9; e.damage = 0; e.hp = e.maxHp = 1e9; e.speed = e.kind === "bruiser" ? 46 : 74; } return s.enemies.length;',
  );
  const dir = shotDir(TAG, 'terrain'),
    log: { t: number; foes: { x: number; y: number; r: number }[] }[] = [];
  for (let i = 0; i <= 90; i++) {
    const foes = (await sim(
      page,
      's.player.x = 752; s.player.y = 640; return s.enemies.filter(e => e.hp > 0).map(e => ({ x: e.x, y: e.y, r: e.radius }));',
    )) as { x: number; y: number; r: number }[];
    log.push({ t: i / 10, foes });
    for (const f of foes) {
      const cx = Math.min(Math.max(f.x, GEN.x), GEN.x + GEN.w),
        cy = Math.min(Math.max(f.y, GEN.y), GEN.y + GEN.h);
      expect((f.x - cx) ** 2 + (f.y - cy) ** 2, `foe inside the generator at ${i / 10}s`).toBeGreaterThanOrEqual(f.r * f.r - 0.5);
    }
    if (i % 15 === 0) await page.screenshot({ path: join(dir, `t${String(i / 10).replace('.', '_')}.png`) });
    await page.waitForTimeout(100);
  }
  writeFileSync(join(dir, 'positions.json'), JSON.stringify(log));
  const last = log[log.length - 1].foes;
  expect(last.length).toBe(3);
  for (const f of last) expect(Math.hypot(f.x - 752, f.y - 640)).toBeLessThan(140);
});
