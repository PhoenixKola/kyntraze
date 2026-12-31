import { expect, test, type Page } from '@playwright/test';

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));
const enter = async (page: Page, url: string, button: string) => {
  await page.goto(url);
  await page.getByTestId(button).click({ timeout: 90_000 });
};

test('Arena: V lifts the core over a rival who stands in the way', async ({ page }) => {
  type Body = { x: number; y: number; z: number; vx: number; vy: number; vz: number; team: number; stagger: number };
  type W = Window & { __arena?: { session: { match: { phase: string; core: Body; players: Body[] } } } };
  await enter(page, '/?qa=1&unlock=all', 'arena-sport-button');
  await page.getByTestId('ar-quick').click();
  const start = page.getByTestId('ar-start');
  await expect(start.or(page.locator('.arh-dock')).first()).toBeVisible({ timeout: 60_000 });
  if (await start.count()) await start.click();
  await page.waitForFunction(() => (window as W).__arena?.session.match.phase === 'live', null, { timeout: 60_000 });
  const view = page.viewportSize()!;
  await page.mouse.move(view.width * 0.75, view.height * 0.5);
  await page.keyboard.down('d');
  await page.evaluate(() => {
    const m = (window as W).__arena!.session.match,
      me = m.players[0],
      rival = m.players.find(q => q.team !== me.team)!;
    m.players.forEach((q, i) => {
      if (i) Object.assign(q, { x: 2300, y: 100 + i * 90, resonance: 0 });
    });
    Object.assign(rival, { x: 1330, y: 675, vx: 0, vy: 0, stagger: 3, resonance: 0, abilT: 0, windT: 0, contactT: 0, dashT: 0, slideT: 0 });
    Object.assign(me, { x: 1160, y: 675, vx: 0, vy: 0 });
    Object.assign(m.core, { x: 1210, y: 675, vx: 0, vy: 0, z: 0, vz: 0 });
  });
  await page.waitForTimeout(120);
  await page.keyboard.press('v');
  await page.waitForFunction(
    () => {
      const c = (window as W).__arena!.session.match.core;
      return c.z > 0 && c.x > 1360;
    },
    null,
    { polling: 'raf', timeout: 5000 },
  );
  await page.keyboard.up('d');
});

test('Beasts: the log explains each move, keys choose commands, and the result shows without the map in between', async ({ page }) => {
  type W = Window & {
    __BS_QA__: { lead: (id: string, level: number) => Promise<void>; wild: (id: string, level: number) => void };
    seen: string[];
  };
  const t = (id: string) => page.getByTestId(id);
  await enter(page, '/?qa=1', 'beasts-button');
  await t('bs-new').click();
  await t('bs-name').fill('Tester');
  await t('bs-next').click();
  await t('starter-cinderling').click();
  await t('bs-start').click();
  await expect(t('bs-worldscreen')).toBeVisible({ timeout: 30_000 });
  await expect(async () => {
    if (await t('bs-dialogue').isVisible()) await t('bs-dialogue').click({ timeout: 500 });
    await expect(t('bs-dialogue')).toHaveCount(0, { timeout: 600 });
  }).toPass();
  await page.evaluate(async () => {
    const q = (window as unknown as W).__BS_QA__;
    await q.lead('cinderling', 26);
    q.wild('mossprig', 3);
  });
  await expect(t('bs-battle')).toBeVisible();
  const ready = () => page.waitForSelector('.bs-dock[data-ready], [data-testid="result-continue"]', { timeout: 30_000 });
  await ready();
  await page.keyboard.press('l');
  await expect(t('bs-log')).toBeVisible();
  await page.keyboard.press('b');
  await expect(t('bs-log-row').first()).toContainText(/braces|used/);
  await ready();
  await page.evaluate(() => {
    const w = window as unknown as W;
    w.seen = [];
    const has = (s: string) => !!document.querySelector(s);
    const tick = () => {
      w.seen.push(has('.bm-end') ? 'end' : has('[data-testid="bs-battle"]') ? 'battle' : 'world');
      requestAnimationFrame(tick);
    };
    tick();
  });
  for (let i = 0; i < 6 && !(await t('result-continue').count()); i++) {
    await page.keyboard.press('1');
    await expect(page.locator('.bs-dock[data-ready]')).toHaveCount(0);
    await ready();
  }
  await expect(t('result-continue')).toBeVisible();
  const seen = await page.evaluate(() => [...new Set((window as unknown as W).seen)]);
  expect(seen).toEqual(['battle', 'end']);
});

test('Tactics: the battle fills wide and small windows; options show every answer and keep the chosen one', async ({ page }) => {
  const t = (id: string) => page.getByTestId(id);
  await enter(page, '/?unlock=all', 'tactics-button');
  await t('tx-continue').click();
  await expect(t('tx-objective')).toContainText('The watch is kept', { timeout: 30_000 });
  await page.keyboard.press('Escape');
  await t('tx-tab-options').click();
  for (const [w, h] of [
    [640, 360],
    [1904, 906],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    for (const a of [
      'timing-standard',
      'timing-extended',
      'timing-auto',
      'difficulty-story',
      'pace-quick',
      'reduced-true',
      'tutorials-false',
    ]) {
      const tile = t(`tx-opt-${a}`);
      await tile.scrollIntoViewIfNeeded();
      expect(await tile.evaluate(e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight), `${a} at ${w}`).toBe(true);
    }
  }
  await t('tx-opt-timing-auto').click();
  await expect(t('tx-opt-timing-auto')).toHaveAttribute('aria-checked', 'true');
  await expect(t('tx-opt-timing-standard')).toHaveAttribute('aria-checked', 'false');
  await t('tx-to-title').click();
  await t('tx-tab-practice').click();
  await page.locator('[data-testid^="tx-card-"]').first().click();
  await t('tx-begin').click();
  await page.waitForSelector('[data-testid="tx-hud"][data-mode="command"]', { timeout: 60_000 });
  for (const [w, h] of [
    [1904, 906],
    [1000, 700],
    [640, 360],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await expect(async () => {
      const b = (await page.locator('.tx-canvas canvas').boundingBox())!;
      expect(b.width).toBeGreaterThanOrEqual(w - 2);
      expect(b.height).toBeGreaterThanOrEqual(h - 2);
    }).toPass({ timeout: 5000 });
  }
});

test('Convergence: a relic is dragged onto a unit by its body', async ({ page }) => {
  type Seat = { pieces: Record<number, object>; board: Record<number, number>; level: number };
  type W = Window & { __CV_MATCH__: { match: { seats: Seat[] }; refresh: () => void } };
  const t = (id: string) => page.getByTestId(id);
  await enter(page, '/?seed=11&qa=1', 'convergence-button');
  await t('cv-play').click();
  await t('cv-start').click();
  await expect(page.locator('[data-testid="cv-phase"][data-phase="prep"]')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-testid="cv-board-loading"]:not(.fade)')).toHaveCount(0, { timeout: 60_000 });
  await page.evaluate(async () => {
    const path = '/src/convergence/core/match.ts',
      core = (await import(/* @vite-ignore */ path)) as { grantRelic: (m: unknown, s: unknown, id: string) => void },
      h = (window as unknown as W).__CV_MATCH__,
      s = h.match.seats[0];
    s.level = 5;
    s.pieces[900] = { uid: 900, def: 'kai', rank: 1, gear: [] };
    s.board[45] = 900;
    core.grantRelic(h.match, s, 'bulwark_plate');
    h.refresh();
  });
  await expect(t('cv-inv-0')).toBeVisible();
  await page.waitForTimeout(900);
  const relic = (await t('cv-inv-0').boundingBox())!,
    cell = (await t('cv-cell-45').boundingBox())!;
  await page.mouse.move(relic.x + relic.width / 2, relic.y + relic.height / 2);
  await page.mouse.down();
  await page.mouse.move(relic.x + 60, relic.y + 60, { steps: 4 });
  await page.mouse.move(cell.x + cell.width / 2, cell.y - cell.height * 0.35, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(() => page.evaluate(() => ((window as unknown as W).__CV_MATCH__.match.seats[0].pieces[900] as { gear: string[] }).gear.length))
    .toBe(1);
});

test('Arena: X right as a shot arrives sends it back at the shooter', async ({ page }) => {
  type Body = { idx: number; x: number; y: number; vx: number; vy: number; z: number; vz: number; team: number; stagger: number };
  type M = {
    phase: string;
    tick: number;
    core: Body;
    players: Body[];
    touches: { p: number; team: number; tick: number; kind: number }[];
  };
  type W = Window & { __arena?: { session: { match: M } } };
  await enter(page, '/?qa=1&unlock=all', 'arena-sport-button');
  await page.getByTestId('ar-quick').click();
  const start = page.getByTestId('ar-start');
  await expect(start.or(page.locator('.arh-dock')).first()).toBeVisible({ timeout: 60_000 });
  if (await start.count()) await start.click();
  await page.waitForFunction(() => (window as W).__arena?.session.match.phase === 'live', null, { timeout: 60_000 });
  // the key goes down inside the page, on the frame the shot arrives, so a slow test machine cannot miss the moment
  const back = await page.evaluate(
    () =>
      new Promise<number>(done => {
        const m = (window as W).__arena!.session.match,
          me = m.players[0],
          rival = m.players.find(q => q.team !== me.team)!;
        m.players.forEach((q, i) => {
          if (i) Object.assign(q, { x: 1450, y: 100 + i * 90, stagger: 9 });
        });
        Object.assign(me, { x: 500, y: 450, vx: 0, vy: 0 });
        Object.assign(m.core, { x: 1000, y: 450, vx: -1300, vy: 0, z: 0, vz: 0 });
        m.touches.push({ p: rival.idx, team: rival.team, tick: m.tick, kind: 1 });
        const key = (type: string) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyX', key: 'x' }));
        let down = false,
          left = 600;
        const look = () => {
          const gap = m.core.x - me.x;
          if (!down && gap < 190) {
            down = true;
            key('keydown');
          }
          if (m.core.vx > 0 || --left < 0) {
            key('keyup');
            done(m.core.vx);
          } else requestAnimationFrame(look);
        };
        look();
      }),
  );
  expect(back).toBeGreaterThan(800);
});

test('Convergence: speeds sit side by side and everyone still standing moves on after the round', async ({ page }) => {
  type Piece = { uid: number; def: string; rank: number; gear: number[] };
  type W = Window & {
    __CV_MATCH__: {
      match: { seats: { level: number; pieces: Record<number, Piece>; board: Record<number, number> }[] };
      refresh: () => void;
    };
    __CV_QA__: { scene: { actors: Map<number, { alive: boolean; spr: { frame: { name: string } } }> } };
  };
  const t = (id: string) => page.getByTestId(id);
  await enter(page, '/?qa=1&seed=11', 'convergence-button');
  await t('cv-play').click();
  await t('cv-start').click();
  await expect(t('cv-phase')).toHaveAttribute('data-phase', 'prep', { timeout: 60_000 });
  await page.waitForFunction(() => !document.querySelector('[data-testid="cv-board-loading"]:not(.fade)'), null, { timeout: 60_000 });
  await page.evaluate(() => {
    const H = (window as unknown as W).__CV_MATCH__,
      s = H.match.seats[0];
    s.level = 6;
    ['aegis', 'flanker', 'bruiser', 'channeler', 'cantor', 'pursuer'].forEach((def, i) => {
      s.pieces[900 + i] = { uid: 900 + i, def, rank: 2, gear: [] };
      s.board[36 + i] = 900 + i;
    });
    H.refresh();
  });
  const row = page.locator('.cv-trow, .cv-thex').first();
  await row.hover();
  await expect(page.locator('.cv-tpop .cv-members .in').first()).toBeVisible();
  await t('cv-ready').click();
  await expect(t('cv-speed-1.5')).toBeVisible({ timeout: 30_000 });
  await t('cv-speed-2').click();
  await expect(t('cv-speed-2')).toHaveAttribute('aria-checked', 'true');
  await t('cv-ctl-skip').click();
  await expect(t('cv-result')).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(
    () => {
      const w = window as unknown as W & { seen?: Map<number, Set<string>> },
        on = [...w.__CV_QA__.scene.actors].filter(([, a]) => a.alive);
      w.seen ??= new Map();
      for (const [id, a] of on) w.seen.set(id, (w.seen.get(id) ?? new Set()).add(a.spr.frame.name));
      return on.length > 0 && on.every(([id]) => w.seen!.get(id)!.size > 2);
    },
    null,
    { timeout: 20_000 },
  );
});
