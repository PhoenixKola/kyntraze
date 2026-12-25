import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 closeout M6 film: articulated (skinned) creatures in real wild battles. One battle per foe across every body plan; real turns are played and the stage is
   filmed at normal speed. P04_BS_FOES=comma list overrides the default set. Evidence in test-results/p04-closeout/<run>/bs-rig/. */
const FOES = (process.env.P04_BS_FOES ?? 'pyreclaw,basaltusk,stormsail,coilwing,riftmite,briarhart,veilray,nullmantis').split(',');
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
    await page.waitForTimeout(200);
  }
};

test('beasts skinned creatures in real battles', async ({ browser }) => {
  test.setTimeout(900_000);
  const dir = `${p04RunDir()}/bs-rig`;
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
  let i = 0,
    done = false;
  const marks: Record<string, number> = {},
    rigs: Record<string, string[]> = {};
  const loop = (async () => {
    while (!done) await page.screenshot({ path: `${dir}/f-${String(i++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 74 });
  })();
  for (const foe of FOES) {
    await page.waitForTimeout(500);
    marks[foe] = i;
    await page.evaluate(
      s => (window as unknown as { __BS_QA__: { wild: (s: string, l: number) => Promise<void> } }).__BS_QA__.wild(s, 4),
      foe,
    );
    await expect(page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
    await page.waitForTimeout(2500);
    rigs[foe] = await page.evaluate(() =>
      [...document.querySelectorAll('.bs-fighter')].map(e => `${e.tagName}:${(e as HTMLElement).dataset.rig ?? '-'}`),
    );
    for (
      let turn = 0;
      turn < 30 &&
      (await page
        .getByTestId('bs-battle')
        .isVisible()
        .catch(() => false));
      turn++
    ) {
      if (
        await page
          .getByTestId('result-continue')
          .isVisible()
          .catch(() => false)
      ) {
        await page.waitForTimeout(800);
        await page.getByTestId('result-continue').click();
        break;
      }
      if (
        await page
          .getByTestId('act-brace')
          .isEnabled({ timeout: 400 })
          .catch(() => false)
      ) {
        await page
          .locator('[data-testid^="move-"]:not([disabled])')
          .nth(turn % 2)
          .click()
          .catch(() => page.locator('[data-testid^="move-"]:not([disabled])').first().click());
        continue;
      }
      if (
        await page
          .getByTestId('bs-flee')
          .isVisible()
          .catch(() => false)
      )
        break;
      await page
        .getByTestId('bs-dialogue')
        .click({ timeout: 600 })
        .catch(() => undefined);
      await page.waitForTimeout(150);
    }
    for (
      let k = 0;
      k < 20 &&
      !(await page
        .getByTestId('bs-worldscreen')
        .isVisible()
        .catch(() => false));
      k++
    ) {
      await talk(page);
      await page
        .locator('.bs-layer button')
        .first()
        .click({ timeout: 300 })
        .catch(() => undefined);
      await page.waitForTimeout(300);
    }
  }
  done = true;
  await loop;
  report('bs-rig.json', { frames: i, marks, rigs, errors });
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${dir}/bs-rig.webm`);
  await v?.delete();
  for (const r of Object.values(rigs)) expect(r.every(x => x.startsWith('CANVAS'))).toBe(true);
  expect(errors).toEqual([]);
});
