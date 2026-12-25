import { test, expect, type Browser } from '@playwright/test';
import { startGameServer, type GameServer } from './gameServer';
import { join } from 'node:path';
import { shotDir, report } from './td-run';

/* Pass D6: a small real-server flow on a local game server this spec starts on its own port (never the hosted one). Kai hosts a classic room, Ren joins
   with the code, both ready up and play; Kai flies and casts through real keys while Ren's client renders him. A raw protocol-6 hello is refused with "version". */
const TAG = process.env.TD_TAG ?? 'wip';
let PORT = 0,
  server: GameServer | null = null;
test.beforeAll(async () => {
  test.setTimeout(120_000);
  server = await startGameServer();
  PORT = server.port;
});
test.afterAll(() => server?.stop());
const WS = () => `ws://127.0.0.1:${PORT}`;
async function client(browser: Browser, hero: 'kai' | 'ren', errs: string[]) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }),
    page = await ctx.newPage();
  page.on('pageerror', e => errs.push(`${hero}: ${e}`));
  await page.addInitScript(h => localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: h, settings: {} })), hero);
  await page.goto(`/?seed=9&qa=1&unlock=all&hero=${hero}`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId('coop-online').click();
  await expect(page.getByTestId('online-lobby')).toBeVisible();
  await page.getByText('Advanced: server').click();
  await page.getByRole('button', { name: 'Use a custom server' }).click();
  await page.getByTestId('server-url').fill(WS());
  await page.getByTestId('connect').click();
  return page;
}

test('online: Kai hosts, Ren joins, both play on one local server; an old protocol is refused', async ({ browser }) => {
  test.setTimeout(240_000);
  const errs: string[] = [],
    dir = shotDir(TAG, 'online');
  const a = await client(browser, 'kai', errs),
    b = await client(browser, 'ren', errs);
  await a.getByTestId('lobby-mode-classic').click();
  await a.getByTestId('create-room').click();
  await expect(a.getByTestId('room-view')).toBeVisible();
  const code = (await a.locator('.lb-roomcode b').innerText()).trim();
  await b.getByTestId('room-code').fill(code);
  await b.getByTestId('join-room').click();
  await expect(b.getByTestId('room-view')).toBeVisible();
  await a.getByTestId('ready').scrollIntoViewIfNeeded();
  await a.getByTestId('ready').click();
  await b.getByTestId('ready').scrollIntoViewIfNeeded();
  await b.getByTestId('ready').click();
  await expect(a.getByTestId('hud')).toBeVisible({ timeout: 30_000 });
  await expect(b.getByTestId('hud')).toBeVisible({ timeout: 30_000 });
  await a.waitForTimeout(2500);
  await expect(a.getByTestId('hud-partner')).toBeVisible();
  await expect(b.getByTestId('hud-partner')).toBeVisible();
  await a.mouse.move(900, 360);
  for (const [k, hold] of [
    ['KeyE', 600],
    ['AltLeft', 60],
    ['KeyD', 700],
    ['KeyQ', 60],
    ['KeyR', 60],
  ] as const) {
    await a.keyboard.down(k);
    await a.waitForTimeout(hold);
    await a.keyboard.up(k);
    await a.waitForTimeout(500);
  }
  await a.screenshot({ path: join(dir, 'kai-host.png') });
  await b.screenshot({ path: join(dir, 'ren-guest.png') });
  const refused = await a.evaluate(
    url =>
      new Promise<string>(res => {
        const ws = new WebSocket(url);
        ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: 6, name: 'Old' }));
        ws.onmessage = m => {
          const d = JSON.parse(String(m.data));
          if (d.t === 'error') res(String(d.code));
        };
        setTimeout(() => res('timeout'), 8000);
      }),
    WS(),
  );
  report(`online-${TAG}.json`, { code, refused, errs });
  expect(refused).toBe('version');
  expect(errs).toEqual([]);
});
