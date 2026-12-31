import { test, expect, type Browser, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { startGameServer, type GameServer } from './gameServer';
import { p04RunDir, report } from './p04-run';
/* P04 closeout M6: a Beasts friend duel between two real browsers on a local server (never the official one): connect, create a table,
   join by code, lock teams, ready, play every turn to the result on both seats, agree on the winner, then rematch. Evidence in bs-online/. */
let PORT = 0,
  server: GameServer | null = null;
test.beforeAll(async () => {
  test.setTimeout(120_000);
  server = await startGameServer({ KYNT_ARENA: '0' });
  PORT = server.port;
});
test.afterAll(() => server?.stop());

const seat = async (browser: Browser, name: string, w: number, h: number, team: string[]) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } }),
    page = await ctx.newPage(),
    errors: string[] = [];
  await page.addInitScript(() => {
    const W = window.WebSocket,
      list: WebSocket[] = [];
    (window as unknown as { __ws: WebSocket[] }).__ws = list;
    window.WebSocket = class extends W {
      constructor(u: string | URL, p?: string | string[]) {
        super(u, p);
        list.push(this);
        if (String(u).includes('/beasts') && Date.now() < ((window as unknown as { __downUntil?: number }).__downUntil ?? 0)) this.close();
      }
    } as typeof WebSocket;
  });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error' && !/WebSocket|ERR_CONNECTION|net::/.test(m.text())) errors.push(m.text());
  });
  await page.goto('/?qa=1');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?qa=1');
  await page.getByTestId('beasts-button').click();
  await page.getByTestId('bs-home').waitFor({ timeout: 60000 });
  await page.getByTestId('bs-duel').click();
  await expect(page.getByTestId('duel-pick')).toBeVisible();
  for (const id of ['cinderling', 'dewfin', 'mossprig', 'zephyrlet'])
    if ((await page.getByTestId(`duel-species-${id}`).getAttribute('aria-pressed')) === 'true')
      await page.getByTestId(`duel-species-${id}`).click();
  for (const id of team) await page.getByTestId(`duel-species-${id}`).click();
  await page.getByTestId('duel-name').fill(name);
  await page.getByRole('button', { name: 'Server address' }).click();
  await page.getByTestId('duel-server').fill(`ws://127.0.0.1:${PORT}/beasts`);
  await page.getByTestId('duel-connect').click();
  await expect(page.getByTestId('duel-create')).toBeVisible({ timeout: 20000 });
  return { ctx, page, errors };
};
/** plays this seat's turns with the real buttons until the result modal appears; returns the number of commands sent */
const play = async (page: Page, shoot: (tag: string) => Promise<void>) => {
  let cmds = 0,
    replaces = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 600_000) {
    if (
      await page
        .getByTestId('duel-result-close')
        .isVisible()
        .catch(() => false)
    )
      break;
    const pick = page.locator('[data-testid^="pick-"]:not([disabled])');
    if (await pick.count().catch(() => 0)) {
      await pick
        .first()
        .click({ timeout: 1000 })
        .catch(() => undefined);
      replaces++;
      if (replaces === 1) await shoot('replace');
      continue;
    }
    if (
      await page
        .getByTestId('act-brace')
        .isEnabled()
        .catch(() => false)
    ) {
      const moves = page.locator('[data-testid^="move-"]:not([disabled])'),
        n = await moves.count();
      if (n)
        await moves
          .nth(cmds % n)
          .click({ timeout: 1000 })
          .catch(() => undefined);
      else
        await page
          .getByTestId('act-brace')
          .click({ timeout: 1000 })
          .catch(() => undefined);
      cmds++;
      if (cmds === 2) await shoot('turn');
      await page.waitForTimeout(400);
      continue;
    }
    await page.waitForTimeout(250);
  }
  return { cmds, replaces };
};

test('beasts online friend duel, two browsers, local server', async ({ browser }) => {
  test.setTimeout(1_500_000);
  const dir = `${p04RunDir()}/bs-online`;
  mkdirSync(dir, { recursive: true });
  const shot = (p: Page, n: string) => async (tag: string) => {
    await p.screenshot({ path: `${dir}/${n}-${tag}.png` });
  };
  const a = await seat(browser, 'Aster', 1280, 720, ['cinderling', 'dewfin', 'mossprig', 'zephyrlet']);
  const b = await seat(browser, 'Brin', 854, 480, ['zephyrlet', 'mossprig', 'dewfin', 'cinderling']);
  await a.page.getByTestId('duel-create').click();
  await expect(a.page.getByTestId('duel-room-code')).toBeVisible();
  const code = ((await a.page.getByTestId('duel-room-code').getAttribute('aria-label')) ?? '').replace('Table code ', '');
  expect(code).toMatch(/^[A-Z2-9]{6}$/);
  await b.page.getByTestId('duel-code').fill('ZZZZZZ');
  await b.page.getByTestId('duel-join').click();
  await expect(b.page.getByTestId('duel-error')).toBeVisible({ timeout: 10000 });
  await shot(b.page, 'b')('bad-code');
  await b.page.getByTestId('duel-code').fill(code);
  await b.page.getByTestId('duel-join').click();
  await expect(b.page.getByTestId('duel-room-code')).toBeVisible({ timeout: 10000 });
  await expect(a.page.locator('[data-testid="duel-players"] li').nth(1)).toContainText('Brin', { timeout: 10000 });
  await shot(a.page, 'a')('table');
  await shot(b.page, 'b')('table');
  await a.page.getByTestId('duel-ready').click();
  await b.page.getByTestId('duel-ready').click();
  await expect(a.page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
  await expect(b.page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
  await expect(a.page.locator('.bs-bkind')).toHaveText('Friend duel');
  await shot(a.page, 'a')('start');
  await shot(b.page, 'b')('start');
  const [pa, pb] = await Promise.all([play(a.page, shot(a.page, 'a')), play(b.page, shot(b.page, 'b'))]);
  await a.page.waitForTimeout(1200);
  await shot(a.page, 'a')('result');
  await shot(b.page, 'b')('result');
  const ra = await a.page.locator('.bs-layer h2, [role="dialog"] h2').first().innerText(),
    rb = await b.page.locator('.bs-layer h2, [role="dialog"] h2').first().innerText();
  expect(['Victory|Defeat', 'Defeat|Victory', 'Draw|Draw']).toContain(`${ra}|${rb}`);
  await a.page.getByTestId('duel-rematch').click();
  await b.page.getByTestId('duel-rematch').click();
  await expect(a.page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
  await expect(b.page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
  await expect(a.page.getByTestId('act-brace')).toBeEnabled({ timeout: 20000 });
  await shot(a.page, 'a')('rematch');
  // B's link drops mid-duel: it re-joins by itself and both seats keep playing
  const turn = async (p: Page) =>
    Number(
      await p
        .locator('.bs-turn b')
        .innerText()
        .catch(() => '0'),
    );
  const t0 = await turn(a.page);
  await b.page.evaluate(() => {
    const w = window as unknown as { __ws: WebSocket[]; __downUntil: number };
    w.__downUntil = Date.now() + 7000;
    w.__ws
      .filter(s => s.url.includes('/beasts'))
      .at(-1)!
      .close();
  });
  await b.page.waitForTimeout(400);
  await shot(b.page, 'b')('dropped');
  const states = async () =>
    b.page.evaluate(() =>
      (window as unknown as { __ws: WebSocket[] }).__ws
        .filter(s => s.url.includes('/beasts'))
        .map(s => s.readyState)
        .join(''),
    );
  await expect(b.page.getByTestId('bs-relink')).toBeVisible({ timeout: 6000 });
  await shot(b.page, 'b')('relink');
  // B commits while the link is still down: the command is held and delivered once the seat is resumed
  const diag: string[] = [await states()];
  const tStart = Date.now();
  const braceBoth = async (p: Page) => {
    await p.getByTestId('act-brace').click();
    await p.waitForTimeout(300);
    await p.getByTestId('act-brace').click(); // two creatures stand on each side, each takes its own command
  };
  await braceBoth(b.page);
  await braceBoth(a.page);
  await expect(b.page.getByTestId('bs-relink')).toBeHidden({ timeout: 25000 });
  diag.push(await states());
  await expect.poll(() => turn(a.page), { timeout: 20000 }).toBeGreaterThan(t0);
  await expect.poll(() => turn(b.page), { timeout: 20000 }).toBeGreaterThan(t0);
  diag.push(`advanced after ${Date.now() - tStart}ms`, await states());
  console.log('RECONNECT', diag.join(' | '));
  const sockets = await b.page.evaluate(
    () => (window as unknown as { __ws: WebSocket[] }).__ws.filter(s => s.url.includes('/beasts')).length,
  );
  expect(sockets).toBeGreaterThan(1);
  // B leaves for good: after the grace period A wins and the reason says the other keeper stayed away
  await b.ctx.close();
  await expect(a.page.getByTestId('duel-result-close')).toBeVisible({ timeout: 90000 });
  await a.page.waitForTimeout(1200);
  await shot(a.page, 'a')('away-win');
  const away = await a.page.locator('[role="dialog"]').first().innerText();
  report('bs-online.json', {
    code,
    a: { ...pa, result: ra, errors: a.errors },
    b: { ...pb, result: rb, errors: b.errors },
    resumed: { t0, sockets },
    away,
  });
  expect(away).toMatch(/Victory/);
  expect(away).toMatch(/away from the table/);
  await a.ctx.close();
  expect(pa.cmds).toBeGreaterThan(2);
  expect(pb.cmds).toBeGreaterThan(2);
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});
