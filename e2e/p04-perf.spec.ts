import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
/* P04 closeout performance on PRODUCTION builds, real UI input only (QA hooks are dev-only), so the same spec runs unchanged against the 5552a1f and
   f980e9b baselines. PW_PROD=1 PW_UNCAP=1 PW_BASE=<preview url> P04_PERF=<label> P04_REPEAT=<n> npx playwright test --project=prod p04-perf
   Each scenario: load-to-interactive, rAF frame-time p50/p95/p99 and long frames over a fixed busy window, CDP heap/nodes/listeners, resource count and bytes,
   failed or missing assets. Then three enter/exit cycles per mode with resources after GC. */
const DIR = join('test-results', 'p04-closeout', 'perf', process.env.P04_PERF ?? 'run'),
  OUT = join(DIR, `perf-${process.env.P04_REPEAT ?? '1'}.json`);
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
const resources = (page: Page) =>
  page.evaluate(() => {
    const r = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    return {
      requests: r.length,
      kB: Math.round(r.reduce((a, x) => a + (x.transferSize || x.encodedBodySize || 0), 0) / 1024),
      images: r.filter(x => x.initiatorType === 'img' || /\.(png|webp|jpe?g)(\?|$)/.test(x.name)).length,
      scripts: r.filter(x => /\.js(\?|$)/.test(x.name)).length,
    };
  });
async function frames(page: Page, ms: number, act: () => Promise<void>) {
  await page.evaluate(() => {
    const w = window as unknown as { __fr: number[]; __frOn: boolean };
    w.__fr = [];
    w.__frOn = true;
    let last = performance.now();
    const tick = (t: number) => {
      w.__fr.push(t - last);
      last = t;
      if (w.__frOn && w.__fr.length < 100000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const t0 = Date.now();
  while (Date.now() - t0 < ms) await act();
  const d = await page.evaluate(() => {
    const w = window as unknown as { __fr: number[]; __frOn: boolean };
    w.__frOn = false;
    return w.__fr.slice(5);
  });
  const s = [...d].sort((a, b) => a - b),
    q = (p: number) => Math.round(s[Math.floor(p * (s.length - 1))] * 10) / 10;
  return {
    n: d.length,
    fps: Math.round(1000 / (d.reduce((a, b) => a + b, 0) / Math.max(1, d.length))),
    p50: q(0.5),
    p95: q(0.95),
    p99: q(0.99),
    long: d.filter(x => x > 50).length,
    max: Math.round(s[s.length - 1] ?? 0),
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
const visible = (page: Page, id: string) =>
  page
    .getByTestId(id)
    .first()
    .isVisible()
    .catch(() => false);
const click = (page: Page, id: string) =>
  page
    .getByTestId(id)
    .first()
    .click({ timeout: 1500 })
    .catch(() => undefined);

/** the title's Quick Play launcher, the real one-step route into every game */
const open = async (page: Page, game: string) => {
  await page.getByTestId('quick-play-button').click();
  await page.getByTestId(`quick-${game}`).click();
};
type Mode = {
  button: string;
  home: string;
  back: string | null;
  url?: string;
  enter: (page: Page) => Promise<void>;
  busy: (page: Page) => Promise<void>;
};
const MODES: Record<string, Mode> = {
  tactics: {
    button: 'tactics',
    home: 'tx-menu',
    back: 'tx-back',
    enter: async page => {
      await page.getByTestId('tx-tab-practice').click();
      await page.getByTestId('tx-card-warden').click();
      await page.getByTestId('tx-begin').click();
      await page.waitForSelector('[data-testid="tx-hud"][data-mode="command"]', { timeout: 90000 });
    },
    busy: async page => {
      const m = await page
        .getByTestId('tx-hud')
        .getAttribute('data-mode')
        .catch(() => null);
      if (m === 'reaction' || m === 'timing') await page.keyboard.press('Space');
      else if (m === 'command') {
        await page.keyboard.press(['1', '2'][Math.floor(Date.now() / 3000) % 2]);
        await page.waitForTimeout(60);
        await page.keyboard.press('Enter');
      }
      await page.waitForTimeout(40);
    },
  },
  legends: {
    button: 'legends',
    home: 'lg-title',
    back: null,
    url: '/?unlock=all&seed=11',
    enter: async page => {
      await page.getByTestId('lg-duel-open').click();
      await page.getByTestId('lg-showcase').check();
      await page.getByTestId('lg-deck-kai').click();
      await page.getByTestId('lg-start').click();
      await page.getByTestId('lg-mulligan-ok').click({ timeout: 30000 });
      await page.waitForSelector('[data-testid="lg-duel"][data-ready="1"]', { timeout: 60000 });
    },
    busy: async page => {
      if (await page.getByTestId('lg-result').count()) {
        await page.waitForTimeout(300);
        return;
      }
      if (!(await page.locator('[data-testid="lg-duel"][data-ready="1"]').count())) {
        await page.waitForTimeout(120);
        return;
      }
      if ((await page.getByTestId('lg-duel').getAttribute('data-phase')) !== 'main') {
        await click(page, (await page.getByTestId('lg-pass').count()) ? 'lg-pass' : 'lg-confirm');
        return;
      }
      const held = page.locator('[data-testid^="lg-hand-"][data-playable="1"]');
      if (await held.count()) {
        await held.first().click();
        await page
          .locator('[data-testid^="lg-slot-"]')
          .first()
          .click({ timeout: 1500 })
          .catch(() => undefined);
        if (
          await page
            .getByTestId('lg-confirm')
            .isDisabled()
            .catch(() => false)
        )
          await page
            .locator('.lg-unit.targetable')
            .first()
            .click({ timeout: 1500 })
            .catch(() => undefined);
        await click(page, 'lg-confirm');
        return;
      }
      if (await page.getByTestId('lg-awaken').count()) {
        await page.keyboard.press('w');
        await click(page, 'lg-confirm');
        return;
      }
      await click(page, 'lg-pass');
      await page.waitForTimeout(100);
    },
  },
  convergence: {
    button: 'convergence',
    home: 'cv-menu',
    back: 'cv-back',
    url: '/?seed=11',
    enter: async page => {
      await page.getByTestId('cv-practice-btn').click();
      await page.getByTestId('cv-practice').waitFor();
      await page.getByTestId('cv-pr-stress').click();
      await page.getByRole('radio', { name: 'III', exact: true }).click();
      await page.getByTestId('cv-pr-bond').check();
      await page.getByTestId('cv-pr-run').click();
      await page.locator('[data-mode=run]').waitFor();
    },
    busy: async page => {
      if (
        (await page
          .getByTestId('cv-phase')
          .getAttribute('data-phase')
          .catch(() => null)) === 'done'
      ) {
        await click(page, 'cv-pr-again');
        if (!(await visible(page, 'cv-pr-again'))) await click(page, 'cv-pr-run');
      }
      await page.waitForTimeout(250);
    },
  },
  beasts: {
    button: 'beasts',
    home: 'bs-home',
    back: 'bs-exit',
    enter: async page => {
      await page.getByTestId('bs-duel').first().click();
      await page.getByTestId('duel-tab-practice').click();
      const pool = page.locator('[data-testid^="duel-species-"]');
      for (let i = 0; i < 4; i++) await pool.nth(i).click();
      await page.getByTestId('duel-practice-start').click();
      await expect(page.getByTestId('bs-battle')).toBeVisible({ timeout: 30000 });
    },
    busy: async page => {
      const pick = page.locator('[data-testid^="pick-"]:not([disabled])').first();
      if (await pick.isVisible().catch(() => false)) {
        await pick.click({ timeout: 1500 }).catch(() => undefined);
        return;
      }
      if (
        await page
          .getByTestId('act-brace')
          .isEnabled({ timeout: 300 })
          .catch(() => false)
      ) {
        await page
          .locator('[data-testid^="move-"]:not([disabled])')
          .nth(Math.floor(Date.now() / 2000) % 2)
          .click({ timeout: 1500 })
          .catch(() => undefined);
        return;
      }
      await page
        .getByTestId('bs-dialogue')
        .click({ timeout: 500 })
        .catch(() => undefined);
      await page.waitForTimeout(150);
    },
  },
  arena: {
    button: 'arena',
    home: 'ar-home',
    back: 'ar-back',
    enter: async page => {
      await page.getByTestId('ar-quick').click();
      await page.getByTestId('ar-start').click();
      await expect(page.getByTestId('ar-canvas')).toBeVisible({ timeout: 60000 });
    },
    busy: async page => {
      const k = ['KeyW', 'KeyD', 'KeyS', 'KeyA'][Math.floor(Date.now() / 900) % 4];
      await page.keyboard.down(k);
      for (const a of ['Space', 'KeyQ', 'KeyE', 'KeyR']) {
        await page.keyboard.press(a);
        await page.waitForTimeout(110);
      }
      await page.keyboard.up(k);
    },
  },
};

test.use({ viewport: { width: 1280, height: 720 } });
// the default resource-timing buffer stops at 250 entries
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => performance.setResourceTimingBufferSize(20000));
});
test('title: cold load to interactive, startup requests', async ({ page }) => {
  const miss = watch(page);
  const t0 = Date.now();
  await page.goto('/');
  await expect(page.getByTestId('title-screen')).toBeVisible({ timeout: 60000 });
  const load = Date.now() - t0;
  await page.waitForTimeout(1500);
  record('title', { loadMs: load, ...(await resources(page)), missing: miss });
  const gl = await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('webgl');
    const e = c?.getExtension('WEBGL_debug_renderer_info');
    return e ? String(c!.getParameter(e.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  });
  record('env', { gl, ua: await page.evaluate(() => navigator.userAgent) });
});
for (const [name, m] of Object.entries(MODES))
  test(`${name}: busy window, resources, three enter/exit cycles`, async ({ page }) => {
    test.setTimeout(420_000);
    if (process.env.P04_PERF_RM) await page.emulateMedia({ reducedMotion: 'reduce' }); // diagnosis only: the same window with motion (and so creature rigs) off
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const miss = watch(page);
    await page.goto(m.url ?? '/');
    await expect(page.getByTestId('title-screen')).toBeVisible({ timeout: 60000 });
    const base = await resources(page);
    const t0 = Date.now();
    await open(page, m.button);
    await expect(page.getByTestId(m.home)).toBeVisible({ timeout: 60000 });
    const homeMs = Date.now() - t0;
    const t1 = Date.now();
    await m.enter(page);
    const enterMs = Date.now() - t1;
    await page.waitForTimeout(1000);
    const f = await frames(page, 40_000, () => m.busy(page));
    const during = await metrics(cdp),
      res = await resources(page);
    const cycles: unknown[] = [];
    for (let i = 0; i < 3; i++) {
      await page.goto(m.url ?? '/');
      await expect(page.getByTestId('title-screen')).toBeVisible({ timeout: 60000 });
      await open(page, m.button);
      await expect(page.getByTestId(m.home)).toBeVisible({ timeout: 60000 });
      await m.enter(page);
      for (let k = 0; k < 15; k++) await m.busy(page);
      await page.goto(m.url ?? '/');
      await expect(page.getByTestId('title-screen')).toBeVisible({ timeout: 60000 });
      await page.waitForTimeout(800);
      await cdp.send('HeapProfiler.collectGarbage');
      cycles.push(await metrics(cdp));
    }
    record(name, { homeMs, enterMs, frames: f, during, resources: { atTitle: base, after: res }, cycles, missing: miss });
    expect(miss).toEqual([]);
  });
