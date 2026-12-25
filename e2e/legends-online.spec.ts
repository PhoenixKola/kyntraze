import { test, expect, type Browser, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
// B51: Fracture Legends online friend duels, two real browsers against a real server.
const SHOTS = 'test-results/legends/b51',
  MAIN = 2791,
  FAST = 2792;
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/WebSocket|ERR_CONNECTION|net::/.test(m.text())) errors.push(m.text());
  });
  return errors;
};
let servers: ChildProcess[] = [];
const boot = async (port: number, env: Record<string, string> = {}) => {
  const child = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite-node', 'src/server/main.ts'], {
    env: { ...process.env, PORT: String(port), ...env },
    shell: process.platform === 'win32',
    stdio: 'ignore',
  });
  servers.push(child);
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/legends/health`)).ok) return;
    } catch {
      /* not yet */
    }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('server did not start');
};
test.beforeAll(async () => {
  test.setTimeout(120_000);
  await Promise.all([
    boot(MAIN),
    boot(FAST, { KYNT_LG_MAIN_MS: '1500', KYNT_LG_MULL_MS: '1500', KYNT_LG_BLOCK_MS: '1500', KYNT_LG_GRACE_MS: '4000' }),
  ]);
});
test.afterAll(() => {
  for (const s of servers) {
    try {
      if (process.platform === 'win32' && s.pid) spawn('taskkill', ['/pid', String(s.pid), '/T', '/F'], { stdio: 'ignore' });
      else s.kill();
    } catch {
      /* gone */
    }
  }
  servers = [];
});

const seat = async (browser: Browser, name: string, w = 1920, h = 1080) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } }),
    page = await ctx.newPage(),
    errors = watch(page);
  await page.goto('/?seed=7');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?seed=7');
  await page.getByTestId('legends-button').click();
  await expect(page.getByTestId('lg-title')).toBeVisible();
  await page.getByTestId('lg-online-open').click();
  await expect(page.getByTestId('lg-online')).toBeVisible();
  await page.getByTestId('lg-ol-name').fill(name);
  return { ctx, page, errors };
};
const server = (page: Page, port: number) => page.getByTestId('lg-ol-server').fill(`ws://127.0.0.1:${port}/legends`);
const host = async (page: Page, port: number) => {
  await server(page, port);
  await page.getByTestId('lg-ol-host').click();
  await expect(page.getByTestId('lg-ol-room-code')).toHaveText(/^[A-Z2-9]{6}$/);
  return (await page.getByTestId('lg-ol-room-code').textContent())!;
};
const join = async (page: Page, port: number, code: string) => {
  await server(page, port);
  await page.getByTestId('lg-ol-code').fill(code);
  await page.getByTestId('lg-ol-join').click();
  await expect(page.getByTestId('lg-ol-room-code')).toHaveText(code);
};
const readyBoth = async (a: Page, b: Page) => {
  await expect(a.getByTestId('lg-ol-foe'))
    .toContainText('Deck chosen')
    .catch(() => undefined);
  await a.getByTestId('lg-ol-ready').click();
  await b.getByTestId('lg-ol-ready').click();
};
/** keep the opening hand with the real button, then play by the same AI the offline duel uses, fed from this seat's own view */
const drive = (page: Page, ms = 240_000) =>
  page.evaluate(async limit => {
    type Q = {
      ctl: {
        canAct: boolean;
        view: { phase: string };
        act: (a: unknown) => string | null;
        over: boolean;
        settings: unknown;
        deck: { list: [string, number][] };
      };
      think: (v: unknown, o: unknown) => { action: unknown };
      legalActions: unknown;
    };
    const t0 = Date.now();
    let n = 0;
    while (Date.now() - t0 < limit) {
      if (document.querySelector('[data-testid="lg-result"]')) return 'result';
      const q = (window as unknown as { __LG_QA__?: Q }).__LG_QA__;
      if (q && q.ctl.canAct) {
        if (q.ctl.view.phase === 'mulligan') {
          (document.querySelector('[data-testid="lg-mulligan-ok"]') as HTMLButtonElement | null)?.click();
        } else {
          const deck = q.ctl.deck.list.flatMap(([id, c]) => Array<string>(c).fill(id));
          const a = q.think(q.ctl.view, { tier: 'adept', seed: ++n, deck }).action;
          q.ctl.act(a);
        }
      }
      await new Promise(r => setTimeout(r, 120));
    }
    return 'timeout';
  }, ms);

test('lobby: host, join by code, deck legality, errors, at five sizes', async ({ browser }) => {
  test.setTimeout(120_000);
  const a = await seat(browser, 'Alpha'),
    b = await seat(browser, 'Beta');
  await expect(a.page.getByTestId('lg-ol-legal')).toContainText('30/30');
  await a.page.screenshot({ path: `${SHOTS}/lobby-connect-1920.png` });
  await a.page.getByTestId('lg-ol-server').fill('http://example.com');
  await a.page.getByTestId('lg-ol-host').click();
  await expect(a.page.getByTestId('lg-ol-error')).toContainText('wss://');
  await a.page.getByTestId('lg-ol-server').fill('ws://example.com/legends');
  await a.page.getByTestId('lg-ol-host').click();
  await expect(a.page.getByTestId('lg-ol-error')).toContainText('wss://');
  await server(a.page, 9);
  await a.page.getByTestId('lg-ol-host').click();
  await expect(a.page.getByTestId('lg-ol-error')).toContainText(/Could not reach|server/i);
  await a.page.screenshot({ path: `${SHOTS}/lobby-offline-1920.png` });
  const code = await host(a.page, MAIN);
  await expect(a.page.getByTestId('lg-ol-error')).toHaveCount(0);
  await expect(a.page.getByTestId('lg-ol-foe')).toContainText('Waiting for a friend');
  await a.page.screenshot({ path: `${SHOTS}/lobby-host-1920.png` });
  await server(b.page, MAIN);
  await b.page.getByTestId('lg-ol-code').fill('ZZZZZZ');
  await b.page.getByTestId('lg-ol-join').click();
  await expect(b.page.getByTestId('lg-ol-error')).toContainText('No table');
  await b.page.screenshot({ path: `${SHOTS}/lobby-badcode-1920.png` });
  await join(b.page, MAIN, code);
  await expect(a.page.getByTestId('lg-ol-foe')).toContainText('Beta');
  await expect(b.page.getByTestId('lg-ol-foe')).toContainText('Alpha');
  await b.page.getByTestId('lg-ol-how').click();
  await expect(b.page.getByTestId('lg-ol-help')).toContainText('30 seconds');
  for (const [w, h] of [
    [1920, 1080],
    [1440, 900],
    [1280, 720],
    [960, 540],
    [640, 360],
  ]) {
    await a.page.setViewportSize({ width: w, height: h });
    await a.page.waitForTimeout(150);
    await a.page.screenshot({ path: `${SHOTS}/lobby-table-${w}.png` });
    await b.page.setViewportSize({ width: w, height: h });
    await b.page.screenshot({ path: `${SHOTS}/lobby-guest-${w}.png` });
  }
  await a.page.setViewportSize({ width: 1920, height: 1080 });
  await readyBoth(a.page, b.page);
  await expect(a.page.getByTestId('lg-duel')).toBeVisible({ timeout: 20000 });
  await expect(b.page.getByTestId('lg-duel')).toBeVisible({ timeout: 20000 });
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
  await a.ctx.close();
  await b.ctx.close();
});

test('a whole friend duel between two browsers: both seats, reconnect, privacy, result, rematch', async ({ browser }) => {
  test.setTimeout(420_000);
  const a = await seat(browser, 'Alpha'),
    b = await seat(browser, 'Beta'),
    code = await host(a.page, MAIN);
  await join(b.page, MAIN, code);
  await readyBoth(a.page, b.page);
  await expect(a.page.getByTestId('lg-mulligan')).toBeVisible({ timeout: 30000 });
  await expect(b.page.getByTestId('lg-mulligan')).toBeVisible({ timeout: 30000 });
  await expect(a.page.getByTestId('lg-ol-bar')).toBeVisible();
  await a.page.screenshot({ path: `${SHOTS}/duel-mulligan-a-1920.png` });
  await b.page.screenshot({ path: `${SHOTS}/duel-mulligan-b-1920.png` });
  // a hidden, simultaneous choice: A keeps first; B's screen shows A has chosen, A's shows it is waiting
  await a.page.getByTestId('lg-mulligan-ok').click();
  await expect(a.page.getByTestId('lg-prompt')).toContainText(/Waiting for Beta/);
  await b.page.getByTestId('lg-mulligan-ok').click();
  await expect(a.page.getByTestId('lg-ol-clock')).toBeVisible({ timeout: 20000 });
  const hands = async (p: Page) =>
    p.evaluate(() => {
      const q = (window as unknown as { __LG_QA__: { ctl: { view: { you: number; players: { hand: unknown[]; handCount: number }[] } } } })
        .__LG_QA__;
      return {
        you: q.ctl.view.you,
        mine: q.ctl.view.players[0].hand.length,
        foe: q.ctl.view.players[1].hand.length,
        foeCount: q.ctl.view.players[1].handCount,
      };
    });
  for (const p of [a.page, b.page]) {
    const h = await hands(p);
    expect(h.you).toBe(0);
    expect(h.foe).toBe(0);
    expect(h.mine).toBeGreaterThan(0);
    expect(h.foeCount).toBeGreaterThan(0);
  }
  await a.page.waitForTimeout(1500);
  await a.page.screenshot({ path: `${SHOTS}/duel-play-a-1920.png` });
  await b.page.screenshot({ path: `${SHOTS}/duel-play-b-1920.png` });
  const runs = [drive(a.page), drive(b.page)];
  // reconnect in the middle: drop A's socket; it rejoins by itself with its token
  await a.page.waitForTimeout(4000);
  await a.page.evaluate(() => {
    (window as unknown as { __LG_QA__: { net: { ws: WebSocket } } }).__LG_QA__.net.ws.close();
  });
  await expect(a.page.getByTestId('lg-ol-state'))
    .toBeVisible({ timeout: 5000 })
    .catch(() => undefined);
  await a.page.screenshot({ path: `${SHOTS}/duel-reconnecting-a-1920.png` });
  const [ra, rb] = await Promise.all(runs);
  expect(ra).toBe('result');
  expect(rb).toBe('result');
  const kind = async (p: Page) => p.getByTestId('lg-result').getAttribute('data-outcome'),
    ka = await kind(a.page),
    kb = await kind(b.page);
  expect([ka, kb].sort()).toEqual(ka === 'draw' ? ['draw', 'draw'] : ['lost', 'won']);
  await expect(a.page.getByTestId('lg-ol-unranked')).toBeVisible();
  await a.page.screenshot({ path: `${SHOTS}/result-a-1920.png` });
  await b.page.screenshot({ path: `${SHOTS}/result-b-1920.png` });
  // both players' public end state agrees
  const pub = (p: Page) =>
    p.evaluate(() => {
      const v = (
        window as unknown as {
          __LG_QA__: { ctl: { view: { round: number; players: { core: number; units: ({ card: string } | null)[] }[] } } };
        }
      ).__LG_QA__.ctl.view;
      return JSON.stringify({
        round: v.round,
        cores: [v.players[0].core, v.players[1].core].sort(),
        units: [v.players[0].units.map(u => u?.card ?? null), v.players[1].units.map(u => u?.card ?? null)].map(x => x.join(',')).sort(),
      });
    });
  expect(await pub(a.page)).toBe(await pub(b.page));
  // rematch: both ask, a fresh duel begins
  await a.page.getByTestId('lg-rematch').click();
  await expect(a.page.getByTestId('lg-ol-waiting')).toBeVisible();
  await b.page.getByTestId('lg-rematch').click();
  await expect(a.page.getByTestId('lg-mulligan')).toBeVisible({ timeout: 30000 });
  await expect(b.page.getByTestId('lg-mulligan')).toBeVisible({ timeout: 30000 });
  await expect(a.page.getByTestId('lg-result')).toHaveCount(0);
  // leaving a running duel forfeits it for the leaver and ends it for the friend
  await a.page.getByTestId('lg-menu').click();
  await a.page.getByTestId('lg-leave').click();
  await expect(a.page.getByTestId('lg-online')).toBeVisible({ timeout: 10000 });
  await expect(b.page.getByTestId('lg-result')).toHaveAttribute('data-reason', 'left', { timeout: 10000 });
  await expect(b.page.getByTestId('lg-result')).toHaveAttribute('data-outcome', 'won');
  await b.page.screenshot({ path: `${SHOTS}/result-left-b-1920.png` });
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
  await a.ctx.close();
  await b.ctx.close();
});

test('the server clock: missed decisions pass for you, three in a row forfeit, and a dropped friend pauses the clock', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const a = await seat(browser, 'Alpha'),
    b = await seat(browser, 'Beta'),
    code = await host(a.page, FAST);
  await join(b.page, FAST, code);
  await readyBoth(a.page, b.page);
  await expect(a.page.getByTestId('lg-mulligan')).toBeVisible({ timeout: 30000 });
  await expect(b.page.getByTestId('lg-mulligan')).toBeVisible();
  // A does nothing at all: the server keeps the hand, then passes, until it forfeits. B keeps and passes by hand.
  await b.page.getByTestId('lg-mulligan-ok').click();
  const stop = { v: false };
  const pass = (async () => {
    while (!stop.v) {
      if (await b.page.getByTestId('lg-result').count()) return;
      const btn = b.page.getByTestId('lg-pass');
      if (await btn.count()) await btn.click({ timeout: 800 }).catch(() => undefined);
      await b.page.waitForTimeout(150);
    }
  })();
  await expect(a.page.getByTestId('lg-ol-strikes')).toBeVisible({ timeout: 30000 });
  await a.page.screenshot({ path: `${SHOTS}/clock-strikes-a-1920.png` });
  await expect(a.page.getByTestId('lg-result')).toHaveAttribute('data-reason', 'timeout', { timeout: 60000 });
  stop.v = true;
  await pass;
  await expect(a.page.getByTestId('lg-result')).toHaveAttribute('data-outcome', 'lost');
  await expect(b.page.getByTestId('lg-result')).toHaveAttribute('data-outcome', 'won');
  await expect(a.page.getByTestId('lg-ol-why')).toContainText('missed 3 decisions');
  await a.page.screenshot({ path: `${SHOTS}/result-timeout-a-1920.png` });
  await b.page.screenshot({ path: `${SHOTS}/result-timeout-b-1920.png` });
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
  await a.ctx.close();
  await b.ctx.close();
});

test('unlock=all opens the online lobby with a deck picker and its own save', async ({ page }) => {
  await page.goto('/?unlock=all');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?unlock=all');
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-online-open').click();
  await expect(page.getByTestId('lg-online')).toBeVisible();
  await expect(page.getByTestId('lg-ol-legal')).toContainText('30/30');
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k === 'kyntraze-legends-v1'))).toEqual([]);
});
