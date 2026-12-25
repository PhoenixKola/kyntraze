import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 Beasts review films. Labelled QA (?qa=1): a fresh journey is created through the UI, then the QA journal is given a six-creature team covering every motion
   family and affinity (through the real save, as in the P02 fixture spec) and real wild battles are started by the dev-only __BS_QA__ hook. Every turn is a real
   command; moves rotate so each creature shows all four. Normal speed. P04_BS=a,b (two foe lists). */
const TEAM = ['solcrest', 'tidemantle', 'basaltusk', 'voltwing', 'nullmantis', 'canopy_king'];
const FOES: Record<string, [string, number][]> = {
  a: [
    ['mistdrop', 14],
    ['flintusk', 15],
    ['coilwing', 15],
  ],
  b: [
    ['riftmite', 15],
    ['cinderling', 14],
    ['shardmole', 15],
    ['duskbell', 15],
  ],
};
const SETS = (process.env.P04_BS ?? 'a').split(',').filter(Boolean);
const talk = async (page: Page) => {
  for (
    let i = 0;
    i < 30 &&
    (await page
      .getByTestId('bs-dialogue')
      .isVisible()
      .catch(() => false));
    i++
  ) {
    await page.getByTestId('bs-dialogue').click();
    await page.waitForTimeout(250);
  }
};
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
for (const set of SETS)
  test(`beasts film: ${set}`, async ({ browser }) => {
    test.setTimeout(900_000);
    const dir = `${p04RunDir()}/bs-${set}`;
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
    const marks: Record<string, number> = {};
    await page.goto('/?qa=1');
    await page.evaluate(() => localStorage.removeItem('kyntraze-beasts-v1-qa'));
    await page.getByTestId('beasts-button').click();
    await page.getByTestId('bs-home').waitFor({ timeout: 60000 });
    await page.getByTestId('bs-new').click();
    await page.getByTestId('bs-name').fill('Tester');
    await page.getByTestId('bs-next').click();
    await page.getByTestId('starter-cinderling').click();
    await page.getByTestId('bs-start').click();
    for (
      let i = 0;
      i < 40 &&
      !(await page
        .getByTestId('bs-worldscreen')
        .isVisible()
        .catch(() => false));
      i++
    ) {
      await talk(page);
      await page.waitForTimeout(300);
    }
    await page.waitForTimeout(800);
    await page.evaluate(async team => {
      const { makeCreature } = await import('/src/beasts/core/progress.ts');
      const { maxHp } = await import('/src/beasts/core/stats.ts');
      const key = 'kyntraze-beasts-v1-qa',
        j = JSON.parse(localStorage.getItem(key)!);
      j.team = [];
      for (const sp of team) {
        const c = makeCreature(j, sp, 24, 'gift', 60);
        c.hp = maxHp(c);
        j.team.push(c);
      }
      localStorage.setItem(key, JSON.stringify(j));
    }, TEAM);
    await page.reload();
    await page.getByTestId('beasts-button').click();
    await page.getByTestId('bs-continue').click();
    await expect(page.getByTestId('bs-worldscreen')).toBeVisible({ timeout: 30000 });
    await talk(page);
    const n = await film(page, dir, async frame => {
      let lead = 0;
      for (const [species, level] of FOES[set]) {
        await page.evaluate(
          ([s, l]) =>
            (window as unknown as { __BS_QA__: { wild: (s: string, l: number) => Promise<void> } }).__BS_QA__.wild(
              s as string,
              l as number,
            ),
          [species, level] as const,
        );
        await expect(page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
        marks[`wild:${species}`] = frame();
        await page.waitForTimeout(1200);
        // lead with a different creature each battle so every body plan attacks
        if (
          lead &&
          (await page
            .getByTestId('act-switch')
            .isEnabled()
            .catch(() => false))
        ) {
          await page.getByTestId('act-switch').click();
          const p = page.getByTestId(`pick-${lead % TEAM.length}`);
          if (await p.isEnabled().catch(() => false)) await p.click();
          else await page.keyboard.press('Escape');
          await page.waitForTimeout(400);
        }
        lead++;
        for (
          let turn = 0;
          turn < 60 &&
          (await page
            .getByTestId('bs-battle')
            .isVisible()
            .catch(() => false));
          turn++
        ) {
          const pick = page.locator('[data-testid^="pick-"]:not([disabled])').first();
          if (await pick.isVisible().catch(() => false)) {
            await pick.click();
            continue;
          }
          if (
            await page
              .getByTestId('act-brace')
              .isEnabled({ timeout: 600 })
              .catch(() => false)
          ) {
            const slot = turn % 4,
              mv = page.getByTestId(`move-${slot}`);
            await ((await mv.isEnabled().catch(() => false)) ? mv : page.locator('[data-testid^="move-"]:not([disabled])').first()).click();
            await page.waitForTimeout(400);
            continue;
          }
          await talk(page);
          await page.waitForTimeout(300);
        }
        for (let i = 0; i < 20; i++) {
          if (
            await page
              .getByTestId('result-continue')
              .isVisible()
              .catch(() => false)
          ) {
            await page.waitForTimeout(1200);
            await page.getByTestId('result-continue').click();
          }
          await talk(page);
          if (
            await page
              .getByTestId('evo-wait')
              .isVisible()
              .catch(() => false)
          )
            await page.getByTestId('evo-wait').click();
          if (
            await page
              .getByTestId('bs-worldscreen')
              .isVisible()
              .catch(() => false)
          )
            break;
          await page.waitForTimeout(400);
        }
      }
    });
    report(`bs-${set}.json`, { frames: n, marks, errors });
    const v = page.video();
    await ctx.close();
    await v?.saveAs(`${dir}/${set}.webm`);
    await v?.delete();
    expect(errors).toEqual([]);
  });
