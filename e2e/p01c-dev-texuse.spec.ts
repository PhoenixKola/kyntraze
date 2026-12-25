import { test, expect, type Page } from '@playwright/test';
import { report } from './p01c-run';
/* Dev QA trace (labelled: ?qa=1 forces forms and meters; this is not normal progression). Records which texture keys each hero's run really looks up
   while it fights, transforms through every form, fires Q/E/R, holds its signature and runs Primal Overdrive. Used to check the Rush asset plan. */
type QA = { sim: () => any; spawn: (k: string, dx?: number, dy?: number) => void };
const qa = (page: Page) => page.evaluate(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
async function start(page: Page, url: string) {
  await page.goto(url);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('start-run').click();
  await expect.poll(() => qa(page), { timeout: 120_000 }).toBe(true);
  await page.waitForTimeout(800);
}
const tap = async (page: Page, k: string, ms = 350) => {
  await page.keyboard.press(k);
  await page.waitForTimeout(ms);
};
async function fight(page: Page) {
  await page.evaluate(() => {
    const q = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__,
      s = q.sim();
    s.player.hp = s.player.maxHp = 1e6;
    for (let i = 0; i < 6; i++) q.spawn('pursuer', 90 + i * 30, ((i % 3) - 1) * 60);
  });
  for (const k of ['KeyQ', 'KeyE', 'KeyR']) {
    await page.evaluate(() => {
      const p = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim().player;
      p.qCooldown = 0;
      p.beamCooldown = 0;
      p.sphereCooldown = 0;
    });
    await tap(page, k, 700);
  }
  await page.keyboard.down('KeyV');
  await page.waitForTimeout(1300);
  await page.keyboard.up('KeyV');
  await page.waitForTimeout(900);
}
export async function traceHero(page: Page, hero: string, forms: number) {
  await start(page, `/?seed=21&qa=1&texlog=1&hero=${hero}&ascend=1${hero === 'kai' ? '&form2=1' : ''}`);
  await fight(page);
  for (let f = 1; f <= forms; f++) {
    await page.evaluate(() => {
      const s = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim();
      s.player.drive = 100;
    });
    await tap(page, 'KeyF', 400);
    await tap(page, `Digit${f}`, 3500);
    const now = await page.evaluate(() => (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim().player.form as number);
    if (now !== f)
      await page.evaluate(n => {
        const s = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim();
        s.player.form = n;
        s.cinema = null;
      }, f); // labelled shortcut when the selector order differs
    await fight(page);
    await page.evaluate(() => {
      const p = (window as unknown as { __KYNT_QA__: QA }).__KYNT_QA__.sim().player;
      p.odMeter = 100;
    });
    await tap(page, 'KeyG', 2500);
    await fight(page);
  }
  return page.evaluate(() => {
    const w = window as unknown as { __KYNT_TEX__?: Set<string>; __KYNT_TEXMISS__?: Set<string> };
    return { keys: [...(w.__KYNT_TEX__ ?? [])].sort(), missing: [...(w.__KYNT_TEXMISS__ ?? [])].sort() };
  });
}
const EXCLUSIVE = /^(kaif[123]-|kk-|ko-|b32-|kp-(?!blank)|b33-|rf-|b34-|sp-|vx-)/;
const HEROES: [string, number][] = [
  ['kai', 3],
  ['ren', 2],
  ['sora', 2],
  ['vex', 2],
  ['astra', 2],
];
for (const [hero, forms] of HEROES)
  test(`texture use: ${hero} through every form`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    const { keys, missing } = await traceHero(page, hero, forms);
    report(`texuse-${hero}.json`, { hero, forms, keys, missing, errors });
    expect(keys.length).toBeGreaterThan(50);
    expect(errors).toEqual([]);
    expect(missing.filter(k => EXCLUSIVE.test(k))).toEqual([]); // a gated library the run draws from must have been loaded
  });
