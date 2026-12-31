import { expect, test, type Page } from '@playwright/test';

interface Hand {
  iid: number;
  card: string;
}
interface Table {
  __LG_QA__: {
    ctl: {
      canAct: boolean;
      view: {
        phase: string;
        players: { hand: Hand[]; units: ({ iid: number } | null)[] }[];
      };
      act(a: unknown): string | null;
    };
  };
}
test.beforeEach(({ page }) => page.setDefaultTimeout(30_000));
const act = async (page: Page, kind: 'recall' | 'choir' | 'attack' | 'pass') => {
  await page.waitForFunction(() => (window as unknown as Table).__LG_QA__?.ctl.canAct, null, { timeout: 30_000 });
  const why = await page.evaluate(k => {
    const { ctl } = (window as unknown as Table).__LG_QA__,
      [me, foe] = ctl.view.players,
      card = (id: string) => me.hand.find(c => c.card === id)!.iid;
    if (k === 'recall') return ctl.act({ type: 'play', side: 0, card: card('n_recall'), targets: [`u:${foe.units[0]!.iid}`] });
    if (k === 'choir') return ctl.act({ type: 'play', side: 0, card: card('sora_choir'), slot: me.units.findIndex(u => !u) });
    if (k === 'attack') return ctl.act({ type: 'attack', side: 0, attackers: me.units.flatMap(u => (u ? [u.iid] : [])) });
    return ctl.act({ type: 'pass', side: 0 });
  }, kind);
  expect(why).toBeNull();
};
test('Legends: a table that has to be won this round', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/?qa=1');
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-puzzles-open').click();
  await page.getByTestId('lg-puzzle-open_door').click();
  const ready = page.locator('[data-testid="lg-duel"][data-ready="1"]');
  await ready.waitFor({ timeout: 60_000 });
  await page.getByTestId('lg-puzzle-hint').click();
  await expect(page.getByTestId('lg-puzzle-hint-text')).toBeVisible();
  // attacking at once is blocked, and the round is gone
  await act(page, 'attack');
  await page.waitForFunction(
    () => {
      const c = (window as unknown as Table).__LG_QA__.ctl;
      if (c.canAct && c.view.phase === 'window') c.act({ type: 'pass', side: 0 });
      return document.querySelector('[data-testid="lg-result"]');
    },
    null,
    { timeout: 30_000, polling: 300 },
  );
  await expect(page.getByTestId('lg-result')).toHaveAttribute('data-outcome', 'lost');
  await page.getByTestId('lg-puzzle-replay').click();
  await expect(page.getByTestId('lg-result')).toHaveCount(0);
  await ready.waitFor({ timeout: 60_000 });
  await act(page, 'recall');
  await page.waitForFunction(
    () => {
      const c = (window as unknown as Table).__LG_QA__.ctl;
      if (c.canAct && c.view.phase === 'window') c.act({ type: 'pass', side: 0 });
      return c.canAct && c.view.phase === 'main' && !c.view.players[1].units[0];
    },
    null,
    { timeout: 30_000, polling: 300 },
  );
  await act(page, 'choir');
  await act(page, 'attack');
  await page.waitForFunction(
    () => {
      const c = (window as unknown as Table).__LG_QA__.ctl;
      if (c.canAct && c.view.phase === 'window') c.act({ type: 'pass', side: 0 });
      return document.querySelector('[data-testid="lg-result"]');
    },
    null,
    { timeout: 30_000, polling: 300 },
  );
  await expect(page.getByTestId('lg-result')).toHaveAttribute('data-outcome', 'won');
  if (process.env.SHOTS) await page.waitForTimeout(2500).then(() => page.screenshot({ path: `${process.env.SHOTS}/puz-won.png` }));
  await page.getByTestId('lg-puzzle-leave').click();
  await expect(page.getByTestId('lg-puzzles')).toContainText('1 of 14 solved');
});
const shot = async (page: Page, name: string) => {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(900);
  for (const [width, height] of [
    [1366, 768],
    [640, 360],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${process.env.SHOTS}/${name}-${height}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
};
test('Beasts: a rare colour is met and marked, and the tower is climbed apart from the journey', async ({ page }) => {
  test.setTimeout(150_000);
  type W = {
    __BS_QA__: {
      journal(): { team: { hp: number }[]; tower: { best: number } };
      lead(s: string, n: number): Promise<void>;
      wild(s: string, n: number, rare?: boolean): Promise<void>;
    };
  };
  await page.goto('/?unlock=all');
  await page.getByTestId('beasts-button').click();
  await page.getByTestId('bs-atlas-home').click();
  await page.getByTestId('tab-species').click();
  await page.getByTestId('dex-tidemantle').click();
  await page.getByTestId('dex-rare').click();
  await expect(page.getByTestId('dex-rare')).toHaveAttribute('aria-pressed', 'true');
  await shot(page, 'bst-dex');
  await page.getByTestId('journal-close').click();
  await page.evaluate(() => (window as unknown as W).__BS_QA__.wild('zephyrlet', 12, true));
  await expect(page.getByTestId('foe-plate').getByRole('img', { name: 'Rare colour' })).toBeVisible();
  await expect(page.getByTestId('bs-line')).toContainText('in a rare colour');
  await page.goto('/?unlock=all');
  await page.getByTestId('beasts-button').click();
  await expect(page.getByTestId('bs-tower-open')).toContainText('Best: floor 20');
  await page.getByTestId('bs-tower-open').click();
  await shot(page, 'bst-tower');
  const before = await page.evaluate(() => (window as unknown as W).__BS_QA__.journal().team.map(c => c.hp));
  await page.getByTestId('tower-fight').click();
  const next = page.getByTestId('tower-next'),
    dock = page.locator('.bs-dock[data-ready]'),
    pick = page.getByRole('dialog', { name: 'Choose your next creature' });
  for (let i = 0; i < 40; i++) {
    await dock.or(next).or(pick).first().waitFor({ timeout: 30_000 });
    if (await next.count()) break;
    if (await pick.count()) {
      await pick.locator('button:enabled').first().click();
      await page.waitForTimeout(200);
      continue;
    }
    await page.keyboard.press('4');
    await page.keyboard.press('3');
    await page.waitForTimeout(200);
  }
  await expect(next).toContainText('On to floor 2');
  await shot(page, 'bst-floor');
  await page.getByTestId('tower-read').click();
  await expect(page.getByTestId('tower-fight')).toContainText('Fight floor 2');
  expect(await page.evaluate(() => (window as unknown as W).__BS_QA__.journal().team.map(c => c.hp))).toEqual(before);
  await page.getByTestId('tower-stop').click();
  await page.getByTestId('tower-stop-yes').click();
  await expect(page.getByTestId('tower-fight')).toContainText('Start the climb');
});
test('Tactics: a gauntlet carries health and gear from fight to fight', async ({ page }) => {
  test.setTimeout(170_000);
  interface Actor {
    id: string;
    side: string;
    defId: string;
    hp: number;
    ko: boolean;
    maxHp: number;
  }
  interface Q {
    __TX_QA__: {
      ctl: {
        mode: string;
        state: { active: string; actors: Actor[] };
        choose(c: { ability: string; target?: string }): string | null;
      };
    };
  }
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await shot(page, 'tx-title');
  await page.getByTestId('tx-tab-gauntlet').click();
  await shot(page, 'tx-gaunt-start');
  await page.getByTestId('tx-gauntlet-start').click();
  await page.getByTestId('tx-hero-sora').click();
  await page.getByTestId('tx-begin').click();
  const wait = (m: string) =>
    page.waitForFunction(x => (window as unknown as Q).__TX_QA__?.ctl.mode === x, m, { timeout: 60_000, polling: 200 });
  await wait('command');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tx-pausemenu')).toBeVisible();
  await expect(page.getByTestId('tx-restart')).toHaveCount(0);
  await page.getByTestId('tx-tomenu').click();
  await expect(page.getByTestId('tx-tab-gauntlet')).toContainText('Gauntlet');
  await page.getByTestId('tx-tab-gauntlet').click();
  await shot(page, 'tx-gaunt-ready');
  await page.getByTestId('tx-gauntlet-fight').click();
  await wait('command');
  // one blow is enough for each foe, and one hero is left with half its health
  await page.waitForFunction(
    () => {
      const c = (window as unknown as Q).__TX_QA__.ctl;
      if (c.mode === 'command') {
        for (const a of c.state.actors)
          a.hp = a.side === 'enemy' ? Math.min(a.hp, 1) : a.defId === 'sora' ? Math.round(a.maxHp / 2) : a.maxHp;
        const me = c.state.actors.find(a => a.id === c.state.active)!;
        for (const foe of c.state.actors.filter(a => a.side === 'enemy' && !a.ko))
          if (!c.choose({ ability: `${me.defId}_attack0`, target: foe.id })) break;
      }
      return c.mode === 'over';
    },
    null,
    { timeout: 90_000, polling: 200 },
  );
  await expect(page.getByTestId('tx-results')).toContainText('Fight 1');
  await shot(page, 'tx-gaunt-won');
  await page.getByTestId('tx-gauntlet-next').click();
  await expect(page.getByTestId('tx-gauntlet-best')).toContainText('1 fight');
  await shot(page, 'tx-gaunt-offer');
  await page.keyboard.press('1');
  await expect(page.getByTestId('tx-gauntlet-gear').locator('li')).toHaveCount(1);
  await expect(page.getByTestId('tx-gauntlet-fight')).toContainText('Fight 2');
  await shot(page, 'tx-gaunt-next');
  await page.getByTestId('tx-gauntlet-stop').click();
  await page.getByTestId('tx-gauntlet-stop-yes').click();
  await expect(page.getByTestId('tx-gauntlet-start')).toBeVisible();
  await expect(page.getByTestId('tx-gauntlet-best')).toContainText('1 fight');
});
test('Convergence: a short tournament has twelve rounds and is still short when continued', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-play').click();
  await expect(page.getByTestId('cv-length-full')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('cv-length-short').click();
  await shot(page, 'cv-setup');
  await page.getByTestId('cv-start').click();
  await expect(page.getByTestId('cv-phase')).toContainText('/ 12', { timeout: 60_000 });
  await expect(page.getByTestId('cv-clock')).toHaveText(/0:[0-3]\d/);
  await shot(page, 'cv-short');
  await page.getByTestId('cv-leave').click();
  await page.getByTestId('cv-leave-yes').click();
  await page.getByTestId('cv-resume-run').click();
  await expect(page.getByTestId('cv-phase')).toContainText('/ 12', { timeout: 60_000 });
});

test('Rush: the practice room measures a build and leads back to the runners', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?unlock=all&seed=7');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('practice-room').click();
  await expect(page.getByTestId('practice-meter')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('practice-dps')).not.toHaveText('0', { timeout: 20_000 });
  await page.keyboard.press('t');
  await expect(page.getByTestId('practice-setup')).toBeVisible();
  await page.getByTestId('practice-form-2').click();
  await expect(page.getByTestId('practice-form-2')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('practice-targets-group').click();
  await page.getByTestId('practice-legend-solar_rupture').click();
  // the legend brought its cards; without one of them it is gone again
  await expect(page.getByTestId('practice-legend-solar_rupture')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('practice-less-afterburn').click();
  await expect(page.getByTestId('practice-legend-solar_rupture')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('practice-setup')).toHaveCount(0);
  await expect(page.getByTestId('practice-meter')).toContainText('Cometheart');
  await page.keyboard.press('Escape');
  await page.getByTestId('pause-setup').click();
  await page.getByTestId('practice-clear').click();
  await expect(page.getByTestId('practice-less-widelance')).toBeDisabled();
  await page.getByTestId('practice-go').click();
  await page.getByTestId('practice-leave').click();
  await expect(page.getByTestId('hero-select')).toBeVisible();
});
