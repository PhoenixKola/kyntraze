import { test, type Page } from '@playwright/test';
import { report } from './tb-run';

/* Pass B performance: a real Rush run with a 40-foe crowd; per form, every ability is cast in turn (Q, E hold, R, V hold, auto) and the earned R once,
   while the page records requestAnimationFrame deltas. Reports p50 / p95 / p99 / max frame ms and the arena scene's live display-list size per form. TB_REDUCED=1 measures Reduced Effects. */
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
const tap = async (page: Page, key: string, hold = 60) => {
  await page.keyboard.down(key);
  await page.waitForTimeout(hold);
  await page.keyboard.up(key);
};

test('Kai: frame time under every ability, all forms', async ({ page }) => {
  test.setTimeout(600_000);
  if (process.env.TB_REDUCED) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?qa=1&unlock=all&seed=22&arena=gloam');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('hero-card-kai').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2500);
  await page.mouse.move(1000, 360);
  const out: Record<string, unknown> = {};
  for (const form of [0, 1, 2, 3]) {
    await sim(
      page,
      `s.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.cast = null; s.cinema = null; const p = s.player;
      p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.x = 900; p.y = 760; p.form = ${form}; p.drive = 100; p.odT = 0; s.cometUnlocked = true; s.apexUnlocked = true; s.apexGate = 0;
      s.b22.ult.unlocked = true; s.b22.ult.charge = 1e6; s.b22.ult.cd = 0;`,
    );
    await page.evaluate(() => {
      const Q = (window as unknown as { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void } }).__KYNT_QA__;
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2,
          r = 140 + (i % 4) * 60;
        Q.spawn(i % 5 ? 'pursuer' : 'bruiser', Math.cos(a) * r, Math.sin(a) * r * 0.7);
      }
    });
    await sim(page, 'for (const e of s.enemies) { e.attackCd = 1e9; e.damage = 0; e.hp = e.maxHp = 1e7; }');
    await page.evaluate(() => {
      const w = window as unknown as { __tbFt: number[]; __tbOn: boolean };
      w.__tbFt = [];
      w.__tbOn = true;
      let last = performance.now();
      const f = (t: number) => {
        if (!w.__tbOn) return;
        w.__tbFt.push(t - last);
        last = t;
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
    const reset = () =>
      sim(
        page,
        'const p = s.player; p.drive = 100; p.sigCd = 0; p.beamCooldown = 0; p.sphereCooldown = 0; p.qCooldown = 0; p.riftCooldown = 0; p.attackClock = 0;',
      );
    let peak = 0;
    const count = async () => {
      const n = await page.evaluate(
        () =>
          (window as unknown as { __KYNT_QA__: { scene: () => { children: { list: { visible: boolean }[] } } } }).__KYNT_QA__
            .scene()
            .children.list.filter(o => o.visible).length,
      );
      peak = Math.max(peak, n);
    };
    await reset();
    await tap(page, 'KeyQ');
    await page.waitForTimeout(900);
    await count();
    await reset();
    await tap(page, 'KeyE', 1100);
    await page.waitForTimeout(900);
    await count();
    await reset();
    await tap(page, 'KeyR');
    await page.waitForTimeout(1600);
    await count();
    await reset();
    await tap(page, 'KeyV', 1600);
    await page.waitForTimeout(1500);
    await count();
    await reset();
    await sim(page, 's.b22.ult.charge = 1e6; s.b22.ult.cd = 0;');
    await tap(page, 'KeyR');
    await page.waitForTimeout(800);
    await count();
    await page.waitForTimeout(1900);
    await count();
    const ft = await page.evaluate(() => {
      const w = window as unknown as { __tbFt: number[]; __tbOn: boolean };
      w.__tbOn = false;
      return w.__tbFt.slice(5);
    });
    const s = [...ft].sort((a, b) => a - b),
      at = (q: number) => +s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(2);
    out[`form${form}`] = {
      frames: s.length,
      p50: at(0.5),
      p95: at(0.95),
      p99: at(0.99),
      max: +s[s.length - 1].toFixed(2),
      over33: s.filter(v => v > 33.4).length,
      peakVisibleObjects: peak,
    };
  }
  report(`perf-${process.env.TB_REDUCED ? 'reduced' : 'full'}.json`, out);
  console.log(JSON.stringify(out));
});
