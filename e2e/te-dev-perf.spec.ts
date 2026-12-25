import { test, type Page } from '@playwright/test';
import { report } from './te-run';

/* Pass E performance on the Pass D method (td-dev-perf.spec.ts: the same 44-foe ring, rAF frame times, peak visible objects, textures, JS heap; TC_UNCAP=1 lifts vsync).
   Per hero (TE_HEROES, default all four) in Form II: every move cycled with real keys while the crowd stands, so persistent fields, clones, wells and orbits overlap,
   then the earned ultimate, then a quiet tail; three rounds each so texture and object counts can be compared across repeats. TE_TAG names the report;
   TC_BASE runs the same spec against a baseline build. */
const TAG = process.env.TE_TAG ?? 'wip';
const HEROES = (process.env.TE_HEROES ?? 'ren,sora,vex,astra').split(',');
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
const objects = (page: Page) =>
  page.evaluate(() => (window as unknown as { __KYNT_QA__: { scene: () => Scene } }).__KYNT_QA__.scene().children.list.length);
const textures = (page: Page) =>
  page.evaluate(() => (window as unknown as { __KYNT_QA__: { scene: () => Scene } }).__KYNT_QA__.scene().textures.getTextureKeys().length);
const heap = (page: Page) =>
  page.evaluate(
    () => Math.round(((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1e5) / 10,
  );
async function phase(page: Page, ms: number, act: () => Promise<void>) {
  await page.evaluate(() => {
    const w = window as unknown as { __teFt: number[]; __teOn: boolean };
    w.__teFt = [];
    w.__teOn = true;
    let last = performance.now();
    const f = (t: number) => {
      if (!w.__teOn) return;
      w.__teFt.push(t - last);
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
    const w = window as unknown as { __teFt: number[]; __teOn: boolean };
    w.__teOn = false;
    return w.__teFt.slice(5);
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

for (const hero of HEROES)
  test(`Pass E perf: ${hero} Form II, 44 foes, every move, ultimate, three rounds`, async ({ page }) => {
    test.setTimeout(900_000);
    await page.addInitScript(
      h =>
        localStorage.setItem(
          'kyntraze-b00-v1-qa',
          JSON.stringify({
            version: 1,
            hero: h,
            settings: {},
            unlocks: { cometheart: true, stillfire: true, ren: true, sora: true, vex: true, astra: true },
            b22: { v: 1, renF2: true, soraF2: true },
          }),
        ),
      hero,
    );
    await page.goto('/?qa=1&ascend=1&seed=22&arena=gloam');
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId(`hero-card-${hero}`).click();
    await page.getByTestId('start-run').click();
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
    await page.waitForTimeout(2500);
    await page.mouse.move(1000, 360);
    const out: Record<string, unknown> = { hero, startTextures: await textures(page), startHeapMB: await heap(page) };
    const keep = () =>
      sim(
        page,
        'const p = s.player; p.hp = p.maxHp; p.drive = 100; p.qCooldown = 0; p.beamCooldown = 0; p.sphereCooldown = 0; p.sigCd = 0; s.b22.ult.charge = 0;',
      );
    for (let round = 1; round <= 3; round++) {
      await sim(
        page,
        `s.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.arenaHazard.nextAt = 1e9; const p = s.player;
      p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.x = 900; p.y = 760; p.form = 2; p.drive = 100; p.flyT = 0; p.attackClock = 0; s.b22.ult.unlocked = true; s.b22.ult.charge = 0; s.run.noFamiliar = true;`,
      );
      await ring(page);
      await sim(page, 'for (const e of s.enemies) { e.attackCd = 1e9; e.damage = 0; e.hp = e.maxHp = 1e7; }');
      await page.waitForTimeout(500);
      const keys = ['KeyQ', 'KeyE', 'KeyR', 'KeyV'];
      let i = 0;
      const moves = await phase(page, 9000, async () => {
        await keep();
        const k = keys[i++ % keys.length];
        await tap(page, k, k === 'KeyV' ? 700 : k === 'KeyE' && hero === 'sora' ? 500 : 60);
        await page.waitForTimeout(450);
      });
      await sim(page, 's.b22.ult.charge = 100; s.b22.ult.cd = 0;');
      await page.waitForTimeout(100);
      await tap(page, 'KeyR');
      const ult = await phase(page, 3200, async () => {
        await page.waitForTimeout(250);
      });
      const tail = await phase(page, 2000, async () => {
        await page.waitForTimeout(250);
      });
      out[`round${round}`] = { moves, ult, tail, textures: await textures(page), objects: await objects(page), heapMB: await heap(page) };
    }
    out.endTextures = await textures(page);
    out.endHeapMB = await heap(page);
    report(`perf-${hero}-${TAG}.json`, out);
    console.log(JSON.stringify(out));
  });
