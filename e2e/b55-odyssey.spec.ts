import { test, expect, type Page } from '@playwright/test';
/** B55 Fracture Odyssey, driven through the real UI with the dev-only ?qa=1 state hook for the combat itself (objectives are completed by moving the fighter / clearing the guardian in the live sim; everything else is real UI and real renderer). */
type Od = {
  stage: string;
  ix: number;
  node: { arena: string; kind: string };
  obj: {
    phase: string;
    family: string;
    anchors: { x: number; y: number }[];
    active: number;
    order: number[];
    next: number;
    beacon: { x: number; y: number } | null;
    route: { x: number; y: number }[];
    gate: { x: number; y: number } | null;
    ids: number[];
    guardianId: number;
  };
  exit: { x: number; y: number; open: boolean } | null;
  decision: { kind: string } | null;
};
const qa = <T>(page: Page, fn: (w: { sim: () => unknown }) => T) => page.evaluate(`(${fn.toString()})(window.__KYNT_QA__)`) as Promise<T>;
const state = (page: Page) =>
  qa(page, w => {
    const s = w.sim() as { phase: string; time: number; odyssey: Od; arenaId: string };
    const o = s.odyssey;
    return {
      phase: s.phase,
      time: s.time,
      arena: s.arenaId,
      stage: o.stage,
      ix: o.ix,
      kind: o.node.kind,
      family: o.obj.family,
      op: o.obj.phase,
      decision: o.decision?.kind ?? null,
    };
  });
/** completes the current stage's objective + guardian in the live sim, then walks into the exit portal */
async function clearStage(page: Page, shots?: string) {
  for (let i = 0; i < 160; i++) {
    const st = await state(page);
    if (process.env.B55_DEBUG) console.log(i, JSON.stringify(st));
    if (st.stage === 'exit_prompt') return;
    if (st.phase === 'upgrade') {
      const pick = page.locator('[data-testid^="upgrade-"], [data-testid^="asc-"]:not([data-testid="asc-picker"])').first();
      let ok = false;
      if (await pick.count())
        ok = await pick.click({ timeout: 2500 }).then(
          () => true,
          () => false,
        );
      if (!ok)
        await qa(page, w => {
          const sim = (
              w as unknown as {
                scene: () => {
                  simulation: {
                    state: { upgradeOffers: string[]; b22: { relicOffer?: string[]; branchOffer?: { a: string } } };
                    chooseUpgrade: (id: string) => void;
                    chooseRelic: (id: string) => void;
                    chooseBranch: (id: string) => void;
                  };
                };
              }
            ).scene().simulation,
            s = sim.state;
          if (s.upgradeOffers[0]) sim.chooseUpgrade(s.upgradeOffers[0]);
          else if (s.b22.relicOffer) sim.chooseRelic(s.b22.relicOffer[0]);
          else if (s.b22.branchOffer) sim.chooseBranch(s.b22.branchOffer.a);
        });
      await page.waitForTimeout(150);
      continue;
    }
    // fast-forward the live simulation: act like a player would (walk to the objective, fell the guardian), then step 0.5 s per call
    await qa(page, w => {
      const scene = (w as unknown as { scene: () => { simulation: { step: (dt: number, i: object) => void } } }).scene(),
        sim = scene.simulation,
        idle = { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false };
      const s = (
        w as unknown as {
          sim: () => {
            player: { x: number; y: number; hp: number; maxHp: number; invulnerable: number };
            spawnTimer: number;
            enemies: {
              id: number;
              kind: string;
              hp: number;
              ai?: { invuln: boolean; exposed: boolean };
              part?: unknown;
              ex?: Record<string, number>;
              mode: string;
            }[];
            odyssey: Od;
            phase: string;
          };
        }
      ).sim();
      for (let k = 0; k < 30 && s.phase !== 'upgrade' && s.odyssey.stage !== 'exit_prompt'; k++) {
        const o = s.odyssey,
          p = s.player;
        p.invulnerable = 5;
        p.hp = p.maxHp;
        s.spawnTimer = Math.max(s.spawnTimer, 6);
        const go = (t: { x: number; y: number } | null) => {
          if (t) {
            p.x = t.x;
            p.y = t.y;
          }
        };
        if (o.stage === 'exit_open' && o.exit) go(o.exit);
        else if (o.stage === 'combat') {
          if (o.obj.phase === 'explore') {
            if (o.obj.family === 'relay') go(o.obj.anchors[o.obj.active]);
            else if (o.obj.family === 'seal') go(o.obj.anchors[o.obj.order[o.obj.next]]);
            else if (o.obj.family === 'escort') go(o.obj.beacon);
            else for (const e of s.enemies) if (o.obj.ids.includes(e.id)) e.hp = 0;
          } else if (o.obj.phase === 'gate') go(o.obj.gate);
          else if (o.obj.phase === 'guardian') {
            const b = s.enemies.find(e => e.id === o.obj.guardianId);
            if (b) {
              b.hp = Math.min(b.hp, 1);
              if (b.ai) {
                b.ai.invuln = false;
                b.ai.exposed = true;
              }
              b.mode = 'move';
              for (const x of s.enemies) if (x.part) x.hp = 0;
              b.ex = b.ex ?? {};
              b.ex.shield = 0;
              b.ex.open = 99;
              (w as unknown as { killBoss: (k: string) => void }).killBoss(b.kind);
            }
          }
        }
        for (let t = 0; t < 30; t++) sim.step(1 / 60, idle);
      }
    });
    if (shots && i === 6) await page.screenshot({ path: `test-results/${shots}-combat.png` });
    await page.waitForTimeout(80);
  }
  throw new Error('stage never reached the exit prompt');
}
test('B55 journey: mode tile, stage swap, sanctuary, vote, finale (1920x1080)', async ({ page }) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on('pageerror', e => {
    errors.push(String(e));
    if (process.env.B55_DEBUG) console.log('PAGEERROR', String((e as Error).stack).slice(0, 900));
  });
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.addInitScript(() => localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: 'kai', settings: {} })));
  await page.goto('/?seed=9&qa=1');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId('mode-odyssey').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/b55-mode-1920.png' });
  await page.getByTestId('mode-confirm').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(900);
  await expect(page.getByTestId('ody-hud')).toBeVisible();
  await page.screenshot({ path: 'test-results/b55-hud-1920.png' });
  for (let stage = 0; stage < 3; stage++) {
    await clearStage(page, `b55-s${stage}`);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `test-results/b55-exitwait-s${stage}.png` });
    await expect(page.getByTestId('ody-exit')).toBeVisible();
    await page.screenshot({ path: `test-results/b55-exit-s${stage}.png` });
    await page.getByTestId('ody-depart').click();
    await expect(page.getByTestId('ody-sanctuary')).toBeVisible();
    await page.screenshot({ path: `test-results/b55-sanct-s${stage}.png` });
    await page.locator('[data-testid^="ody-choice-0-"]').first().click();
    await expect(page.getByTestId('ody-route')).toBeVisible();
    await page.screenshot({ path: `test-results/b55-route-s${stage}.png` });
    await page.locator('[data-testid^="ody-route-"]').first().click();
    await page
      .waitForFunction(
        `(window.__KYNT_QA__.sim().odyssey.stage === 'transferring') || (window.__KYNT_QA__.sim().odyssey.stage === 'combat')`,
        undefined,
        { timeout: 20000 },
      )
      .catch(() => undefined);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `test-results/b55-travel-s${stage}.png` });
    await page.waitForFunction(`window.__KYNT_QA__.sim().odyssey.stage === 'combat'`, undefined, { timeout: 40000 });
    await page.waitForTimeout(500);
    const st = await state(page);
    expect(st.ix).toBe(stage + 1);
    expect(st.phase).toBe('running');
  }
  const fin = await state(page);
  expect(fin.kind).toBe('finale');
  await page.screenshot({ path: 'test-results/b55-finale-start.png' });
  await clearStage(page, 'b55-finale').catch(() => undefined);
  await page.waitForFunction(`window.__KYNT_QA__.sim().phase === 'victory'`, undefined, { timeout: 30000 }).catch(() => undefined);
  await page.waitForTimeout(6000);
  await page.screenshot({ path: 'test-results/b55-results.png' });
  expect(errors.filter(e => !/favicon|ResizeObserver/.test(e))).toEqual([]);
});
