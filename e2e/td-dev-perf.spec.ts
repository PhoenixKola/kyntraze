import { test, type Page } from '@playwright/test';
import { report } from './td-run';

/* Pass D performance on the Pass C method (tc-dev-perf.spec.ts: same 44-foe ring, rAF frame times, peak visible objects, textures, JS heap; TC_UNCAP=1 lifts vsync).
   New peaks: Flarebound and Cometheart flight with air casts, three Stillfire Transcendence cycles (fixture per cycle: feats, charge and the once-per-run flag are reset
   so the same lifecycle repeats; the presses are real G keys), and five reveal cycles (Flarebound instant, Cometheart and Apex repeats). TD_TAG names the report. */
const TAG = process.env.TD_TAG ?? 'wip';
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
    const w = window as unknown as { __tdFt: number[]; __tdOn: boolean };
    w.__tdFt = [];
    w.__tdOn = true;
    let last = performance.now();
    const f = (t: number) => {
      if (!w.__tdOn) return;
      w.__tdFt.push(t - last);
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
    const w = window as unknown as { __tdFt: number[]; __tdOn: boolean };
    w.__tdOn = false;
    return w.__tdFt.slice(5);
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

test('Kai Pass D: matched 44-foe scene, air casts, three Transcendence cycles, reveal cycles', async ({ page }) => {
  test.setTimeout(900_000);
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
      p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.x = 900; p.y = 760; p.form = ${form}; p.drive = 100; p.flyT = 0; s.cometUnlocked = true; s.apexUnlocked = true; s.apexGate = 0; p.attackClock = 0;`,
    );
    await ring(page);
    await sim(page, 'for (const e of s.enemies) { e.attackCd = 1e9; e.damage = 0; e.hp = e.maxHp = 1e7; }');
    await page.waitForTimeout(500);
  };
  const keep = () =>
    sim(
      page,
      'const p = s.player; p.drive = 100; p.hp = p.maxHp; p.riftCooldown = 0; p.qCooldown = 0; p.beamCooldown = 0; p.sphereCooldown = 0;',
    );
  for (const [form, keys] of [
    [1, ['KeyQ', 'KeyE']],
    [2, ['KeyR', 'KeyD']],
  ] as const) {
    await stage(form);
    await tap(page, 'AltLeft');
    await page.waitForTimeout(500);
    let i = 0;
    out[`air${form}`] = await phase(page, 6000, async () => {
      await keep();
      await tap(page, keys[i++ % 2], keys[i % 2] === 'KeyD' ? 400 : 60);
      await page.waitForTimeout(350);
    });
    await tap(page, 'AltLeft');
    await page.waitForTimeout(800);
  }
  await stage(3);
  for (let c = 1; c <= 3; c++) {
    await sim(
      page,
      'const u = s.b22.ult; u.unlocked = true; u.charge = 100; u.cd = 0; u.tx.evade = true; u.tx.contact = true; u.tx.spent = false; s.player.odMeter = 100;',
    );
    await page.waitForTimeout(150);
    await tap(page, 'KeyG');
    await page.waitForTimeout(900);
    await tap(page, 'KeyG');
    out[`transcend${c}`] = await phase(page, 4000, async () => {
      await keep();
      await page.waitForTimeout(250);
    });
    await page.waitForFunction(
      () => (window as unknown as { __KYNT_QA__: { sim: () => { player: { odT: number } } } }).__KYNT_QA__.sim().player.odT <= 0,
      undefined,
      { timeout: 20_000 },
    );
    out[`afterTrans${c}`] = {
      reform: await phase(page, 2500, async () => {
        await page.waitForTimeout(250);
      }),
      textures: await textures(page),
      heapMB: await heap(page),
    };
  }
  const reveals: unknown[] = [];
  for (let c = 0; c < 5; c++) {
    const to = [1, 2, 3, 2, 3][c];
    await sim(
      page,
      `const p = s.player; p.form = 0; p.drive = ${to === 1 ? 70 : 100}; p.formCooldown = 0; s.cinema = null; s.cometUnlocked = ${to !== 1}; s.apexUnlocked = ${to === 3}; s.selector.pick = ${to};`,
    );
    await page.waitForTimeout(200);
    await tap(page, 'KeyF');
    if (to !== 1) {
      await page.waitForTimeout(120);
      await tap(page, 'KeyF');
    }
    reveals.push({
      to,
      ...(await phase(page, to === 1 ? 1500 : 3000, async () => {
        await page.waitForTimeout(250);
      })),
    });
  }
  out.reveals = reveals;
  out.endTextures = await textures(page);
  out.endHeapMB = await heap(page);
  report(`perf-${TAG}.json`, out);
  console.log(JSON.stringify(out));
});
