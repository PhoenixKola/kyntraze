import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 M5: the same real combat log drawn at the same authoritative ticks must look the same however the clock got there: continuous play at 1x,
   a direct seek, 2x, and a pause/resume. At each checkpoint every actor's projected body position, frame, facing, alpha, life, bars, form, statuses
   and the active effect count are compared, plus a screenshot. The fight is a real core battle from a labelled Practice fixture (?qa=1). */
type Snap = Record<string, unknown>;
const CHECK = [60, 140, 230];
async function capture(page: Page, tick: number): Promise<{ actors: Snap[]; fx: number; labels: number; t: number }> {
  return page.evaluate(tick => {
    type A = {
      u: { uid: number };
      cell: number;
      alive: boolean;
      hp: number;
      shield: number;
      energy: number;
      stage: number;
      status: Record<string, number>;
      pose: { kind: string };
      spr: { x: number; y: number; frame: { name: string }; flipX: boolean; alpha: number; texture: { key: string }; visible: boolean };
    };
    const sc = (
      window as unknown as {
        __CV_QA__: {
          scene: {
            actors: Map<number, A>;
            pb: { t: number };
            seek: (t: number) => void;
            pause: (on: boolean) => void;
            stats: () => { fx: number; labels: number };
            update: (t: number, dt: number) => void;
          };
        };
      }
    ).__CV_QA__.scene;
    sc.pause(true);
    sc.seek(tick);
    sc.update(0, 0);
    const actors = [...sc.actors.values()]
      .sort((a, b) => a.u.uid - b.u.uid)
      .map(a => ({
        uid: a.u.uid,
        cell: a.cell,
        alive: a.alive,
        hp: Math.round(a.hp),
        shield: Math.round(a.shield),
        energy: Math.round(a.energy),
        stage: a.stage,
        pose: a.pose.kind,
        status: Object.keys(a.status)
          .filter(k => a.status[k] > tick)
          .sort()
          .join(','),
        x: Math.round(a.spr.x * 2) / 2,
        y: Math.round(a.spr.y * 2) / 2,
        frame: `${a.spr.texture.key}#${a.spr.frame.name}`,
        flip: a.spr.flipX,
        alpha: Math.round(a.spr.alpha * 100) / 100,
        visible: a.spr.visible,
      }));
    const st = sc.stats();
    return { actors, fx: st.fx, labels: st.labels, t: sc.pb.t };
  }, tick);
}
/** plays the captured fight again from the start with the given clock behaviour, stopping each checkpoint at exactly its tick */
async function replay(page: Page, how: 'continuous' | 'seek' | 'double' | 'pause') {
  await page.evaluate(how => {
    type Sc = { play: (r: unknown, u: unknown, done: () => void) => void; setSpeed: (s: number) => void; pause: (on: boolean) => void };
    const w = window as unknown as { __CV_QA__: { scene: Sc }; __P04_FIGHT__: { result: unknown; units: unknown } },
      sc = w.__CV_QA__.scene;
    sc.setSpeed(how === 'double' ? 2 : 1);
    sc.play(w.__P04_FIGHT__.result, w.__P04_FIGHT__.units, () => undefined);
    if (how === 'seek') setTimeout(() => sc.pause(true), 0);
  }, how);
  await page.waitForTimeout(400);
  const out: Awaited<ReturnType<typeof capture>>[] = [];
  for (const tick of CHECK) {
    if (how !== 'seek') {
      if (how === 'pause' && tick === CHECK[1]) {
        await page.evaluate(() =>
          (window as unknown as { __CV_QA__: { scene: { pause: (on: boolean) => void } } }).__CV_QA__.scene.pause(true),
        );
        await page.waitForTimeout(900);
        await page.evaluate(() =>
          (window as unknown as { __CV_QA__: { scene: { pause: (on: boolean) => void } } }).__CV_QA__.scene.pause(false),
        );
      }
      await page.waitForFunction(
        t => (window as unknown as { __CV_QA__: { scene: { pb: { t: number } } } }).__CV_QA__.scene.pb.t >= t - 6,
        tick,
        { timeout: 60000 },
      );
    }
    out.push(await capture(page, tick));
    await page.screenshot({ path: `${p04RunDir()}/cv-replay/${how}-${tick}.png` });
    if (how !== 'seek')
      await page.evaluate(() =>
        (window as unknown as { __CV_QA__: { scene: { pause: (on: boolean) => void } } }).__CV_QA__.scene.pause(false),
      );
  }
  return out;
}

test('convergence replay: same log, same ticks, same picture', async ({ page }) => {
  test.setTimeout(600_000);
  mkdirSync(`${p04RunDir()}/cv-replay`, { recursive: true });
  await page.setViewportSize({ width: 1600, height: 900 });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e.stack ?? e)));
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-practice-btn').click();
  await page.getByTestId('cv-practice').waitFor();
  await page.getByTestId('cv-pr-sample').click();
  // keep the real result and the starting units the moment the fight begins
  await page.evaluate(() => {
    const sc = (window as unknown as { __CV_QA__: { scene: { play: (r: unknown, u: unknown, d: unknown) => void } } }).__CV_QA__.scene,
      orig = sc.play.bind(sc);
    sc.play = (r, u, d) => {
      (window as unknown as { __P04_FIGHT__: unknown }).__P04_FIGHT__ = { result: r, units: structuredClone(u) };
      orig(r, u, d);
    };
  });
  await page.getByTestId('cv-pr-run').click();
  await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'done', { timeout: 120000 });
  const runs: Record<string, Awaited<ReturnType<typeof capture>>[]> = {};
  for (const how of ['continuous', 'seek', 'double', 'pause'] as const) runs[how] = await replay(page, how);
  const diffs: string[] = [];
  for (const how of ['seek', 'double', 'pause'] as const)
    runs[how].forEach((snap, i) => {
      const base = runs.continuous[i];
      if (snap.actors.length !== base.actors.length)
        diffs.push(`${how}@${CHECK[i]}: ${snap.actors.length} actors vs ${base.actors.length}`);
      snap.actors.forEach((a, j) => {
        const b = base.actors[j];
        for (const k of Object.keys(a))
          if (JSON.stringify(a[k]) !== JSON.stringify(b?.[k]))
            diffs.push(`${how}@${CHECK[i]} uid ${a.uid} ${k}: ${JSON.stringify(a[k])} vs ${JSON.stringify(b?.[k])}`);
      });
      if (snap.fx !== base.fx) diffs.push(`${how}@${CHECK[i]} fx ${snap.fx} vs ${base.fx}`);
    });
  report('cv-replay.json', {
    checkpoints: CHECK,
    counts: Object.fromEntries(
      Object.entries(runs).map(([k, v]) => [
        k,
        v.map(s => ({ actors: s.actors.length, alive: s.actors.filter(a => a.alive).length, fx: s.fx, labels: s.labels })),
      ]),
    ),
    diffs: diffs.slice(0, 80),
    errors,
  });
  expect(diffs).toEqual([]);
  expect(errors).toEqual([]);
});
