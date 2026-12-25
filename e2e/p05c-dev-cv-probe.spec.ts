import { test, expect, type Browser, type Page } from '@playwright/test';
/** B60: two independent browser contexts play one online Convergence table through the real UI against a real server. Evidence stays in test-results/convergence/b60/. */
import { report, shotDir } from './p05c-run';
const dir = shotDir('c6', 'tourney');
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
  const tap = () => {
    const W = window.WebSocket;
    (window as any).__cvlog = [];
    (window as any).WebSocket = class extends W {
      constructor(u: string | URL, p?: string | string[]) {
        super(u, p);
        this.addEventListener('message', (e: MessageEvent) => {
          try {
            const m = JSON.parse(String(e.data));
            (window as any).__cvlog.push({
              at: Date.now(),
              t: m.t,
              rev: m.rev,
              round: m.round ?? m.view?.round,
              phase: m.view?.phase,
              deadline: m.view?.deadline,
            });
          } catch {
            /* binary */
          }
        });
      }
    };
  };
  await b.addInitScript(tap);
  await a.addInitScript(tap);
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

/** P05 closeout C6 probe of the B60 SHORT TOURNAMENT scenario (same table, same play helper): after both humans stop at round 5, sample every 10 s what
 *  each client shows (phase, round, overlays, end screen) and which server messages it has received, until the end screen or 420 s. */
test('C6 probe: SHORT TOURNAMENT after the humans stop', async ({ browser }) => {
  test.setTimeout(900000);
  const t = await table(browser, 1280, 720, ['Eli', 'Fay']),
    samples: unknown[] = [];
  const look = (p: Page) =>
    p.evaluate(() => {
      const q = (s: string) => document.querySelector(`[data-testid="${s}"]`);
      const log = ((window as any).__cvlog ?? []) as { at: number; t: string; round?: number; phase?: string }[];
      const kinds: Record<string, number> = {};
      for (const m of log) kinds[m.t] = (kinds[m.t] ?? 0) + 1;
      return {
        phase: q('cv-phase')?.getAttribute('data-phase') ?? null,
        round: q('cv-round')?.textContent ?? null,
        over: !!q('cv-over'),
        out: !!q('cv-out'),
        choice: !!q('cv-choice'),
        banner: q('cv-ol-banner')?.textContent ?? null,
        trial: q('cv-trial')?.getAttribute('data-result') ?? null,
        kinds,
        last: log.slice(-4),
      };
    });
  try {
    await t.pb.getByTestId('cv-ol-ready').click();
    await expect(t.pa.getByTestId('cv-ol-start')).toBeEnabled({ timeout: 10000 });
    await t.pa.getByTestId('cv-ol-start').click();
    await Promise.all([t.pa, t.pb].map(p => p.getByTestId('cv-phase').waitFor({ timeout: 180000 })));
    const t0 = Date.now();
    const [ra, rb] = await Promise.all([play(t.pa, { maxMs: 400000, stopAtRound: 5 }), play(t.pb, { maxMs: 400000, stopAtRound: 5 })]);
    const stopAt = Date.now();
    for (let i = 0; i < 42; i++) {
      const [a, b] = await Promise.all([look(t.pa), look(t.pb)]);
      samples.push({ s: Math.round((Date.now() - stopAt) / 1000), a, b });
      if (a.over && b.over) break;
      await t.pa.waitForTimeout(10000);
    }
    await t.pa.screenshot({ path: `${dir}/probe-a.png` });
    await t.pb.screenshot({ path: `${dir}/probe-b.png` });
    report('c6-probe.json', { ra, rb, playS: Math.round((stopAt - t0) / 1000), samples, ea: t.ea, eb: t.eb });
  } finally {
    await t.a.close();
    await t.b.close();
  }
});
