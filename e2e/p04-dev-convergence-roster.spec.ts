import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 M5: every Convergence actor on the board in a real core battle at 1x. Four labelled Practice fixtures (?qa=1) place all 40 units, heroes,
   familiars and every creature (Practice seats eight a side, so a third fight brings three more and a fourth the host from the rift), so each role family (Vanguard, Warden, Duelist, Marksman, Arcanist, Weaver) and the summons are seen
   attacking, casting, being struck and falling on both halves. Video plus the real fight log per fight. */
const FIGHTS: [string[], string[]][] = [
  [
    ['kai', 'kit', 'aegis', 'lancer', 'cantor', 'bruiser', 'pursuer', 'channeler'],
    ['ren', 'fledgling', 'choir_line', 'scribe', 'sigil', 'choir_cone', 'choir_ring', 'rift_mimic'],
  ],
  [
    ['sora', 'wyrmling', 'citadel_bulwark', 'singularity_husk', 'sov_anchor', 'sov_arm', 'mirror_tyrant', 'sov_head'],
    ['vex', 'guardian', 'oathkeeper', 'regent', 'chronophage', 'astra', 'leviathan', 'aegis'],
  ],
  [
    ['castellan', 'flanker', 'pursuer', 'bruiser'],
    ['phase_harrier', 'oathkeeper', 'sov_arm', 'choir_cone'],
  ],
  [
    ['chain_warden', 'cinder_mortar', 'pulse_mender'],
    ['rift_burrower', 'null_herald', 'shard_brood'],
  ],
];
const NEAR = [29, 30, 31, 32, 33, 37, 38, 39],
  FAR = [22, 23, 24, 25, 26, 16, 17, 18]; // Practice seats eight a side
const place = async (page: Page, def: string, cell: number) => {
  await page.getByTestId(`cv-pal-${def}`).click();
  await page.getByTestId(`cv-cell-${cell}`).click();
};

test('convergence roster: every actor in a real fight', async ({ browser }) => {
  test.setTimeout(900_000);
  const dir = `${p04RunDir()}/cv-roster`;
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: 1600, height: 900 },
    recordVideo: { dir, size: { width: 1600, height: 900 } },
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e.stack ?? e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?seed=11&qa=1');
  await page.getByTestId('convergence-button').click();
  await page.getByTestId('cv-practice-btn').click();
  await page.getByTestId('cv-practice').waitFor();
  const log: Record<string, unknown>[] = [];
  for (const [i, [near, far]] of FIGHTS.entries()) {
    await page.getByTestId('cv-pr-clear').click();
    for (const [k, d] of near.entries()) await place(page, d, NEAR[k]);
    for (const [k, d] of far.entries()) await place(page, d, FAR[k]);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${dir}/fight${i + 1}-placed.png` });
    const t0 = Date.now();
    await page.getByTestId('cv-pr-run').click();
    // how far each body travels from its own hex ring while it fights, by role, in cell widths (the role motion families)
    const reach = page.evaluate(
      () =>
        new Promise<Record<string, number>>(res => {
          type A = {
            def: { role: string; hero?: string };
            spr: { x: number; y: number };
            ring: { x: number; y: number; visible: boolean };
          };
          const sc = (window as unknown as { __CV_QA__: { scene: { actors: Map<number, A>; proj?: { cw: number } } } }).__CV_QA__.scene,
            out: Record<string, number> = {},
            end = performance.now() + 9000;
          const tick = () => {
            const cw = sc.proj?.cw ?? 1;
            for (const a of sc.actors.values()) {
              if (!a.ring.visible) continue;
              const key = a.def.hero ? `hero` : a.def.role,
                d = Math.hypot(a.spr.x - a.ring.x, a.spr.y - a.ring.y) / cw;
              out[key] = Math.max(out[key] ?? 0, Math.round(d * 100) / 100);
            }
            if (performance.now() < end) requestAnimationFrame(tick);
            else res(out);
          };
          requestAnimationFrame(tick);
        }),
    );
    for (let s = 0; s < 4; s++) {
      await page.waitForTimeout(2200);
      await page.screenshot({ path: `${dir}/fight${i + 1}-t${s}.png` });
    }
    const roles = await reach;
    await expect(page.getByTestId('cv-phase')).toHaveAttribute('data-phase', 'done', { timeout: 180000 });
    const kinds = await page.evaluate(() => {
      const sc = (window as unknown as { __CV_QA__?: { scene: { pb?: { result: { events: { kind: string; actor: number }[] } } } } })
        .__CV_QA__?.scene;
      const ev = sc?.pb?.result.events ?? [];
      const c: Record<string, number> = {};
      for (const e of ev) c[e.kind] = (c[e.kind] ?? 0) + 1;
      return c;
    });
    log.push({ fight: i + 1, reach: roles, near, far, seconds: Math.round((Date.now() - t0) / 100) / 10, events: kinds });
    await page.waitForTimeout(1200);
    await page.getByTestId('cv-pr-reset').click();
    await page.waitForTimeout(600);
  }
  report('cv-roster.json', { log, errors });
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${dir}/roster.webm`);
  await v?.delete();
  expect(errors).toEqual([]);
});
