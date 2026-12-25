import { test, expect, type Page } from '@playwright/test';
import { p02RunDir, report } from './p02-run';
/* P02 B3 solo: the real Odyssey road offers the rival detour, the vote takes the road into the rival's realm, the rival falls once, the detour settles and the
   journey resumes on the road it left. Labelled QA (?qa=1): each stage's objective and guardian are completed in the live sim by the B55 helper below (moving
   the fighter, felling the guardian through the real boss-defeat path), and the rival offer is opened directly (normally the first resonance fragment of a
   journey whose seed offers a rival opens it). Everything else is the real UI and the real renderer at normal speed. */
test.use({ video: 'on', actionTimeout: 30_000, viewport: { width: 1280, height: 720 } });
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
    if (shots && i === 6) await page.screenshot({ path: `${p02RunDir()}/${shots}-combat.png` });
    await page.waitForTimeout(80);
  }
  throw new Error('stage never reached the exit prompt');
}
const od = <T>(page: Page, body: string) =>
  page.evaluate(`(() => { const s = window.__KYNT_QA__.sim(), o = s.odyssey; ${body} })()`) as Promise<T>;

test('Odyssey solo: the rival detour is offered on the real road, chosen by vote, fought once, settled, and the journey resumes', async ({
  page,
}) => {
  test.setTimeout(400_000);
  const e: string[] = [],
    miss: string[] = [];
  page.on('pageerror', x => e.push(String(x).slice(0, 300)));
  page.on('console', m => {
    if (m.type() === 'error' && !/favicon/.test(m.text())) e.push(m.text().slice(0, 300));
  });
  page.on('response', r => {
    const ty = r.request().resourceType(),
      ct = r.headers()['content-type'] ?? '';
    if (r.status() >= 400 || (ty === 'image' && r.status() !== 304 && !ct.startsWith('image/'))) miss.push(`${r.status()} ${r.url()}`);
  });
  await page.addInitScript(() => localStorage.setItem('kyntraze-b00-v1-qa', JSON.stringify({ version: 1, hero: 'kai', settings: {} })));
  await page.goto('/?seed=9&qa=1');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('mode-open').click();
  await page.getByTestId('mode-odyssey').click();
  await page.getByTestId('mode-confirm').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.waitForTimeout(900);
  await clearStage(page, 'ody-s0');
  await expect(page.getByTestId('ody-exit')).toBeVisible();
  const rival = await od<string>(page, 'o.rival.offered = true; return o.rival.id;'); // labelled: the offer a fragment would open
  await page.getByTestId('ody-depart').click();
  await expect(page.getByTestId('ody-sanctuary')).toBeVisible();
  await page.locator('[data-testid^="ody-choice-0-"]').first().click();
  await expect(page.getByTestId('ody-route')).toBeVisible();
  const offered = page.getByTestId(`ody-route-rival-${rival}`);
  await expect(offered).toBeVisible();
  const roadBefore = await page.locator('[data-testid^="ody-route-"]').evaluateAll(l => l.map(x => x.getAttribute('data-testid')));
  await page.screenshot({ path: `${p02RunDir()}/ody-route-offer.png` });
  await offered.click();
  await page.waitForFunction(`window.__KYNT_QA__.sim().odyssey.stage === 'combat'`, undefined, { timeout: 40000 });
  await page.waitForTimeout(1500);
  const inRival = await od<{ kind: string; guardian: string; arena: string }>(
    page,
    'return { kind: o.node.kind, guardian: o.node.guardian, arena: s.arenaId };',
  );
  await page.screenshot({ path: `${p02RunDir()}/ody-rival-realm.png` });
  await expect(page.getByTestId('ody-hud')).toContainText('Rival Duel');
  await expect(page.getByTestId('ody-hud')).not.toContainText('Hidden Archive');
  await clearStage(page, 'ody-rival');
  await page.screenshot({ path: `${p02RunDir()}/ody-rival-down.png` });
  const settled = await od<{ done: boolean; discoveries: string[]; guardians: number }>(
    page,
    'return { done: o.rival.done, discoveries: o.discoveries.filter(d => d.startsWith("rival:")), guardians: o.guardians.length };',
  );
  const screens: string[] = []; // the real sequence after the detour, whichever screens the journey shows
  for (
    let i = 0;
    i < 40 &&
    !(await page
      .getByTestId('ody-route')
      .isVisible()
      .catch(() => false));
    i++
  ) {
    if (
      await page
        .getByTestId('ody-exit')
        .isVisible()
        .catch(() => false)
    ) {
      screens.push('exit');
      await page.getByTestId('ody-depart').click();
    } else if (
      await page
        .getByTestId('ody-sanctuary')
        .isVisible()
        .catch(() => false)
    ) {
      screens.push('sanctuary');
      await page.locator('[data-testid^="ody-choice-0-"]').first().click();
    }
    await page.waitForTimeout(500);
  }
  await expect(page.getByTestId('ody-route')).toBeVisible();
  screens.push('route');
  const roadAfter = await page.locator('[data-testid^="ody-route-"]').evaluateAll(l => l.map(x => x.getAttribute('data-testid')));
  await page.screenshot({ path: `${p02RunDir()}/ody-route-after.png` });
  await page.locator('[data-testid^="ody-route-"]').first().click();
  await page.waitForFunction(`window.__KYNT_QA__.sim().odyssey.stage === 'combat'`, undefined, { timeout: 40000 });
  await page.waitForTimeout(800);
  const resumed = await od<{ kind: string; ix: number; phase: string }>(page, 'return { kind: o.node.kind, ix: o.ix, phase: s.phase };');
  await page.screenshot({ path: `${p02RunDir()}/ody-resumed.png` });
  report('odyssey-solo.json', { rival, roadBefore, inRival, settled, screens, roadAfter, resumed, errors: e, missing: miss });
  expect(inRival).toMatchObject({ kind: 'secret', guardian: rival });
  expect(settled.done).toBe(true);
  expect(settled.discoveries.filter(d => d === `rival:${rival}`)).toHaveLength(1);
  expect(roadAfter.some(x => x!.includes('rival'))).toBe(false);
  expect(resumed.kind).toBe('primary');
  expect(resumed.phase).toBe('running');
  expect(e).toEqual([]);
  expect(miss).toEqual([]);
});
