import { test, expect, type Browser, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 M5: a private Convergence table between two real browsers on a local server (never the official one): lobby, ready, start, real prep through
   the UI (buy, field, ready), server-run combat and results, to round 4. Every frame each browser receives is searched for the other seat's private
   state: only this seat's own `me` may carry a shop, bench or pieces, and no pool or RNG state may reach a client. */
const PORT = 2798;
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
      await fetch(`http://127.0.0.1:${PORT}/legends/health`);
      return;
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

async function seat(browser: Browser, name: string) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }),
    page = await ctx.newPage(),
    errors: string[] = [],
    frames: string[] = [];
  page.on('pageerror', e => errors.push(String(e.stack ?? e)));
  page.on('console', m => {
    if (m.type() === 'error' && !/WebSocket|favicon|net::ERR/.test(m.text())) errors.push(m.text());
  });
  page.on('websocket', ws =>
    ws.on('framereceived', f => {
      if (typeof f.payload === 'string') frames.push(f.payload);
    }),
  );
  await page.goto('/?qa=1&seed=77');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?qa=1&seed=77');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-menu').waitFor();
  await page.getByTestId('cv-online-btn').click();
  await page.getByTestId('cv-ol-connect').waitFor();
  await page
    .getByTestId('cv-ol-adv')
    .click()
    .catch(() => undefined);
  await page.getByTestId('cv-ol-server').fill(`ws://127.0.0.1:${PORT}/convergence`);
  await page.getByTestId('cv-ol-name').fill(name);
  return { ctx, page, errors, frames, name };
}
async function prep(page: Page) {
  const cells = [38, 37, 39, 36, 40, 31, 30, 32, 29, 33];
  for (let i = 0; i < 5; i++) {
    const o = page.getByTestId(`cv-offer-${i}`);
    if ((await o.getAttribute('aria-disabled').catch(() => 'true')) !== 'true' && (await o.getAttribute('data-def').catch(() => null))) {
      await o.click().catch(() => {});
      await page.waitForTimeout(60);
      if (
        await page
          .getByTestId('cv-choice')
          .isVisible()
          .catch(() => false)
      )
        break;
    }
  }
  for (let b = 0; b < 9; b++) {
    const slot = page.getByTestId(`cv-bench-${b}`);
    if (!(await slot.count())) break;
    if (!(await slot.getAttribute('class'))?.includes('has')) continue;
    await slot
      .locator('button')
      .click({ force: true })
      .catch(() => {});
    for (const c of cells.slice(0, 4)) {
      await page
        .getByTestId(`cv-cell-${c}`)
        .click({ force: true, timeout: 1500 })
        .catch(() => {});
      await page.waitForTimeout(70);
      if (!(await slot.getAttribute('class'))?.includes('has')) break;
    }
  }
  await page
    .getByTestId('cv-ready')
    .click()
    .catch(() => {});
}
async function play(page: Page, stopAt: number, ms: number) {
  page.setDefaultTimeout(2500);
  const t0 = Date.now();
  let last = 0,
    readied = false;
  while (Date.now() - t0 < ms) {
    if (
      await page
        .getByTestId('cv-choice')
        .isVisible()
        .catch(() => false)
    ) {
      await page
        .getByTestId('cv-choice-0')
        .click()
        .catch(() => {});
      continue;
    }
    const phase = await page
      .getByTestId('cv-phase')
      .getAttribute('data-phase')
      .catch(() => null);
    if (phase === 'prep') {
      const round = Number(
        await page
          .getByTestId('cv-round')
          .textContent()
          .catch(() => '0'),
      );
      if (round !== last) {
        last = round;
        readied = false;
        if (round >= stopAt) return round;
      }
      if (!readied) {
        await prep(page);
        readied = true;
      } else await page.waitForTimeout(250);
    } else if (phase === 'result') {
      await page
        .getByTestId('cv-ol-continue')
        .click({ timeout: 800 })
        .catch(() => {});
      await page.waitForTimeout(250);
    } else await page.waitForTimeout(300);
  }
  return -1;
}
function leaks(frames: string[]) {
  const out = new Set<string>();
  const walk = (o: unknown, path: string) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) {
      o.forEach((x, i) => walk(x, `${path}[${i}]`));
      return;
    }
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      const here = `${path}.${k}`,
        mine = /(^|\.)me$/.test(path);
      if ((k === 'shop' || k === 'bench' || k === 'pieces') && !mine) out.add(here.replace(/\[\d+\]/g, '[]'));
      if (k === 'pool' || k === 'rng' || k === 'shopSeed') out.add(here.replace(/\[\d+\]/g, '[]'));
      walk(v, here);
    }
  };
  for (const f of frames) {
    try {
      walk(JSON.parse(f), '$');
    } catch {
      /* not JSON */
    }
  }
  return [...out];
}

test('convergence online: a private table between two browsers keeps each seat private', async ({ browser }) => {
  test.setTimeout(900_000);
  const dir = `${p04RunDir()}/cv-online`;
  mkdirSync(dir, { recursive: true });
  const a = await seat(browser, 'Alice'),
    b = await seat(browser, 'Bruno');
  await a.page.getByTestId('cv-ol-host').click();
  await a.page.getByTestId('cv-ol-lobby').waitFor({ timeout: 60000 });
  const code = (await a.page.getByTestId('cv-ol-room-code').textContent())!.trim();
  await b.page.getByTestId('cv-ol-code').fill(code);
  await b.page.getByTestId('cv-ol-join').click();
  await b.page.getByTestId('cv-ol-lobby').waitFor({ timeout: 60000 });
  await b.page.getByTestId('cv-ol-ready').click();
  await expect(a.page.getByTestId('cv-ol-start')).toBeEnabled({ timeout: 10000 });
  await a.page.screenshot({ path: `${dir}/1-lobby-a.png` });
  await a.page.getByTestId('cv-ol-start').click();
  await Promise.all([a.page, b.page].map(p => p.getByTestId('cv-phase').waitFor({ timeout: 120000 })));
  const [ra, rb] = await Promise.all([play(a.page, 4, 400_000), play(b.page, 4, 400_000)]);
  await a.page.screenshot({ path: `${dir}/2-round4-a.png` });
  await b.page.screenshot({ path: `${dir}/2-round4-b.png` });
  const shopA = await a.page
      .getByTestId('cv-offer-0')
      .getAttribute('data-def')
      .catch(() => null),
    shopB = await b.page
      .getByTestId('cv-offer-0')
      .getAttribute('data-def')
      .catch(() => null);
  const la = leaks(a.frames),
    lb = leaks(b.frames);
  report('cv-online.json', {
    code,
    rounds: [ra, rb],
    frames: [a.frames.length, b.frames.length],
    shops: [shopA, shopB],
    leaks: { a: la, b: lb },
    errors: { a: a.errors, b: b.errors },
  });
  await a.ctx.close();
  await b.ctx.close();
  expect([ra, rb]).toEqual([4, 4]);
  expect(shopA).toBeTruthy();
  expect(shopB).toBeTruthy();
  expect(la).toEqual([]);
  expect(lb).toEqual([]);
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});
