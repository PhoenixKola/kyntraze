import { test, expect, type Page } from '@playwright/test';
// B48: browse, craft, build and share a deck, duel with it, get paid, and keep Rush and Tactics untouched.
const SHOTS = 'test-results/legends/b48';
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('response', r => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
};
const hub = async (page: Page) => {
  await page.goto('/?seed=31');
  await page.getByTestId('legends-button').click();
  await expect(page.getByTestId('lg-title')).toBeVisible();
};

test('collection to deck to duel to reward', async ({ page }) => {
  test.setTimeout(150000);
  const errors = watch(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/?legacy=1');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('kyntraze-b00-v1', 'rush-bytes');
    localStorage.setItem('kyntraze-tactics-v1', 'tactics-bytes');
  });
  await hub(page);
  await page.getByTestId('lg-library-open').click();
  await expect(page.getByTestId('lg-collected')).toHaveText('104'); // five starters since B66 (Astra's 24 joined the 80)
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/cards-1920.png` });
  // find an unowned card, inspect and craft it
  await page.getByTestId('lg-search').fill('Breaker Edge');
  await page.getByTestId('lg-card-n_edge').click();
  await expect(page.getByTestId('lg-owned')).toContainText('0 of 2');
  await page.getByTestId('lg-craft').click();
  await expect(page.getByTestId('lg-owned')).toContainText('1 of 2');
  await expect(page.getByTestId('lg-shards')).toContainText('80');
  await page.getByTestId('lg-inspector-x').click();
  await page.getByTestId('lg-f-reset').click();
  await expect(page.getByTestId('lg-page')).toContainText('144 cards'); // 6 allegiances x 24 deckable cards
  await page.getByTestId('lg-search').fill('Kai, Kinetic');
  await page.getByTestId('lg-card-kai_champion').click();
  await expect(page.getByTestId('lg-chain-kai_od')).toBeAttached();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/inspector-1920.png` });
  await page.keyboard.press('Tab');
  await page.getByTestId('lg-inspector-x').click();
  // copy a starter, edit it, save it
  await page.getByTestId('lg-tab-decks').click();
  await page.getByTestId('lg-copy-kai').click();
  await page.getByTestId('lg-preset-edit').click();
  await expect(page.getByTestId('lg-editor-status')).toContainText('30/30');
  await page.getByTestId('lg-remove-n_aegis').click();
  await expect(page.getByTestId('lg-editor-status')).toContainText('29/30');
  await page.getByTestId('lg-add-n_edge').click();
  await expect(page.getByTestId('lg-editor-status')).toContainText('Ready to duel');
  await page.getByTestId('lg-side-ren').click();
  await page.getByTestId('lg-side-kai').click();
  await expect(page.getByTestId('lg-remove-invalid')).toBeVisible();
  await page.getByTestId('lg-side-kai').click();
  await expect(page.getByTestId('lg-remove-invalid')).toHaveCount(0);
  await page.getByTestId('lg-editor-name').fill('Test Vanguard');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/editor-1920.png` });
  await page.getByTestId('lg-editor-save').click();
  await page.getByTestId('lg-preset-share').click();
  const code = await page.getByTestId('lg-code-out').inputValue();
  expect(code.startsWith('KZL1.')).toBe(true);
  await page.getByTestId('lg-code-in').fill('KZL1.garbage');
  await page.getByTestId('lg-code-import').click();
  await expect(page.getByTestId('lg-deck-note')).toContainText('damaged');
  await page.getByTestId('lg-code-in').fill(code);
  await page.getByTestId('lg-code-import').click();
  await expect(page.locator('[data-testid^="lg-preset-p"]')).toHaveCount(2);
  await page.getByTestId('lg-tab-milestones').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/milestones-1920.png` });
  await page.getByTestId('lg-library-back').click();
  // duel with the new deck; the QA hook only brings the enemy Core to its last points
  await page.getByTestId('lg-duel-open').click();
  await page.getByTestId('lg-dtab-mine').click();
  await page.locator('[data-testid^="lg-deck-p"]').first().click();
  await page.getByTestId('lg-start').click();
  await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 30000 });
  await page.getByTestId('lg-mulligan-ok').click();
  await page.waitForSelector('[data-testid="lg-duel"][data-ready="1"]', { timeout: 60000 });
  await page.evaluate(() => {
    type Q = {
      ctl: {
        state: Record<string, unknown> & { players: Record<string, unknown>[] };
        load: (s: unknown) => void;
        act: (a: unknown) => string | null;
      };
    };
    const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
      s = structuredClone(c.state);
    s.players[0].units = [
      {
        iid: 801,
        card: 'n_walker',
        owner: 0,
        slot: 0,
        damage: 0,
        atk: 0,
        hp: 0,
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
      },
      null,
      null,
      null,
      null,
    ];
    s.players[1].units = [null, null, null, null, null];
    s.players[1].core = 1;
    s.players[1].hand = [];
    Object.assign(s, {
      revision: 900,
      round: 5,
      phase: 'main',
      priority: 0,
      token: 0,
      tokenUsed: false,
      initiator: 0,
      stack: [],
      attack: null,
    });
    c.load(s);
    c.act({ type: 'attack', side: 0, attackers: [801] });
  });
  await expect(page.getByTestId('lg-result')).toHaveAttribute('data-outcome', 'won', { timeout: 60000 });
  await expect(page.getByTestId('lg-rewards')).toContainText('+30 Echo Shards');
  await expect(page.getByTestId('lg-rewards')).toContainText('First victory');
  await page.screenshot({ path: `${SHOTS}/reward.png` });
  await page.getByTestId('lg-to-title').click();
  await page.reload();
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-library-open').click();
  await expect(page.getByTestId('lg-shards')).toContainText('110');
  await expect(page.getByTestId('lg-collected')).toHaveText('109'); // 104 starter + the crafted card + the First victory cards
  expect(await page.evaluate(() => [localStorage.getItem('kyntraze-b00-v1'), localStorage.getItem('kyntraze-tactics-v1')])).toEqual([
    'rush-bytes',
    'tactics-bytes',
  ]);
  expect(errors).toEqual([]);
});

for (const [w, h] of [
  [960, 540],
  [640, 360],
]) {
  test(`library and builder fit at ${w}x${h}, keyboard back works`, async ({ page }) => {
    const errors = watch(page);
    await page.setViewportSize({ width: w, height: h });
    await hub(page);
    await page.getByTestId('lg-library-open').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/cards-${w}.png` });
    for (const id of ['lg-library-back', 'lg-tab-decks', 'lg-next']) await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
    await page.getByTestId('lg-tab-decks').click();
    await page.getByTestId('lg-deck-new').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/editor-${w}.png` });
    for (const id of ['lg-editor-save', 'lg-editor-status', 'lg-library-back'])
      await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
    await page.getByTestId('lg-library-back').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('lg-decklist')).toBeVisible();
    await page.getByTestId('lg-library-back').click();
    await page.getByTestId('lg-options-open').click();
    await page.getByTestId('lg-optab-profile').click();
    await page.getByTestId('lg-profile-export').scrollIntoViewIfNeeded();
    await page.getByTestId('lg-profile-export').click();
    expect(await page.getByTestId('lg-profile-text').inputValue()).toContain('"v":4');
    expect(errors).toEqual([]);
  });
}
