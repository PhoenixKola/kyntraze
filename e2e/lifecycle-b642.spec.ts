import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
/** B64.2 lifecycle: startup request/chunk counts, then two full passes over all six routes (open from Quick Play, return), measuring canvases, WebSockets, DOM nodes, JS heap and requests each cycle. Software rendering (SwiftShader): no GPU or frame-rate claims. */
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
const GAMES = ['rush', 'tactics', 'legends', 'convergence', 'beasts', 'arena'];
const snap = (page: Page) =>
  page.evaluate(() => ({
    canvases: document.querySelectorAll('canvas').length,
    nodes: document.getElementsByTagName('*').length,
    heapMB: Math.round(((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1e5) / 10,
    sockets: (window as unknown as { __wsOpen?: number }).__wsOpen ?? 0,
    urls: (window as unknown as { __wsUrls?: string[] }).__wsUrls ?? [],
  }));
test('startup is lazy and six routes launch and return cleanly twice with bounded resources', async ({ page }) => {
  test.setTimeout(240000);
  await page.addInitScript(() => {
    const W = window as unknown as { __wsOpen: number; WebSocket: typeof WebSocket };
    W.__wsOpen = 0;
    (W as unknown as { __wsUrls: string[] }).__wsUrls = [];
    const O = W.WebSocket;
    W.WebSocket = class extends O {
      constructor(u: string | URL, p?: string | string[]) {
        super(u, p);
        if (String(p ?? '') === 'vite-hmr') return; /* the dev server's own reload socket is tooling, not the game */
        W.__wsOpen++;
        (W as unknown as { __wsUrls: string[] }).__wsUrls.push(`${String(u)} ${String(p ?? '')}`);
        this.addEventListener('close', () => {
          W.__wsOpen--;
        });
      }
    } as never;
  });
  const reqs: string[] = [],
    errs: string[] = [];
  page.on('request', r => reqs.push(r.url()));
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto('/');
  await expect(page.getByTestId('enter-nexus-button')).toBeVisible();
  await page.waitForTimeout(1500);
  const startup = {
    requests: reqs.length,
    scripts: reqs.filter(u => /\.m?[jt]sx?(\?|$)/.test(u)).length,
    gameRoots: reqs.filter(u =>
      /(Tactics|Legends|Convergence|Beasts|Arena)Root|createGame|\/game\/(render|scenes)\/|\/node_modules\/(\.vite\/deps\/)?phaser/i.test(
        u,
      ),
    ).length,
    atlases: reqs.filter(u => /\/art\/(kai|ren|sora|vex)(-f\d)?\/(south|east|north|west)\//.test(u)).length,
  };
  const rows: unknown[] = [
    {
      at: 'startup',
      ...startup,
      ...(await snap(page)),
      eager: reqs
        .filter(u =>
          /(Tactics|Legends|Convergence|Beasts|Arena)Root|createGame|\/game\/(render|scenes)\/|\/node_modules\/(\.vite\/deps\/)?phaser/i.test(
            u,
          ),
        )
        .map(u => u.replace(/^https?:\/\/[^/]+/, '')),
    },
  ];
  for (let pass = 1; pass <= 2; pass++)
    for (const g of GAMES) {
      const before = reqs.length;
      await page.getByTestId('quick-play-button').click();
      await page.getByTestId(`quick-${g}`).click();
      await expect(page.getByTestId(HOME[g])).toBeVisible({ timeout: 30000 });
      await page.waitForTimeout(500);
      const inGame = await snap(page);
      if (BACK[g]) await page.getByTestId(BACK[g]!).click();
      else await page.keyboard.press('Escape');
      // since B63 a return reopens Quick Play on the game just left; close it with Escape as a player would, once it is actually there
      await expect(page.getByTestId('title-screen')).toBeVisible();
      await expect(page.getByTestId('quick-play')).toBeVisible();
      await expect(page.locator(`[data-testid="quick-play"] [data-game="${g}"] .nxq-go`)).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('quick-play')).toHaveCount(0);
      await page.waitForTimeout(400);
      rows.push({ at: `pass${pass}:${g}`, newRequests: reqs.length - before, inGame, after: await snap(page) });
    }
  mkdirSync('test-results/b64-lifecycle', { recursive: true });
  writeFileSync('test-results/b64-lifecycle/lifecycle.json', JSON.stringify(rows, null, 1));
  expect(errs).toEqual([]);
  expect(startup.gameRoots).toBe(0);
  expect(startup.atlases).toBe(0); // no game engine chunk and no hero combat atlas at startup
  for (const r of rows.slice(1) as { after: { canvases: number; sockets: number; nodes: number; heapMB: number } }[]) {
    expect(r.after.canvases).toBeLessThanOrEqual(1);
    expect(r.after.sockets).toBe(0);
  }
  const first = (rows[1] as { after: { nodes: number } }).after.nodes,
    last = (rows[rows.length - 1] as { after: { nodes: number } }).after.nodes;
  expect(last).toBeLessThan(first * 1.5 + 200); // DOM does not grow across cycles
  const h1 = (rows[6] as { after: { heapMB: number } }).after.heapMB,
    h2 = (rows[12] as { after: { heapMB: number } }).after.heapMB;
  expect(h2).toBeLessThan(h1 * 2.5 + 30); // second pass heap stays within a loose bound of the first
});
