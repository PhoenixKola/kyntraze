import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 Arena review films. A real quick match with the chosen hero, played with real keyboard input at normal speed (move, boost, dash, abilities, signature,
   awaken when the HUD offers it, strike). The dev-only __arena hook only listens to the session's events to log what was played. P04_AR=kai,ren,sora,vex,astra. */
const SETS = (process.env.P04_AR ?? 'kai').split(',').filter(Boolean);
async function film(page: Page, dir: string, run: (frame: () => number) => Promise<void>) {
  let i = 0,
    done = false;
  const loop = (async () => {
    while (!done) await page.screenshot({ path: `${dir}/f-${String(i++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 72 });
  })();
  await run(() => i);
  done = true;
  await loop;
  return i;
}
for (const hero of SETS)
  test(`arena film: ${hero}`, async ({ browser }) => {
    test.setTimeout(600_000);
    const dir = `${p04RunDir()}/ar-${hero}`;
    mkdirSync(dir, { recursive: true });
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir, size: { width: 1280, height: 720 } },
    });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto('/?qa=1');
    await page.getByTestId('arena-sport-button').click();
    await expect(page.getByTestId('ar-home')).toBeVisible();
    await page.getByTestId('ar-quick').click();
    await page.getByTestId(`ar-hero-${hero}`).scrollIntoViewIfNeeded();
    await page.getByTestId(`ar-hero-${hero}`).click();
    await page.getByTestId('ar-start').click();
    await expect(page.locator('canvas')).toBeVisible({ timeout: 20000 });
    await page.waitForFunction(() =>
      Boolean((window as unknown as { __arena?: { session: { onEvents: unknown } } }).__arena?.session.onEvents),
    );
    await page.evaluate(() => {
      const w = window as unknown as {
        __arena: {
          session: {
            onEvents: ((evs: { t: string; p: number; kind?: string; form?: number; on?: boolean }[], rv: unknown) => void) | null;
            localSeats: number[];
          };
        };
        __arEv: { f: number; e: string }[];
        __arF: number;
      };
      w.__arEv = [];
      w.__arF = 0;
      const s = w.__arena.session,
        f = s.onEvents!,
        me = s.localSeats[0];
      s.onEvents = (evs, rv) => {
        for (const v of evs)
          if (v.p === me || v.t === 'goal')
            w.__arEv.push({ f: w.__arF, e: v.t === 'ability' ? `ability:${v.kind}` : v.t === 'form' ? `form:${v.form}:${v.on}` : v.t });
        f(evs, rv);
      };
    });
    const n = await film(page, dir, async frame => {
      await page.waitForTimeout(3500);
      for (let i = 0; i < 110; i++) {
        await page.evaluate(n => {
          (window as unknown as { __arF: number }).__arF = n;
        }, frame());
        const k = ['KeyD', 'KeyW', 'KeyD', 'KeyS', 'KeyA'][i % 5];
        await page.keyboard.down(k);
        if (
          await page
            .getByTestId('ar-awake')
            .isVisible()
            .catch(() => false)
        )
          await page.keyboard.press('KeyF');
        await page.keyboard.press(['KeyQ', 'KeyJ', 'KeyE', 'Space', 'KeyR', 'KeyJ'][i % 6]);
        if (i % 3 === 0) await page.keyboard.down('ShiftLeft');
        await page.waitForTimeout(420);
        await page.keyboard.up('ShiftLeft');
        await page.keyboard.up(k);
      }
    });
    const events = await page.evaluate(() => (window as unknown as { __arEv: { f: number; e: string }[] }).__arEv);
    report(`ar-${hero}.json`, { frames: n, events, errors });
    const v = page.video();
    await ctx.close();
    await v?.saveAs(`${dir}/${hero}.webm`);
    await v?.delete();
    expect(errors).toEqual([]);
  });
