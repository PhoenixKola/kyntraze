import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './tb-run';

/* Pass B co-op evidence: Kai's layers with a partner on the same screen. Kai P1 + Ren P2, then Ren P1 + Kai P2 (partner renderer), each casting
   E / R / V in Stillfire Apex and Cometheart through real keys. Frames are timed strips; the log records forms, casts and partner textures. */
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
type Qa = {
  scene: () => {
    entityRenderer: { debugPose: () => { texture: string } };
    partnerRenderer: { debugPose: () => { texture: string } } | null;
  };
};
const poses = (page: Page) =>
  page.evaluate(() => {
    const sc = (window as unknown as { __KYNT_QA__: Qa }).__KYNT_QA__.scene();
    return { p1: sc.entityRenderer.debugPose().texture, p2: sc.partnerRenderer?.debugPose().texture ?? null };
  });

async function start(page: Page, p1: 'kai' | 'ren', p2: 'kai' | 'ren') {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(h => localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: h, settings: {} })), p1);
  await page.goto(`/?seed=22&qa=1&unlock=all&arena=gloam&hero=${p1}`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId('coop-local').click();
  await page.getByTestId(`coop-${p2}`).click();
  await page.getByTestId('mode-confirm').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2000);
}
/** Both players parked side by side, foes east of the Kai slot, forms forced on the Kai slot. */
async function stage(page: Page, kaiSlot: 0 | 1, form: number) {
  await sim(
    page,
    `s.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.cast = null; s.cinema = null; s.cometUnlocked = true; s.apexUnlocked = true; s.apexGate = 0;
    const P = s.party; for (let i = 0; i < 2; i++) { const p = P.cur === i ? s.player : P.slots[i].bag.player; p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.attackClock = 1e9; p.vx = 0; p.vy = 0; p.x = 900; p.y = i === ${kaiSlot} ? 760 : 900; p.drive = 100; p.sigCd = 0; p.beamCooldown = 0; p.sphereCooldown = 0; p.qCooldown = 0; p.riftCooldown = 0; if (i === ${kaiSlot}) p.form = ${form}; const b = P.slots[i].bag; if (b && P.cur !== i) { b.cometUnlocked = true; b.apexUnlocked = true; b.apexGate = 0; b.cast = null; } }`,
  );
  await page.evaluate(() => {
    const Q = (window as unknown as { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void } }).__KYNT_QA__;
    for (const [k, x, y] of [
      ['pursuer', 170, 0],
      ['bruiser', 260, -30],
      ['pursuer', 330, 40],
      ['pursuer', 230, 70],
    ] as const)
      Q.spawn(k, x, y);
  });
  await sim(page, 'for (const e of s.enemies) { e.attackCd = 1e9; e.damage = 0; e.hp = e.maxHp = 1e6; }');
}
async function cast(page: Page, dir: string, key: string, hold: number, shots: number[]) {
  const t0 = Date.now();
  await page.keyboard.down(key);
  let held = true;
  if (!hold) {
    await page.waitForTimeout(60);
    await page.keyboard.up(key);
    held = false;
  }
  for (const at of shots) {
    const w = at - (Date.now() - t0);
    if (w > 0) await page.waitForTimeout(w);
    if (held && Date.now() - t0 >= hold) {
      await page.keyboard.up(key);
      held = false;
    }
    await page.screenshot({ path: join(dir, `t${String(at).padStart(4, '0')}.png`) });
  }
  if (held) await page.keyboard.up(key);
  await page.waitForTimeout(900);
}
const KAI_KEYS = { e: 'KeyE', r: 'KeyR', v: 'KeyV' },
  P2_KEYS = { e: 'Period', r: 'Slash', v: 'Quote' };
const MOVES = [
  { k: 'e' as const, hold: 700, shots: [200, 600, 900, 1300] },
  { k: 'r' as const, hold: 0, shots: [150, 600, 1100, 1700] },
  { k: 'v' as const, hold: 900, shots: [300, 900, 1300, 1900, 2600] },
];

for (const [p1, p2] of [
  ['kai', 'ren'],
  ['ren', 'kai'],
] as const) {
  test(`Pass B co-op: ${p1} P1 + ${p2} P2, Kai casts in Cometheart and Stillfire Apex`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('console', m => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', e => errors.push(String(e)));
    await start(page, p1, p2);
    const kaiSlot = p1 === 'kai' ? 0 : 1,
      keys = kaiSlot === 0 ? KAI_KEYS : P2_KEYS;
    if (kaiSlot === 0) await page.mouse.move(1000, 360);
    const log: Record<string, unknown> = {};
    for (const form of [2, 3])
      for (const m of MOVES) {
        await stage(page, kaiSlot, form);
        await page.waitForTimeout(400);
        const id = `${p1}-${p2}-f${form}-${m.k}`;
        await cast(page, shotDir('coop', id), keys[m.k], m.hold, m.shots);
        log[id] = {
          poses: await poses(page),
          state: await sim(
            page,
            `const P = s.party, k = P.cur === ${kaiSlot} ? s.player : P.slots[${kaiSlot}].bag.player; return { form: k.form, events: (P.cur === ${kaiSlot} ? s.abilityEvents : P.slots[${kaiSlot}].bag.abilityEvents ?? s.abilityEvents).slice(-10).map(e => e.kind) };`,
          ),
        };
      }
    report(`coop-${p1}-${p2}.json`, { log, errors });
    const pz = await poses(page);
    expect(pz.p1.startsWith(p1)).toBe(true);
    expect(pz.p2?.startsWith(p2)).toBe(true);
    expect(errors).toEqual([]);
  });
}
