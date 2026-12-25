import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir } from './te-run';

/** Transformation second skin (Ren, Sora, Vex, Astra): a real F transform into Form I with frames through the reveal, then Form II idle, run and dash. TE_HERO picks the hero. */
const HERO = process.env.TE_HERO ?? 'ren';
type Q = { __KYNT_QA__: { heroScreen: () => { x: number; y: number }; sim: () => { player: { form: number } } } };
const sim = (page: Page, f: string) =>
  page.evaluate(new Function('return (function(){ const s = window.__KYNT_QA__.sim(); ' + f + ' })()') as never);
async function shot(page: Page, dir: string, name: string) {
  const c = await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.heroScreen());
  await page.screenshot({
    path: join(dir, `${name}.png`),
    clip: { x: Math.max(0, Math.min(1280 - 360, c.x - 180)), y: Math.max(0, Math.min(720 - 300, c.y - 210)), width: 360, height: 300 },
  });
}
async function frames(page: Page, dir: string, pre: string, at: number[]) {
  const t0 = Date.now();
  for (const ms of at) {
    const w = ms - (Date.now() - t0);
    if (w > 0) await page.waitForTimeout(w);
    await shot(page, dir, `${pre}-${String(Date.now() - t0).padStart(4, '0')}`);
  }
}

test(`${HERO}: transformation skin reveal and forms`, async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (process.env.TE_REDUCED) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(
    ([h, red]) =>
      localStorage.setItem(
        'kyntraze-b00-v1-qa',
        JSON.stringify({
          version: 1,
          hero: h,
          settings: red ? { reducedEffects: true } : {},
          unlocks: { cometheart: true, stillfire: true, ren: true, sora: true, vex: true, astra: true },
          b22: { v: 1, renF2: true, soraF2: true },
        }),
      ),
    [HERO, !!process.env.TE_REDUCED] as const,
  );
  await page.goto('/?qa=1&ascend=1&seed=22');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  const card = page.getByTestId(`hero-card-${HERO}`);
  if (await card.count()) await card.click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(2000);
  await sim(
    page,
    's.enemies.length = 0; s.enemyShots.length = 0; s.spawnTimer = 1e9; s.nextFlanker = 1e9; s.arenaHazard.nextAt = 1e9; const p = s.player; p.hp = p.maxHp = 1e6; p.invulnerable = 1e9; p.attackClock = 1e9; s.run.noFamiliar = true; p.drive = 100; if (s.b22.vex) s.b22.vex.forms = [true, true]; s.heroFormUnlocked = true; s.earnedStage = Math.max(s.earnedStage ?? 0, 2);',
  );
  const dir = shotDir(process.env.TE_TAG ?? 'wip', `${HERO}-skin`);
  await shot(page, dir, 'f0-idle');
  await page.keyboard.down('KeyF');
  await page.waitForTimeout(80);
  await page.keyboard.up('KeyF');
  await page.waitForTimeout(200);
  await page.keyboard.press('Digit1');
  await frames(page, dir, 'transform', [100, 400, 800, 1200, 1600, 2000, 2400, 2800, 3300, 4000, 5000]);
  const f1 = await page.evaluate(() => (window as unknown as Q).__KYNT_QA__.sim().player.form);
  await page.keyboard.down('KeyD');
  await frames(page, dir, 'f1-run', [200, 500]);
  await page.keyboard.press('Space');
  await frames(page, dir, 'f1-dash', [60, 160]);
  await page.keyboard.up('KeyD');
  await sim(page, 's.player.form = 2;');
  await frames(page, dir, 'f2-reveal', [60, 250, 450, 700, 1000, 1500, 2500]);
  await page.keyboard.down('KeyA');
  await frames(page, dir, 'f2-run', [200, 500]);
  await page.keyboard.press('Space');
  await frames(page, dir, 'f2-dash', [60, 160]);
  await page.keyboard.up('KeyA');
  await page.waitForTimeout(600);
  await shot(page, dir, 'f2-idle');
  await sim(page, 's.player.form = 0;');
  await frames(page, dir, 'end', [100, 300, 700]);
  expect(f1, 'F transforms into Form I').toBe(1);
  expect(errors).toEqual([]);
});
