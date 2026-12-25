import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir, report } from './tc-run';

/* Pass C2 evidence: the transform picker for every hero with all its forms legal, at four viewports, plus real key interaction
   (move, number pick, timeout, cancel). TC_TAG names the folder; TC_REDUCED=1 captures with reduced motion. */
const TAG = process.env.TC_TAG ?? 'wip';
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
const UNLOCK: Record<string, string> = {
  kai: 's.cometUnlocked = true; s.apexUnlocked = true; s.apexGate = 0;',
  ren: 's.heroFormUnlocked = true; s.renF2 = true;',
  sora: 's.heroFormUnlocked = true; s.soraF2 = true;',
  vex: 's.heroFormUnlocked = true; s.b22.vex.forms = [true, true];',
  astra: 's.heroFormUnlocked = true; s.earnedStage = 2;',
};
const VIEWS: [number, number][] = [
  [1920, 1080],
  [1280, 720],
  [960, 540],
  [640, 360],
];
const HEROES = (process.env.TC_HEROES ?? 'kai,ren,sora,vex,astra').split(',');

async function boot(page: Page, hero: string) {
  await page.goto('/?qa=1&unlock=all&seed=22&arena=gloam');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId(`hero-card-${hero}`).click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2000);
}
async function arm(page: Page, hero: string, extra = '') {
  await sim(
    page,
    `s.enemies.length = 0; s.spawnTimer = 1e9; const p = s.player; p.hp = p.maxHp = 9000; p.invulnerable = 1e9; p.form = 0; p.formCooldown = 0; p.drive = 100; ${UNLOCK[hero]} ${extra}`,
  );
  await page.waitForTimeout(200);
}

for (const hero of HEROES)
  test(`picker: ${hero}`, async ({ page }) => {
    test.setTimeout(300_000);
    if (process.env.TC_REDUCED) await page.emulateMedia({ reducedMotion: 'reduce' });
    await boot(page, hero);
    const dir = shotDir(TAG, 'picker', hero),
      log: Record<string, unknown> = {};
    for (const [w, h] of VIEWS) {
      await page.setViewportSize({ width: w, height: h });
      await arm(page, hero);
      await page.waitForTimeout(300);
      await page.keyboard.press('f');
      await expect(page.getByTestId('form-selector')).toBeVisible();
      await page.waitForTimeout(260);
      await page.screenshot({ path: join(dir, `${w}x${h}.png`) });
      log[`${w}x${h}`] = await page.evaluate(() => {
        const r = document.querySelector('[data-testid="form-selector"]')!,
          opts = [...r.querySelectorAll('[role="option"]')];
        const clip = (el: Element) => {
          const e = el as HTMLElement;
          return e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1;
        };
        return {
          options: opts.map(o => ({
            id: o.getAttribute('data-testid'),
            sel: o.getAttribute('aria-selected'),
            box: o.getBoundingClientRect().toJSON(),
            name: o.querySelector('.fg-name')?.textContent,
            moves: o.querySelectorAll('.fg-move').length,
            clipped: [...o.querySelectorAll('.fg-name,.fg-move,.fg-cost')].filter(clip).map(e => e.textContent),
          })),
          hscroll: document.documentElement.scrollWidth > innerWidth,
          hint: r.querySelector('.fg-hint')?.getBoundingClientRect().toJSON(),
          title: r.querySelector('.fg-title')?.getBoundingClientRect().toJSON(),
        };
      });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await arm(page, hero);
    await page.keyboard.press('f');
    await page.waitForTimeout(220);
    await page.keyboard.press('d');
    await page.waitForTimeout(170);
    await page.screenshot({ path: join(dir, 'move-d.png') });
    await page.keyboard.press('a');
    await page.waitForTimeout(170);
    await page.waitForTimeout(2000);
    await page.screenshot({ path: join(dir, 'rail-2s.png') });
    log.rail = await sim(page, 'return { open: s.selector.open, held: s.selector.held, pick: s.selector.pick }');
    await page.waitForTimeout(2300);
    log.timeout = await sim(page, 'return { open: s.selector.open, form: s.player.form }');
    await arm(page, hero);
    await page.keyboard.press('f');
    await page.waitForTimeout(200);
    await page.keyboard.press('1');
    await page.waitForTimeout(400);
    log.pick1 = await sim(page, 'return { open: s.selector.open, cinema: !!s.cinema, to: s.cinema ? s.cinema.to : s.player.form }');
    report(`picker-${hero}-${TAG}.json`, log);
  });
