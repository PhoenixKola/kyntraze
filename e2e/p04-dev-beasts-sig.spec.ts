import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 closeout M6 film: every signature technique played for real by its owner (the player's lead), then a few used by a wild foe (mirrored
   direction). P04_SIGS=owner:move,... narrows the set. Evidence in test-results/p04-closeout/<run>/bs-sig/. */
type QA = { wild: (s: string, l: number) => Promise<void>; lead: (s: string, l: number) => Promise<void> };
const ALL =
  'solcrest:dawnfall_lance,tidemantle:tidal_bulwark,canopy_king:crown_of_briars,geodeback:fault_line,basaltusk:basalt_ram,stormsail:gale_edge,voltwing:static_storm,veilray:veilmist,thornweaver:thorn_web,pyreclaw:ashen_talons,nullmantis:null_fold,nocturne_bloom:nocturne_lull,solar_wyrmling_echo:helion_burst,ember_kit_echo:nine_tail_mirage,dawn_fledgling_echo:dawnsong,abyssal_warden_echo:wardens_anchor,orvath_echo:leviathan_coil,pulsemender:shared_heartbeat,cindermortar:falling_star,shardbrood:brood_burst,riftburrow:undermine,chainwarden:drag_to_dark,nullherald:last_toll';
const SIGS = (process.env.P04_SIGS ?? ALL).split(',').map(p => p.split(':') as [string, string]);
const FOE_SIDE = (process.env.P04_FOE_SIGS ?? 'orvath_echo,pyreclaw,veilray').split(',').filter(Boolean);
const [VW, VH] = (process.env.P04_VP ?? '1280x720').split('x').map(Number);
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
const calm = (page: Page) =>
  page
    .getByTestId('bs-worldscreen')
    .isVisible()
    .then(async v => v && (await page.locator('.bs-layer').count()) === 0 && !(await page.getByTestId('bs-dialogue').isVisible()))
    .catch(() => false);
const shots = async (page: Page, dir: string, tag: string) => {
  const t0 = Date.now();
  for (const ms of [150, 420, 700, 1000, 1400]) {
    const w = ms - (Date.now() - t0);
    if (w > 0) await page.waitForTimeout(w);
    await page.screenshot({ path: `${dir}/shot-${tag}-${ms}.png`, clip: { x: 0, y: 0, width: VW, height: Math.round(VH * 0.78) } });
  }
};
const leave = async (page: Page) => {
  for (
    let k = 0;
    k < 40 &&
    (await page
      .getByTestId('bs-battle')
      .isVisible()
      .catch(() => false));
    k++
  ) {
    if (
      await page
        .getByTestId('result-continue')
        .isVisible()
        .catch(() => false)
    )
      break;
    if (
      await page
        .getByTestId('act-flee')
        .isEnabled({ timeout: 300 })
        .catch(() => false)
    ) {
      await page.getByTestId('act-flee').click();
      await page.waitForTimeout(400);
      continue;
    }
    await page
      .locator('.bs-layer button')
      .first()
      .click({ timeout: 300 })
      .catch(() => undefined);
    await page.waitForTimeout(200);
  }
  for (let k = 0; k < 30 && !(await calm(page)); k++) {
    await talk(page);
    await page
      .getByTestId('result-continue')
      .or(page.locator('.bs-layer button').last())
      .first()
      .click({ timeout: 300 })
      .catch(() => undefined);
    await page.waitForTimeout(300);
  }
};

test('beasts signature techniques', async ({ browser }) => {
  test.setTimeout(1_500_000);
  const dir = `${p04RunDir()}/bs-sig`;
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, recordVideo: { dir, size: { width: VW, height: VH } } });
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
  for (let i = 0; i < 40 && !(await calm(page)); i++) {
    await talk(page);
    await page.waitForTimeout(300);
  }
  let i = 0,
    done = false;
  const marks: Record<string, number> = {},
    seen: Record<string, boolean> = {};
  const loop = (async () => {
    while (!done) await page.screenshot({ path: `${dir}/f-${String(i++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 74 });
  })();
  for (const [owner, move] of SIGS) {
    await page.evaluate(([s]) => (window as unknown as { __BS_QA__: QA }).__BS_QA__.lead(s, 50), [owner]);
    await page.evaluate(() => (window as unknown as { __BS_QA__: QA }).__BS_QA__.wild('geodeback', 50));
    await expect(page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
    if (
      await page
        .getByTestId('bs-echo-reveal')
        .isVisible()
        .catch(() => false)
    )
      await expect(page.getByTestId('bs-echo-reveal')).toBeHidden({ timeout: 8000 });
    await expect(page.locator('[data-testid^="move-"]:not([disabled])').first()).toBeVisible({ timeout: 15000 });
    const card = page.locator('.bs-move', { has: page.locator('em', { hasText: 'SIGNATURE' }) });
    await expect(card).toBeEnabled({ timeout: 15000 });
    marks[move] = i;
    await card.click();
    const fx = () =>
      page
        .locator(`.fx-sig.sig-${move}`)
        .first()
        .waitFor({ state: 'attached', timeout: 14000 })
        .then(() => true)
        .catch(() => false);
    seen[move] = await fx();
    if (
      !seen[move] &&
      (await expect(card)
        .toBeEnabled({ timeout: 15000 })
        .then(() => true)
        .catch(() => false))
    ) {
      await card.click();
      seen[move] = await fx();
    } // a charged technique strikes on the following turn
    if (seen[move]) await shots(page, dir, move);
    await page.waitForTimeout(3600);
    await leave(page);
  }
  for (const s of FOE_SIDE) {
    await page.evaluate(() => (window as unknown as { __BS_QA__: QA }).__BS_QA__.lead('geodeback', 50));
    await page.evaluate(x => (window as unknown as { __BS_QA__: QA }).__BS_QA__.wild(x, 50), s);
    await expect(page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
    marks[`foe:${s}`] = i;
    let got = false;
    for (
      let t = 0;
      t < 12 &&
      !got &&
      (await page
        .getByTestId('bs-battle')
        .isVisible()
        .catch(() => false));
      t++
    ) {
      if (
        await expect(page.getByTestId('act-brace'))
          .toBeEnabled({ timeout: 15000 })
          .then(() => true)
          .catch(() => false)
      )
        await page.getByTestId('act-brace').click();
      else break;
      got = await page
        .locator('.fx-sig')
        .first()
        .waitFor({ state: 'attached', timeout: 5000 })
        .then(() => true)
        .catch(() => false);
      if (got) await shots(page, dir, `foe-${s}`);
      if (got) await page.waitForTimeout(3600);
    }
    seen[`foe:${s}`] = got;
    await leave(page);
  }
  done = true;
  await loop;
  report('bs-sig.json', { frames: i, marks, seen, errors });
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${dir}/bs-sig.webm`);
  await v?.delete();
  for (const [, m] of SIGS) expect(seen[m], m).toBe(true);
  expect(errors).toEqual([]);
});
