import { expect, test, type Page } from '@playwright/test';
import { report } from './p07-run';
/** P07 M6 on the production build: the P05 loop opened each game's home; this one enters each game's ACTIVE scene (a Rush run, a Tactics battle, a Legends duel,
 *  a Convergence practice fight, the Beasts world, an Arena match), plays a few seconds, leaves through the game's own exits to the title, three times in one
 *  document, measuring canvases, sockets, audio contexts, DOM nodes, listeners and heap after each, with no reload in between. */
const CYCLES = Number(process.env.P07_CYCLES ?? 3);
const btn = (page: Page, name: RegExp) => page.getByRole('button', { name }).filter({ visible: true }).first();
const toTitle = async (page: Page) => {
  for (
    let i = 0;
    i < 60 && !((await page.getByTestId('quick-play-button').isVisible()) && !(await page.getByTestId('quick-play').count()));
    i++
  ) {
    if (await page.getByTestId('quick-play').isVisible()) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      continue;
    }
    const exits = ['pause-title', 'nexus-back', 'tx-back', 'cv-back', 'menu-home', 'bs-exit', 'ar-back'];
    let hit = false;
    for (const id of exits) {
      const l = page.getByTestId(id).filter({ visible: true }).first();
      if (await l.count()) {
        await l.click();
        hit = true;
        break;
      }
    }
    if (!hit) {
      const flee = page.getByTestId('act-flee');
      const cont = page.getByTestId('result-continue').filter({ visible: true });
      if (await cont.count()) await cont.first().click();
      else if ((await flee.count()) && (await flee.isEnabled())) await flee.click();
      else await page.keyboard.press('Escape');
    }
    await page.waitForTimeout(700);
  }
  await expect(page.getByTestId('quick-play-button')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('quick-play')).toHaveCount(0);
};
/** heap snapshot: detached DOM nodes and the first non-DOM holders that keep them (diagnosis written to the report, not asserted) */
const detached = async (cdp: import('@playwright/test').CDPSession) => {
  const chunks: string[] = [];
  const on = (e: { chunk: string }) => chunks.push(e.chunk);
  cdp.on('HeapProfiler.addHeapSnapshotChunk', on);
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  cdp.off('HeapProfiler.addHeapSnapshotChunk', on);
  const snap = JSON.parse(chunks.join('')),
    m = snap.snapshot.meta,
    nf = m.node_fields.length,
    ef = m.edge_fields.length,
    types = m.node_types[0],
    et = m.edge_types[0],
    N: number[] = snap.nodes,
    E: number[] = snap.edges,
    S: string[] = snap.strings,
    count = N.length / nf;
  const name = (i: number) => S[N[i * nf + 1]],
    type = (i: number) => types[N[i * nf]],
    ret: number[][] = Array.from({ length: count }, () => []),
    edgeName: string[][] = Array.from({ length: count }, () => []);
  for (let i = 0, e = 0; i < count; i++)
    for (let k = 0; k < N[i * nf + 4]; k++, e += ef) {
      const to = E[e + 2] / nf,
        t = et[E[e]];
      if (t !== 'weak') {
        ret[to].push(i);
        edgeName[to].push(t === 'element' || t === 'hidden' ? String(E[e + 1]) : S[E[e + 1]]);
      }
    }
  const di = m.node_fields.indexOf('detachedness'),
    isDet = (i: number) => (di >= 0 ? N[i * nf + di] === 2 : /^Detached /.test(name(i)));
  const det = [...Array(count).keys()].filter(isDet),
    hist: Record<string, number> = {},
    holders: Record<string, number> = {};
  // walk up from each detached node through other detached / native DOM nodes to the first JS holder; record a 4-step chain
  const chainOf = (start: number) => {
    const seen = new Set<number>();
    let cur = start;
    for (let d = 0; d < 40; d++) {
      const up = ret[cur].map((r, k) => [r, k] as const).filter(([r]) => !seen.has(r));
      if (!up.length) return null;
      const js = up.find(([r]) => !isDet(r) && type(r) !== 'native');
      if (js) {
        const [r, k] = js;
        const path = [`${type(r)}:${name(r).slice(0, 40)}.${edgeName[cur][k]}`];
        let c2 = r;
        for (let s = 0; s < 4; s++) {
          const u = ret[c2].map((x, kk) => [x, kk] as const).find(([x]) => type(x) !== 'native' && type(x) !== 'hidden' && x !== c2);
          if (!u) break;
          path.push(`${type(u[0])}:${name(u[0]).slice(0, 40)}.${edgeName[c2][u[1]]}`);
          c2 = u[0];
        }
        return path.join(' <- ');
      }
      seen.add(cur);
      cur = up[0][0];
    }
    return null;
  };
  for (const i of det) {
    const nm = name(i).slice(0, 40);
    hist[nm] = (hist[nm] ?? 0) + 1;
  }
  for (const i of det.slice(0, 3000)) {
    const c = chainOf(i);
    if (c) holders[c] = (holders[c] ?? 0) + 1;
  }
  // shortest strong path from the GC root to a few detached nodes (skipping DevTools console handles), like DevTools' retainer view
  const fwd: [number, string][][] = Array.from({ length: count }, () => []);
  for (let i = 0, e = 0; i < count; i++)
    for (let k = 0; k < N[i * nf + 4]; k++, e += ef) {
      const t = et[E[e]];
      if (t === 'weak' || t === 'shortcut') continue;
      fwd[i].push([E[e + 2] / nf, t === 'element' || t === 'hidden' ? `[${E[e + 1]}]` : String(S[E[e + 1]])]);
    }
  const par = new Int32Array(count).fill(-1),
    pe: string[] = new Array(count);
  par[0] = 0;
  const q = [0];
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    if (/DevTools console/.test(name(i))) continue;
    for (const [to, en] of fwd[i])
      if (par[to] < 0) {
        par[to] = i;
        pe[to] = en;
        q.push(to);
      }
  }
  const paths: Record<string, number> = {};
  for (const i of det) {
    if (par[i] < 0) continue;
    const steps: string[] = [];
    let c = i;
    while (c !== 0 && steps.length < 60) {
      steps.push(`${type(par[c])}:${name(par[c]).slice(0, 30)}.${pe[c]}`);
      c = par[c];
    }
    const key = steps
      .reverse()
      .filter(s => !s.startsWith('native:') && !s.startsWith('hidden:'))
      .slice(0, 14)
      .join(' > ');
    paths[key] = (paths[key] ?? 0) + 1;
  }
  const top = (o: Record<string, number>) =>
    Object.entries(o)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  return { detached: det.length, kinds: top(hist), holders: top(holders), paths: top(paths) };
};
const census = async (cdp: import('@playwright/test').CDPSession) => {
  const chunks: string[] = [];
  const on = (e: { chunk: string }) => chunks.push(e.chunk);
  cdp.on('HeapProfiler.addHeapSnapshotChunk', on);
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  cdp.off('HeapProfiler.addHeapSnapshotChunk', on);
  const snap = JSON.parse(chunks.join('')),
    m = snap.snapshot.meta,
    nf = m.node_fields.length,
    types = m.node_types[0],
    N: number[] = snap.nodes,
    S: string[] = snap.strings,
    out: Record<string, number> = {};
  for (let i = 0; i < N.length; i += nf) {
    const t = types[N[i]];
    if (t !== 'object' && t !== 'closure' && t !== 'native') continue;
    const k = `${t}:${S[N[i + 1]].slice(0, 70)}`;
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
};
const enter = async (page: Page, g: string) => {
  await page.getByTestId('quick-play-button').click();
  await page.getByTestId(`quick-${g}`).click();
};
const PLAY: Record<string, (page: Page, first: boolean) => Promise<void>> = {
  async rush(page) {
    await expect(page.getByTestId('nexus-hub')).toBeVisible({ timeout: 60000 });
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('start-run').click();
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60000 });
    await page.waitForTimeout(4000);
    await page.keyboard.down('d');
    await page.waitForTimeout(900);
    await page.keyboard.up('d');
    await page.getByRole('button', { name: 'Pause game' }).click();
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await page.getByTestId('pause-abandon').click();
    await page.getByTestId('abandon-yes').click();
  },
  async tactics(page) {
    await expect(page.getByTestId('tx-menu')).toBeVisible({ timeout: 60000 });
    await page.getByTestId('tx-tab-practice').click();
    await page.getByTestId('tx-card-patrol').click();
    await expect(page.getByTestId('tx-partyselect')).toBeVisible({ timeout: 20000 });
    await page.getByTestId('tx-begin').click();
    await expect(page.locator('[data-testid="tx-hud"][data-mode="command"]')).toBeVisible({
      timeout: 60000,
    }); /* a locator: a waitForSelector handle would pin the tree */
    await page.waitForTimeout(2500);
    await page.getByTestId('tx-pause').click();
    await expect(page.getByTestId('tx-pausemenu')).toBeVisible();
    await btn(page, /END PRACTICE/i).click();
    const yes = btn(page, /^(END PRACTICE|YES|CONFIRM|LEAVE)/i);
    if (await yes.count()) await yes.click().catch(() => undefined);
  },
  async legends(page) {
    await expect(page.getByTestId('lg-title')).toBeVisible({ timeout: 60000 });
    await page.getByTestId('lg-duel-open').click();
    await page.getByTestId('lg-deck-kai').click();
    await page.getByTestId('lg-start').click();
    const ok = page.getByTestId('lg-mulligan-ok');
    await ok.waitFor({ timeout: 30000 }).catch(() => undefined);
    if (await ok.isVisible()) await ok.click();
    await expect(page.locator('[data-testid="lg-duel"][data-ready="1"]')).toBeVisible({ timeout: 60000 });
    await page.waitForTimeout(2500);
    await page.getByTestId('lg-menu').click();
    await page.getByTestId('lg-leave').click();
    const yes = btn(page, /^(LEAVE|YES|CONFIRM)/i);
    if (await yes.count()) await yes.click().catch(() => undefined);
  },
  async convergence(page) {
    await expect(page.getByTestId('cv-menu')).toBeVisible({ timeout: 60000 });
    await page.getByTestId('cv-practice-btn').click();
    await page.getByTestId('cv-pr-run').click();
    await page.waitForTimeout(5000);
    await page.getByTestId('cv-leave').click();
  },
  async beasts(page, first) {
    await expect(page.getByTestId('bs-home')).toBeVisible({ timeout: 60000 });
    if (first) {
      await page.getByTestId('bs-new').click();
      await page.getByTestId('bs-name').fill('Lifecycle');
      await page.getByTestId('bs-next').click();
      await page.getByTestId('starter-cinderling').click();
      await page.getByTestId('bs-start').click();
    } else await page.getByTestId('bs-continue').click();
    for (let i = 0; i < 20 && !(await page.getByTestId('bs-worldscreen').isVisible()); i++) {
      const d = page.getByTestId('bs-dialogue');
      if (await d.isVisible()) await d.click();
      else await page.waitForTimeout(500);
    }
    await expect(page.getByTestId('bs-worldscreen')).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(3000);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(800);
    await page.keyboard.up('ArrowRight');
  },
  async arena(page) {
    await expect(page.getByTestId('ar-home')).toBeVisible({ timeout: 60000 });
    await page.getByTestId('ar-quick').click();
    await page.getByTestId('ar-start').click();
    await expect(page.getByTestId('ar-match')).toBeVisible({ timeout: 60000 });
    await page.waitForTimeout(6000);
    await page.getByTestId('ar-pause').click();
    await btn(page, /forfeit|leave|quit|end match/i).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: /^quit$/i })
      .click();
  },
};

test('six games: active scene entered and left three times in one document with bounded resources', async ({ page }) => {
  test.setTimeout(1_500_000);
  await page.addInitScript(() => {
    const W = window as unknown as { __ws: number; __ac: number; WebSocket: typeof WebSocket; AudioContext: typeof AudioContext };
    W.__ws = 0;
    W.__ac = 0;
    const O = W.WebSocket;
    W.WebSocket = class extends O {
      constructor(u: string | URL, p?: string | string[]) {
        super(u, p);
        W.__ws++;
        this.addEventListener('close', () => {
          W.__ws--;
        });
      }
    } as typeof WebSocket;
    const live: [EventTarget, string, unknown, boolean][] = [];
    (W as unknown as { __live: typeof live }).__live = live;
    const P = EventTarget.prototype,
      add = P.addEventListener,
      rem = P.removeEventListener;
    const cap = (o: unknown) => (typeof o === 'boolean' ? o : !!(o as { capture?: boolean } | undefined)?.capture);
    P.addEventListener = function (this: EventTarget, t: string, f: unknown, o?: unknown) {
      if ((this === window || this === document) && f && !live.some(x => x[0] === this && x[1] === t && x[2] === f && x[3] === cap(o))) {
        live.push([this, t, f, cap(o)]);
        const sig = (o as { signal?: AbortSignal } | undefined)?.signal;
        if (sig)
          sig.addEventListener('abort', () => {
            const i = live.findIndex(x => x[0] === this && x[1] === t && x[2] === f && x[3] === cap(o));
            if (i >= 0) live.splice(i, 1);
          });
      }
      return add.call(this, t, f as EventListener, o as AddEventListenerOptions);
    };
    P.removeEventListener = function (this: EventTarget, t: string, f: unknown, o?: unknown) {
      const i = live.findIndex(x => x[0] === this && x[1] === t && x[2] === f && x[3] === cap(o));
      if (i >= 0) live.splice(i, 1);
      return rem.call(this, t, f as EventListener, o as EventListenerOptions);
    };
    const A = W.AudioContext;
    if (A)
      W.AudioContext = class extends A {
        constructor(o?: AudioContextOptions) {
          super(o);
          W.__ac++;
          const c = this.close.bind(this);
          this.close = () => {
            W.__ac--;
            return c();
          };
        }
      } as typeof AudioContext;
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const errs: string[] = [],
    logs: Record<string, number> = {};
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => {
    const k = `${m.type()}: ${m.text().slice(0, 90)}`;
    logs[k] = (logs[k] ?? 0) + 1;
  });
  await page.goto('/');
  await expect(page.getByTestId('quick-play-button')).toBeVisible({ timeout: 60000 });
  await page.waitForTimeout(2000);
  const snap = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    return {
      winDoc: await page.evaluate(() => (window as unknown as { __live: unknown[] }).__live.length),
      canvases: await page.locator('canvas').count(),
      sockets: await page.evaluate(() => (window as unknown as { __ws: number }).__ws),
      audio: await page.evaluate(() => (window as unknown as { __ac: number }).__ac),
      nodes: m.Nodes,
      listeners: m.JSEventListeners,
      heapMB: Math.round(m.JSHeapUsedSize / 1e5) / 10,
    };
  };
  const atTitle = await snap(),
    cycles: { cycle: number; game: string; ms: number; snap: Awaited<ReturnType<typeof snap>> }[] = [];
  const marks: Record<number, Record<string, number>> = {};
  for (let c = 1; c <= CYCLES; c++)
    for (const g of Object.keys(PLAY)) {
      const s = Date.now();
      await enter(page, g);
      await PLAY[g](page, c === 1);
      await toTitle(page);
      await page.waitForTimeout(800);
      cycles.push({ cycle: c, game: g, ms: Date.now() - s, snap: await snap() });
      if (process.env.P07_DIFF && g === 'arena' && c >= CYCLES - 2 && c !== CYCLES - 1) marks[c] = await census(cdp);
    }
  const heap = await detached(cdp),
    afterFullGc = await snap();
  const dom = await page.evaluate(() => {
    const tally = (els: Element[]) => {
      const t: Record<string, number> = {};
      for (const e of els) {
        const k = `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.getAttribute('data-testid') ? `[${e.getAttribute('data-testid')}]` : ''}${typeof e.className === 'string' && e.className ? `.${e.className.split(' ')[0]}` : ''}`;
        t[k] = (t[k] ?? 0) + 1 + e.querySelectorAll('*').length;
      }
      return t;
    };
    return {
      all: document.getElementsByTagName('*').length,
      head: tally([...document.head.children]),
      body: tally([...document.body.children]),
    };
  });
  const liveTypes = await page.evaluate(() => {
    const t: Record<string, number> = {};
    for (const [tg, ty] of (window as unknown as { __live: [EventTarget, string][] }).__live) {
      const k = `${tg === window ? 'window' : 'document'}:${ty}`;
      t[k] = (t[k] ?? 0) + 1;
    }
    return t;
  });
  const grown =
    marks[CYCLES] && marks[CYCLES - 2]
      ? Object.entries(marks[CYCLES])
          .map(([k, v]) => [k, v - (marks[CYCLES - 2][k] ?? 0)] as const)
          .filter(x => x[1] > 0)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 60)
      : null;
  report('prod-lifecycle-active.json', { atTitle, cycles, errors: errs, logs, heap, afterFullGc, dom, liveTypes, grown });
  const end = (c: number) => cycles.filter(x => x.cycle === c).at(-1)!.snap;
  const last = CYCLES;
  for (const x of cycles) {
    expect(x.snap.canvases, `canvas left after ${x.game} (cycle ${x.cycle})`).toBe(atTitle.canvases);
    expect(x.snap.sockets, `socket left after ${x.game}`).toBe(0);
  }
  expect(end(last).audio, 'audio contexts grow cycle over cycle').toBeLessThanOrEqual(end(1).audio);
  expect(end(last).nodes, 'DOM nodes grow cycle over cycle').toBeLessThanOrEqual(end(1).nodes * 1.1 + 100);
  expect(end(last).listeners, 'listeners grow cycle over cycle').toBeLessThanOrEqual(end(1).listeners * 1.1 + 50);
  expect(end(last).heapMB, 'heap grows cycle over cycle').toBeLessThanOrEqual(end(1).heapMB * 1.25 + 4);
  expect(errs).toEqual([]);
});
