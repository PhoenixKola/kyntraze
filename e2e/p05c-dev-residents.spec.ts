import { expect, test, type Page } from '@playwright/test';
import { renameSync } from 'node:fs';
import { report, shotDir } from './p05c-run';
/** P05 closeout C2: the avatar's gait states from real keyboard input (start, walk, sprint, settle, idle, greet) in every facing, a host's greet/look/talk
 *  and the dialogue controls, the Sanctuary's articulated visitors (preview store), the companion follow, and the Bond Sanctuary inspector at 1280 and 640. */
type Pt = [number, number];

async function city(page: Page, url = '/?qa=1') {
  await page.goto(url);
  await page.getByTestId('nexus-city-button').click();
  await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]');
  const dlg = page.getByTestId('dialogue');
  if (
    await dlg.waitFor({ timeout: 4000 }).then(
      () => true,
      () => false,
    )
  ) {
    const skip = page.getByTestId('dialogue-close');
    await ((await skip.count()) ? skip : page.getByTestId('dialogue-next')).click();
    await dlg.waitFor({ state: 'detached', timeout: 3000 }).catch(() => page.getByTestId('dialogue-next').click());
  }
  await page.waitForTimeout(400);
}
async function go(page: Page, space: string, anchor: string) {
  await page.evaluate(([s, a]) => window.__nexus!.goto(s, a), [space, anchor]);
  await expect.poll(() => page.evaluate(() => window.__nexus!.state().space), { timeout: 15000 }).toBe(space);
  await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]');
  await page.waitForTimeout(1200);
}
const st = (page: Page) => page.evaluate(() => window.__nexus!.state());
async function walkTo(page: Page, to: Pt, near = 34, maxMs = 9000, sprint = false) {
  const held = new Set<string>(),
    t0 = Date.now();
  let d = Infinity,
    best = Infinity,
    gain = Date.now();
  if (sprint) await page.keyboard.down('Shift');
  while (Date.now() - t0 < maxMs) {
    const [x, y] = (await st(page)).pos,
      dx = to[0] - x,
      dy = to[1] - y;
    d = Math.hypot(dx, dy);
    if (d < near) break;
    if (d < best - 2) {
      best = d;
      gain = Date.now();
    } else if (Date.now() - gain > 1500) break;
    const want = new Set<string>();
    if (Math.abs(dx) > near * 0.5) want.add(dx > 0 ? 'd' : 'a');
    if (Math.abs(dy) > near * 0.5) want.add(dy > 0 ? 's' : 'w');
    for (const k of [...held])
      if (!want.has(k)) {
        await page.keyboard.up(k);
        held.delete(k);
      }
    for (const k of want)
      if (!held.has(k)) {
        await page.keyboard.down(k);
        held.add(k);
      }
    await page.waitForTimeout(40);
  }
  for (const k of held) await page.keyboard.up(k);
  if (sprint) await page.keyboard.up('Shift');
  return d;
}
/** a close crop around a world point (the avatar by default) */
async function crop(page: Page, dir: string, name: string, at?: Pt, w = 260, h = 300) {
  const p = at ?? (await st(page)).pos,
    [sx, sy] = await page.evaluate(q => window.__nexus!.rt.toScreen(q), p);
  await page.screenshot({
    path: `${dir}/${name}.png`,
    clip: { x: Math.max(0, sx - w / 2), y: Math.max(0, sy - h + 40), width: w, height: h },
  });
}

test('C2 avatar gait from real input, every facing', async ({ page }) => {
  const dir = shotDir('c2', 'gait'),
    errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  await city(page);
  await go(page, 'tactics', 'from_plaza');
  const seen: Record<string, Set<string>> = {},
    log: unknown[] = [];
  const sample = async (label: string, ms: number) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const s = await st(page);
      (seen[label] ??= new Set()).add(`${s.motion.pose.clip}:${s.motion.pose.state}`);
      await page.waitForTimeout(30);
    }
  };
  for (const [key, face] of [
    ['d', 'east'],
    ['s', 'south'],
    ['a', 'west'],
    ['w', 'north'],
  ] as const) {
    // each facing starts from the open middle of the district, so no wall or exit cuts the stride short
    await page.evaluate(
      y => {
        const a = (
          window.__nexus!.rt as unknown as {
            avatar: { pos: [number, number]; nav: { nearest: (x: number, y: number) => [number, number] } };
          }
        ).avatar;
        a.pos = a.nav.nearest(800, y);
      },
      face === 'north' ? 800 : 560,
    );
    await page.waitForTimeout(500);
    await page.keyboard.down(key);
    await sample(`${face}-start`, 140);
    await page.waitForTimeout(250);
    for (let i = 0; i < 4; i++) {
      await crop(page, dir, `${face}-walk-${i}`);
      await page.waitForTimeout(90);
    }
    await sample(`${face}-walk`, 300);
    await page.keyboard.up(key);
    await sample(`${face}-settle`, 450);
    log.push({ face, final: (await st(page)).face });
  }
  await page.keyboard.down('Shift');
  await page.keyboard.down('d');
  await page.waitForTimeout(400);
  await sample('sprint', 300);
  await crop(page, dir, 'sprint');
  await page.keyboard.up('d');
  await page.keyboard.up('Shift');
  await sample('sprint-stop', 500);
  const flat = Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, [...v]]));
  report('c2-gait.json', { flat, log, errs });
  for (const f of ['east', 'south', 'west', 'north']) {
    expect(
      flat[`${f}-walk`].some(s => s.startsWith('Walk:walk')),
      `${f} walks with Walk`,
    ).toBe(true);
    expect(
      flat[`${f}-settle`].some(s => s.endsWith(':idle')),
      `${f} returns to idle`,
    ).toBe(true);
  }
  expect(flat.sprint.some(s => s.startsWith('Run:run'))).toBe(true);
  expect(errs).toEqual([]);
});

test('C2 every hero set walks with its own Walk: Astra and transformed forms, picked in the avatar picker', async ({ page }) => {
  const dir = shotDir('c2', 'heroes'),
    errs: string[] = [],
    out: Record<string, string[]> = {};
  page.on('pageerror', e => errs.push(String(e)));
  await city(page, '/?qa=1&unlock=all');
  await go(page, 'tactics', 'from_plaza');
  for (const [hero, look] of [
    ['astra', 0],
    ['astra', 2],
    ['vex', 1],
    ['sora', 2],
  ] as const) {
    await page.getByTestId('hud-avatar').click();
    await expect(page.getByTestId('avatar-picker')).toBeVisible();
    for (let i = 0; i < 4 && !(await page.getByTestId(`avatar-${hero}`).isVisible()); i++) await page.getByTestId('avatar-next').click();
    await page.getByTestId(`avatar-${hero}`).click();
    await page.getByTestId(`appearance-${look}`).click();
    await page.getByTestId('avatar-done').click();
    await expect(page.getByTestId('avatar-picker')).toBeHidden();
    await page.waitForTimeout(900);
    for (const [key, face] of [
      ['d', 'east'],
      ['s', 'south'],
      ['a', 'west'],
      ['w', 'north'],
    ] as const) {
      await page.evaluate(
        y => {
          const a = (
            window.__nexus!.rt as unknown as {
              avatar: { pos: [number, number]; nav: { nearest: (x: number, y: number) => [number, number] } };
            }
          ).avatar;
          a.pos = a.nav.nearest(800, y);
        },
        face === 'north' ? 800 : 560,
      );
      await page.waitForTimeout(200);
      await page.keyboard.down(key);
      await page.waitForTimeout(450);
      const seen = new Set<string>();
      for (let i = 0; i < 8; i++) {
        const s = await st(page);
        seen.add(`${s.motion.pose.clip}:${s.motion.pose.state}`);
        if (i === 3) await crop(page, dir, `${hero}${look}-${face}`);
        await page.waitForTimeout(40);
      }
      await page.keyboard.up(key);
      await page.waitForTimeout(500);
      out[`${hero}${look}-${face}`] = [...seen];
    }
  }
  report('c2-heroes.json', { out, errs });
  for (const [k, v] of Object.entries(out))
    expect(
      v.some(s => s.startsWith('Walk:walk')),
      `${k} walks with Walk`,
    ).toBe(true);
  expect(errs).toEqual([]);
});

test('C2 host greets, looks and talks; dialogue back/next/skip', async ({ page }) => {
  const dir = shotDir('c2', 'host'),
    errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  await city(page);
  await go(page, 'tactics', 'from_plaza');
  const host: Pt = [1120, 590];
  await crop(page, dir, 'host-rest', host, 300, 300);
  await walkTo(page, [1120, 610], 70);
  await page.waitForTimeout(250);
  await crop(page, dir, 'host-greet', host, 300, 300);
  await page.waitForTimeout(900);
  const attn = (await st(page)).motion.hostAttn;
  await crop(page, dir, 'host-attend', host, 300, 300);
  const pr = await page
      .getByTestId('nexus-prompt')
      .textContent()
      .catch(() => null),
    at = (await st(page)).pos;
  console.log('host prompt', pr, at);
  await page.keyboard.press('e');
  const dlg = page.getByTestId('dialogue');
  await dlg.waitFor();
  await page.waitForTimeout(600);
  await crop(page, dir, 'host-talk-a', host, 300, 300);
  await page.waitForTimeout(260);
  await crop(page, dir, 'host-talk-b', host, 300, 300);
  const talking = (await st(page)).motion.talking;
  await page.screenshot({ path: `${dir}/dialogue-1280.png` });
  const count = await page.getByTestId('dialogue-count').count();
  for (let i = 0; i < 4 && count && !(await page.getByTestId('dialogue-back').count()); i++) {
    await page.getByTestId('dialogue-next').click();
    await page.waitForTimeout(150);
  }
  const hasBack = await page.getByTestId('dialogue-back').count();
  if (hasBack) {
    await page.screenshot({ path: `${dir}/dialogue-line2.png` });
    await page.keyboard.press('ArrowLeft');
  }
  await page.setViewportSize({ width: 640, height: 360 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dir}/dialogue-640.png` });
  const box = await dlg.boundingBox();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.keyboard.press('Escape');
  await dlg.waitFor({ state: 'detached' });
  await page.waitForTimeout(300);
  const after = (await st(page)).motion.talking;
  report('c2-host.json', { attn, talking, count, hasBack, box, after, errs });
  expect(attn).toBeGreaterThan(0.6);
  expect(talking).toBe('teodra');
  expect(after).toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(641);
  expect(box!.y + box!.height).toBeLessThanOrEqual(361);
  expect(errs).toEqual([]);
});

test('C2 Sanctuary visitors are articulated, notice the avatar and greet', async ({ browser }) => {
  const dir = shotDir('c2', 'visitors'),
    ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir, size: { width: 1280, height: 720 } } });
  const page = await ctx.newPage(),
    errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  await city(page, '/?qa=1&unlock=all');
  await go(page, 'beasts', 'from_plaza');
  await page.waitForTimeout(800);
  const v0 = (await st(page)).motion.visitors;
  await page.screenshot({ path: `${dir}/sanctuary.png` });
  await crop(page, dir, 'visitor-rest-a', [520, 700], 260, 220);
  await page.waitForTimeout(400);
  await crop(page, dir, 'visitor-rest-b', [520, 700], 260, 220);
  await walkTo(page, [600, 690], 30);
  await page.waitForTimeout(150);
  await crop(page, dir, 'visitor-notice', [520, 700], 300, 240);
  const v1 = (await st(page)).motion.visitors;
  await walkTo(page, [430, 680], 30);
  await page.keyboard.press('e');
  await page.waitForTimeout(300);
  await crop(page, dir, 'visitor-greet', [520, 700], 320, 260);
  await walkTo(page, [1130, 680], 40);
  await page.waitForTimeout(800);
  await walkTo(page, [800, 760], 40);
  await page.waitForTimeout(600);
  const video = page.video();
  await ctx.close();
  if (video) renameSync(await video.path(), `${dir}/sanctuary-residents.webm`);
  report('c2-visitors.json', { v0, v1, errs });
  expect(v0.length).toBeGreaterThan(0);
  expect(v0.some(v => v.rig)).toBe(true);
  expect(v1.some(v => v.near)).toBe(true);
  expect(errs).toEqual([]);
});

test('C2 Bond Sanctuary inspector at 1280 and 640', async ({ page }) => {
  const dir = shotDir('c2', 'bonds'),
    errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  await city(page, '/?qa=1&unlock=all');
  await page.evaluate(() => window.__nexus!.openBonds());
  const b = page.getByTestId('bond-sanctuary');
  await b.waitFor();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${dir}/bonds-1280.png` });
  for (const s of [2, 3]) {
    await page.getByTestId(`bond-stage-${s}`).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/bonds-stage${s}.png` });
  }
  await page.getByTestId('bond-fuse').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/bonds-fusion.png` });
  await expect(page.getByTestId('bond-fuse-note')).toBeVisible();
  await page.setViewportSize({ width: 640, height: 360 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/bonds-640.png` });
  const r = await b.boundingBox();
  report('c2-bonds.json', { box: r, errs });
  expect(r!.width).toBeLessThanOrEqual(641);
  expect(errs).toEqual([]);
});

test('C2 normal profile: Bond Sanctuary makes no earned claim', async ({ page }) => {
  const dir = shotDir('c2', 'bonds');
  await city(page);
  await page.evaluate(() => window.__nexus!.openBonds());
  await page.getByTestId('bond-sanctuary').waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/bonds-fresh.png` });
  await expect(page.getByTestId('bond-stage-2')).toContainText('Locked');
  await expect(page.getByTestId('bond-stage-3')).toContainText('Locked');
});

test('C2 lifecycle: rapid switches, leaving mid-load, missing art', async ({ page }) => {
  const errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  // one district layer and one visitor picture are missing on the server: the space still loads, the visitor keeps its slot empty
  await page.route('**/art/nexus/p05c/tactics-lantern*', r => r.fulfill({ status: 404, body: '' }));
  await page.route('**/art/beasts/sp/mossprig*', r => r.fulfill({ status: 404, body: '' }));
  await city(page, '/?qa=1&unlock=all');
  // travel requests while one is under way are ignored (the player cannot queue journeys): the first one lands and stays
  await page.evaluate(() => {
    const n = window.__nexus!;
    n.goto('rush', 'from_plaza');
    n.goto('legends', 'from_plaza');
    n.goto('arena', 'from_plaza');
  });
  await expect.poll(() => page.evaluate(() => window.__nexus!.state().space), { timeout: 15000 }).toBe('rush');
  await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]');
  await page.waitForTimeout(1500);
  expect((await st(page)).space).toBe('rush');
  // the runtime itself: overlapping loads resolve to the newest request only (older loads that finish late are dropped)
  await page.evaluate(() => {
    const r = window.__nexus!.rt;
    void r.enter('legends', 'from_plaza');
    void r.enter('arena', 'from_plaza');
    void r.enter('beasts', 'from_plaza');
  });
  await expect.poll(() => page.evaluate(() => window.__nexus!.state().space), { timeout: 15000 }).toBe('beasts');
  await page.waitForTimeout(2500);
  expect((await st(page)).space).toBe('beasts');
  const vis = (await st(page)).motion.visitors.map(v => v.id);
  expect(vis).not.toContain('mossprig');
  expect(vis.length).toBe(3);
  await page.keyboard.down('d');
  await page.waitForTimeout(500);
  await page.keyboard.up('d');
  const moved = (await st(page)).pos;
  await go(page, 'tactics', 'from_plaza');
  expect((await st(page)).space).toBe('tactics');
  // leave the city while a district is still loading: no late callbacks, no errors, the title is back and the hook is gone
  await page.evaluate(() => window.__nexus!.goto('arena', 'from_plaza'));
  await page.keyboard.press('Escape');
  await page
    .getByTestId('pause-title')
    .click({ timeout: 5000 })
    .catch(async () => {
      await page.getByTestId('hud-menu').click();
      await page.getByTestId('pause-title').click();
    });
  await page.getByTestId('title-screen').waitFor();
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => !!window.__nexus)).toBe(false);
  // and back in again: a fresh city
  await page.getByTestId('nexus-city-button').click();
  await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]');
  report('c2-lifecycle.json', { vis, moved, errs });
  expect(errs).toEqual([]);
});
