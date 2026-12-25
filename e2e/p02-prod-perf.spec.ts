import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
/* P02 performance on the PRODUCTION build (vite preview, port 5194), real UI input only, so the same spec runs unchanged against the Phase 01 build for the
   before/after. Software GL (SwiftShader): frame figures are relative CPU-side evidence on this machine, never real-GPU numbers.
   P02_PERF=<label> P02_REPEAT=<n> npx playwright test --project=prod p02-prod-perf   (with PW_PROD=1) */
const DIR = join('test-results', 'p02', `perf-${process.env.P02_PERF ?? 'run'}`),
  OUT = join(DIR, `perf-${process.env.P02_REPEAT ?? '1'}.json`);
function record(key: string, value: unknown) {
  mkdirSync(DIR, { recursive: true });
  const all = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
  all[key] = value;
  writeFileSync(OUT, JSON.stringify(all, null, 1));
}
async function metrics(cdp: CDPSession) {
  const r = await cdp.send('Performance.getMetrics'),
    m = Object.fromEntries(r.metrics.map(x => [x.name, x.value]));
  return { heapMB: Math.round(m.JSHeapUsedSize / 1e5) / 10, nodes: m.Nodes, listeners: m.JSEventListeners };
}
async function frames(page: Page, ms: number, act: () => Promise<void>) {
  await page.evaluate(() => {
    const w = window as unknown as { __fr: number[] };
    w.__fr = [];
    let last = performance.now();
    const tick = (t: number) => {
      w.__fr.push(t - last);
      last = t;
      if (w.__fr.length < 100000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const t0 = Date.now();
  while (Date.now() - t0 < ms) await act();
  const d = await page.evaluate(() => (window as unknown as { __fr: number[] }).__fr.slice(5));
  const s = [...d].sort((a, b) => a - b),
    q = (p: number) => Math.round(s[Math.floor(p * (s.length - 1))] * 10) / 10;
  return {
    n: d.length,
    fps: Math.round(1000 / (d.reduce((a, b) => a + b, 0) / Math.max(1, d.length))),
    p50: q(0.5),
    p95: q(0.95),
    p99: q(0.99),
    long: d.filter(x => x > 50).length,
  };
}
const watch = (page: Page) => {
  const miss: string[] = [];
  page.on('console', m => {
    if (/texture|__MISSING|Failed to process file/i.test(m.text()) && m.type() !== 'log') miss.push(m.text().slice(0, 160));
  });
  page.on('response', r => {
    const ty = r.request().resourceType(),
      ct = r.headers()['content-type'] ?? '';
    if (r.status() >= 400 || (ty === 'image' && r.status() !== 304 && !ct.startsWith('image/'))) miss.push(`${r.status()} ${r.url()}`);
  });
  return miss;
};
async function play(page: Page) {
  const k = ['KeyW', 'KeyD', 'KeyS', 'KeyA'][Math.floor(Date.now() / 700) % 4];
  await page.keyboard.down(k);
  for (const a of ['KeyQ', 'KeyE', 'KeyR']) {
    await page.keyboard.press(a);
    await page.waitForTimeout(150);
  }
  await page.keyboard.up(k);
  const lv = page.getByTestId('level-up');
  if (await lv.isVisible().catch(() => false))
    await page
      .locator('[data-testid^="upgrade-"]')
      .first()
      .click({ timeout: 3000 })
      .catch(() => undefined);
}
async function start(page: Page, hero: string, mode: string, toggles: string[] = []) {
  await page.goto('/?legacy=1');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId(`hero-card-${hero}`).click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId(`mode-${mode}`).click();
  const inv = page.getByRole('button', { name: 'Not now' });
  if (await inv.isVisible().catch(() => false)) await inv.click();
  for (const t of toggles) {
    const el = page.getByTestId(t);
    if (await el.count()) await el.click();
  }
  await page.getByTestId('mode-confirm').click();
  const t0 = Date.now();
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 120_000 });
  return Date.now() - t0;
}
test.use({ viewport: { width: 1280, height: 720 } });
for (const [name, hero, mode, toggles] of [
  ['astra-classic', 'astra', 'classic', []],
  ['vex-rival-hunt', 'vex', 'rival_hunt', []],
  ['sora-ba-ma', 'sora', 'classic', ['mastery-toggle', 'bond-toggle']],
] as const)
  test(`${name}: 40 s of real play, frames, memory, listeners, missing assets`, async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const miss = watch(page);
    const load = await start(page, hero, mode, [...toggles]);
    await page.waitForTimeout(1500);
    const f = await frames(page, 40_000, () => play(page));
    const m = await metrics(cdp);
    record(name, { loadMs: load, frames: f, ...m, missing: miss });
    expect(miss).toEqual([]);
  });
test('return lifecycle: five Rush runs entered and left, home resources after each', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const miss = watch(page),
    after: unknown[] = [];
  await page.goto('/?legacy=1');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').waitFor();
  await page.waitForTimeout(1500);
  const base = await metrics(cdp);
  for (let i = 0; i < 5; i++) {
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('start-run').click();
    await expect(page.getByTestId('hud')).toBeVisible({ timeout: 120_000 });
    for (let k = 0; k < 6; k++) await play(page);
    await page.keyboard.press('Escape');
    await page
      .getByRole('button', { name: /quit|abandon|leave/i })
      .first()
      .click();
    const yes = page.getByRole('button', { name: /^(quit|yes|abandon|leave)/i });
    if (
      await yes
        .first()
        .isVisible()
        .catch(() => false)
    )
      await yes.first().click();
    await page
      .getByTestId('nexus-heroes')
      .waitFor({ timeout: 60_000 })
      .catch(async () => {
        await page.getByTestId('play-button').click();
        await page.getByTestId('nexus-heroes').waitFor();
      });
    await page.waitForTimeout(1500);
    await cdp.send('HeapProfiler.collectGarbage');
    after.push(await metrics(cdp));
  }
  record('return-lifecycle', { base, after, missing: miss });
  expect(miss).toEqual([]);
});
