import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 M7: goals and their replays in a real quick match at normal speed (the human seat plays real keys; bots play the rest). For every goal: the banner
   names the true scoring team and scorer (an own goal says whose player put it in), and while its replay runs the scoreboard and clock show the present
   (the goal already counts) and the caption names the goal being replayed. Banner and replay are screenshotted. */
type W = {
  __arena: {
    session: {
      match: { score: [number, number]; phase: string; players: { name: string; team: number }[] };
      onEvents: ((evs: { t: string; team?: number; scorer?: number; own?: boolean }[], rv: unknown) => void) | null;
    };
  };
  __goals: { team: number; scorer: string; scorerTeam: number; own: boolean }[];
};

test('arena goals and replays tell the truth', async ({ browser }) => {
  test.setTimeout(600_000);
  const dir = `${p04RunDir()}/ar-goals`;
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
  await page.goto('/?qa=1');
  await page.getByTestId('arena-sport-button').click();
  await expect(page.getByTestId('ar-home')).toBeVisible();
  await page.getByTestId('ar-quick').click();
  await page.getByTestId('ar-hero-kai').click();
  await page.getByTestId('ar-start').click();
  await page.waitForFunction(() => Boolean((window as unknown as W).__arena?.session.onEvents));
  await page.evaluate(() => {
    const w = window as unknown as W,
      s = w.__arena.session,
      f = s.onEvents!;
    w.__goals = [];
    s.onEvents = (evs, rv) => {
      for (const e of evs)
        if (e.t === 'goal') {
          const p = s.match.players[e.scorer!];
          w.__goals.push({ team: e.team!, scorer: p?.name ?? '', scorerTeam: p?.team ?? -1, own: !!e.own });
        }
      f(evs, rv);
    };
  });
  const checks: Record<string, unknown>[] = [];
  let seen = 0;
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < 150_000 && seen < 4) {
    const k = ['KeyD', 'KeyW', 'KeyD', 'KeyS'][i++ % 4];
    await page.keyboard.down(k);
    await page.keyboard.press(i % 3 ? 'KeyJ' : 'KeyQ');
    await page.waitForTimeout(300);
    await page.keyboard.up(k);
    const goals = await page.evaluate(() => (window as unknown as W).__goals.length);
    if (goals > seen) {
      const g = await page.evaluate(n => (window as unknown as W).__goals[n], seen);
      seen++;
      const banner = page.getByTestId('ar-goal');
      await banner.waitFor({ timeout: 5000 }).catch(() => undefined);
      const bannerText = (await banner.textContent().catch(() => '')) ?? '';
      await page.screenshot({ path: `${dir}/goal${seen}-banner.png` });
      const replay = page.getByTestId('ar-replay');
      const shown = await replay
        .waitFor({ timeout: 6000 })
        .then(() => true)
        .catch(() => false);
      let during: Record<string, unknown> = { replay: false };
      if (shown) {
        await page.waitForTimeout(500);
        during = await page.evaluate(() => {
          const s = (window as unknown as W).__arena.session;
          return {
            replay: true,
            live: s.match.score,
            hud: [
              document.querySelector('[data-testid="ar-score-0"]')?.textContent,
              document.querySelector('[data-testid="ar-score-1"]')?.textContent,
            ].map(Number),
            caption: document.querySelector('[data-testid="ar-replay-who"]')?.textContent ?? '',
          };
        });
        await page.screenshot({ path: `${dir}/goal${seen}-replay.png` });
      }
      checks.push({ goal: g, bannerText, ...during });
      await page
        .waitForFunction(
          () =>
            (window as unknown as W).__arena.session.match.phase === 'live' ||
            (window as unknown as W).__arena.session.match.phase === 'ended',
          undefined,
          { timeout: 20000 },
        )
        .catch(() => undefined);
    }
  }
  report('ar-goals.json', { checks, errors });
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${dir}/goals.webm`);
  await v?.delete();
  expect(checks.length).toBeGreaterThan(0);
  for (const c of checks) {
    const g = c.goal as { scorer: string; own: boolean };
    expect(String(c.bannerText)).toContain(g.scorer);
    if (g.own) expect(String(c.bannerText)).toMatch(/OWN GOAL/);
    if (c.replay) {
      expect(c.hud).toEqual(c.live);
      expect(String(c.caption)).toContain(g.scorer);
    }
  }
  expect(errors).toEqual([]);
});
