import { expect, test, type Page } from '@playwright/test';
import { shotDir } from './p05c-run';
/** P05 closeout C1: every district's authored layers on the real city renderer: entry view and the local moment at its peak, plus the reduced-effects still. Stills only; the walk-through films are in p05c-dev-film. */
type NexusHook = { goto: (s: string, a: string) => void; state: () => { space?: string; pos: [number, number] }; rt: { playMoment: (id: string, at: [number, number]) => void; setReduced: (r: boolean) => void; teleport: (s: string, a: string) => void } };
declare global { interface Window { __nexus?: NexusHook } }
const SPACES: [string, string | null, [number, number] | null][] = [
  ['plaza', 'compass', [800, 560]], ['rush', 'gravity', [300, 610]], ['tactics', 'routemap', [1290, 560]], ['legends', 'cards', [330, 640]],
  ['convergence', 'holotable', [1275, 560]], ['beasts', 'creature', [430, 640]], ['arena', 'rally', [436, 700]],
];
const ONLY = process.env.P05C_SPACES?.split(',');

async function city(page: Page, w: number, h: number) {
  await page.setViewportSize({ width: w, height: h }); await page.goto('/?qa=1'); await page.getByTestId('nexus-city-button').click();
  await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]'); await page.keyboard.press('Escape').catch(() => {});
}
async function go(page: Page, space: string, anchor: string) {
  await page.evaluate(([s, a]) => window.__nexus!.goto(s, a), [space, anchor]);
  await expect.poll(() => page.evaluate(() => window.__nexus!.state().space), { timeout: 15000 }).toBe(space);
  await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]'); await page.waitForTimeout(1600);
}
for (const [space, moment, at] of SPACES) {
  if (ONLY && !ONLY.includes(space)) continue;
  test(`${space}: entry, moment and reduced effects`, async ({ page }) => {
    const errs: string[] = []; page.on('pageerror', e => errs.push(String(e)));
    await city(page, 1280, 720); const dir = shotDir('c1', 'districts');
    const anchor = space === 'plaza' ? 'start' : 'from_plaza'; await go(page, space, anchor);
    await page.screenshot({ path: `${dir}/${space}-entry.png` });
    if (moment && at) { await page.evaluate(([m, x, y]) => window.__nexus!.rt.playMoment(m as string, [x as number, y as number]), [moment, at[0], at[1]]); await page.waitForTimeout(900); await page.screenshot({ path: `${dir}/${space}-moment.png` }); }
    await page.evaluate(() => window.__nexus!.rt.setReduced(true)); await page.waitForTimeout(800); await page.screenshot({ path: `${dir}/${space}-reduced.png` });
    expect(errs).toEqual([]);
  });
}
