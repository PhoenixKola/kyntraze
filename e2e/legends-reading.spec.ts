import { test, expect, type Page } from '@playwright/test';
/* Reading the duel: every card can be opened, a move can be taken back, the log says what each step did, and no word leaves its place. */
type Ctl = { state: Record<string, any>; load: (s: unknown) => void; act: (a: unknown) => unknown; canAct: boolean; log: string[] };
type Q = { ctl: Ctl; legalActions: (s: unknown, side: number) => Record<string, any>[] };
declare const window: { __LG_QA__: Q };

async function table(page: Page, w = 1280, h = 720) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/?seed=31&unlock=all&qa=1');
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-duel-open').click();
  await page.getByTestId('lg-deck-kai').click();
  await page.getByTestId('lg-start').click();
  await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 60000 });
  await page.getByTestId('lg-mulligan-ok').click();
  await page.waitForSelector('[data-testid="lg-duel"][data-ready="1"]', { timeout: 120000 });
  await page.evaluate(() => {
    const { ctl } = window.__LG_QA__,
      s = structuredClone(ctl.state);
    let iid = s.nextId + 50;
    const unit = (card: string, owner: number, slot: number) => ({
      ...{ iid: ++iid, card, owner, slot, damage: 0, atk: 0, hp: 0, roundAtk: 0, roundHp: 0, keywords: {}, exhausted: false },
      ...{ relic: null, marks: {}, guard: 0, form: 0, overdrive: false, progress: {}, hurtBy: [], uses: {} },
    });
    s.players[0].units = [unit('kai_champion', 0, 0), null, null, null, null];
    s.players[1].units = [null, unit('sora_regent', 1, 1), null, null, null];
    s.players[0].hand = ['kai_circuit', 'kai_lance'].map(card => ({ iid: ++iid, card }));
    s.players[1].field = { iid: ++iid, card: 'sora_observatory' };
    Object.assign(s.players[0], { energy: 10, maxEnergy: 10, reserve: 0 });
    Object.assign(s, { nextId: iid + 1, revision: s.revision + 100, round: 6, phase: 'main', priority: 0, token: 0, tokenUsed: false });
    Object.assign(s, { initiator: 0, mainPasses: 0, stack: [], attack: null });
    ctl.load(s);
  });
}
const play = (page: Page, card: string) =>
  page.evaluate(card => {
    const { ctl, legalActions } = window.__LG_QA__,
      iid = ctl.state.players[0].hand.find((x: { card: string }) => x.card === card).iid;
    ctl.act(legalActions(ctl.state, 0).find(a => a.type === 'play' && a.card === iid));
  }, card);
const mine = (page: Page) => page.waitForFunction(() => window.__LG_QA__.ctl.canAct, null, { timeout: 60000 });

test('a unit, a field and a row of the deck list all open the full card, and Escape closes only the card', async ({ page }) => {
  test.setTimeout(180_000);
  await table(page);
  const look = page.getByTestId('lg-look');
  await page.getByTestId('lg-unit-1-1').click();
  await expect(look).toContainText('Paradox Regent');
  await page.keyboard.press('Escape');
  await expect(look).toHaveCount(0);
  await page.getByTestId('lg-field-1').click();
  await expect(look).toContainText('Eventide Observatory');
  await page.getByTestId('lg-look-x').click();
  await page.getByTestId('lg-deck-0').click();
  await page.locator('[data-testid^="lg-pile-card-"]').first().click();
  await expect(look).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(look).toHaveCount(0);
  await expect(page.locator('[data-testid^="lg-pile-card-"]').first()).toBeVisible();
});

test('an opened field covers its side, and taking the move back closes it and returns the card', async ({ page }) => {
  test.setTimeout(180_000);
  await table(page);
  await expect(page.getByTestId('lg-realm-1')).toBeVisible();
  await expect(page.getByTestId('lg-realm-0')).toHaveCount(0);
  await expect(page.getByTestId('lg-take-back')).toHaveCount(0);
  await play(page, 'kai_circuit');
  await expect(page.getByTestId('lg-realm-0')).toBeVisible();
  await mine(page);
  await expect(page.getByTestId('lg-take-back')).toContainText('3');
  await page.keyboard.press('u');
  await expect(page.getByTestId('lg-realm-0')).toHaveCount(0);
  await expect(page.getByTestId('lg-hand-kai_circuit')).toBeVisible();
  await play(page, 'kai_circuit');
  await mine(page);
  await expect(page.getByTestId('lg-take-back')).toContainText('2');
});

test('the log shows the card, its target and the health it took', async ({ page }) => {
  test.setTimeout(180_000);
  await table(page, 960, 540);
  await play(page, 'kai_lance');
  await mine(page);
  await page.getByTestId('lg-history-open').click();
  const step = page.locator('.lg-log .step', { hasText: 'Fracture Lance' });
  await expect(step).toContainText('You cast Fracture Lance on enemy Paradox Regent');
  await expect(step.locator('.facts')).toContainText(/Enemy Paradox Regent\s*7\s*→/);
  await step.locator('button.pic').first().click();
  await expect(page.getByTestId('lg-look')).toContainText('Fracture Lance');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('lg-history')).toBeVisible();
});

for (const [w, h] of [
  [1280, 720],
  [960, 540],
  [640, 360],
] as const)
  test(`names stay inside the form strip at ${w}x${h}`, async ({ page }) => {
    test.setTimeout(180_000);
    await table(page, w, h);
    await page.getByTestId('lg-unit-0-0').click();
    await expect(page.locator('.lm-strip button')).toHaveCount(6);
    await page.waitForTimeout(700); // the tiles rise into place
    const out = await page.locator('.lm-strip button').evaluateAll(tiles =>
      tiles.flatMap(t => {
        const a = t.getBoundingClientRect();
        return [...t.querySelectorAll('b, small')]
          .filter(x => x.getClientRects().length)
          .filter(x => {
            const r = document.createRange();
            r.selectNodeContents(x);
            const c = r.getBoundingClientRect();
            return c.left < a.left || c.right > a.right || c.top < a.top || c.bottom > a.bottom;
          })
          .map(x => x.textContent);
      }),
    );
    expect(out).toEqual([]);
  });

test('the end of a duel is announced inside the window', async ({ page }) => {
  test.setTimeout(180_000);
  await table(page, 640, 360);
  await page.evaluate(() => window.__LG_QA__.ctl.act({ type: 'concede', side: 0 }));
  const words = page.getByTestId('lg-finale').locator('b');
  await expect(words).toHaveText('Defeat', { timeout: 30000 });
  const b = (await words.boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(640);
});
