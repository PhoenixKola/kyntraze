import { test, type Page } from '@playwright/test';
import { report } from './tc-run';

/* Pass C performance, matched scene on any build that has the dev QA hooks (TC_BASE=<baseline url> runs it unchanged on 7bf0fcd). Kai in a real Rush run with a
   44-foe ring: Base autos, Stillfire Apex autos + Rift, then three natural Overdrive cycles (G by key, the 10 s fused state, expiry, companion reform).
   Records rAF frame-time p50/p95/p99/max and frames over 33 ms per phase, peak visible display objects, texture count and JS heap after each cycle. TC_TAG names the report. */
const TAG = process.env.TC_TAG ?? 'wip';
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
const tap = async (page: Page, key: string, hold = 60) => {
  await page.keyboard.down(key);
  await page.waitForTimeout(hold);
  await page.keyboard.up(key);
};
type Scene = { children: { list: { visible: boolean }[] }; textures: { getTextureKeys: () => string[] } };
const visible = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __KYNT_QA__: { scene: () => Scene } }).__KYNT_QA__.scene().children.list.filter(o => o.visible).length,
  );
const textures = (page: Page) =>
  page.evaluate(() => (window as unknown as { __KYNT_QA__: { scene: () => Scene } }).__KYNT_QA__.scene().textures.getTextureKeys().length);
const heap = (page: Page) =>
  page.evaluate(
    () => Math.round(((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1e5) / 10,
  );

async function phase(page: Page, ms: number, act: () => Promise<void>) {
  await page.evaluate(() => {
    const w = window as unknown as { __tcFt: number[]; __tcOn: boolean };
    w.__tcFt = [];
    w.__tcOn = true;
    let last = performance.now();
    const f = (t: number) => {
      if (!w.__tcOn) return;
      w.__tcFt.push(t - last);
      last = t;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  let peak = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await act();
    peak = Math.max(peak, await visible(page));
  }
  const ft = await page.evaluate(() => {
    const w = window as unknown as { __tcFt: number[]; __tcOn: boolean };
    w.__tcOn = false;
    return w.__tcFt.slice(5);
  });
  const s = [...ft].sort((a, b) => a - b),
    at = (q: number) => +s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(2);
  return {
    frames: s.length,
    p50: at(0.5),
    p95: at(0.95),
    p99: at(0.99),
    max: +s[s.length - 1].toFixed(2),
    over33: s.filter(v => v > 33.4).length,
    peakVisible: peak,
  };
}
const ring = (page: Page) =>
  page.evaluate(() => {
    const Q = (window as unknown as { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void } }).__KYNT_QA__;
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 2,
        r = 120 + (i % 4) * 55;
      Q.spawn(i % 5 ? 'pursuer' : 'bruiser', Math.cos(a) * r, Math.sin(a) * r * 0.7);
    }
  });

test('Kai: matched 44-foe scene, Base, Apex and three Overdrive incarnation cycles', async ({ page }) => {
  test.setTimeout(600_000);
  await page.goto('/?qa=1&unlock=all&seed=22&arena=gloam');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('hero-card-kai').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2500);
  await page.mouse.move(1000, 360);
  const out: Record<string, unknown> = { startTextures: await textures(page), startHeapMB: await heap(page) };
  const stage = async (form: number) => {
    await sim(
      page,
      `s.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.cast = null; s.cinema = null; const p = s.player;
      p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.x = 900; p.y = 760; p.form = ${form}; p.drive = 100; s.cometUnlocked = true; s.apexUnlocked = true; s.apexGate = 0; p.attackClock = 0;`,
    );
    await ring(page);
    await sim(page, 'for (const e of s.enemies) { e.attackCd = 1e9; e.damage = 0; e.hp = e.maxHp = 1e7; }');
    await page.waitForTimeout(500);
  };
  const keep = () => sim(page, 'const p = s.player; p.drive = 100; p.hp = p.maxHp; p.riftCooldown = 0;');
  await stage(0);
  out.base = await phase(page, 6000, async () => {
    await keep();
    await page.waitForTimeout(250);
  });
  await stage(3);
  out.apex = await phase(page, 6000, async () => {
    await keep();
    await tap(page, 'KeyR');
    await page.waitForTimeout(700);
  });
  for (let c = 1; c <= 3; c++) {
    await sim(page, 's.player.odMeter = 100;');
    await page.waitForTimeout(150);
    await tap(page, 'KeyG');
    out[`overdrive${c}`] = await phase(page, 9500, async () => {
      await keep();
      await page.waitForTimeout(300);
    });
    await page.waitForFunction(
      () => (window as unknown as { __KYNT_QA__: { sim: () => { player: { odT: number } } } }).__KYNT_QA__.sim().player.odT <= 0,
      undefined,
      { timeout: 15_000 },
    );
    out[`afterCycle${c}`] = {
      reform: await phase(page, 2500, async () => {
        await page.waitForTimeout(250);
      }),
      textures: await textures(page),
      heapMB: await heap(page),
    };
  }
  report(`perf-${TAG}.json`, out);
  console.log(JSON.stringify(out));
});
