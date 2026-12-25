import { expect, test, type Browser, type Page } from '@playwright/test';
import { renameSync } from 'node:fs';
import { report, shotDir } from './p05c-run';
/** P05 closeout C1: normal-speed walk-through films of all seven spaces, driven by real keyboard input (walk to the signature piece, press E, read, walk to the portal, walk out), plus the nearest-target prompt at 640x360 and 2560x1080. */
type Pt = [number, number];
const ROUTES: Record<string, { spot: Pt; portal: Pt; out: Pt }> = {
  plaza: { spot: [800, 590], portal: [1180, 700], out: [800, 760] },
  rush: { spot: [300, 650], portal: [925, 470], out: [800, 820] },
  tactics: { spot: [1290, 600], portal: [870, 470], out: [800, 820] },
  legends: { spot: [330, 650], portal: [805, 500], out: [800, 820] },
  convergence: { spot: [1275, 630], portal: [800, 500], out: [800, 820] },
  beasts: { spot: [430, 680], portal: [800, 500], out: [800, 820] },
  arena: { spot: [436, 720], portal: [800, 500], out: [800, 820] },
};
const ONLY = process.env.P05C_SPACES?.split(',');

async function city(page: Page) {
  await page.goto('/?qa=1');
  await page.getByTestId('nexus-city-button').click();
  await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]');
  // the one-time welcome is closed the way a player would (Skip, or Close on a one-line welcome); Escape would open the pause menu when no dialogue is up
  const dlg = page.getByTestId('dialogue');
  if (
    await dlg.waitFor({ timeout: 4000 }).then(
      () => true,
      () => false,
    )
  ) {
    const skip = page.getByTestId('dialogue-close');
    await ((await skip.count()) ? skip : page.getByTestId('dialogue-next')).click();
    await dlg.waitFor({ state: 'detached', timeout: 3000 }).catch(() => page.getByTestId('dialogue-next').click());
  }
  await page.waitForTimeout(400);
}
async function go(page: Page, space: string, anchor: string) {
  await page.evaluate(([s, a]) => window.__nexus!.goto(s, a), [space, anchor]);
  await expect.poll(() => page.evaluate(() => window.__nexus!.state().space), { timeout: 15000 }).toBe(space);
  await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]');
  await page.waitForTimeout(1200);
}
const pos = (page: Page) => page.evaluate(() => window.__nexus!.state().pos);
/** Hold WASD toward a world point the way a player would (keys change only when the direction changes); returns how close it got. */
async function walkTo(page: Page, to: Pt, near = 34, maxMs = 9000): Promise<number> {
  const held = new Set<string>(),
    t0 = Date.now();
  let best = Infinity,
    lastGain = Date.now(),
    d = Infinity;
  while (Date.now() - t0 < maxMs) {
    const [x, y] = await pos(page),
      dx = to[0] - x,
      dy = to[1] - y;
    d = Math.hypot(dx, dy);
    if (d < near) break;
    if (d < best - 2) {
      best = d;
      lastGain = Date.now();
    } else if (Date.now() - lastGain > 1500) break;
    const want = new Set<string>();
    if (Math.abs(dx) > near * 0.5) want.add(dx > 0 ? 'd' : 'a');
    if (Math.abs(dy) > near * 0.5) want.add(dy > 0 ? 's' : 'w');
    for (const k of [...held])
      if (!want.has(k)) {
        await page.keyboard.up(k);
        held.delete(k);
      }
    for (const k of want)
      if (!held.has(k)) {
        await page.keyboard.down(k);
        held.add(k);
      }
    await page.waitForTimeout(50);
  }
  for (const k of held) await page.keyboard.up(k);
  return d;
}

async function film(browser: Browser, space: string) {
  const dir = shotDir('c1', 'films'),
    ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir, size: { width: 1280, height: 720 } } });
  const page = await ctx.newPage(),
    errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  await city(page);
  if (space !== 'plaza') await go(page, space, 'from_plaza');
  else await page.waitForTimeout(1000);
  const r = ROUTES[space],
    out = { spot: 0, portal: 0, out: 0 };
  out.spot = Math.round(await walkTo(page, r.spot));
  await page.waitForTimeout(400);
  const prompt = page.getByTestId('nexus-prompt');
  const hadPrompt = await prompt.isVisible().catch(() => false);
  await page.keyboard.press('e');
  await page.waitForTimeout(3200);
  out.portal = Math.round(await walkTo(page, r.portal, 60));
  await page.waitForTimeout(900);
  out.out = Math.round(await walkTo(page, r.out, 40));
  await page.waitForTimeout(600);
  const video = page.video();
  await ctx.close();
  if (video) renameSync(await video.path(), `${dir}/${space}-walk.webm`);
  return { space, ...out, hadPrompt, errs };
}

test('C1 walk-through films, normal speed, real input', async ({ browser }) => {
  const rows = [];
  for (const s of Object.keys(ROUTES)) if (!ONLY || ONLY.includes(s)) rows.push(await film(browser, s));
  report('c1-films.json', rows);
  for (const row of rows) {
    expect(row.errs, row.space).toEqual([]);
    expect(row.spot, `${row.space} reached its signature piece`).toBeLessThan(60);
    expect(row.hadPrompt, `${row.space} offered the interaction`).toBe(true);
    expect(row.portal, `${row.space} walked to the portal`).toBeLessThan(90);
    expect(row.out, `${row.space} walked back out`).toBeLessThan(60);
  }
});

for (const [w, h] of [
  [640, 360],
  [2560, 1080],
] as const) {
  test(`C1 nearest-target prompt stays on screen at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await city(page);
    const dir = shotDir('c1', 'viewports'),
      rows: unknown[] = [];
    for (const s of Object.keys(ROUTES)) {
      if (ONLY && !ONLY.includes(s)) continue;
      if (s !== 'plaza') await go(page, s, 'from_plaza');
      await walkTo(page, ROUTES[s].spot);
      await page.waitForTimeout(500);
      const box = await page.getByTestId('nexus-prompt').boundingBox();
      rows.push({ s, box });
      await page.screenshot({ path: `${dir}/${s}-${w}x${h}.png` });
      expect(box, `${s} prompt visible`).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(w);
      expect(box!.y + box!.height).toBeLessThanOrEqual(h);
    }
    report(`c1-prompt-${w}x${h}.json`, rows);
  });
}
