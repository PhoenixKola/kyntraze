import { test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './tb-run';

/* Pass B evidence: every Kai move in a real Rush run (Gloam, seed 22), driven by real key input with the pointer aiming east.
   Each move gets a strip of timed frames around Kai; TA_VIDEO=1 also films the run. TB_ONLY=<regex> limits the moves, TB_TAG names the folder, TB_REDUCED=1 captures with Reduced Effects. */
const TAG = process.env.TB_TAG ?? 'wip';
const ONLY = process.env.TB_ONLY ? new RegExp(process.env.TB_ONLY) : null;
const sim = (page: Page, f: string) => page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
const CLIP = { x: 200, y: 80, width: 1000, height: 560 };

interface Move { id: string; form: 0 | 1 | 2 | 3; foes?: [string, number, number][]; key?: string; hold?: number; shots: number[]; pre?: string; aim?: [number, number]; reveal?: boolean }
const EAST: [string, number, number][] = [['pursuer', 170, 0], ['bruiser', 260, -30], ['pursuer', 330, 40], ['pursuer', 230, 70]];
const RING: [string, number, number][] = [['pursuer', 120, -40], ['bruiser', -130, 30], ['pursuer', 60, 140], ['pursuer', -40, -150], ['bruiser', 200, 90]];
const MOVES: Move[] = [
  { id: 'f0-idle', form: 0, shots: [0, 400] },
  { id: 'f0-auto', form: 0, foes: [['pursuer', 60, 0]], pre: 's.player.attackClock = 0;', shots: [100, 300, 600, 900, 1200] },
  { id: 'f0-q-surge', form: 0, key: 'KeyQ', shots: [60, 300, 900] },
  { id: 'f0-e-lance', form: 0, foes: EAST, key: 'KeyE', hold: 900, shots: [150, 450, 800, 1000, 1150, 1400, 1800] },
  { id: 'f0-e-wall', form: 0, foes: [], key: 'KeyE', hold: 500, aim: [650, 60], shots: [300, 650, 900] },
  { id: 'f0-r-nova', form: 0, foes: EAST, key: 'KeyR', shots: [200, 500, 780, 950, 1150, 1250, 1320, 1400, 1550, 1800, 2300] },
  { id: 'f1-idle', form: 1, shots: [0, 400] },
  { id: 'f1-auto', form: 1, foes: [['pursuer', 60, 0]], pre: 's.player.attackClock = 0;', shots: [100, 300, 600, 900] },
  { id: 'f1-q-scatter', form: 1, foes: EAST, key: 'KeyQ', shots: [100, 300, 550, 900] },
  { id: 'f1-e-rising', form: 1, foes: EAST, key: 'KeyE', shots: [100, 250, 400, 550, 750, 1100] },
  { id: 'f1-r-crucible', form: 1, foes: EAST, key: 'KeyR', shots: [200, 500, 900, 1500, 2200, 2900, 3200] },
  { id: 'f1-v-vortex', form: 1, foes: [['bruiser', 150, 0], ['pursuer', 200, 60], ['pursuer', 210, -60]], key: 'KeyV', hold: 1800, shots: [300, 900, 1700, 1900, 2050, 2250, 2500, 2900] },
  { id: 'f2-idle', form: 2, shots: [0, 400] },
  { id: 'f2-auto', form: 2, foes: [['pursuer', 60, 0], ['pursuer', 120, 30]], pre: 's.player.attackClock = 0;', shots: [100, 300, 600, 900] },
  { id: 'f2-q-meteor', form: 2, foes: EAST, key: 'KeyQ', shots: [150, 350, 550, 800] },
  { id: 'f2-e-dragon', form: 2, foes: EAST, key: 'KeyE', shots: [150, 320, 420, 520, 750] },
  { id: 'f2-r-cannon', form: 2, foes: EAST, key: 'KeyR', shots: [300, 800, 1150, 1400, 1800, 2400, 2900, 3300] },
  { id: 'f2-v-thunder', form: 2, foes: [['bruiser', 150, 0], ['pursuer', 200, 60], ['pursuer', 210, -60]], key: 'KeyV', hold: 1800, shots: [300, 900, 1700, 1900, 2050, 2300, 2600, 3000] },
  { id: 'f3-idle', form: 3, shots: [0, 300, 600] },
  { id: 'f3-auto', form: 3, foes: [['pursuer', 60, 0]], pre: 's.player.attackClock = 0;', shots: [100, 300, 600, 900] },
  { id: 'f3-q-echo', form: 3, foes: EAST, key: 'KeyQ', shots: [100, 400, 1200] },
  { id: 'f3-e-rift', form: 3, foes: RING, key: 'KeyE', hold: 1300, shots: [200, 600, 1250, 1400, 1550, 1800, 2100, 2400, 2800] },
  { id: 'f3-e-rift-tap', form: 3, foes: EAST, key: 'KeyE', hold: 200, shots: [150, 300, 450, 700] },
  { id: 'f3-r-reversal', form: 3, foes: RING, key: 'KeyR', shots: [60, 200, 400, 600, 800, 1000, 1300] },
  { id: 'f3-v-palm', form: 3, foes: [['bruiser', 150, 0], ['pursuer', 200, 60], ['pursuer', 210, -60], ['pursuer', 90, -120]], key: 'KeyV', hold: 1800, shots: [300, 900, 1700, 1900, 2100, 2300, 2500, 2900] },
  { id: 'f1-reveal', form: 0, reveal: true, pre: 'f=1', shots: [200, 500, 900, 1300, 1700] },
  { id: 'f2-reveal', form: 0, reveal: true, pre: 'f=2', shots: [300, 900, 1500, 1700, 2000, 2500] },
  { id: 'f3-reveal', form: 0, reveal: true, pre: 'f=3', shots: [300, 1000, 1700, 2000, 2400, 2700, 3200, 3700] },
  { id: 'f3-ult', form: 3, foes: RING, pre: 'ult', key: 'KeyR', shots: [200, 450, 600, 950, 1350, 1600, 1750, 1950, 2300, 2700] },
  { id: 'f0-ult', form: 0, foes: RING, pre: 'ult', key: 'KeyR', shots: [450, 950, 1350, 1750, 2000] },
  { id: 'f2-od', form: 2, foes: EAST, pre: 'od', key: 'KeyG', shots: [150, 500, 1000, 2000] },
];

async function reset(page: Page, m: Move) {
  await sim(page, `s.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.cast = null; s.cinema = null; const p = s.player;
    p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.attackClock = 1e9; p.x = 900; p.y = 760; p.vx = 0; p.vy = 0; p.form = ${m.form}; p.drive = 100; p.sigCd = 0; p.beamCooldown = 0; p.sphereCooldown = 0; p.qCooldown = 0; p.riftCooldown = 0; p.odT = 0;
    s.cometUnlocked = true; s.apexUnlocked = true; s.apexGate = 0;`);
}
test('Kai: every move, timed frames', async ({ page }) => {
  test.setTimeout(900_000);
  if (process.env.TB_REDUCED) await page.emulateMedia({ reducedMotion: 'reduce' });   // Reduced Effects through prefers-reduced-motion
  await page.goto('/?qa=1&unlock=all&seed=22&arena=gloam'); await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click(); await page.getByTestId('hero-card-kai').click(); await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__)); await page.waitForTimeout(2500);
  const log: Record<string, unknown> = {};
  for (const m of MOVES) {
    if (ONLY && !ONLY.test(m.id)) continue;
    await reset(page, m); await page.mouse.move(...(m.aim ?? [1000, 360])); await page.waitForTimeout(900);
    if (m.foes?.length) { await page.evaluate(f => { const Q = (window as unknown as { __KYNT_QA__: { spawn: (k: string, dx?: number, dy?: number) => void } }).__KYNT_QA__; for (const [k, x, y] of f) Q.spawn(k, x, y); }, m.foes); await sim(page, 'for (const e of s.enemies) { e.attackCd = 1e9; e.damage = 0; e.hp = e.maxHp = 1e6; }'); }
    if (m.id.endsWith('-wall')) await sim(page, 's.player.x = 752; s.player.y = 640;');
    if (m.pre === 'ult') await sim(page, 's.b22.ult.unlocked = true; s.b22.ult.charge = 1e6; s.b22.ult.cd = 0;');
    if (m.pre === 'od') await sim(page, 's.player.odMeter = 100;');
    if (m.pre && !['ult', 'od'].includes(m.pre) && !m.pre.startsWith('f=')) await sim(page, m.pre);
    await page.waitForTimeout(250);
    const dir = shotDir(TAG, m.id), t0 = Date.now(); let held = false;
    if (m.reveal) { const to = +m.pre!.slice(2); await page.evaluate(async to => { const F = await import('/src/sim/FormSystem.ts' as string); const s = (window as unknown as { __KYNT_QA__: { sim: () => unknown } }).__KYNT_QA__.sim(); const t = s as { apexSeen: number; cometSeen: number }; t.apexSeen = 0; t.cometSeen = 0; F.activateForm(s, to); }, to); }
    else if (m.key) { await page.keyboard.down(m.key); held = true; if (!m.hold) { await page.waitForTimeout(60); await page.keyboard.up(m.key); held = false; } }
    for (const at of m.shots) {
      const wait = at - (Date.now() - t0); if (wait > 0) await page.waitForTimeout(wait);
      if (held && m.hold && Date.now() - t0 >= m.hold) { await page.keyboard.up(m.key!); held = false; }
      await page.screenshot({ path: join(dir, `t${String(at).padStart(4, '0')}.png`), clip: CLIP });
    }
    if (held) await page.keyboard.up(m.key!);
    log[m.id] = await sim(page, 'return { form: s.player.form, cast: s.cast && s.cast.kind, events: s.abilityEvents.slice(-14).map(e => e.kind + (e.n !== undefined ? ":" + e.n : "")) };');
    await page.waitForTimeout(1200);
  }
  report(`kai-${TAG}.json`, log);
});
