import { test, expect, type Page } from '@playwright/test';
// B47 showpieces. The QA hook only lays out the table; each card is then really played and the opponent answers on its own.
type Unit = Record<string, unknown>;
type Q = {
  ctl: {
    state: { players: Record<string, unknown>[] } & Record<string, unknown>;
    load: (s: unknown) => void;
    act: (a: unknown) => string | null;
  };
  game: { loop: { actualFps: number } };
};
const SHOTS = 'test-results/legends/b47';
const ready = (page: Page) =>
  page.waitForSelector('[data-testid="lg-duel"][data-ready="1"], [data-testid="lg-result"]', { timeout: 90000 });

async function table(page: Page, mine: (string | null)[], theirs: (string | null)[], hand: string[], theirCore = 25) {
  await page.evaluate(
    ([mine, theirs, hand, theirCore]) => {
      const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
        s = structuredClone(c.state);
      let iid = 700;
      const unit = (card: string, owner: number, slot: number): Unit => ({
        iid: ++iid,
        card,
        owner,
        slot,
        damage: 0,
        atk: 0,
        hp: card === 'n_mimic' ? 20 : 0,
        roundAtk: 0,
        roundHp: 0,
        keywords: {},
        exhausted: false,
        relic: null,
        marks: {},
        guard: 0,
        form: 0,
        overdrive: false,
        progress: {},
        hurtBy: [],
        uses: {},
      });
      [mine, theirs].forEach((row, side) =>
        Object.assign(s.players[side], {
          energy: side ? 0 : 10,
          maxEnergy: 10,
          reserve: 0,
          fused: null,
          field: null,
          hand: side ? [] : (hand as string[]).map(card => ({ iid: ++iid, card })),
          units: [0, 1, 2, 3, 4].map(slot => ((row as (string | null)[])[slot] ? unit((row as string[])[slot], side, slot) : null)),
        }),
      );
      s.players[1].core = theirCore;
      Object.assign(s, {
        revision: (s.revision as number) + 100,
        round: 6,
        phase: 'main',
        priority: 0,
        token: 0,
        tokenUsed: false,
        initiator: 0,
        stack: [],
        attack: null,
        outcome: null,
      });
      c.load(s);
    },
    [mine, theirs, hand, theirCore] as const,
  );
  await page.waitForTimeout(900);
}
/** plays the first hand card, targeting the first enemy, and photographs the sequence on the way */
async function cast(page: Page, name: string, shots: number[], target = true) {
  await page.evaluate(target => {
    const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
      p = c.state.players,
      card = (p[0].hand as { iid: number }[])[0].iid,
      foe = (p[1].units as ({ iid: number } | null)[]).find(Boolean)!;
    const why = c.act({ type: 'play', side: 0, card, targets: target ? [`u:${foe.iid}`] : [] });
    if (why) throw new Error(why);
  }, target);
  let at = 0;
  for (const ms of shots) {
    await page.waitForTimeout(ms - at);
    at = ms;
    await page.screenshot({ path: `${SHOTS}/${name}-${ms}.png` });
  }
  await ready(page);
}

test('showpieces, a pair attack, boss arrival and the ending play without errors', async ({ browser, baseURL }) => {
  test.setTimeout(240000);
  const context = await browser.newContext({
      baseURL,
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: 'test-results/pw/video', size: { width: 1280, height: 720 } },
    }),
    page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' || m.text().includes('[legends]')) errors.push(m.text());
  });
  page.on('response', r => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  await page.goto('/?seed=31');
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-duel-open').click();
  await page.getByTestId('lg-deck-kai').click();
  await page.getByTestId('lg-start').click();
  await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 30000 });
  await page.getByTestId('lg-mulligan-ok').click();
  await ready(page);
  await expect(page.locator('[data-arena="table_kai"]')).toHaveCount(1);
  const foes = ['n_mimic', 'n_mimic', 'n_mimic', null, null];
  await table(page, ['kai_champion', null, null, null, null], foes, ['kai_cannon']);
  await cast(page, 'cannon', [900, 2000, 2700]);
  await table(page, ['kai_champion', 'ren_champion', null, null, null], foes, ['kai_dragonfall']);
  await cast(page, 'pair', [1000, 2300, 3000]);
  await table(page, ['vex_champion', null, null, null, null], foes, ['vex_horizon'], 25);
  await cast(page, 'horizon', [900, 2100, 2600], false);
  await expect(page.locator('.lg-canvas.front')).toHaveCount(0);
  await table(page, ['kai_champion', null, null, null, null], foes, ['n_sovereign']);
  await page.evaluate(() => {
    const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
      card = (c.state.players[0].hand as { iid: number }[])[0].iid;
    c.state.players[0].energy = 10;
    const why = c.act({ type: 'play', side: 0, card, slot: 2, targets: [] });
    if (why) throw new Error(why);
  });
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `${SHOTS}/boss.png` });
  await ready(page);
  await table(
    page,
    ['kai_castellan', 'kai_seraph', 'ren_warden', 'vex_keeper', 'n_chrono'],
    ['sora_regent', 'sora_choir', 'vex_tyrant', 'n_sovereign', 'kai_champion'],
    [],
  );
  await page.waitForTimeout(2500);
  const fps = await page.evaluate(() => (window as unknown as { __LG_QA__: Q }).__LG_QA__.game.loop.actualFps);
  console.log(`full board of creatures: ${fps.toFixed(0)} fps (headless)`);
  await page.screenshot({ path: `${SHOTS}/full-board.png` });
  await table(page, ['kai_champion', null, null, null, null], [null, null, null, null, null], [], 2);
  await page.evaluate(() => {
    const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl;
    c.act({ type: 'attack', side: 0, attackers: [(c.state.players[0].units as { iid: number }[])[0].iid] });
  });
  await page.waitForTimeout(3600);
  await page.screenshot({ path: `${SHOTS}/ending.png` });
  await expect(page.getByTestId('lg-result')).toHaveAttribute('data-outcome', 'won', { timeout: 30000 });
  // three rematches leave one canvas and no errors
  for (let i = 0; i < 3; i++) {
    await page.getByTestId('lg-rematch').click();
    await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 30000 });
    await expect(page.locator('canvas')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await page.getByTestId('lg-concede').click();
    await page.getByTestId('lg-concede').click();
    await expect(page.getByTestId('lg-result')).toBeVisible({ timeout: 30000 });
  }
  await page.getByTestId('lg-to-title').click();
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(errors).toEqual([]);
  const video = page.video();
  await context.close();
  await video?.saveAs(`${SHOTS}/showpieces.webm`);
});
