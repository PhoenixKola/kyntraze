import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
/** Perfection Phase 01: startup cost, frame pacing during real play in all six games, and resource ownership over repeated launch/return cycles. Production build, SwiftShader software GL, 1280x720. Results: test-results/p01/<P01_LABEL>/perf.json */
const LABEL = process.env.P01_LABEL ?? 'run',
  DIR = `test-results/p01/${LABEL}`,
  OUT = `${DIR}/perf.json`;
function record(key: string, value: unknown) {
  mkdirSync(DIR, { recursive: true });
  const all = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
  all[key] = value;
  writeFileSync(OUT, JSON.stringify(all, null, 1));
}

/** counts live intervals, pending timeouts and animation frames, open sockets and running AudioContexts */
const INSTRUMENT = () => {
  const W = window as unknown as Record<string, unknown> & typeof window;
  const live = { iv: new Set<number>(), to: new Set<number>(), raf: new Set<number>(), ws: 0, ac: 0 };
  (W as unknown as { __p01: typeof live }).__p01 = live;
  const si = W.setInterval.bind(W),
    ci = W.clearInterval.bind(W),
    st = W.setTimeout.bind(W),
    ct = W.clearTimeout.bind(W),
    ra = W.requestAnimationFrame.bind(W),
    ca = W.cancelAnimationFrame.bind(W);
  W.setInterval = ((f: TimerHandler, ms?: number, ...a: unknown[]) => {
    const id = si(f, ms, ...a);
    live.iv.add(id);
    return id;
  }) as typeof setInterval;
  W.clearInterval = ((id?: number) => {
    if (id !== undefined) live.iv.delete(id);
    ci(id);
  }) as typeof clearInterval;
  W.setTimeout = ((f: TimerHandler, ms?: number, ...a: unknown[]) => {
    const id: number = st(() => {
      live.to.delete(id);
      if (typeof f === 'function') (f as (...x: unknown[]) => void)(...a);
    }, ms);
    live.to.add(id);
    return id;
  }) as typeof setTimeout;
  W.clearTimeout = ((id?: number) => {
    if (id !== undefined) live.to.delete(id);
    ct(id);
  }) as typeof clearTimeout;
  W.requestAnimationFrame = (f => {
    const id: number = ra(t => {
      live.raf.delete(id);
      f(t);
    });
    live.raf.add(id);
    return id;
  }) as typeof requestAnimationFrame;
  W.cancelAnimationFrame = (id => {
    live.raf.delete(id);
    ca(id);
  }) as typeof cancelAnimationFrame;
  const O = W.WebSocket;
  W.WebSocket = class extends O {
    constructor(u: string | URL, p?: string | string[]) {
      super(u, p);
      live.ws++;
      this.addEventListener('close', () => {
        live.ws--;
      });
    }
  } as typeof WebSocket;
  const A = W.AudioContext;
  if (A)
    W.AudioContext = class extends A {
      constructor(o?: AudioContextOptions) {
        super(o);
        live.ac++;
        const close = this.close.bind(this);
        this.close = () => {
          live.ac--;
          return close();
        };
      }
    } as typeof AudioContext;
  const lt: number[] = [];
  (W as unknown as { __lt: number[] }).__lt = lt;
  try {
    new PerformanceObserver(l => {
      for (const e of l.getEntries()) lt.push(Math.round(e.duration));
    }).observe({ type: 'longtask', buffered: true });
  } catch {
    /* unsupported */
  }
};
async function resources(page: Page, cdp: CDPSession, gc = true) {
  if (gc) {
    await cdp.send('HeapProfiler.collectGarbage');
    await page.waitForTimeout(150);
    await cdp.send('HeapProfiler.collectGarbage');
  }
  const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
  const live = await page.evaluate(() => {
    const l = (window as unknown as { __p01: { iv: Set<number>; to: Set<number>; raf: Set<number>; ws: number; ac: number } }).__p01;
    return {
      intervals: l.iv.size,
      timeouts: l.to.size,
      rafs: l.raf.size,
      sockets: l.ws,
      audioCtx: l.ac,
      canvases: document.querySelectorAll('canvas').length,
    };
  });
  return {
    heapMB: Math.round(m.JSHeapUsedSize / 1e5) / 10,
    nodes: m.Nodes,
    listeners: m.JSEventListeners,
    documents: m.Documents,
    ...live,
  };
}
/** rAF frame intervals over `ms` while `act` drives real input; long tasks in the same window */
async function frames(page: Page, ms: number, act: () => Promise<void>) {
  await page.evaluate(() => {
    const W = window as unknown as { __fr: number[]; __frOn: boolean; __lt: number[]; __lt0: number };
    W.__fr = [];
    W.__frOn = true;
    W.__lt0 = W.__lt.length;
    let last = performance.now();
    const loop = (t: number) => {
      if (!W.__frOn) return;
      W.__fr.push(t - last);
      last = t;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  const t0 = Date.now();
  while (Date.now() - t0 < ms) await act();
  const r = await page.evaluate(() => {
    const W = window as unknown as { __fr: number[]; __frOn: boolean; __lt: number[]; __lt0: number };
    W.__frOn = false;
    return { fr: W.__fr.slice(2), lt: W.__lt.slice(W.__lt0) };
  });
  const s = [...r.fr].sort((a, b) => a - b),
    q = (p: number) => Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))] * 10) / 10;
  return {
    frames: s.length,
    seconds: ms / 1000,
    fps: Math.round(s.length / (ms / 1000)),
    median: q(0.5),
    p95: q(0.95),
    p99: q(0.99),
    worst: Math.round(s[s.length - 1] ?? 0),
    over33: s.filter(x => x > 33.4).length,
    longTasks: r.lt.length,
    longTaskMs: r.lt.reduce((a, b) => a + b, 0),
    longestTask: Math.max(0, ...r.lt),
  };
}
async function setup(page: Page) {
  await page.addInitScript(INSTRUMENT);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  return cdp;
}
const press = async (page: Page, k: string, hold = 60) => {
  await page.keyboard.down(k);
  await page.waitForTimeout(hold);
  await page.keyboard.up(k);
};

test('startup: cold and warm, requests, bytes, time to usable title', async ({ browser }) => {
  const rows: unknown[] = [];
  const measure = async (page: Page, cdp: CDPSession, mode: string, go: () => Promise<unknown>) => {
    const bytes: Record<string, number> = {},
      types: Record<string, string> = {};
    let n = 0;
    const onR = (e: { requestId: string; type: string }) => {
        types[e.requestId] = e.type;
      },
      onF = (e: { requestId: string; encodedDataLength: number }) => {
        n++;
        const t = types[e.requestId] ?? 'Other';
        bytes[t] = (bytes[t] ?? 0) + e.encodedDataLength;
      };
    cdp.on('Network.responseReceived', onR);
    cdp.on('Network.loadingFinished', onF);
    const t0 = Date.now();
    await go();
    await expect(page.getByTestId('enter-nexus-button')).toBeVisible({ timeout: 60000 });
    const usable = Date.now() - t0;
    const nav = await page.evaluate(() => {
      const e = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
      return { domContentLoaded: Math.round(e.domContentLoadedEventEnd), load: Math.round(e.loadEventEnd) };
    });
    await page.waitForTimeout(2500);
    cdp.off('Network.responseReceived', onR);
    cdp.off('Network.loadingFinished', onF);
    const lt = await page.evaluate(() => (window as unknown as { __lt: number[] }).__lt.slice());
    rows.push({
      mode,
      usableMs: usable,
      ...nav,
      requests: n,
      kB: Object.fromEntries(Object.entries(bytes).map(([k, v]) => [k, Math.round(v / 1024)])),
      totalKB: Math.round(Object.values(bytes).reduce((x, y) => x + y, 0) / 1024),
      longTasks: lt.length,
      longestTask: Math.max(0, ...lt),
      res: await resources(page, cdp),
    });
  };
  for (let k = 0; k < 3; k++) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    await page.addInitScript(INSTRUMENT);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Performance.enable');
    await measure(page, cdp, 'cold', () => page.goto('/'));
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    await page.addInitScript(INSTRUMENT);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Performance.enable');
    await page.goto('/');
    await expect(page.getByTestId('enter-nexus-button')).toBeVisible({ timeout: 60000 });
    await page.waitForTimeout(1500);
    for (let k = 0; k < 3; k++) await measure(page, cdp, 'warm', () => page.reload());
    await ctx.close();
  }
  record('startup', rows);
});

test('lifecycle: five passes through all six games via Quick Play, resources after each pass', async ({ page }) => {
  const cdp = await setup(page);
  const errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  const HOME: Record<string, string> = {
    rush: 'nexus-hub',
    tactics: 'tx-menu',
    legends: 'lg-title',
    convergence: 'cv-menu',
    beasts: 'bs-home',
    arena: 'ar-home',
  };
  const BACK: Record<string, string | null> = {
    rush: 'nexus-back',
    tactics: 'tx-back',
    legends: null,
    convergence: 'cv-back',
    beasts: 'bs-exit',
    arena: 'ar-back',
  };
  await page.goto('/');
  await expect(page.getByTestId('enter-nexus-button')).toBeVisible({ timeout: 60000 });
  await page.waitForTimeout(1500);
  const rows: unknown[] = [{ at: 'title', ...(await resources(page, cdp)) }];
  const loads: Record<string, number[]> = {};
  for (let pass = 1; pass <= 5; pass++) {
    for (const g of Object.keys(HOME)) {
      await page.getByTestId('quick-play-button').click();
      const t0 = Date.now();
      await page.getByTestId(`quick-${g}`).click();
      await expect(page.getByTestId(HOME[g])).toBeVisible({ timeout: 60000 });
      (loads[g] ??= []).push(Date.now() - t0);
      await page.waitForTimeout(400);
      if (BACK[g]) await page.getByTestId(BACK[g]!).first().click();
      else await page.keyboard.press('Escape');
      await expect(page.getByTestId('title-screen')).toBeVisible({ timeout: 30000 });
      await closeQuick(page);
    }
    rows.push({ at: `pass${pass}`, ...(await resources(page, cdp)) });
  }
  record('lifecycle', { rows, homeLoadMs: loads, errors: errs });
});

/** returning from a game re-opens Quick Play; close it once its key handler is live (an Escape sent in the same instant can be missed under load) */
async function closeQuick(page: Page) {
  const qp = page.locator('.nxq-scrim');
  await expect(qp).toBeVisible({ timeout: 10000 });
  for (let i = 0; i < 5 && (await qp.count()); i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
  }
  await expect(qp).toHaveCount(0);
}
async function legacy(page: Page) {
  await page.goto('/?seed=11');
  await expect(page.getByTestId('play-button')).toBeVisible({ timeout: 60000 });
}
test('rush: Kai solo run 60 s at normal speed with real input, frames early and late', async ({ page }) => {
  const cdp = await setup(page);
  await legacy(page);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('hero-card-kai').click();
  const t0 = Date.now();
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 60000 });
  const load = Date.now() - t0;
  await page.waitForTimeout(1500);
  let i = 0;
  const act = async () => {
    const k = ['d', 's', 'a', 'w'][Math.floor(i / 4) % 4];
    await page.keyboard.down(k);
    await page.waitForTimeout(250);
    await page.keyboard.up(k);
    if (i % 3 === 0) await press(page, 'q');
    if (i % 5 === 0) await press(page, 'e');
    if (i % 7 === 0) await press(page, 'r');
    if (i % 4 === 0) await press(page, 'Shift');
    for (const c of ['1', '1', '1']) if (await page.getByTestId('level-up').count()) await press(page, c);
    i++;
  };
  const early = await frames(page, 20000, act);
  await frames(page, 20000, act);
  const late = await frames(page, 20000, act);
  const st = await page.evaluate(() => document.querySelector('[data-testid="hud"]')?.textContent?.slice(0, 80) ?? '');
  record('rush', { loadMs: load, early, late, hud: st, res: await resources(page, cdp, false) });
});
test('tactics: practice battle with real commands', async ({ page }) => {
  const cdp = await setup(page);
  await legacy(page);
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-card-patrol').click();
  const t0 = Date.now();
  await page.getByTestId('tx-begin').click();
  await page.waitForSelector('[data-testid="tx-hud"][data-mode="command"]', { timeout: 60000 });
  const load = Date.now() - t0;
  const act = async () => {
    await press(page, 'Enter');
    await page.waitForTimeout(200);
    await press(page, 'Enter');
    await page.waitForTimeout(300);
    await press(page, 'Space', 40);
  };
  record('tactics', { loadMs: load, f: await frames(page, 25000, act), res: await resources(page, cdp, false) });
});
test('legends: duel against the computer with passes and animations', async ({ page }) => {
  const cdp = await setup(page);
  await legacy(page);
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-duel-open').click();
  await page.getByTestId('lg-deck-kai').click();
  const t0 = Date.now();
  await page.getByTestId('lg-start').click();
  await expect(page.getByTestId('lg-mulligan')).toBeVisible({ timeout: 60000 });
  const load = Date.now() - t0;
  await page.getByTestId('lg-mulligan-ok').click();
  const act = async () => {
    await press(page, '1');
    await page.waitForTimeout(150);
    const slot = page.getByTestId('lg-slot-0');
    if (await slot.count()) await slot.click({ timeout: 500 }).catch(() => undefined);
    const c = page.getByTestId('lg-confirm');
    if ((await c.count()) && (await c.isEnabled().catch(() => false))) await c.click({ timeout: 500 }).catch(() => undefined);
    await press(page, 'a');
    await page.waitForTimeout(300);
    await press(page, 'p');
    await page.waitForTimeout(600);
  };
  record('legends', { loadMs: load, f: await frames(page, 25000, act), res: await resources(page, cdp, false) });
});
test('convergence: trial match through shop, board and combat', async ({ page }) => {
  const cdp = await setup(page);
  await legacy(page);
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-menu').waitFor({ timeout: 60000 });
  const t0 = Date.now();
  await page.getByTestId('cv-play').click();
  await page.getByTestId('cv-start').click();
  await page.getByTestId('cv-trial').waitFor({ timeout: 60000 });
  const load = Date.now() - t0;
  const act = async () => {
    for (const id of ['cv-offer-0', 'cv-offer-1']) {
      const o = page.getByTestId(id);
      if (await o.count()) await o.click({ timeout: 500 }).catch(() => undefined);
    }
    const r = page.getByTestId('cv-ready');
    if (await r.count()) await r.click({ timeout: 500 }).catch(() => undefined);
    await page.waitForTimeout(700);
  };
  record('convergence', { loadMs: load, f: await frames(page, 30000, act), res: await resources(page, cdp, false) });
});
test('beasts: new journey and exploration on the world screen', async ({ page }) => {
  const cdp = await setup(page);
  await legacy(page);
  await page.getByTestId('beasts-button').click();
  await page.getByTestId('bs-home').waitFor({ timeout: 60000 });
  const steps: string[] = [];
  for (const id of ['bs-new', 'bs-newjourney', 'bs-next', 'bs-next', 'bs-start', 'bs-continue']) {
    const b = page.getByTestId(id);
    if (await b.count()) {
      await b
        .first()
        .click({ timeout: 2000 })
        .catch(() => undefined);
      steps.push(id);
      await page.waitForTimeout(400);
    }
  }
  for (let k = 0; k < 6 && !(await page.getByTestId('bs-worldscreen').count()); k++) {
    await press(page, 'Enter');
    await page.waitForTimeout(300);
  }
  let i = 0;
  const act = async () => {
    const k = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'][Math.floor(i / 3) % 4];
    await page.keyboard.down(k);
    await page.waitForTimeout(400);
    await page.keyboard.up(k);
    if (await page.getByTestId('bs-battle').count()) await press(page, 'Enter');
    i++;
  };
  record('beasts', {
    steps,
    world: await page.getByTestId('bs-worldscreen').count(),
    f: await frames(page, 20000, act),
    battleSeen: await page.getByTestId('bs-battle').count(),
    res: await resources(page, cdp, false),
  });
});
test('arena: quick 3v3 match with real input', async ({ page }) => {
  const cdp = await setup(page);
  await legacy(page);
  await page.getByTestId('arena-sport-button').click();
  await expect(page.getByTestId('ar-home')).toBeVisible({ timeout: 60000 });
  await page.getByTestId('ar-quick').click();
  const t0 = Date.now();
  await page.getByTestId('ar-start').click();
  await page.waitForTimeout(500);
  const load = Date.now() - t0;
  await page.waitForTimeout(3500);
  let i = 0;
  const act = async () => {
    const k = ['d', 'w', 'a', 's'][Math.floor(i / 3) % 4];
    await page.keyboard.down(k);
    await page.keyboard.down('Shift');
    await page.waitForTimeout(300);
    await page.keyboard.up(k);
    await page.keyboard.up('Shift');
    if (i % 2 === 0) await press(page, 'Space');
    if (i % 5 === 0) await press(page, 'q');
    i++;
  };
  record('arena', { loadMs: load, f: await frames(page, 25000, act), res: await resources(page, cdp, false) });
});
