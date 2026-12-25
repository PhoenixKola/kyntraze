import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { report } from './p05-run';
/** P05 M8 on the production build (vite preview of dist/): the title requests only its entry script with the shared chunks the page names, and no game, engine, render or scene chunk; then three same-document cycles through all six games and the Living Nexus (open, settle, return), measuring canvases, sockets, DOM nodes, listeners and heap after each, so cleanup is judged without a reload hiding leaks. */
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
const GAMES = Object.keys(HOME);
const LAZY =
  /(createGame|GameStage|phaser|Scene|Render|TacticsRoot|LegendsRoot|ConvergenceRoot|BeastsRoot|ArenaRoot|CityRoot|Online|CupScreen|TrainScreen)/;

test('title loads no game chunk; six games and the city open and return three times in one document with bounded resources', async ({
  page,
}) => {
  test.setTimeout(600000);
  await page.addInitScript(() => {
    const W = window as unknown as { __ws: number; WebSocket: typeof WebSocket };
    W.__ws = 0;
    const O = W.WebSocket;
    W.WebSocket = class extends O {
      constructor(u: string | URL, p?: string | string[]) {
        super(u, p);
        W.__ws++;
        this.addEventListener('close', () => {
          W.__ws--;
        });
      }
    } as typeof WebSocket;
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const scripts: string[] = [],
    errs: string[] = [];
  page.on('request', r => {
    if (r.resourceType() === 'script') scripts.push(r.url().split('/').pop()!);
  });
  page.on('pageerror', e => errs.push(String(e)));
  const t0 = Date.now();
  await page.goto('/');
  await expect(page.getByTestId('quick-play-button')).toBeVisible({ timeout: 60000 });
  const titleMs = Date.now() - t0;
  await page.waitForTimeout(2500);
  const html = readFileSync('dist/index.html', 'utf8'),
    entry = html.match(/assets\/(index-[^"]+\.js)/)![1],
    named = [...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]),
    titleScripts = [...scripts];
  expect(
    titleScripts.filter(s => LAZY.test(s)),
    'game chunks requested by the title',
  ).toEqual([]);
  expect([...titleScripts].sort(), 'only the entry and the shared chunks named in the page').toEqual([...named].sort());
  const snap = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    return {
      canvases: await page.locator('canvas').count(),
      sockets: await page.evaluate(() => (window as unknown as { __ws: number }).__ws),
      nodes: m.Nodes,
      listeners: m.JSEventListeners,
      heapMB: Math.round(m.JSHeapUsedSize / 1e5) / 10,
    };
  };
  const atTitle = await snap(),
    cycles: { cycle: number; after: string; ms: number; snap: Awaited<ReturnType<typeof snap>> }[] = [];
  for (let c = 1; c <= 3; c++) {
    for (const g of GAMES) {
      const s = Date.now();
      await page.getByTestId('quick-play-button').click();
      await page.getByTestId(`quick-${g}`).click();
      await expect(page.getByTestId(HOME[g])).toBeVisible({ timeout: 60000 });
      const ms = Date.now() - s;
      await page.waitForTimeout(1200);
      if (BACK[g]) await page.getByTestId(BACK[g]!).first().click();
      else await page.keyboard.press('Escape');
      await expect(page.getByTestId('quick-play'), 'returns to its Quick Play tile').toBeVisible({ timeout: 30000 });
      await expect(page.getByTestId(`quick-${g}`)).toBeFocused({ timeout: 10000 });
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('quick-play')).toHaveCount(0);
      await page.waitForTimeout(500);
      cycles.push({ cycle: c, after: g, ms, snap: await snap() });
    }
    const s = Date.now();
    await page.getByTestId('enter-nexus-button').click();
    await expect(page.locator('[data-testid=nexus-city][data-ready="1"]')).toBeVisible({
      timeout: 60000,
    }); /* a locator, not waitForSelector: its returned ElementHandle would pin the whole city tree and read as a leak */
    const ms = Date.now() - s;
    await page.waitForTimeout(1500);
    if (await page.getByTestId('dialogue').count()) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
    await page.keyboard.press('Escape');
    await page.getByTestId('pause-title').click();
    await expect(page.getByTestId('quick-play-button')).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(500);
    cycles.push({ cycle: c, after: 'city', ms, snap: await snap() });
  }
  const gl = await page.evaluate(() => {
    const x = document.createElement('canvas').getContext('webgl'),
      e = x?.getExtension('WEBGL_debug_renderer_info');
    return e ? String(x!.getParameter(e.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  });
  report('prod-lifecycle.json', { gl, titleMs, titleScripts, entry, atTitle, cycles, errors: errs });
  const end = (c: number) => cycles.filter(x => x.cycle === c).at(-1)!.snap;
  for (const x of cycles) {
    expect(x.snap.canvases, `canvas left after ${x.after} (cycle ${x.cycle})`).toBe(atTitle.canvases);
    expect(x.snap.sockets, `socket left after ${x.after}`).toBe(0);
  }
  expect(end(3).nodes, 'DOM nodes grow cycle over cycle').toBeLessThanOrEqual(end(1).nodes * 1.1 + 100);
  expect(end(3).listeners, 'listeners grow cycle over cycle').toBeLessThanOrEqual(end(1).listeners * 1.1 + 50);
  expect(end(3).heapMB, 'heap grows cycle over cycle').toBeLessThanOrEqual(end(1).heapMB * 1.25 + 4);
  expect(errs).toEqual([]);
});
