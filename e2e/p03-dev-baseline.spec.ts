import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { p03RunDir, report } from './p03-run';
/* P03-01 baseline: the real Rush scene at normal speed on the real GPU, recorded before any Phase 03 change. Each scene is a short scripted play session with real
   keys. Labelled QA (?qa=1, dev only): survival raised, Drive / Overdrive meter / ultimate charge filled instead of earned, training foes spawned near the fighter,
   all Kai forms opened (?form3=1) or Astra's ascensions (?ascend=1). The same spec is rerun at the end of the phase for the after set. */
const TAG = process.env.P03_TAG ?? 'before';
test.use({ video: 'on', actionTimeout: 30_000 });
type QA = { sim: () => any; spawn: (k: string, dx?: number, dy?: number) => void };
const qa = <T>(page: Page, body: string) => page.evaluate(`(() => { const w = window.__KYNT_QA__, s = w.sim(); ${body} })()`) as Promise<T>;
const shot = (page: Page, name: string) => page.screenshot({ path: `${p03RunDir()}/${TAG}-${name}.png` });
function watch(page: Page) {
  const e: string[] = [],
    miss: string[] = [];
  let requests = 0,
    bytes = 0;
  page.on('pageerror', x => e.push(String(x).slice(0, 300)));
  page.on('console', m => {
    if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) e.push(m.text().slice(0, 300));
    if (/texture .* not found|__MISSING|Failed to process file/i.test(m.text())) miss.push(m.text().slice(0, 200));
  });
  page.on('response', r => {
    requests++;
    const len = Number(r.headers()['content-length'] ?? 0);
    bytes += len;
    const ty = r.request().resourceType(),
      ct = r.headers()['content-type'] ?? '';
    if (r.status() >= 400 || (ty === 'image' && r.status() !== 304 && !ct.startsWith('image/'))) miss.push(`${r.status()} ${r.url()}`);
  });
  return { e, miss, net: () => ({ requests, MB: Math.round(bytes / 1e5) / 10 }) };
}
async function framesStart(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __fr: number[]; __frOn: boolean };
    w.__fr = [];
    w.__frOn = true;
    let last = performance.now();
    const tick = (t: number) => {
      if (!w.__frOn) return;
      w.__fr.push(t - last);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
async function framesStop(page: Page) {
  const d = await page.evaluate(() => {
    const w = window as unknown as { __fr: number[]; __frOn: boolean };
    w.__frOn = false;
    return w.__fr.slice(3);
  });
  const s = [...d].sort((a, b) => a - b),
    q = (p: number) => Math.round((s[Math.floor(p * (s.length - 1))] ?? 0) * 10) / 10;
  return {
    n: d.length,
    fps: Math.round(1000 / (d.reduce((a, b) => a + b, 0) / Math.max(1, d.length))),
    p50: q(0.5),
    p95: q(0.95),
    p99: q(0.99),
    worst: Math.round(Math.max(0, ...d)),
    over33: d.filter(x => x > 33.4).length,
  };
}
async function heap(cdp: CDPSession) {
  const r = await cdp.send('Performance.getMetrics'),
    m = Object.fromEntries(r.metrics.map(x => [x.name, x.value]));
  return { heapMB: Math.round(m.JSHeapUsedSize / 1e5) / 10, nodes: m.Nodes, listeners: m.JSEventListeners };
}
async function offers(page: Page) {
  for (let i = 0; i < 6; i++) {
    if (
      !(await page
        .getByTestId('level-up')
        .isVisible()
        .catch(() => false))
    )
      return;
    await page
      .locator('[data-testid^="upgrade-"]')
      .first()
      .click({ timeout: 4000 })
      .catch(() => undefined);
    await page.waitForTimeout(200);
  }
}
async function start(page: Page, url: string, hero: string, mode = 'classic', coop?: string) {
  await page.addInitScript(() => localStorage.setItem('kyntraze-mastery-v1-qa', JSON.stringify({ v: 1, invite: 'dismissed' })));
  const t0 = Date.now();
  await page.goto(url);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId(`hero-card-${hero}`).click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId(`mode-${mode}`).click();
  const inv = page.getByRole('button', { name: 'Not now' });
  if (await inv.isVisible().catch(() => false)) await inv.click();
  if (coop) {
    await page.getByTestId('coop-local').click();
    await page.getByTestId(`coop-${coop}`).click();
  }
  await page.getByTestId('mode-confirm').click();
  const t1 = Date.now();
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 180_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: QA }).__KYNT_QA__));
  const load = Date.now() - t1;
  await page.waitForTimeout(1200);
  await qa(
    page,
    's.player.maxHp = s.player.hp = 1e6; s.player.nextXp = 1e9; if (s.party) for (const sl of s.party.slots) { sl.bag.player.maxHp = sl.bag.player.hp = 1e6; sl.bag.player.nextXp = 1e9; }',
  ); // labelled: no level-up interruptions during a capture
  return { load, total: Date.now() - t0 };
}
const hold = async (page: Page, keys: string[], ms: number) => {
  for (const k of keys) await page.keyboard.down(k);
  await page.waitForTimeout(ms);
  for (const k of [...keys].reverse()) await page.keyboard.up(k);
};
async function fight(page: Page, n: number) {
  for (let i = 0; i < n; i++) {
    await offers(page);
    const k = ['KeyD', 'KeyS', 'KeyA', 'KeyW'][i % 4];
    await page.keyboard.down(k);
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(260);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(260);
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(260);
    await page.keyboard.up(k);
  }
}
async function crowd(page: Page, n: number) {
  await qa(
    page,
    `for (let i = 0; i < ${n}; i++) w.spawn(['pursuer','bruiser','flanker','ranged'][i % 4], Math.cos(i * 0.7) * (160 + i * 6), Math.sin(i * 0.7) * (120 + i * 5));`,
  );
}
async function transform(page: Page, digit: number) {
  await qa(page, 's.player.drive = 100;');
  for (let a = 0; a < 3 && (await qa<number>(page, 'return s.player.form;')) !== digit; a++) {
    await offers(page);
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(350);
    await page.keyboard.press(`Digit${digit}`);
    await page.waitForTimeout(3200);
  }
}
/** a real flight: Left Alt toggles flight (lift after 0.28 s), cruise, turn, hover, Left Alt again lands (a slam when airborne >= 0.5 s) */
async function flight(page: Page, tag: string) {
  await qa(page, 's.player.drive = 100; s.player.flyCd = 0;');
  await page.keyboard.press('AltLeft');
  await page.waitForTimeout(450);
  await shot(page, `${tag}-takeoff`);
  await hold(page, ['KeyD'], 900);
  await shot(page, `${tag}-cruise`);
  await hold(page, ['KeyA', 'KeyW'], 700);
  await page.waitForTimeout(500);
  await shot(page, `${tag}-hover`);
  await page.keyboard.press('AltLeft');
  await page.waitForTimeout(90);
  await shot(page, `${tag}-land`);
  await page.waitForTimeout(250);
  await shot(page, `${tag}-landed`);
  await page.waitForTimeout(900);
}
const SIZES = [
  { w: 1920, h: 1080 },
  { w: 960, h: 540 },
] as const;

for (const v of SIZES)
  test(`Kai Cometheart at ${v.w}x${v.h}: fight, flight, slam, Cometbreaker Cannon, signature, Overdrive merge, earned ultimate`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: v.w, height: v.h });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const w = watch(page);
    const ld = await start(page, '/?seed=31&qa=1&hero=kai&form3=1', 'kai');
    await crowd(page, 10);
    await framesStart(page);
    await fight(page, 3);
    await shot(page, `kai-base-${v.w}`);
    await transform(page, 2);
    await shot(page, `kai-comet-reveal-${v.w}`);
    await crowd(page, 10);
    await fight(page, 3);
    await flight(page, `kai-comet-${v.w}`);
    await page.keyboard.down('KeyR');
    await page.waitForTimeout(1300);
    await shot(page, `kai-comet-cannon-${v.w}`);
    await page.keyboard.up('KeyR');
    await page.waitForTimeout(1500);
    await page.keyboard.down('KeyV');
    await page.waitForTimeout(900);
    await page.keyboard.up('KeyV');
    await page.waitForTimeout(1200);
    await shot(page, `kai-comet-sig-${v.w}`);
    await qa(page, 's.player.odMeter = 100;');
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(900);
    await shot(page, `kai-comet-od-${v.w}`);
    await fight(page, 2);
    await flight(page, `kai-comet-od-${v.w}`);
    await qa(page, 's.b22.ult.unlocked = true; s.b22.ult.charge = 100; s.b22.ult.cd = 0;');
    await crowd(page, 8);
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(1600);
    await shot(page, `kai-ult-${v.w}`);
    await page.waitForTimeout(2500);
    const f = await framesStop(page);
    report(`${TAG}-kai-${v.w}.json`, {
      viewport: v,
      load: ld,
      frames: f,
      ...(await heap(cdp)),
      net: w.net(),
      errors: w.e,
      missing: w.miss,
    });
    expect(w.e).toEqual([]);
  });

for (const v of SIZES)
  test(`Astra Singularity Empress at ${v.w}x${v.h}: fight, transform, flight, well, Overdrive, earned ultimate`, async ({ page }) => {
    await page.setViewportSize({ width: v.w, height: v.h });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const w = watch(page);
    const ld = await start(page, '/?seed=31&qa=1&hero=astra&ascend=1', 'astra');
    await crowd(page, 10);
    await framesStart(page);
    await fight(page, 3);
    await shot(page, `astra-base-${v.w}`);
    await transform(page, 2);
    await shot(page, `astra-emp-reveal-${v.w}`);
    await crowd(page, 12);
    await fight(page, 4);
    await shot(page, `astra-emp-fight-${v.w}`);
    await flight(page, `astra-emp-${v.w}`);
    await page.keyboard.down('KeyV');
    await page.waitForTimeout(900);
    await page.keyboard.up('KeyV');
    await page.waitForTimeout(1200);
    await qa(page, 's.player.odMeter = 100;');
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(900);
    await shot(page, `astra-emp-od-${v.w}`);
    await fight(page, 2);
    await flight(page, `astra-emp-od-${v.w}`);
    await qa(page, 's.b22.ult.unlocked = true; s.b22.ult.charge = 100; s.b22.ult.cd = 0;');
    await crowd(page, 8);
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(1600);
    await shot(page, `astra-ult-${v.w}`);
    await page.waitForTimeout(3000);
    const f = await framesStop(page);
    report(`${TAG}-astra-${v.w}.json`, {
      viewport: v,
      load: ld,
      frames: f,
      ...(await heap(cdp)),
      net: w.net(),
      errors: w.e,
      missing: w.miss,
    });
    expect(w.e).toEqual([]);
  });

test('reduced effects (OS reduced motion) at 1280x720: Kai Cometheart and Astra Empress flight and ultimate', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 720 });
  const w = watch(page);
  await start(page, '/?seed=31&qa=1&hero=kai&form3=1', 'kai');
  await crowd(page, 12);
  await framesStart(page);
  await transform(page, 2);
  await fight(page, 2);
  await flight(page, 'reduced-kai');
  await qa(page, 's.b22.ult.unlocked = true; s.b22.ult.charge = 100; s.b22.ult.cd = 0;');
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(1600);
  await shot(page, 'reduced-kai-ult');
  await page.waitForTimeout(2000);
  const f = await framesStop(page);
  report(`${TAG}-reduced.json`, { frames: f, net: w.net(), errors: w.e, missing: w.miss });
  expect(w.e).toEqual([]);
});

test('rival phase change and companion fusion (Vaelor, Rival Hunt) at 1280x720', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const w = watch(page);
  await page.goto('/?seed=7&qa=1&hero=sora');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('hero-card-sora').click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId('mode-rival_hunt').click();
  await page.getByTestId('rival-vaelor').click();
  await page.getByTestId('mode-confirm').click();
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 120_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: QA }).__KYNT_QA__));
  await page.waitForTimeout(1000);
  await qa(page, 's.player.maxHp = s.player.hp = 1e6; s.time = Math.max(s.time, 44.9);');
  await framesStart(page);
  await page.waitForFunction(
    () =>
      (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__
        .sim()
        .enemies.some((x: { kind: string; hp: number }) => x.kind === 'vaelor' && x.hp > 0),
    undefined,
    { timeout: 60_000 },
  );
  await page.waitForTimeout(2500);
  await shot(page, 'rival-arrive');
  let fused = false;
  for (let i = 0; i < 400 && !fused; i++) {
    await qa(
      page,
      's.player.hp = s.player.maxHp; s.player.attackClock = 1e9; const e = s.enemies.find(x => x.kind === "vaelor" && x.hp > 0); if (e && !(e.ai && e.ai.invuln) && e.hp > e.maxHp * 0.3) e.hp = e.maxHp * 0.3;',
    );
    fused = await qa<boolean>(page, 'return s.enemyEvents.some(v => v.kind === "nemesis" && (v.tag || "").startsWith("fusion"));');
    if (i === 20) await shot(page, 'rival-phase');
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(1200);
  await shot(page, 'rival-fusion');
  const f = await framesStop(page);
  report(`${TAG}-rival.json`, { fused, frames: f, net: w.net(), errors: w.e, missing: w.miss });
  expect(w.e).toEqual([]);
});

test('crowded couch co-op (Kai + Sora) at 1920x1080: 40 foes, both fighting, P1 transforms and flies', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const w = watch(page);
  await start(page, '/?seed=31&qa=1&hero=kai&form3=1', 'kai', 'classic', 'sora');
  await crowd(page, 40);
  await framesStart(page);
  for (let i = 0; i < 4; i++) {
    await page.keyboard.down('ArrowLeft');
    await fight(page, 1);
    await page.keyboard.up('ArrowLeft');
    await page.keyboard.press('Slash');
  }
  await shot(page, 'coop-crowd');
  await transform(page, 1);
  await flight(page, 'coop-kai');
  await crowd(page, 20);
  await fight(page, 3);
  await shot(page, 'coop-crowd-late');
  const f = await framesStop(page);
  report(`${TAG}-coop.json`, { frames: f, ...(await heap(cdp)), net: w.net(), errors: w.e, missing: w.miss });
  expect(w.e).toEqual([]);
});
