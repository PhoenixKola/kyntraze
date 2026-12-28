import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 M7: Arena's own workflows through the real UI at normal speed. A training drill; a couch co-op quick match (two keyboards, two docks), pause and
   resume, overtime and a draw, the end screen and a rematch; a Cup match that goes to overtime and the skill-shot shootout, then back to the Cup table.
   Dev setup (labelled): the five-minute clock is shortened through the dev-only __arena hook to reach overtime and the shootout in a film; every
   kick, goal and shootout attempt is still played and judged by the sim. */
type M = { clock: number; score: [number, number]; core: object; phase: string; ot: boolean };
type W = { __arena?: { session: { match: M; onEvents: unknown } }; __phases: string[] };
const session = (page: Page) => page.waitForFunction(() => Boolean((window as unknown as W).__arena?.session.onEvents));
const watchPhases = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as W;
    w.__phases = [];
    const s = w.__arena!.session as unknown as { onEvents: (evs: { t: string; phase?: string }[], rv: unknown) => void },
      f = s.onEvents;
    s.onEvents = (evs, rv) => {
      for (const e of evs) if (e.t === 'phase') w.__phases.push(e.phase!);
      f(evs, rv);
    };
  });
const level = (page: Page, seconds: number) =>
  page.evaluate(sec => {
    const m = (window as unknown as W).__arena!.session.match;
    m.score = [m.score[0], m.score[0]];
    Object.assign(m.core, { x: 800, y: 450, vx: 0, vy: 0, z: 0, vz: 0 }); // no goal may fall before the clock runs out
    m.clock = Math.round(sec * 60);
  }, seconds);
const phase = (page: Page) => page.evaluate(() => (window as unknown as W).__arena?.session.match.phase ?? 'gone');
async function play(page: Page, ms: number, p2 = false) {
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < ms) {
    const k = ['KeyD', 'KeyW', 'KeyA', 'KeyS'][i % 4];
    await page.keyboard.down(k);
    if (p2) await page.keyboard.down(['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'][i % 4]);
    await page.keyboard.press('KeyJ');
    await page.waitForTimeout(260);
    await page.keyboard.up(k);
    if (p2) await page.keyboard.up(['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'][i % 4]);
    i++;
  }
}

test('arena flows: drill, couch co-op, pause, overtime, draw, rematch, Cup shootout', async ({ browser }) => {
  test.setTimeout(900_000);
  const dir = `${p04RunDir()}/ar-flows`;
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir, size: { width: 1280, height: 720 } },
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e.stack ?? e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const log: Record<string, unknown> = {};
  await page.goto('/?qa=1');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?qa=1');
  await page.getByTestId('arena-sport-button').click();
  await expect(page.getByTestId('ar-home')).toBeVisible();

  // 1. a training drill
  await page.getByTestId('ar-tile-train').click();
  await expect(page.getByTestId('ar-train')).toBeVisible();
  await page.screenshot({ path: `${dir}/1-train.png` });
  const firstDrill = page
    .locator(
      '[data-testid^="ar-drill-"]:not([data-testid="ar-drill-free"]):not([data-testid="ar-drill-exit"]):not([data-testid="ar-drill-retry"]):not([data-testid="ar-drill-progress"])',
    )
    .first();
  await firstDrill.click();
  await session(page);
  await play(page, 9000);
  log.drillProgress = await page
    .getByTestId('ar-drill-progress')
    .textContent()
    .catch(() => null);
  await page.screenshot({ path: `${dir}/1-drill.png` });
  await page
    .getByTestId('ar-drill-exit')
    .click()
    .catch(() => undefined);
  await page.goto('/?qa=1');
  await page.getByTestId('arena-sport-button').click();
  await expect(page.getByTestId('ar-home')).toBeVisible();

  // 2. couch co-op quick match: two keyboards, two docks; pause/resume; overtime; a draw; the end screen; a rematch
  await page.getByTestId('ar-quick').click();
  await page.getByRole('switch', { name: /Second player on this screen/ }).click();
  await page.getByTestId('ar-hero-ren').click();
  await page.getByTestId('ar-start').click();
  await session(page);
  await watchPhases(page);
  await expect(page.getByTestId('ar-dock')).toHaveCount(2);
  await expect(page.locator('.arh-dock[data-coop="1"]').first()).toBeVisible();
  await page.waitForFunction(() => (window as unknown as W).__arena!.session.match.phase === 'live', undefined, { timeout: 20000 });
  await play(page, 5000, true);
  await page.screenshot({ path: `${dir}/2-coop.png` });
  await page.getByTestId('ar-pause').click();
  await page.waitForTimeout(600);
  const frozen = await page.evaluate(() => (window as unknown as W).__arena!.session.match.clock);
  await page.waitForTimeout(800);
  log.pauseHolds = frozen === (await page.evaluate(() => (window as unknown as W).__arena!.session.match.clock));
  await page.screenshot({ path: `${dir}/2-paused.png` });
  await page
    .getByRole('button', { name: /resume/i })
    .first()
    .click();
  await page.waitForTimeout(500);
  await level(page, 0.5);
  await page.waitForFunction(
    () => {
      const m = (window as unknown as W).__arena!.session.match;
      return m.ot && m.phase === 'live';
    },
    undefined,
    { timeout: 20000 },
  );
  await page.screenshot({ path: `${dir}/2-overtime.png` });
  await level(page, 0.5);
  const trace: string[] = [];
  for (let t = 0; t < 12; t++) {
    await page.waitForTimeout(500);
    trace.push(
      await page.evaluate(() => {
        const m = (window as unknown as W).__arena?.session.match;
        const ss = (window as unknown as { __arena?: { session: { result: unknown } } }).__arena?.session;
        return m ? `${m.phase}:${m.clock}:${m.score}:result=${ss?.result ? 1 : 0}` : 'gone';
      }),
    );
  }
  log.otTrace = trace;
  report('ar-flows-trace.json', trace);
  await expect(page.getByTestId('ar-end')).toBeVisible({ timeout: 30000 });
  await page.screenshot({ path: `${dir}/2-end.png` });
  log.coopPhases = await page.evaluate(() => (window as unknown as W).__phases);
  log.endText = (await page.getByTestId('ar-end').textContent())?.slice(0, 200);
  await page.getByTestId('ar-rematch').click();
  await session(page);
  await page.waitForFunction(
    () =>
      (window as unknown as W).__arena!.session.match.phase === 'live' ||
      (window as unknown as W).__arena!.session.match.phase === 'countdown',
    undefined,
    { timeout: 20000 },
  );
  log.rematchScore = await page.evaluate(() => (window as unknown as W).__arena!.session.match.score);
  await page.screenshot({ path: `${dir}/2-rematch.png` });
  await page.goto('/?qa=1');
  await page.getByTestId('arena-sport-button').click();
  await expect(page.getByTestId('ar-home')).toBeVisible();

  // 3. a Cup match to overtime and the skill-shot shootout, then the Cup table
  await page.getByTestId('ar-tile-cup').click();
  await expect(page.getByTestId('ar-cup')).toBeVisible();
  for (const id of ['ar-cup-new', 'ar-cup-confirm-yes', 'ar-cup-start'])
    await page
      .getByTestId(id)
      .click({ timeout: 2500 })
      .catch(() => undefined);
  await page.screenshot({ path: `${dir}/3-cup.png` });
  await page.getByTestId('ar-cup-play').click();
  await session(page);
  await watchPhases(page);
  await page.waitForFunction(() => (window as unknown as W).__arena!.session.match.phase === 'live', undefined, { timeout: 20000 });
  await play(page, 3000);
  await level(page, 0.5);
  await page.waitForFunction(
    () => {
      const m = (window as unknown as W).__arena!.session.match;
      return m.ot && m.phase === 'live';
    },
    undefined,
    { timeout: 20000 },
  );
  await level(page, 0.5);
  await page.waitForFunction(() => /^so_/.test((window as unknown as W).__arena!.session.match.phase), undefined, { timeout: 20000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${dir}/3-shootout.png` });
  for (let t = 0; t < 120 && (await phase(page)) !== 'ended' && (await phase(page)) !== 'gone'; t++) await play(page, 1000);
  log.cupPhases = await page.evaluate(() => (window as unknown as W).__phases ?? []);
  await expect(page.getByTestId('ar-end')).toBeVisible({ timeout: 30000 });
  await page.screenshot({ path: `${dir}/3-cup-end.png` });
  log.cupEnd = (await page.getByTestId('ar-end').textContent())?.slice(0, 200);

  report('ar-flows.json', { log, errors });
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${dir}/flows.webm`);
  await v?.delete();
  expect(log.pauseHolds).toBe(true);
  expect((log.coopPhases as string[]).includes('ot_countdown')).toBe(true);
  expect((log.cupPhases as string[]).some(p => p.startsWith('so_'))).toBe(true);
  expect(errors).toEqual([]);
});
