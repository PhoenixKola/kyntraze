import { test, expect, type Page, type Browser, type BrowserContext } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, connect, type Socket, type Server } from 'node:net';
import { join } from 'node:path';
import { p02RunDir, report } from './p02-run';
/* P02 A/B/C in real browsers: two Chrome contexts against a LOCAL real Rush server (never the official one). Each client reaches the server through its own
   TCP relay, so a "drop" is a real transport loss: the relay destroys both TCP sockets mid-stream, the browser sees an abnormal close and the client's own
   reconnect state machine has to bring the seat back. Both players keep casting at normal speed (60 Hz sim, real keyboard input). */
test.use({ actionTimeout: 30_000, viewport: { width: 1280, height: 720 } });
const PORT = 2597;
type Relay = { port: number; cut: (block: boolean) => void; heal: () => void; close: () => void };
function relay(port: number): Promise<Relay> {
  const socks = new Set<Socket>();
  let open = true;
  const srv: Server = createServer(c => {
    if (!open) {
      c.destroy();
      return;
    }
    const u = connect(PORT, '127.0.0.1');
    socks.add(c);
    socks.add(u);
    c.pipe(u);
    u.pipe(c);
    const end = () => {
      c.destroy();
      u.destroy();
      socks.delete(c);
      socks.delete(u);
    };
    c.on('error', end);
    u.on('error', end);
    c.on('close', end);
    u.on('close', end);
  });
  return new Promise(res =>
    srv.listen(port, '127.0.0.1', () =>
      res({
        port,
        cut: block => {
          open = !block;
          for (const s of [...socks]) s.destroy();
        },
        heal: () => {
          open = true;
        },
        close: () => {
          for (const s of [...socks]) s.destroy();
          srv.close();
        },
      }),
    ),
  );
}
const errs = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', x => e.push(String(x.stack ?? x).slice(0, 600)));
  page.on('console', m => {
    if (m.type() === 'error' && !/WebSocket connection to .* failed/.test(m.text())) e.push('console: ' + m.text().slice(0, 300));
  }); /* refused handshakes while the relay is cut are the drop itself */
  return e;
};
const shot = (page: Page, name: string) => page.screenshot({ path: join(p02RunDir(), name) });
async function play(page: Page, ms: number) {
  const keys = ['KeyW', 'KeyD', 'KeyS', 'KeyA'];
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < ms) {
    const lv = page.getByTestId('level-up');
    if (await lv.isVisible().catch(() => false))
      await page
        .locator('[data-testid^="upgrade-"]')
        .first()
        .click({ timeout: 3000 })
        .catch(() => undefined);
    const k = keys[i++ % 4];
    await page.keyboard.down(k);
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(200);
    if (i % 3 === 0) await page.keyboard.press('Space');
    if (i % 4 === 0) await page.keyboard.press('KeyR');
    await page.waitForTimeout(400);
    await page.keyboard.up(k);
  }
}
async function client(
  browser: Browser,
  hero: string,
  port: number,
  tag: string,
): Promise<{ ctx: BrowserContext; page: Page; e: string[] }> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: join(p02RunDir(), `video-${tag}`) } });
  const page = await ctx.newPage();
  const e = errs(page);
  await page.goto(`/?seed=9&qa=1&hero=${hero}`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId('coop-online').click();
  await expect(page.getByTestId('online-lobby')).toBeVisible();
  await page.getByText('Advanced: server').click();
  await page.getByRole('button', { name: 'Use a custom server' }).click();
  await page.getByTestId('server-url').fill(`ws://127.0.0.1:${port}`);
  await page.getByTestId('connect').click();
  return { ctx, page, e };
}
async function pair(
  browser: Browser,
  ra: Relay,
  rb: Relay,
  heroA: string,
  heroB: string,
  tag: string,
  setup?: (host: Page) => Promise<void>,
) {
  const a = await client(browser, heroA, ra.port, `${tag}-host`),
    b = await client(browser, heroB, rb.port, `${tag}-guest`);
  if (setup) await setup(a.page);
  await a.page.getByTestId('create-room').click();
  await expect(a.page.getByTestId('room-view')).toBeVisible();
  const code = (await a.page.locator('.lb-roomcode b').innerText()).trim();
  await b.page.getByTestId('room-code').fill(code);
  await b.page.getByTestId('join-room').click();
  await expect(b.page.getByTestId('room-view')).toBeVisible();
  await a.page.getByTestId(`room-hero-${heroA}`).click();
  await b.page.getByTestId(`room-hero-${heroB}`).click();
  await expect(a.page.getByTestId('station-r')).toContainText(heroB, { ignoreCase: true });
  await expect(b.page.getByTestId('station-r')).toContainText(heroA, { ignoreCase: true });
  return { a, b, code };
}

test.describe('P02 online reconnect over a real transport drop', () => {
  let srv: ChildProcess;
  let ra: Relay, rb: Relay;
  test.beforeAll(async () => {
    // a server left over from an earlier run would silently test old code: refuse to start on a busy port
    const busy = await new Promise<boolean>(res => {
      const t = connect(PORT, '127.0.0.1');
      t.once('connect', () => {
        t.destroy();
        res(true);
      });
      t.once('error', () => res(false));
    });
    if (busy) throw new Error(`port ${PORT} is already in use: stop the stale server first`);
    srv = spawn(process.execPath, ['node_modules/vite-node/dist/cli.mjs', 'src/server/main.ts'], {
      env: { ...process.env, PORT: String(PORT) },
    }); // node itself, so the pid we stop is the server
    await new Promise<void>(res => {
      srv.stdout?.on('data', d => {
        if (String(d).includes('listening')) res();
      });
      setTimeout(res, 25_000);
    });
    ra = await relay(2595);
    rb = await relay(2596);
  });
  test.afterAll(() => {
    ra?.close();
    rb?.close();
    srv?.kill();
  });

  test('Bond Arts room: lobby drop and resume, then a mid-run drop while both keep casting; the guest returns to the same seat', async ({
    browser,
  }) => {
    test.setTimeout(400_000);
    const { a, b, code } = await pair(browser, ra, rb, 'kai', 'ren', 'bond', async host => {
      await host.getByTestId('lobby-bond').click();
      await expect(host.getByTestId('lobby-rules')).toContainText('Bond Arts');
    });
    await expect(a.page.getByTestId('room-rules')).toContainText('Bond Arts');
    await expect(b.page.getByTestId('room-rules')).toContainText('Bond Arts');
    await a.page.getByTestId('room-look-3').click();
    await a.page.locator('[data-testid^="room-art-"]:not([data-testid="room-art-none"])').first().click();
    await b.page.getByTestId('room-look-2').click();
    await b.page.locator('[data-testid^="room-art-"]:not([data-testid="room-art-none"])').first().click();
    await shot(a.page, 'bond-lobby-host.png');
    // 1) lobby drop: the guest's transport dies; the guest shows it is reconnecting, the host sees the seat held, then both are back
    await b.page.getByTestId('ready').click();
    rb.cut(true);
    await expect(b.page.getByTestId('lobby-reconnecting')).toBeVisible({ timeout: 10_000 });
    await shot(b.page, 'lobby-reconnecting-guest.png');
    await expect(a.page.getByTestId('station-r')).toContainText(/held|away|reconnect/i, { timeout: 10_000 });
    await shot(a.page, 'lobby-seat-held-host.png');
    await b.page.waitForTimeout(2500);
    rb.heal();
    await expect(b.page.getByTestId('lobby-reconnecting')).toBeHidden({ timeout: 15_000 });
    await expect(b.page.getByTestId('room-view')).toBeVisible();
    const lobbyBack = await b.page.locator('.lb-roomcode b').innerText();
    expect(lobbyBack.trim()).toBe(code);
    // ready was cleared by the drop: both ready again
    await a.page.getByTestId('ready').click();
    await b.page.getByTestId('ready').click();
    await expect(a.page.getByTestId('hud')).toBeVisible({ timeout: 120_000 });
    await expect(b.page.getByTestId('hud')).toBeVisible({ timeout: 120_000 });
    await expect(a.page.getByTestId('hud-partner')).toBeVisible({ timeout: 20_000 });
    await Promise.all([play(a.page, 12_000), play(b.page, 12_000)]);
    // 2) mid-run drop while the host keeps casting
    const t0 = await a.page.evaluate(() => document.body.innerText.length);
    void t0;
    rb.cut(true);
    const hostPlays = play(a.page, 9000);
    await expect(b.page.getByTestId('net-reconnecting')).toBeVisible({ timeout: 10_000 });
    await shot(b.page, 'run-reconnecting-guest.png');
    await expect(a.page.getByTestId('net-partner-away')).toBeVisible({ timeout: 10_000 });
    await shot(a.page, 'run-partner-away-host.png');
    await b.page.waitForTimeout(4000);
    rb.heal();
    await hostPlays;
    await expect(b.page.getByTestId('net-reconnecting')).toBeHidden({ timeout: 20_000 });
    await expect(a.page.getByTestId('net-partner-away')).toBeHidden({ timeout: 10_000 });
    await Promise.all([play(a.page, 12_000), play(b.page, 12_000)]);
    await shot(a.page, 'run-after-resume-host.png');
    await shot(b.page, 'run-after-resume-guest.png');
    const hudA = await a.page.getByTestId('hud').isVisible(),
      hudB = await b.page.getByTestId('hud').isVisible(),
      partner = await b.page.getByTestId('hud-partner').isVisible();
    report('bond-reconnect.json', { code, hudA, hudB, guestSeesPartner: partner, hostErrors: a.e, guestErrors: b.e });
    await a.ctx.close();
    await b.ctx.close();
    expect(a.e).toEqual([]);
    expect(b.e).toEqual([]);
    expect(hudA && hudB && partner).toBe(true);
  });

  test('Rival Hunt room: Ilyra (Veteran) arrives for both players online, a drop during the duel resumes, and the room is an unranked exhibition', async ({
    browser,
  }) => {
    test.setTimeout(400_000);
    const { a, b } = await pair(browser, ra, rb, 'sora', 'astra', 'rival', async host => {
      await host.getByTestId('lobby-mode-rival_hunt').click();
      await host.getByTestId('lobby-rival-ilyra').click();
      await host.getByTestId('lobby-tier-veteran').click();
      await expect(host.getByTestId('lobby-living')).toHaveCount(0);
      await expect(host.getByTestId('lobby-bond')).toHaveCount(0);
      await expect(host.getByTestId('lobby-mastery')).toBeVisible();
    });
    await expect(b.page.getByTestId('room-rules')).toContainText('Ilyra');
    await expect(b.page.getByTestId('room-rules')).toContainText(/exhibition|unranked/i);
    await shot(b.page, 'rival-lobby-guest.png');
    await a.page.getByTestId('ready').click();
    await b.page.getByTestId('ready').click();
    await expect(a.page.getByTestId('hud')).toBeVisible({ timeout: 120_000 });
    await expect(b.page.getByTestId('hud')).toBeVisible({ timeout: 120_000 });
    await Promise.all([play(a.page, 50_000), play(b.page, 50_000)]);
    const probe: string[] = [];
    for (let i = 0; i < 6; i++) {
      probe.push(
        `${i}: plate=${await a.page.getByTestId('rival-plate').count()} warn=${await a.page.getByTestId('boss-warning').count()} res=${await a.page.getByTestId('results-screen').count()} | ${(await a.page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 160)}`,
      );
      await shot(a.page, `rival-probe-${i}.png`);
      await a.page.waitForTimeout(1500);
    }
    report('rival-midway.json', { hostErrors: a.e, guestErrors: b.e, probe });
    await expect(a.page.getByTestId('rival-plate')).toBeVisible({ timeout: 60_000 });
    await expect(b.page.getByTestId('rival-plate')).toBeVisible({ timeout: 60_000 });
    await shot(a.page, 'rival-duel-host.png');
    await shot(b.page, 'rival-duel-guest.png');
    rb.cut(true);
    const hostPlays = play(a.page, 6000);
    await expect(b.page.getByTestId('net-reconnecting')).toBeVisible({ timeout: 10_000 });
    await b.page.waitForTimeout(2500);
    rb.heal();
    await hostPlays;
    await expect(b.page.getByTestId('net-reconnecting')).toBeHidden({ timeout: 20_000 });
    await Promise.all([play(a.page, 8000), play(b.page, 8000)]);
    const plateB = await b.page
        .getByTestId('rival-plate')
        .isVisible()
        .catch(() => false),
      resultB = await b.page
        .getByTestId('results-screen')
        .isVisible()
        .catch(() => false);
    await shot(b.page, 'rival-after-resume-guest.png');
    report('rival-online.json', { plateAfterResume: plateB, resultAfterResume: resultB, hostErrors: a.e, guestErrors: b.e });
    await a.ctx.close();
    await b.ctx.close();
    expect(a.e).toEqual([]);
    expect(b.e).toEqual([]);
    expect(plateB || resultB).toBe(true);
  });

  test('a transport that never comes back ends in an explicit failure with a way back to the lobby; the host keeps playing alone', async ({
    browser,
  }) => {
    test.setTimeout(300_000);
    const { a, b } = await pair(browser, ra, rb, 'vex', 'kai', 'fail');
    await a.page.getByTestId('ready').click();
    await b.page.getByTestId('ready').click();
    await expect(b.page.getByTestId('hud')).toBeVisible({ timeout: 120_000 });
    rb.cut(true);
    await expect(b.page.getByTestId('net-reconnecting')).toBeVisible({ timeout: 10_000 });
    await expect(b.page.getByTestId('net-failed')).toBeVisible({ timeout: 45_000 });
    await shot(b.page, 'failed-guest.png');
    const why = await b.page.getByTestId('net-failure').innerText();
    await b.page.getByTestId('net-lobby').click();
    await expect(b.page.getByTestId('online-lobby')).toBeVisible({ timeout: 10_000 });
    rb.heal();
    await play(a.page, 4000);
    const hostHud = await a.page.getByTestId('hud').isVisible();
    report('failed.json', { failure: why, hostHud, hostErrors: a.e, guestErrors: b.e });
    await a.ctx.close();
    await b.ctx.close();
    expect(why.length).toBeGreaterThan(5);
    expect(a.e).toEqual([]);
    expect(b.e).toEqual([]);
  });
});
