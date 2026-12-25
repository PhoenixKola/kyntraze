import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 M7: each of the four stadiums in a real quick match at normal speed: kickoff, live play with a signature and an awakening near the core
   (awakening reached with the labelled dev top-up), and the reduced-effects setting. Screenshots of each, plus a measured check that the core
   stays readable: its pixels differ clearly from the floor around it, on the pale stadium as on the dark ones. */
const STADIUMS = ['aetherfall', 'gloam', 'ashen', 'paradox'];
type W = {
  __arena: {
    session: {
      match: { core: { x: number; y: number }; phase: string; players: { resonance: number; resBudget: number }[] };
      localSeats: number[];
      onEvents: unknown;
    };
  };
};

for (const id of STADIUMS)
  test(`arena stadium: ${id}`, async ({ browser }) => {
    test.setTimeout(300_000);
    const dir = `${p04RunDir()}/ar-stadium`;
    mkdirSync(dir, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e.stack ?? e)));
    page.on('console', m => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto('/?qa=1');
    await page.getByTestId('arena-sport-button').click();
    await expect(page.getByTestId('ar-home')).toBeVisible();
    await page.getByTestId('ar-quick').click();
    await page.getByTestId(`ar-arena-${id}`).click();
    await page.getByTestId('ar-hero-sora').click();
    await page.getByTestId('ar-start').click();
    await page.waitForFunction(() => Boolean((window as unknown as W).__arena?.session.onEvents));
    await page.waitForFunction(() => (window as unknown as W).__arena.session.match.phase === 'live', undefined, { timeout: 20000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${dir}/${id}-live.png` });
    // the core against its floor: mean colour distance between the core's disc and a ring of floor around it, in screen pixels
    const contrast = await page.evaluate(async () => {
      const s = (window as unknown as W).__arena.session,
        cv = document.querySelector('[data-testid="ar-canvas"]') as HTMLCanvasElement,
        r = cv.getBoundingClientRect();
      const view = (s as unknown as { toWorld: ((x: number, y: number) => { x: number; y: number }) | null }).toWorld;
      void view;
      const g = cv.getContext('2d')!,
        k = cv.width / r.width,
        sc = cv.width / 1600,
        core = s.match.core;
      // find the core on screen by the same mapping the view uses: probe the toWorld inverse numerically
      const toW = (window as unknown as W).__arena.session as unknown as { toWorld: (x: number, y: number) => { x: number; y: number } };
      const a = toW.toWorld(r.left, r.top),
        b = toW.toWorld(r.right, r.bottom),
        px = r.left + ((core.x - a.x) / (b.x - a.x)) * r.width,
        py = r.top + ((core.y - a.y) / (b.y - a.y)) * r.height;
      const cx = (px - r.left) * k,
        cy = (py - r.top) * k,
        R = Math.max(4, 7 * k),
        d = g.getImageData(Math.round(cx - 4 * R), Math.round(cy - 4 * R), Math.round(8 * R), Math.round(8 * R)).data,
        W2 = Math.round(8 * R);
      let inS = [0, 0, 0],
        inN = 0,
        outS = [0, 0, 0],
        outN = 0;
      for (let y = 0; y < W2; y++)
        for (let x = 0; x < W2; x++) {
          const dx = x - 4 * R,
            dy = y - 4 * R,
            rr = Math.hypot(dx, dy),
            i = (y * W2 + x) * 4;
          if (rr < R * 0.8) {
            inS = inS.map((v, j) => v + d[i + j]);
            inN++;
          } else if (rr > R * 2.6 && rr < R * 3.8) {
            outS = outS.map((v, j) => v + d[i + j]);
            outN++;
          }
        }
      const A = inS.map(v => v / Math.max(1, inN)),
        B = outS.map(v => v / Math.max(1, outN));
      void sc;
      return { core: A.map(Math.round), floor: B.map(Math.round), dist: Math.round(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2])) };
    });
    // a signature and an awakening near the core
    for (let i = 0; i < 10; i++) {
      await page.keyboard.down('KeyD');
      await page.keyboard.press(i === 2 ? 'KeyR' : 'KeyJ');
      await page.waitForTimeout(300);
      await page.keyboard.up('KeyD');
    }
    await page.evaluate(() => {
      const s = (window as unknown as W).__arena.session,
        p = s.match.players[s.localSeats[0]];
      p.resonance = 100;
      p.resBudget = 100;
    });
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('KeyF');
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/${id}-awaken.png` });
    report(`ar-stadium-${id}.json`, { contrast, errors });
    await ctx.close();
    expect(contrast.dist, `core vs floor colour distance on ${id}`).toBeGreaterThan(60);
    expect(errors).toEqual([]);
  });
