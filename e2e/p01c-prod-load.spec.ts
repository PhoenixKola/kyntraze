import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { report, p01cRunDir as runDir } from './p01c-run';
/* Production preview, normal UI (no QA hooks; ?unlock=all uses its own separate save). Per case: cold run start in a fresh context, then a warm start
   in the same context after a reload; requests and bytes per start, the hero-exclusive libraries fetched, JS heap and rAF pacing over 10 s of play.
   P01C_LABEL names the build under test (before / after) in the report. */
const EXCLUSIVE: Record<string, RegExp> = {
  kai: /\/art\/(kai-f[123]\/|kaikit\/|b32\/|fx\/kai-o\/|fx\/kai-p\/)/,
  ren: /\/art\/(b33\/|fx\/ren-fox\/)/,
  sora: /\/art\/(b34\/|b35\/|b36\/ev\/|fx\/sora-phoenix\/)/,
  vex: /\/art\/fx\/(vex-guardian|te-vex)\//,
};
type Req = { url: string; bytes: number };
async function track(page: Page) {
  const reqs: Req[] = [];
  page.on('requestfinished', async r => {
    try {
      const s = await r.sizes();
      reqs.push({ url: new URL(r.url()).pathname, bytes: s.responseBodySize + s.responseHeadersSize });
    } catch {
      /* page closed */
    }
  });
  return reqs;
}
async function startRun(page: Page, hero: string, partner?: string) {
  try {
    return await startRunInner(page, hero, partner);
  } catch (e) {
    await page.screenshot({ path: `${runDir()}/start-fail-${hero}${partner ? `-${partner}` : ''}.png` });
    throw e;
  }
}
async function startRunInner(page: Page, hero: string, partner?: string) {
  await page.goto('/?seed=22&unlock=all');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId(`hero-card-${hero}`).click();
  if (partner) {
    await page.getByTestId('mode-open').click();
    await page.getByTestId('coop-local').click();
    await page.getByTestId(`coop-${partner}`).click();
    await page.getByTestId('mode-confirm').click();
  }
  const t0 = Date.now();
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 300_000 });
  return Date.now() - t0;
}
async function pace(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ frames: number; median: number; p95: number; over33: number; heapMB: number }>(res => {
        const d: number[] = [];
        let last = performance.now();
        const end = last + 10_000;
        const tick = (t: number) => {
          d.push(t - last);
          last = t;
          if (t < end) requestAnimationFrame(tick);
          else {
            d.sort((a, b) => a - b);
            const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
            res({
              frames: d.length,
              median: d[d.length >> 1],
              p95: d[Math.floor(d.length * 0.95)],
              over33: d.filter(x => x > 33.4).length,
              heapMB: Math.round(heap / 1048576),
            });
          }
        };
        requestAnimationFrame(tick);
      }),
  );
}
/** Kai's form manifests (12 small JSON files) stay shared: the body renderer of every fighter reads them; only sheets and effect images are exclusive. */
const summary = (reqs: Req[]) => ({
  requests: reqs.length,
  kb: Math.round(reqs.reduce((a, r) => a + r.bytes, 0) / 1024),
  exclusive: Object.fromEntries(
    Object.entries(EXCLUSIVE).map(([h, re]) => [h, reqs.filter(r => re.test(r.url) && !r.url.endsWith('/manifest.json')).length]),
  ),
});
async function measure(context: BrowserContext, hero: string, partner?: string) {
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const reqs = await track(page);
  const coldMs = await startRun(page, hero, partner);
  const cold = summary(reqs);
  const coldPace = await pace(page);
  reqs.length = 0;
  const warmMs = await startRun(page, hero, partner);
  const warm = summary(reqs);
  const warmPace = await pace(page);
  await page.close();
  return { hero, partner: partner ?? null, coldMs, cold, coldPace, warmMs, warm, warmPace, errors };
}
const CASES: [string, string?][] = [['astra'], ['kai'], ['ren'], ['sora'], ['vex'], ['astra', 'kai'], ['ren', 'sora']];
const label = process.env.P01C_LABEL ?? 'after';
test.use({ actionTimeout: 60_000 });
for (const [hero, partner] of CASES)
  test(`load ${label}: ${hero}${partner ? ` + ${partner}` : ''}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const r = await measure(context, hero, partner);
    await context.close();
    report(`load-${label}-${hero}${partner ? `-${partner}` : ''}.json`, r);
    expect(r.errors).toEqual([]);
    if (label === 'after') {
      const fighters = new Set([hero, partner].filter(Boolean));
      for (const h of Object.keys(EXCLUSIVE)) {
        if (fighters.has(h)) expect(r.cold.exclusive[h], `${h} libraries load when ${h} fights`).toBeGreaterThan(0);
        else expect(r.cold.exclusive[h], `${h} libraries stay unloaded`).toBe(0);
      }
    }
  });
