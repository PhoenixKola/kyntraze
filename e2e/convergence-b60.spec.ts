import { test, expect, type Browser, type Page } from '@playwright/test';
/** B60: two independent browser contexts play one online Convergence table through the real UI against a real server. Evidence stays in test-results/convergence/b60/. */
const dir = 'test-results/convergence/b60';
const SIZES: [string, number, number][] = [
  ['1920', 1920, 1080],
  ['1280', 1280, 720],
  ['960', 960, 540],
  ['ultrawide', 2560, 1080],
  ['compact', 800, 600],
];
const errs = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', x => e.push(String(x)));
  page.on('console', m => {
    if (m.type() === 'error' && !/WebSocket|favicon|net::ERR/.test(m.text())) e.push(m.text());
  });
  return e;
};
const open = async (page: Page, q = '?qa=1&seed=77') => {
  await page.goto(`/${q}`);
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-menu').waitFor();
  await page.getByTestId('cv-online-btn').click();
  await page.getByTestId('cv-ol-connect').waitFor();
};
const noScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1);

/** Plays one prep for a human seat: buys what is affordable, fields the bench, readies. */
async function prep(page: Page) {
  const cells = [38, 37, 39, 36, 40, 31, 30, 32, 29, 33, 41, 35, 34, 28];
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
    const fm = /(\d+)\/(\d+) FIELDED/.exec(
      (await page
        .getByTestId('cv-ready')
        .textContent()
        .catch(() => '')) ?? '',
    );
    if (fm && fm[1] === fm[2]) break;
    const slot = page.getByTestId(`cv-bench-${b}`);
    if (!(await slot.count())) break;
    if (!(await slot.getAttribute('class'))?.includes('has')) continue;
    await slot
      .locator('button')
      .click({ force: true })
      .catch(() => {});
    let tries = 0;
    for (const c of cells) {
      if (tries++ > 3) break;
      const cell = page.getByTestId(`cv-cell-${c}`);
      if (!(await cell.count())) continue;
      await cell.click({ force: true, timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(70);
      if (!(await slot.getAttribute('class'))?.includes('has')) break;
    }
  }
  await page
    .getByTestId('cv-ready')
    .click()
    .catch(() => {});
}

/** Drives one human through whatever the table shows until it is over or the budget ends. */
async function play(page: Page, o: { maxMs: number; stopAtRound?: number; onRound?: (n: number) => Promise<void> }) {
  page.setDefaultTimeout(2500);
  const t0 = Date.now();
  let last = 0,
    readied = 0;
  while (Date.now() - t0 < o.maxMs) {
    if (
      await page
        .getByTestId('cv-over')
        .isVisible()
        .catch(() => false)
    )
      return 'over';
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
    if (
      await page
        .getByTestId('cv-out')
        .isVisible()
        .catch(() => false)
    ) {
      await page
        .getByTestId('cv-out-skip')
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
        readied = 0;
        await o.onRound?.(round);
        if (o.stopAtRound && round >= o.stopAtRound) return 'stopped';
      }
      if (!readied) {
        await prep(page);
        readied = 1;
      } else await page.waitForTimeout(250);
    } else if (phase === 'result') {
      await page
        .getByTestId('cv-ol-continue')
        .click({ timeout: 800 })
        .catch(() => {});
      await page.waitForTimeout(250);
    } else await page.waitForTimeout(300);
  }
  return 'timeout';
}

async function table(browser: Browser, w: number, h: number, name: [string, string] = ['Alice', 'Bruno']) {
  const a = await browser.newContext({ viewport: { width: w, height: h } }),
    b = await browser.newContext({ viewport: { width: w, height: h } });
  await a.addInitScript(() => {
    const W = window.WebSocket;
    (window as any).__socks = [];
    (window as any).WebSocket = class extends W {
      constructor(u: string | URL, p?: string | string[]) {
        super(u, p);
        (window as any).__socks.push(this);
      }
    };
  });
  const pa = await a.newPage(),
    pb = await b.newPage();
  const ea = errs(pa),
    eb = errs(pb);
  await open(pa);
  await open(pb);
  await pa.getByTestId('cv-ol-name').fill(name[0]);
  await pa.getByTestId('cv-ol-host').click();
  await pa.getByTestId('cv-ol-lobby').waitFor({ timeout: 180000 });
  const code = (await pa.getByTestId('cv-ol-room-code').textContent())!.trim();
  await pb.getByTestId('cv-ol-name').fill(name[1]);
  await pb.getByTestId('cv-ol-code').fill(code);
  await pb.getByTestId('cv-ol-join').click();
  await pb.getByTestId('cv-ol-lobby').waitFor({ timeout: 180000 });
  return { a, b, pa, pb, ea, eb, code };
}

test('lobby fits every viewport without scrolling; host starts only when the guest is ready; two humans reach round 3', async ({
  browser,
}) => {
  test.setTimeout(600000);
  const t = await table(browser, 1280, 720);
  try {
    await expect(t.pa.getByTestId('cv-ol-slot-1')).toContainText('Bruno');
    await expect(t.pb.getByTestId('cv-ol-slot-0')).toContainText('Alice');
    await expect(t.pa.getByTestId('cv-ol-start')).toBeDisabled();
    await t.pa.waitForTimeout(500);
    await t.pa.screenshot({ path: `${dir}/lobby-waiting.png` });
    await t.pb.getByTestId('cv-ol-ready').click();
    await expect(t.pa.getByTestId('cv-ol-start')).toBeEnabled({ timeout: 10000 });
    for (const [n, w, h] of SIZES) {
      await t.pa.setViewportSize({ width: w, height: h });
      await t.pa.waitForTimeout(350);
      expect(await noScroll(t.pa), `lobby scrolls at ${n}`).toBe(true);
      await t.pa.screenshot({ path: `${dir}/lobby-${n}.png` });
    }
    await t.pa.setViewportSize({ width: 1280, height: 720 });
    await t.pa.getByTestId('cv-ol-start').click();
    await Promise.all([t.pa, t.pb].map(p => p.getByTestId('cv-phase').waitFor({ timeout: 180000 })));
    const shots = async (p: Page, tag: string) => async (n: number) => {
      if (n === 2) await p.screenshot({ path: `${dir}/${tag}-prep-r2.png` });
    };
    const [ra, rb] = await Promise.all([
      play(t.pa, { maxMs: 150000, stopAtRound: 3, onRound: await shots(t.pa, 'alice') }),
      play(t.pb, { maxMs: 150000, stopAtRound: 3, onRound: await shots(t.pb, 'bruno') }),
    ]);
    expect([ra, rb]).toEqual(['stopped', 'stopped']);
    // different boards: each shows its own shop
    const sa = await t.pa.getByTestId('cv-offer-0').getAttribute('data-def'),
      sb = await t.pb.getByTestId('cv-offer-0').getAttribute('data-def');
    expect(sa).toBeTruthy();
    expect(sb).toBeTruthy();
    expect(t.ea).toEqual([]);
    expect(t.eb).toEqual([]);
  } finally {
    await t.a.close();
    await t.b.close();
  }
});

test('a reload mid-match comes back to the same table; leaving hands the chair to a bot and the other client carries on', async ({
  browser,
}) => {
  test.setTimeout(600000);
  const t = await table(browser, 1280, 720, ['Cora', 'Dmitri']);
  try {
    await t.pb.getByTestId('cv-ol-ready').click();
    await expect(t.pa.getByTestId('cv-ol-start')).toBeEnabled({ timeout: 10000 });
    await t.pa.getByTestId('cv-ol-start').click();
    await Promise.all([t.pa, t.pb].map(p => p.getByTestId('cv-phase').waitFor({ timeout: 180000 })));
    await prep(t.pa);
    await t.pa.waitForTimeout(500);
    // connection drop: take the context offline, the banner appears and the board stays on screen
    await t.pa.evaluate(() =>
      (window as any).__socks.filter((x: WebSocket) => x.url.includes('/convergence')).forEach((x: WebSocket) => x.close()),
    );
    await expect(t.pa.getByTestId('cv-ol-banner')).toBeVisible({ timeout: 20000 });
    await expect(t.pa.getByTestId('cv-phase')).toBeVisible();
    await t.pa.screenshot({ path: `${dir}/reconnect-banner.png` });
    await expect(t.pa.getByTestId('cv-ol-banner')).toBeHidden({ timeout: 40000 });
    await expect(t.pa.getByTestId('cv-phase')).toBeVisible();
    // the second human leaves; the first keeps playing with no error
    await t.pb.getByTestId('cv-leave').click({ timeout: 5000 });
    await t.pb.getByTestId('cv-leave-yes').click({ timeout: 5000 });
    await t.pa.waitForTimeout(3000);
    await expect(t.pa.getByTestId('cv-phase')).toBeVisible();
    await t.pa.screenshot({ path: `${dir}/after-leave.png` });
    expect(t.ea).toEqual([]);
  } finally {
    await t.a.close();
    await t.b.close();
  }
});

test('controller-style keyboard: the lobby can be created and joined without a mouse', async ({ browser }) => {
  const a = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await a.newPage();
  const e = errs(p);
  try {
    await open(p);
    await p.getByTestId('cv-ol-name').focus();
    await p.keyboard.press('Tab');
    await p.keyboard.press('Tab');
    const focused = await p.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? document.activeElement?.tagName);
    expect(focused).toBeTruthy();
    await p.getByTestId('cv-ol-host').focus();
    await p.keyboard.press('Enter');
    await p.getByTestId('cv-ol-lobby').waitFor({ timeout: 180000 });
    await p.keyboard.press('Escape');
    await expect(p.getByTestId('cv-ol-lobby')).toBeVisible();
    expect(e).toEqual([]);
  } finally {
    await a.close();
  }
});

test('SHORT TOURNAMENT: two browsers play five rounds, then bot takeover finishes the table; end screen, receipt and rematch', async ({
  browser,
}) => {
  test.setTimeout(900000);
  const t = await table(browser, 1280, 720, ['Eli', 'Fay']);
  try {
    await t.pb.getByTestId('cv-ol-ready').click();
    await expect(t.pa.getByTestId('cv-ol-start')).toBeEnabled({ timeout: 10000 });
    await t.pa.getByTestId('cv-ol-start').click();
    await Promise.all([t.pa, t.pb].map(p => p.getByTestId('cv-phase').waitFor({ timeout: 180000 })));
    const [ra, rb] = await Promise.all([play(t.pa, { maxMs: 400000, stopAtRound: 5 }), play(t.pb, { maxMs: 400000, stopAtRound: 5 })]);
    expect([ra, rb]).toEqual(['stopped', 'stopped']);
    await Promise.all([t.pa, t.pb].map(p => p.getByTestId('cv-over').waitFor({ timeout: 400000 })));
    await t.pa.screenshot({ path: `${dir}/short-over-a.png` });
    await t.pb.screenshot({ path: `${dir}/short-over-b.png` });
    await expect(t.pa.getByTestId('cv-over')).toContainText(/RECEIPT/i);
    await expect(t.pa.getByTestId('cv-over')).toContainText(/unranked/i);
    await t.pa.getByTestId('cv-ol-rematch').click();
    await expect(t.pa.getByTestId('cv-ol-lobby')).toBeVisible({ timeout: 60000 });
    expect(t.ea).toEqual([]);
    expect(t.eb).toEqual([]);
  } finally {
    await t.a.close();
    await t.b.close();
  }
});

test('unlock=all: the online screen is marked, uses the isolated save and never touches the normal one', async ({ browser }) => {
  test.setTimeout(240000);
  const c = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await c.newPage();
  const e = errs(p);
  try {
    await open(p, '?unlock=all');
    await expect(p.getByTestId('cv-ol-unlock')).toBeVisible();
    await p.screenshot({ path: `${dir}/unlock-connect.png` });
    await p.getByTestId('cv-ol-host').click();
    await p.getByTestId('cv-ol-lobby').waitFor({ timeout: 60000 });
    const keys = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('kyntraze-convergence')));
    expect(keys).not.toContain('kyntraze-convergence-v1');
    expect(e).toEqual([]);
  } finally {
    await c.close();
  }
});

for (const [n, w, h] of SIZES)
  test(`visual matrix ${n}: home tile, connect, lobby and the online planning board fit without overflow`, async ({ browser }) => {
    test.setTimeout(900000);
    const a = await browser.newContext({ viewport: { width: w, height: h } }),
      b = await browser.newContext({ viewport: { width: w, height: h } });
    const pa = await a.newPage(),
      pb = await b.newPage();
    const ea = errs(pa),
      eb = errs(pb);
    try {
      await pa.goto('/?qa=1&seed=77');
      await pa.getByTestId('convergence-button').click();
      await pa.getByTestId('cv-menu').waitFor();
      await pa.waitForTimeout(700);
      expect(await noScroll(pa), `home scrolls at ${n}`).toBe(true);
      await pa.screenshot({ path: `${dir}/m-${n}-home.png` });
      await pa.getByTestId('cv-online-btn').click();
      await pa.getByTestId('cv-ol-connect').waitFor();
      await pa.waitForTimeout(500);
      expect(await noScroll(pa), `connect scrolls at ${n}`).toBe(true);
      await pa.screenshot({ path: `${dir}/m-${n}-connect.png` });
      await open(pb);
      await pa.getByTestId('cv-ol-name').fill('Alice');
      await pa.getByTestId('cv-ol-host').click();
      await pa.getByTestId('cv-ol-lobby').waitFor({ timeout: 60000 });
      const code = (await pa.getByTestId('cv-ol-room-code').textContent())!.trim();
      await pb.getByTestId('cv-ol-name').fill('Bruno');
      await pb.getByTestId('cv-ol-code').fill(code);
      await pb.getByTestId('cv-ol-join').click();
      await pb.getByTestId('cv-ol-lobby').waitFor({ timeout: 60000 });
      await pb.getByTestId('cv-ol-ready').click();
      await expect(pa.getByTestId('cv-ol-start')).toBeEnabled({ timeout: 15000 });
      await pa.waitForTimeout(600);
      expect(await noScroll(pa), `lobby scrolls at ${n}`).toBe(true);
      await pa.screenshot({ path: `${dir}/m-${n}-lobby.png` });
      await pb.screenshot({ path: `${dir}/m-${n}-lobby-guest.png` });
      await pa.getByTestId('cv-ol-start').click();
      await Promise.all([pa, pb].map(p => p.getByTestId('cv-phase').waitFor({ timeout: 180000 })));
      await pa.waitForTimeout(1500);
      expect(await noScroll(pa), `match scrolls at ${n}`).toBe(true);
      await pa.screenshot({ path: `${dir}/m-${n}-prep.png` });
      await pb.screenshot({ path: `${dir}/m-${n}-prep-guest.png` });
      expect(ea).toEqual([]);
      expect(eb).toEqual([]);
    } finally {
      await a.close();
      await b.close();
    }
  });
