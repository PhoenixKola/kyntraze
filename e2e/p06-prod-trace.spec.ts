import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { report } from './p06-run';
/* Phase 06 visual-resource trace on the production preview (no QA hooks; ?unlock=all keeps its own save). Per case, in a fresh context (empty cache):
   title load, Rush start to the HUD (critical), then 20 s of play (deferred later-form and first-use loads). Then the same start again in the same
   context (warm). Every finished request is kept with its path, transfer size and phase so the census can group it by family. P06_LABEL names the build. */
type Req = { url: string; type: string; transfer: number; body: number; phase: string; ms: number };
function track(page: Page, state: { phase: string; t0: number }) {
  const reqs: Req[] = [];
  page.on('requestfinished', async r => {
    try {
      const s = await r.sizes();
      const u = new URL(r.url());
      if (u.host !== new URL(page.url() || 'http://x').host && u.protocol !== 'data:') return;
      reqs.push({
        url: u.pathname,
        type: r.resourceType(),
        transfer: s.responseBodySize + s.responseHeadersSize,
        body: s.responseBodySize,
        phase: state.phase,
        ms: Date.now() - state.t0,
      });
    } catch {
      /* page closed */
    }
  });
  return reqs;
}
const isVisual = (u: string) => /\.(png|webp|jpe?g|gif|svg|avif)$/i.test(u) || (/\/art\//.test(u) && u.endsWith('.json'));
const family = (u: string) => {
  const p = u.replace(/^\/+/, '').split('/');
  if (p[0] !== 'art') return p[0];
  return p[1] === 'fx' || p[1] === 'outfits' || p[1] === 'fam' ? `art/${p[1]}/${p[2] ?? ''}` : `art/${p[1]}`;
};
function summary(reqs: Req[], phases: string[]) {
  const rs = reqs.filter(r => phases.includes(r.phase)),
    vis = rs.filter(r => isVisual(r.url));
  const fam: Record<string, { n: number; kb: number }> = {};
  for (const r of vis) {
    const f = family(r.url);
    (fam[f] ??= { n: 0, kb: 0 }).n++;
    fam[f].kb += r.transfer / 1024;
  }
  for (const f of Object.values(fam)) f.kb = Math.round(f.kb);
  return {
    requests: rs.length,
    kb: Math.round(rs.reduce((a, r) => a + r.transfer, 0) / 1024),
    visual: vis.length,
    visualImages: vis.filter(r => !r.url.endsWith('.json')).length,
    visualKb: Math.round(vis.reduce((a, r) => a + r.transfer, 0) / 1024),
    families: Object.fromEntries(Object.entries(fam).sort((a, b) => b[1].n - a[1].n)),
  };
}
async function pace(page: Page, ms: number) {
  return page.evaluate(
    ms =>
      new Promise<{ frames: number; p50: number; p95: number; p99: number; over50: number; heapMB: number }>(res => {
        const d: number[] = [];
        let last = performance.now();
        const end = last + ms;
        const tick = (t: number) => {
          d.push(t - last);
          last = t;
          if (t < end) requestAnimationFrame(tick);
          else {
            d.sort((a, b) => a - b);
            const q = (p: number) => Math.round(d[Math.min(d.length - 1, Math.floor(d.length * p))] * 10) / 10;
            const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
            res({
              frames: d.length,
              p50: q(0.5),
              p95: q(0.95),
              p99: q(0.99),
              over50: d.filter(x => x > 50).length,
              heapMB: Math.round(heap / 1e5) / 10,
            });
          }
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );
}
async function start(page: Page, state: { phase: string; t0: number }, hero: string, partner?: string) {
  state.phase = 'title';
  state.t0 = Date.now();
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
  state.phase = 'start';
  state.t0 = Date.now();
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 300_000 });
  const hudMs = Date.now() - state.t0;
  state.phase = 'play';
  const play = await pace(page, 20_000);
  state.phase = 'idle';
  return { hudMs, play };
}
async function measure(context: BrowserContext, hero: string, partner?: string) {
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const st = { phase: 'title', t0: Date.now() };
  const reqs = track(page, st);
  const cold = await start(page, st, hero, partner);
  const coldReqs = reqs.splice(0);
  const warm = await start(page, st, hero, partner);
  const warmReqs = reqs.splice(0);
  await page.close();
  return {
    hero,
    partner: partner ?? null,
    cold: {
      ...cold,
      title: summary(coldReqs, ['title']),
      critical: summary(coldReqs, ['start']),
      deferred: summary(coldReqs, ['play']),
      session: summary(coldReqs, ['start', 'play']),
    },
    warm: { ...warm, critical: summary(warmReqs, ['start']), session: summary(warmReqs, ['start', 'play']) },
    errors,
    urls: coldReqs.map(r => ({ u: r.url, b: r.body, p: r.phase })),
  };
}
const CASES: [string, string?][] = [['astra'], ['kai'], ['ren'], ['vex'], ['astra', 'kai'], ['ren', 'sora']];
const label = process.env.P06_LABEL ?? 'current';
test.use({ actionTimeout: 60_000 });
for (const [hero, partner] of CASES)
  test(`trace ${label}: ${hero}${partner ? ` + ${partner}` : ''}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const r = await measure(context, hero, partner);
    await context.close();
    report(`trace-${label}-${hero}${partner ? `-${partner}` : ''}.json`, r);
    expect(r.errors).toEqual([]);
  });
