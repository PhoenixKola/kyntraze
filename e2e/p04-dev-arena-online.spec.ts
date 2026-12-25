import { test, expect, type Browser, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 M7: a private Arena room between two real browsers on a local server (never the official one): create, join by code, opposite teams with bots,
   "first to 3", ready and start, real keyboard play on both seats, a dropped link on the guest that resumes, goals, the final result on both screens
   (they must agree), and the room again afterwards. The server owns the match; the clients only send input. */
const PORT = 2799;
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
      if ((await fetch(`http://127.0.0.1:${PORT}/arena/health`)).ok) return;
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

async function seat(browser: Browser, name: string, dir: string) {
  const ctx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir, size: { width: 1280, height: 720 } },
    }),
    page = await ctx.newPage(),
    errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e.stack ?? e)));
  page.on('console', m => {
    if (m.type() === 'error' && !/WebSocket|net::ERR|favicon/.test(m.text())) errors.push(m.text());
  });
  await page.goto('/?qa=1');
  await page.evaluate(port => {
    localStorage.clear();
    localStorage.setItem('kyntraze-arena-server', `ws://127.0.0.1:${port}/arena`);
  }, PORT);
  await page.goto('/?qa=1');
  await page.getByTestId('arena-sport-button').click();
  await page.getByTestId('ar-tile-online').click();
  await expect(page.getByTestId('ar-online')).toBeVisible();
  await page.getByTestId('ar-name').fill(name);
  return { ctx, page, errors, name };
}
async function play(page: Page, ms: number) {
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < ms) {
    if (
      await page
        .getByTestId('ar-end')
        .isVisible()
        .catch(() => false)
    )
      return 'end';
    const k = ['KeyD', 'KeyW', 'KeyA', 'KeyS'][i % 4];
    await page.keyboard.down(k);
    await page.keyboard.press(i % 5 ? 'KeyJ' : 'KeyQ');
    await page.waitForTimeout(280);
    await page.keyboard.up(k);
    i++;
  }
  return 'timeout';
}

test('arena online: a private room between two browsers', async ({ browser }) => {
  test.setTimeout(900_000);
  const dir = `${p04RunDir()}/ar-online`;
  mkdirSync(dir, { recursive: true });
  const a = await seat(browser, 'Host', dir),
    b = await seat(browser, 'Guest', dir);
  await expect(a.page.getByTestId('ar-server-badge')).toContainText(`127.0.0.1:${PORT}`);
  await a.page.getByTestId('ar-create').click();
  await expect(a.page.getByTestId('ar-lobby')).toBeVisible({ timeout: 30000 });
  const code = (await a.page.getByTestId('ar-room-code').textContent())!.replace(/[^A-Z0-9]/g, '').slice(-6);
  await b.page.getByTestId('ar-code').fill(code);
  await b.page.getByTestId('ar-join').click();
  await expect(b.page.getByTestId('ar-lobby')).toBeVisible({ timeout: 30000 });
  await a.page.getByTestId('ar-rules').click();
  await a.page.getByRole('radio', { name: 'First to 3' }).click();
  await a.page.getByRole('radio', { name: '2:00' }).click();
  await a.page.screenshot({ path: `${dir}/0-rules.png` });
  await a.page.keyboard.press('Escape');
  await expect(a.page.getByTestId('ar-rules-sheet')).toBeHidden();
  // the guest is seated opposite the host; it crosses over and back (bots fill the rest)
  await b.page.getByTestId('ar-team-0').click();
  await b.page.getByTestId('ar-team-1').click();
  await expect(b.page.getByTestId('ar-team-0')).toBeVisible();
  await a.page.screenshot({ path: `${dir}/1-lobby-host.png` });
  await b.page.screenshot({ path: `${dir}/1-lobby-guest.png` });
  await b.page.getByTestId('ar-ready').click();
  await expect(a.page.getByTestId('ar-start-online')).toBeEnabled({ timeout: 15000 });
  await a.page.getByTestId('ar-start-online').click();
  await expect(a.page.getByTestId('ar-canvas')).toBeVisible({ timeout: 30000 });
  await expect(b.page.getByTestId('ar-canvas')).toBeVisible({ timeout: 30000 });
  const drop: Record<string, string> = {};
  const runA = play(a.page, 240_000),
    runB = (async () => {
      await play(b.page, 12_000);
      // the guest's link drops; it resumes with its token and play goes on
      // close the guest's live socket (Chrome's offline mode leaves an open WebSocket alone); the client rejoins with its in-memory token
      drop.closed = await b.page.evaluate(async () => {
        const m = (await import('/src/arena/net/client.ts')) as { getNet: () => { link: string; ws: WebSocket | null } | null };
        const n = m.getNet();
        if (!n?.ws) return 'no socket';
        n.ws.close();
        return 'closed';
      });
      await b.page.waitForTimeout(400);
      drop.during = await b.page.evaluate(
        async () => ((await import('/src/arena/net/client.ts')) as { getNet: () => { link: string } | null }).getNet()?.link ?? 'none',
      );
      await b.page.screenshot({ path: `${dir}/2-guest-reconnecting.png` });
      for (let t = 0; t < 40; t++) {
        await b.page.waitForTimeout(500);
        if (
          await b.page.evaluate(
            async () => ((await import('/src/arena/net/client.ts')) as { getNet: () => { link: string } | null }).getNet()?.link === 'open',
          )
        ) {
          drop.back = `${(t + 1) * 0.5}s`;
          break;
        }
      }
      drop.after = await b.page.evaluate(
        async () => ((await import('/src/arena/net/client.ts')) as { getNet: () => { link: string } | null }).getNet()?.link ?? 'none',
      );
      return play(b.page, 230_000);
    })();
  const [ra, rb] = await Promise.all([runA, runB]);
  await a.page.screenshot({ path: `${dir}/3-end-host.png` });
  await b.page.screenshot({ path: `${dir}/3-end-guest.png` });
  const final = async (p: Page) =>
    (
      (await p
        .getByTestId('ar-final')
        .textContent()
        .catch(() => '')) ?? ''
    ).replace(/\s+/g, '');
  const fa = await final(a.page),
    fb = await final(b.page);
  report('ar-online.json', { drop, code, results: [ra, rb], final: [fa, fb], errors: { a: a.errors, b: b.errors } });
  for (const s of [a, b]) {
    const v = s.page.video();
    await s.ctx.close();
    await v?.saveAs(`${dir}/${s.name}.webm`);
    await v?.delete();
  }
  expect(drop).toMatchObject({ closed: 'closed', during: 'reconnecting', after: 'open' });
  expect([ra, rb]).toEqual(['end', 'end']);
  expect(fa).toBe(fb);
  expect(fa).toMatch(/\d+[–-]\d+/);
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});
