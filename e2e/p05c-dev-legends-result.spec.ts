import { test, expect, type Page } from '@playwright/test';
import { report, shotDir } from './p05c-run';
/** P05 closeout C5: the duel result face-off. A real duel against the AI; your side's moves are chosen by the shipped AI through the QA hook
 *  (`think` + `ctl.act`, the same legal actions a click would send) until both champions have reached the board, then the duel ends by a real
 *  concede (lost) or runs to its natural end. Captured at 1280x720 and 960x540. */
type V = { phase: string; priority: number; players: { units: ({ card: string } | null)[] }[]; outcome: unknown };
type Q = {
  ctl: { view: V; busy: boolean; over: boolean; act: (a: unknown) => string | null };
  think: (v: V, m: { tier: string; seed: number }) => { action: unknown };
  legalActions: (v: V, s: number) => unknown[];
};
const ready = (page: Page) =>
  page.waitForSelector('[data-testid="lg-duel"][data-ready="1"], [data-testid="lg-result"]', { timeout: 60000 });

for (const [w, h] of [
  [1280, 720],
  [960, 540],
] as const) {
  test(`C5 duel result face-off at ${w}x${h}`, async ({ page }) => {
    test.setTimeout(300000);
    const dir = shotDir('c5', `result-${w}`),
      errs: string[] = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?seed=4242&qa=1');
    await page.getByTestId('legends-button').click();
    await expect(page.getByTestId('lg-title')).toBeVisible();
    await page.getByTestId('lg-duel-open').click();
    await page.getByTestId('lg-deck-kai').click();
    await page.getByTestId('lg-start').click();
    await expect(page.getByTestId('lg-mulligan')).toBeVisible();
    await page.getByTestId('lg-mulligan-ok').click();
    await ready(page);
    let champs = 0;
    for (let i = 0; i < 400 && !(await page.getByTestId('lg-result').count()); i++) {
      champs = await page.evaluate(() => {
        const q = (window as unknown as { __LG_QA__?: Q }).__LG_QA__;
        if (!q) return -1;
        const v = q.ctl.view;
        const seen = v.players.map(p => p.units.some(u => u && /^c_|champ/.test(u.card))).filter(Boolean).length;
        if (!q.ctl.busy && !q.ctl.over && v.priority === 0 && q.legalActions(v, 0).length)
          q.ctl.act(q.think(v, { tier: 'adept', seed: 7 }).action);
        return seen;
      });
      if (champs >= 2 && i > 30) break;
      await page.waitForTimeout(250);
    }
    if (!(await page.getByTestId('lg-result').count())) {
      await page.getByTestId('lg-menu').click();
      await page.getByTestId('lg-concede').click();
      await page.getByTestId('lg-concede').click();
    }
    await expect(page.getByTestId('lg-result')).toBeVisible();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${dir}/result.png` });
    const cards = await page.locator('[data-testid=lg-result] h1, [data-testid=lg-result] h2').count();
    report(`c5-result-${w}.json`, { champs, cards, outcome: await page.getByTestId('lg-result').getAttribute('data-outcome'), errs });
    expect(errs).toEqual([]);
  });
}
