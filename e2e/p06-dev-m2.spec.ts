import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { report, shotDir } from './p06-run';
/* P06 M2: the selectively published clips in use. Rush loads Vex's widened south Run (its own 188 px frame) and Astra's re-timed Dash; the Nexus
   avatar walks on Vex's widened Walk. Each case films the hero at the camera centre and records the texture that drew it. */
type Qa = {
  scene(): { textures: { exists(k: string): boolean; get(k: string): { get(f?: number | string): { width: number; height: number } } } };
  heroPose(): { texture: string; frameIndex: number };
};
declare global {
  interface Window {
    __KYNT_QA__?: Qa;
  }
}
const errors = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', x => e.push(String(x)));
  page.on('console', m => {
    if (m.type() === 'error') e.push(m.text());
  });
  page.on('response', r => {
    if (r.status() >= 400) e.push(`${r.status()} ${new URL(r.url()).pathname}`);
  });
  return e;
};
async function film(page: Page, dir: string, tag: string, n: number, gap: number, pose?: () => Promise<unknown>) {
  const v = page.viewportSize()!,
    out: unknown[] = [];
  for (let i = 0; i < n; i++) {
    await page.screenshot({
      path: `${dir}/${tag}-${String(i).padStart(2, '0')}.png`,
      clip: { x: v.width / 2 - 200, y: v.height / 2 - 220, width: 400, height: 400 },
    });
    if (pose) out.push(await pose());
    await page.waitForTimeout(gap);
  }
  return out;
}
async function rush(page: Page, hero: string) {
  await page.goto(`/?qa=1&hero=${hero}&seed=7`);
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 120_000 });
  await page.waitForFunction(() => !!window.__KYNT_QA__?.heroPose, undefined, { timeout: 30_000 });
  await page.waitForTimeout(800);
}
const pose = (page: Page) => () =>
  page.evaluate(() => {
    const p = window.__KYNT_QA__!.heroPose();
    return { texture: p.texture, frame: p.frameIndex };
  });
const frameSize = (page: Page, key: string) =>
  page.evaluate(k => {
    const t = window.__KYNT_QA__!.scene().textures;
    return t.exists(k) ? { w: t.get(k).get(0).width, h: t.get(k).get(0).height } : null;
  }, key);

test('Rush: Vex runs south on the widened Run (dagger no longer cut)', async ({ page }) => {
  const e = errors(page),
    dir = shotDir('m2-vex-rush');
  mkdirSync(dir, { recursive: true });
  await rush(page, 'vex');
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(250);
  const poses = await film(page, dir, 'run', 8, 70, pose(page));
  await page.keyboard.up('KeyS');
  const run = await frameSize(page, 'vex-south-Run'),
    idle = await frameSize(page, 'vex-south-Idle');
  report('m2-vex-rush.json', { run, idle, poses, errors: e });
  expect(run).toEqual({ w: 188, h: 164 });
  expect(idle).toEqual({ w: 188, h: 164 });
  expect(poses.some(p => (p as { texture: string }).texture === 'vex-south-Run')).toBe(true);
  expect(e).toEqual([]);
});

test('Rush: Astra dashes on the re-timed Dash', async ({ page }) => {
  const e = errors(page),
    dir = shotDir('m2-astra-rush');
  mkdirSync(dir, { recursive: true });
  await rush(page, 'astra');
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  const poses = await film(page, dir, 'dash', 8, 30, pose(page));
  await page.keyboard.up('KeyD');
  const dash = await frameSize(page, 'rh-astra-s0-east-Dash');
  report('m2-astra-rush.json', { dash, poses, errors: e });
  expect(dash).toEqual({ w: 146, h: 134 });
  expect(poses.some(p => /Dash/.test((p as { texture: string }).texture))).toBe(true);
  expect(e).toEqual([]);
});

test('Nexus: the Vex avatar walks south on the widened Walk', async ({ page }) => {
  const e = errors(page),
    dir = shotDir('m2-vex-nexus');
  mkdirSync(dir, { recursive: true });
  const walk: string[] = [];
  page.on('response', r => {
    if (/vex\/south\/sheets\/vex_south_walk\.png$/.test(new URL(r.url()).pathname)) walk.push(r.url());
  });
  await page.goto('/?qa=1');
  await page.getByTestId('nexus-city-button').click();
  await page.waitForSelector('[data-testid=nexus-city][data-ready="1"]', { timeout: 30_000 });
  await page.waitForTimeout(1300);
  if (await page.getByTestId('dialogue').count()) await page.keyboard.press('Escape');
  await page.keyboard.press('c');
  await page.getByTestId('avatar-vex').click();
  await page.getByTestId('avatar-done').click();
  await page.waitForTimeout(1500);
  await page.keyboard.down('s');
  await page.waitForTimeout(200);
  const states = await film(page, dir, 'walk', 6, 90, () => page.evaluate(() => window.__nexus!.state()));
  await page.keyboard.up('s');
  report('m2-vex-nexus.json', { walkRequests: walk.length, states, errors: e });
  expect(walk.length).toBeGreaterThan(0);
  expect(states.some(s => (s as { face: string }).face === 'south')).toBe(true);
  expect(e).toEqual([]);
});
