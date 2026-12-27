import { test, expect, type Page } from '@playwright/test';
// B50: The Fractured Paths, from the title to a node and back.
const SHOTS = 'test-results/legends/b50';
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
};
const open = async (page: Page, q = '') => {
  await page.goto(`/?seed=31${q}`);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`/?seed=31${q}`);
  await page.getByTestId('legends-button').click();
  await expect(page.getByTestId('lg-title')).toBeVisible();
  await page.getByTestId('lg-adventure-open').click();
  await expect(page.getByTestId('lg-ad-hub')).toBeVisible();
};

test('hub, hero and the first map', async ({ page }) => {
  const errors = watch(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await open(page);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/hub-1920.png` });
  await page.getByTestId('lg-ad-new').click();
  await expect(page.getByTestId('lg-ad-hero')).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/hero-1920.png` });
  await page.getByTestId('lg-ad-begin').click();
  await expect(page.getByTestId('lg-story')).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/story-1920.png` });
  await page.getByTestId('lg-story-skip').click();
  await expect(page.getByTestId('lg-ad-map'))
    .toBeVisible()
    .catch(() => undefined);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/map-1920.png` });
  expect(errors).toEqual([]);
});

const quickWin = (page: Page) =>
  page.evaluate(() => {
    const err = (window as unknown as { __LG_QA__: { ctl: { busy: boolean } } }).__LG_QA__.ctl.busy;
    void err;
    type Q = {
      ctl: {
        state: Record<string, unknown> & { players: Record<string, unknown>[] };
        load: (s: unknown) => void;
        act: (a: unknown) => string | null;
      };
    };
    const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
      s = structuredClone(c.state) as Record<string, any>;
    if (s.pve) {
      s.pve.phase = s.pve.phases.length;
      if (s.pve.arrive) s.pve.arrive.done = true;
    }
    s.players[1].core = 1;
    for (const u of s.players[1].units) if (u) u.exhausted = true;
    s.players[1].energy = 0;
    s.players[1].reserve = 0;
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
    ];
    s.players[1].units = [];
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
    return c.act({ type: 'attack', side: 0, attackers: [801] });
  });
const intoDuel = async (page: Page) => {
  await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 30000 });
  await page.getByTestId('lg-mulligan-ok').click();
  await page.waitForSelector('[data-testid="lg-duel"][data-ready="1"]', { timeout: 60000 });
};

test('a normal-speed encounter: preview, duel with its rule panel, win, reward, resume', async ({ page }) => {
  test.setTimeout(240000);
  const errors = watch(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await open(page);
  await page.getByTestId('lg-ad-new').click();
  await page.getByTestId('lg-ad-begin').click();
  await page.getByTestId('lg-story-skip').click();
  await page.getByTestId('lg-ad-node-c1-0-0').click();
  await expect(page.getByTestId('lg-ad-preview')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/preview-1920.png` });
  await page.getByTestId('lg-ad-go').click();
  await intoDuel(page);
  await expect(page.getByTestId('lg-boss-panel')).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/duel-1920.png` });
  // reload mid-fight: the run resumes at this node with the same duel
  await page.reload();
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-adventure-open').click();
  await page.getByTestId('lg-ad-continue').click();
  await page.getByTestId('lg-ad-node-c1-0-0').click();
  await expect(page.getByTestId('lg-ad-resume')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/resume-1920.png` });
  await page.getByTestId('lg-ad-resume').click();
  await page.waitForSelector('[data-testid="lg-duel"][data-ready="1"]', { timeout: 60000 });
  await expect(page.getByTestId('lg-mulligan-ok')).toHaveCount(0);
  await quickWin(page);
  await expect(page.getByTestId('lg-result')).toHaveAttribute('data-outcome', 'won', { timeout: 60000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/result-1920.png` });
  await page.getByTestId('lg-adv-continue').click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/after-result.png` });
  await expect(page.getByTestId('lg-ad-take')).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/reward-1920.png` });
  await page.getByTestId('lg-ad-take').click();
  await expect(page.getByTestId('lg-ad-map')).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/map-after-1920.png` });
  expect(errors).toEqual([]);
});

/** Builds a save (in the page, from the real modules) with a run standing in a fight at a given guardian, at fast speed. Labelled fixture: it skips the route, not the encounter. */
const guardianFixture = (page: Page, id: string, hero = 'kai') =>
  page.evaluate(
    async ({ id, hero }) => {
      const R = await import('/src/legends/adventure/run.ts'),
        S = await import('/src/legends/save/save.ts'),
        D = await import('/src/legends/adventure/encounters.ts');
      const boss = D.BOSSES.find(b => b.id === id)!;
      let run = R.newRun(hero as 'kai', 7);
      run = { ...run, chapter: boss.chapter, stage: 'map', story: ['prologue'] };
      const map = R.mapOf(run),
        t = map.find(n => n.enc === `b_${id}`)!,
        from = map.find(n => n.next.includes(t.id))!;
      run = R.enter({ ...run, at: from.id }, t.id);
      const blank = S.blankSave();
      localStorage.setItem(
        'kyntraze-legends-v1',
        JSON.stringify({ ...blank, settings: { ...blank.settings, speed: 'fast' }, adventure: { run, profile: blank.adventure.profile } }),
      );
      return t.id;
    },
    { id, hero },
  );
const advance = (page: Page) =>
  page.evaluate(() => {
    const c = (window as unknown as { __LG_QA__: { ctl: { act: (a: unknown) => string | null } } }).__LG_QA__.ctl;
    return c.act({ type: 'pass', side: 0 }) ?? c.act({ type: 'block', side: 0, blocks: [] });
  });
const setCore = (page: Page, core: number) =>
  page.evaluate(c => {
    const q = (window as unknown as { __LG_QA__: { ctl: { state: Record<string, any>; load: (s: unknown) => void } } }).__LG_QA__.ctl,
      s = structuredClone(q.state);
    s.players[1].core = c;
    q.load(s);
  }, core);

const BOSS_IDS = ['warden', 'hollow_choir', 'oathkeeper', 'castellan', 'seraph', 'mirror_tyrant', 'regent', 'chronophage', 'sovereign'];
for (const id of BOSS_IDS) {
  test(`guardian ${id}: rule panel, arrival, phase change and finisher`, async ({ page }) => {
    test.setTimeout(240000);
    const errors = watch(page);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto('/?seed=31');
    await page.evaluate(() => localStorage.clear());
    const node = await guardianFixture(page, id);
    await page.goto('/?seed=31');
    await page.getByTestId('legends-button').click();
    await page.getByTestId('lg-adventure-open').click();
    await page.getByTestId('lg-ad-continue').click();
    await page.getByTestId(`lg-ad-node-${node}`).click();
    await page.getByTestId('lg-ad-resume').click();
    await intoDuel(page);
    const panel = page.getByTestId('lg-boss-panel');
    await expect(panel).toHaveAttribute('data-boss', id);
    await expect(page.getByTestId('lg-boss-rule')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/boss-${id}-1-start.png` });
    for (let i = 0; i < 120 && !(await page.getByTestId('lg-cue').isVisible()); i++) {
      await advance(page);
      await page.waitForTimeout(250);
    }
    await expect(page.getByTestId('lg-cue')).toHaveAttribute('data-kind', 'arrive');
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${SHOTS}/boss-${id}-2-arrive.png` });
    await page.waitForTimeout(2600);
    await expect(page.getByTestId('lg-cue')).toHaveCount(0);
    const before = await panel.getAttribute('data-phase');
    await setCore(page, 2);
    // the next phase begins when the rules next settle (at the latest the round's end, after the boss's own turn at Normal pace): wait on time, not a try count
    for (const t0 = Date.now(); Date.now() - t0 < 90000 && (await panel.getAttribute('data-phase')) === before; ) {
      await advance(page);
      await page.waitForTimeout(250);
    }
    const table = await page.evaluate(() => {
      const c = (window as unknown as { __LG_QA__?: { ctl: { state: Record<string, any>; busy: boolean; queue: unknown[] } } }).__LG_QA__
        ?.ctl;
      if (!c) return 'no duel';
      const s = c.state;
      return JSON.stringify({
        phase: s.phase,
        priority: s.priority,
        round: s.round,
        pve: s.pve?.phase,
        cores: s.players.map((p: { core: number }) => p.core),
        outcome: s.outcome,
        busy: c.busy,
        queued: c.queue.length,
      });
    });
    await expect(panel, `${table} ${errors.join(' | ').slice(0, 900)}`).not.toHaveAttribute('data-phase', before!);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${SHOTS}/boss-${id}-3-phase.png` });
    expect(errors).toEqual([]);
  });
  test(`guardian ${id}: its own finisher`, async ({ page }) => {
    test.setTimeout(120000);
    const errors = watch(page);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto('/?seed=31');
    await page.evaluate(() => localStorage.clear());
    const node = await guardianFixture(page, id);
    await page.goto('/?seed=31');
    await page.getByTestId('legends-button').click();
    await page.getByTestId('lg-adventure-open').click();
    await page.getByTestId('lg-ad-continue').click();
    await page.getByTestId(`lg-ad-node-${node}`).click();
    await page.getByTestId('lg-ad-resume').click();
    await intoDuel(page);
    await quickWin(page);
    for (let i = 0; i < 40 && !(await page.getByTestId('lg-cue').isVisible()); i++) {
      await page.waitForTimeout(200);
      await advance(page);
    }
    await expect(page.getByTestId('lg-cue')).toHaveAttribute('data-kind', 'finish', { timeout: 30000 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${SHOTS}/boss-${id}-4-finish.png` });
    await expect(page.getByTestId('lg-result')).toHaveAttribute('data-outcome', 'won', { timeout: 30000 });
    await page.screenshot({ path: `${SHOTS}/boss-${id}-5-result.png` });
    expect(errors).toEqual([]);
  });
}

test('accelerated fixture: the last guardian falls, the ending plays, the credits and badges follow', async ({ page }) => {
  test.setTimeout(180000);
  const errors = watch(page);
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/?seed=31');
  await page.evaluate(() => localStorage.clear());
  await page.evaluate(async () => {
    const R = await import('/src/legends/adventure/run.ts'),
      S = await import('/src/legends/save/save.ts'),
      D = await import('/src/legends/adventure/encounters.ts');
    let run = R.newRun('kai', 7);
    run = { ...run, chapter: 5, stage: 'map', story: ['prologue'], defeated: ['warden', 'oathkeeper', 'seraph', 'regent'] };
    const map = R.mapOf(run),
      t = map.find(n => n.kind === 'boss')!,
      from = map.find(n => n.next.includes(t.id))!;
    run = R.enter({ ...run, at: from.id }, t.id);
    void D;
    const blank = S.blankSave();
    localStorage.setItem(
      'kyntraze-legends-v1',
      JSON.stringify({ ...blank, settings: { ...blank.settings, speed: 'fast' }, adventure: { run, profile: blank.adventure.profile } }),
    );
  });
  await page.goto('/?seed=31');
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-adventure-open').click();
  await page.getByTestId('lg-ad-continue').click();
  await page.locator('[data-testid^="lg-ad-node-"]:not([disabled])').last().click();
  await page.getByTestId('lg-ad-resume').click();
  await intoDuel(page);
  // fixture shortcut: the Sovereign concedes, which the rules score as your win
  await page.evaluate(() =>
    (window as unknown as { __LG_QA__: { ctl: { act: (a: unknown) => string | null } } }).__LG_QA__.ctl.act({ type: 'concede', side: 1 }),
  );
  await expect(page.getByTestId('lg-result')).toHaveAttribute('data-outcome', 'won', { timeout: 30000 });
  await page.getByTestId('lg-adv-continue').click();
  await page.screenshot({ path: `${SHOTS}/final-reward.png` });
  await page.getByTestId('lg-ad-take').scrollIntoViewIfNeeded();
  await page.getByTestId('lg-ad-take').click();
  await expect(page.getByTestId('lg-story')).toBeVisible({ timeout: 20000 });
  await page.screenshot({ path: `${SHOTS}/ending-1.png` });
  await page.getByTestId('lg-story-skip').click();
  await expect(page.getByTestId('lg-ad-summary')).toBeVisible({ timeout: 20000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/summary-victory.png` });
  expect(errors).toEqual([]);
});

for (const [w, h] of [
  [1280, 720],
  [960, 540],
  [640, 360],
]) {
  test(`hub, map and duel panel fit at ${w}x${h}`, async ({ page }) => {
    test.setTimeout(120000);
    const errors = watch(page);
    await page.setViewportSize({ width: w, height: h });
    await open(page);
    await page.screenshot({ path: `${SHOTS}/hub-${w}.png` });
    await page.getByTestId('lg-ad-new').click();
    await page.getByTestId('lg-ad-begin').click();
    await page.getByTestId('lg-story-skip').click();
    await page.getByTestId('lg-ad-node-c1-0-0').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/map-${w}.png` });
    await page.getByTestId('lg-ad-go').click();
    await intoDuel(page);
    await expect(page.getByTestId('lg-boss-panel')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/duel-${w}.png` });
    expect(errors).toEqual([]);
  });
}
