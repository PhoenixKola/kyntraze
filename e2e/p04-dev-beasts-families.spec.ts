import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 closeout M6 film: the ordinary (non-signature) techniques by family. Each group puts four real moves on the lead and uses each once in a
   real battle; every move-family effect and status mark that appears is recorded from the DOM. Evidence in test-results/p04-closeout/<run>/bs-fam/. */
type QA = { lead: (s: string, l: number, m?: string[]) => Promise<void>; wild: (s: string, l: number) => void };
const GROUPS: [string, string[]][] = [
  ['cinderling', ['flame_wheel', 'smolder', 'ember_dart', 'bolster']],
  ['dewfin', ['tide_crash', 'rill_barrier', 'dew_mend', 'undertow']],
  ['mossprig', ['thorn_lash', 'bramble_snare', 'sap_drain', 'regrowth']],
  ['shardmole', ['crag_slam', 'bulwark_shell', 'shard_barrage', 'tremor']],
  ['zephyrlet', ['gust_cut', 'squall_veil', 'tailwind', 'chain_bolt']],
  ['riftmite', ['shade_claw', 'dread_whisper', 'umbra_snare', 'hollow_pulse']],
  ['flintusk', ['strike', 'heavy', 'clear', 'breath']],
].filter(([s]) => !process.env.P04_FAM || process.env.P04_FAM.split(',').includes(s as string)) as [string, string[]][];
const VW = Number(process.env.P04_VP?.split('x')[0] ?? 1280),
  VH = Number(process.env.P04_VP?.split('x')[1] ?? 720);
const talk = async (page: Page) => {
  for (
    let i = 0;
    i < 40 &&
    (await page
      .getByTestId('bs-dialogue')
      .isVisible()
      .catch(() => false));
    i++
  ) {
    await page.getByTestId('bs-dialogue').click();
    await page.waitForTimeout(180);
  }
};
const calm = (page: Page) =>
  page
    .getByTestId('bs-worldscreen')
    .isVisible()
    .then(async v => v && (await page.locator('.bs-layer, .bs-evo').count()) === 0 && !(await page.getByTestId('bs-dialogue').isVisible()))
    .catch(() => false);
const leave = async (page: Page) => {
  for (
    let t = 0;
    t < 40 &&
    (await page
      .getByTestId('bs-battle')
      .isVisible()
      .catch(() => false));
    t++
  ) {
    if (
      await page
        .getByTestId('act-flee')
        .isEnabled()
        .catch(() => false)
    )
      await page
        .getByTestId('act-flee')
        .click()
        .catch(() => undefined);
    await page
      .locator('.bs-layer button')
      .first()
      .click({ timeout: 300 })
      .catch(() => undefined);
    await page.waitForTimeout(400);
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

test('beasts move families', async ({ browser }) => {
  test.setTimeout(1_500_000);
  const dir = `${p04RunDir()}/bs-fam`;
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, recordVideo: { dir, size: { width: VW, height: VH } } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    const w = window as unknown as { __famSeen: string[]; __famLog: [string, number][] };
    w.__famSeen = [];
    w.__famLog = [];
    new MutationObserver(ms => {
      for (const m of ms)
        for (const nd of m.addedNodes)
          if (nd instanceof HTMLElement && nd.classList.contains('fx-fam')) {
            const k = [...nd.classList].filter(c => /^(fam|a|s)-/.test(c)).join(' ');
            w.__famLog.push([k + ' ' + (nd.getAttribute('style') ?? ''), Date.now()]);
            if (!w.__famSeen.includes(k)) w.__famSeen.push(k);
          }
    }).observe(document, { childList: true, subtree: true });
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
    used: Record<string, boolean> = {};
  const times: number[] = [];
  const loop = (async () => {
    while (!done) {
      times.push(Date.now());
      await page.screenshot({ path: `${dir}/f-${String(i++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 74 });
    }
  })();
  for (const [lead, moves] of GROUPS) {
    await page.evaluate(([s, m]) => (window as unknown as { __BS_QA__: QA }).__BS_QA__.lead(s as string, 50, m as string[]), [
      lead,
      moves,
    ] as const);
    await page.evaluate(() => (window as unknown as { __BS_QA__: QA }).__BS_QA__.wild('geodeback', 50));
    await expect(page.getByTestId('bs-battle')).toBeVisible({ timeout: 20000 });
    for (let k = 0; k < moves.length; k++) {
      const card = page.getByTestId(`move-${k}`);
      for (
        let b = 0;
        b < 3 &&
        (await page
          .getByTestId('bs-battle')
          .isVisible()
          .catch(() => false));
        b++
      ) {
        if (
          !(await expect(page.getByTestId('act-brace'))
            .toBeEnabled({ timeout: 20000 })
            .then(() => true)
            .catch(() => false))
        )
          break;
        if (await card.isEnabled()) {
          marks[moves[k]] = i;
          await card.click();
          used[moves[k]] = true;
          break;
        }
        await page.getByTestId('act-brace').click();
      }
      await page.waitForTimeout(2600);
      await page
        .locator('[data-testid^="pick-"]:not([disabled])')
        .first()
        .click({ timeout: 500 })
        .catch(() => undefined);
    }
    await leave(page);
  }
  done = true;
  await loop;
  const seen = await page.evaluate(() => (window as unknown as { __famSeen: string[] }).__famSeen),
    log = await page.evaluate(() => (window as unknown as { __famLog: [string, number][] }).__famLog);
  report('bs-fam.json', { frames: i, marks, used, seen, errors, log: log.map(([k, t]) => [k, times.findIndex(x => x >= t)]) });
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${dir}/bs-fam.webm`);
  await v?.delete();
  for (const f of ['fam-rush', 'fam-hex', 'fam-mark', 'fam-ward', 'fam-guard', 'fam-drain', 'fam-surge', 'fam-sap'])
    expect(
      seen.some(s => s.startsWith(f)),
      f,
    ).toBe(true);
  expect(errors).toEqual([]);
});
