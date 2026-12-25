import { test, expect, type Browser, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 M4: a private friend duel between two real browsers on a local server (never the official one), filmed from both seats: ready, hidden
   mulligan, real play by each seat's own view, a dropped link mid-duel that resumes, result and rematch. Every WebSocket frame each browser
   receives is kept and searched for the other seat's private state (hand cards, deck order, RNG). */
const PORT = 2797;
let server: ChildProcess | null = null;
test.beforeAll(async () => {
  test.setTimeout(120_000);
  server = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite-node', 'src/server/main.ts'], {
    env: { ...process.env, PORT: String(PORT) },
    shell: process.platform === 'win32',
    stdio: 'ignore',
  });
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${PORT}/legends/health`)).ok) return;
    } catch {
      /* not yet */
    }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('local server did not start');
});
test.afterAll(() => {
  try {
    if (process.platform === 'win32' && server?.pid) spawn('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
    else server?.kill();
  } catch {
    /* gone */
  }
});

const seat = async (browser: Browser, name: string, dir: string) => {
  const ctx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir, size: { width: 1280, height: 720 } },
    }),
    page = await ctx.newPage(),
    errors: string[] = [],
    frames: string[] = [];
  page.on('pageerror', e => errors.push(String(e.stack ?? e)));
  page.on('console', m => {
    if (m.type() === 'error' && !/WebSocket|ERR_CONNECTION|net::/.test(m.text())) errors.push(m.text());
  });
  page.on('websocket', ws =>
    ws.on('framereceived', f => {
      if (typeof f.payload === 'string') frames.push(f.payload);
    }),
  );
  await page.goto('/?seed=7&qa=1');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?seed=7&qa=1');
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-online-open').click();
  await expect(page.getByTestId('lg-online')).toBeVisible();
  await page.getByTestId('lg-ol-name').fill(name);
  await page.getByTestId('lg-ol-server').fill(`ws://127.0.0.1:${PORT}/legends`);
  return { ctx, page, errors, frames, name };
};
const drive = (page: Page, ms = 300_000) =>
  page.evaluate(async limit => {
    type Q = {
      ctl: { canAct: boolean; view: { phase: string }; act: (a: unknown) => string | null; deck: { list: [string, number][] } };
      think: (v: unknown, o: unknown) => { action: unknown };
    };
    const t0 = Date.now();
    let n = 0;
    while (Date.now() - t0 < limit) {
      if (document.querySelector('[data-testid="lg-result"]')) return 'result';
      const q = (window as unknown as { __LG_QA__?: Q }).__LG_QA__;
      if (q && q.ctl.canAct) {
        if (q.ctl.view.phase === 'mulligan')
          (document.querySelector('[data-testid="lg-mulligan-ok"]') as HTMLButtonElement | null)?.click();
        else {
          const deck = q.ctl.deck.list.flatMap(([id, c]) => Array<string>(c).fill(id));
          q.ctl.act(q.think(q.ctl.view, { tier: 'adept', seed: ++n, deck }).action);
        }
      }
      await new Promise(r => setTimeout(r, 160));
    }
    return 'timeout';
  }, ms);
/** every private thing of the other seat that appears in a frame this seat received */
const hits: { i: number; type?: string; frame: string }[] = [];
function leaks(frames: string[]): string[] {
  const out = new Set<string>();
  const walk = (o: unknown, path: string) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) {
      o.forEach((x, i) => walk(x, `${path}[${i}]`));
      return;
    }
    const rec = o as Record<string, unknown>;
    for (const [k, v] of Object.entries(rec)) {
      if ((k === 'rng' || k === 'seed') && typeof v === 'number') out.add(`${path}.${k}`);
      if (k === 'deck' && Array.isArray(v) && v.length) out.add(`${path}.deck`);
      walk(v, `${path}.${k}`);
    }
    // the wire keeps absolute seats (the view says which is `you`): the other seat must never carry its hand
    if (Array.isArray(rec.players) && other !== null) {
      const p = rec.players[other] as { hand?: unknown[] } | undefined;
      if (p && Array.isArray(p.hand) && p.hand.length) out.add(`${path}.players[${other}].hand`);
    }
  };
  let other: number | null = null,
    mySeat: number | null = null;
  frames.forEach((f, i) => {
    let msg: unknown;
    try {
      msg = JSON.parse(f);
    } catch {
      return;
    }
    const m = msg as { seat?: number; you?: number; view?: { you?: number } },
      me = m.seat ?? m.view?.you ?? m.you;
    if (typeof me === 'number') mySeat = me;
    other = mySeat === null ? null : 1 - mySeat;
    const before = out.size;
    walk(msg, '$');
    if (out.size > before) hits.push({ i, type: (msg as { type?: string }).type, frame: f.slice(0, 1500) });
  });
  return [...out];
}

test('legends online: a private friend duel between two browsers', async ({ browser }) => {
  test.setTimeout(900_000);
  const dir = `${p04RunDir()}/lg-online`;
  mkdirSync(dir, { recursive: true });
  const a = await seat(browser, 'Alpha', dir),
    b = await seat(browser, 'Beta', dir);
  await a.page.getByTestId('lg-ol-host').click();
  await expect(a.page.getByTestId('lg-ol-room-code')).toHaveText(/^[A-Z2-9]{6}$/);
  const code = (await a.page.getByTestId('lg-ol-room-code').textContent())!;
  await b.page.getByTestId('lg-ol-code').fill(code);
  await b.page.getByTestId('lg-ol-join').click();
  await expect(b.page.getByTestId('lg-ol-room-code')).toHaveText(code);
  await a.page.screenshot({ path: `${dir}/1-room-a.png` });
  await b.page.screenshot({ path: `${dir}/1-room-b.png` });
  await a.page.getByTestId('lg-ol-ready').click();
  await b.page.getByTestId('lg-ol-ready').click();
  await expect(a.page.getByTestId('lg-mulligan')).toBeVisible({ timeout: 30000 });
  await expect(b.page.getByTestId('lg-mulligan')).toBeVisible({ timeout: 30000 });
  await a.page.screenshot({ path: `${dir}/2-mulligan-a.png` });
  await b.page.screenshot({ path: `${dir}/2-mulligan-b.png` });
  const runs = [drive(a.page), drive(b.page)];
  await a.page.waitForTimeout(9000);
  await a.page.screenshot({ path: `${dir}/3-play-a.png` });
  await b.page.screenshot({ path: `${dir}/3-play-b.png` });
  // the link drops mid-duel; the seat resumes with its token and play goes on
  await a.page.evaluate(() => {
    (window as unknown as { __LG_QA__: { net: { ws: WebSocket } } }).__LG_QA__.net.ws.close();
  });
  await a.page.waitForTimeout(700);
  await a.page.screenshot({ path: `${dir}/4-dropped-a.png` });
  const [ra, rb] = await Promise.all(runs);
  await a.page.screenshot({ path: `${dir}/5-result-a.png` });
  await b.page.screenshot({ path: `${dir}/5-result-b.png` });
  const outcome = async (p: Page) => p.getByTestId('lg-result').getAttribute('data-outcome'),
    oa = await outcome(a.page),
    ob = await outcome(b.page);
  // rematch: both ask, a fresh duel begins
  await a.page.getByTestId('lg-rematch').click();
  await b.page.getByTestId('lg-rematch').click();
  await expect(a.page.getByTestId('lg-mulligan')).toBeVisible({ timeout: 30000 });
  await expect(b.page.getByTestId('lg-mulligan')).toBeVisible({ timeout: 30000 });
  await a.page.screenshot({ path: `${dir}/6-rematch-a.png` });
  const la = leaks(a.frames),
    lb = leaks(b.frames);
  writeFileSync(
    `${dir}/frames-sample-a.json`,
    JSON.stringify(
      a.frames.slice(0, 6).map(f => f.slice(0, 3000)),
      null,
      1,
    ),
  );
  report('lg-online.json', {
    hits: hits.slice(0, 6),
    code,
    results: [ra, rb],
    outcomes: [oa, ob],
    frames: [a.frames.length, b.frames.length],
    leaks: { a: la, b: lb },
    errors: { a: a.errors, b: b.errors },
  });
  for (const s of [a, b]) {
    const v = s.page.video();
    await s.ctx.close();
    await v?.saveAs(`${dir}/${s.name}.webm`);
    await v?.delete();
  }
  expect([ra, rb]).toEqual(['result', 'result']);
  expect([oa, ob].sort()).toEqual(oa === 'draw' ? ['draw', 'draw'] : ['lost', 'won']);
  expect(la).toEqual([]);
  expect(lb).toEqual([]);
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});
