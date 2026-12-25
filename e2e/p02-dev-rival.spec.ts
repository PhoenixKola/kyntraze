import { test, expect, type Page } from '@playwright/test';
import { p02RunDir, report } from './p02-run';
/* P02 B2 in a real browser at normal speed: the Rival Hunt duel through its phase change, the companion fusion and the reform, an ultimate clash resolved by a
   real R press inside the rival's advertised window and zone, one clash failure from outside it, and the rival's defeat and unranked result.
   Labelled QA (?qa=1): the fighter cannot die and its auto-attack is parked during the duel (as in the online lifecycle test, so the rival's own attacks build its fusion); the ultimate is unlocked and charged; the warm-up crowd is skipped; the rival's health is set to the threshold
   that puts its ultimates in its planner (the rival's own AI then chooses them); for the clash the fighter is stood in (or out of) the zone the move advertises. */
test.use({ video: 'on', actionTimeout: 30_000, viewport: { width: 1280, height: 720 } });
const RIVALS = ['vaelor', 'draeven', 'ilyra'] as const;
const qa = <T>(page: Page, body: string) =>
  page.evaluate(`(async () => { const w = window.__KYNT_QA__, s = w.sim(); ${body} })()`) as Promise<T>;
const FIND = `const R = await import('/src/nemesis/rivals.ts'), T = await import('/src/nemesis/types.ts'), C = await import('/src/nemesis/core.ts'); const e = s.enemies.find(x => ['vaelor','draeven','ilyra'].includes(x.kind) && x.hp > 0);`;
const ZONE = `${FIND} if (!e || !e.ex) return null; const ns = e.ex, m = ns.mv >= 0 ? R.RIVALS[e.kind].moves[ns.mv] : null, z = m ? T.coreFor(m, ns.stage).clash : null; if (!z || ns.mode !== C.MODE.telegraph || ns.clash) return null; return { t: ns.mvT, from: z.from, to: z.to, len: z.len ?? 300, move: m.id };`;

for (const rid of RIVALS)
  test(`${rid}: phase, fusion and reform, a clash won by a real R press and one lost outside the zone, then defeat and an unranked result`, async ({
    page,
  }) => {
    test.setTimeout(480_000);
    const e: string[] = [],
      miss: string[] = [];
    page.on('pageerror', x => e.push(String(x).slice(0, 300)));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) e.push(m.text().slice(0, 300));
    });
    page.on('response', r => {
      const ty = r.request().resourceType(),
        ct = r.headers()['content-type'] ?? '';
      if (r.status() >= 400 || (ty === 'image' && r.status() !== 304 && !ct.startsWith('image/'))) miss.push(`${r.status()} ${r.url()}`);
    });
    await page.goto('/?seed=7&qa=1&hero=kai');
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('hero-card-kai').click();
    await page.getByTestId('mode-open').click();
    await page.getByTestId('mode-rival_hunt').click();
    await page.getByTestId(`rival-${rid}`).click();
    await page.getByTestId('mode-confirm').click();
    await page.getByTestId('start-run').click();
    await expect(page.getByTestId('hud')).toBeVisible({ timeout: 120_000 });
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
    await page.waitForTimeout(1200);
    expect(await qa<string>(page, 'return s.plan.mode + ":" + (s.plan.rival ? s.plan.rival.id : "");')).toBe(`rival_hunt:${rid}`);
    await qa(
      page,
      's.player.maxHp = s.player.hp = 1e6; s.b22.ult.unlocked = true; s.b22.ult.charge = 100; s.b22.ult.cd = 0; s.time = Math.max(s.time, 44.9);',
    );
    await page.waitForFunction(
      () =>
        (window as unknown as { __KYNT_QA__: { sim: () => { enemies: { kind: string; hp: number }[] } } }).__KYNT_QA__
          .sim()
          .enemies.some(x => ['vaelor', 'draeven', 'ilyra'].includes(x.kind) && x.hp > 0),
      undefined,
      { timeout: 60_000 },
    );
    await page.screenshot({ path: `${p02RunDir()}/rival-${rid}-arrive.png` });
    const tags = new Set<string>();
    let won = 0,
      lost = 0,
      shotFusion = false;
    const collect = async () => {
      for (const t of await qa<string[]>(page, 'return s.enemyEvents.filter(v => v.kind === "nemesis" && v.tag).map(v => v.tag);'))
        tags.add(t.split(':')[0]);
    };
    const tEnd = Date.now() + 240_000;
    while (Date.now() < tEnd && (won < 1 || lost < 1 || !tags.has('reform'))) {
      await qa(
        page,
        `${FIND} s.player.hp = s.player.maxHp; s.player.attackClock = 1e9; s.b22.ult.charge = 100; s.b22.ult.cd = 0; if (e && !(e.ai && e.ai.invuln) && e.hp > e.maxHp * 0.3 && !(e.ex && e.ex.mode === C.MODE.phase)) e.hp = e.maxHp * 0.3;`,
      );
      const z = await qa<{ t: number; from: number; to: number; len: number; move: string } | null>(page, ZONE);
      if (z && z.t >= z.from && z.t <= z.to - 0.12 && (won < 1 || lost < 1)) {
        const inside = won < 1,
          c0 = await qa<{ c: number; f: number }>(page, 'return { c: s.nem.clashes, f: s.nem.clashFails };');
        await qa(
          page,
          `${FIND} const ns = e.ex, k = ${inside} ? Math.min(${z.len} * 0.4, 160) : ${z.len} + 600; s.player.x = e.x + ns.aimX * k; s.player.y = e.y + ns.aimY * k;`,
        );
        await page.keyboard.press('KeyR');
        await page.waitForTimeout(250);
        const c1 = await qa<{ c: number; f: number }>(page, 'return { c: s.nem.clashes, f: s.nem.clashFails };');
        if (c1.c > c0.c) {
          won++;
          await page.screenshot({ path: `${p02RunDir()}/rival-${rid}-clash-won.png` });
        } else if (c1.f > c0.f) lost++;
        await qa(page, 's.b22.ult.charge = 100; s.b22.ult.cd = 0;');
      }
      await collect();
      if (tags.has('fusion') && !shotFusion) {
        shotFusion = true;
        await page.screenshot({ path: `${p02RunDir()}/rival-${rid}-fusion.png` });
      }
      await page.waitForTimeout(40);
    }
    await page.screenshot({ path: `${p02RunDir()}/rival-${rid}-reform.png` });
    for (let i = 0; i < 300 && (await qa<boolean>(page, 'return s.phase === "running" && !!s.nem && s.nem.defeatedAt < 0;')); i++) {
      await qa(
        page,
        `${FIND} s.player.attackClock = Math.min(s.player.attackClock, 0.2); if (e && !(e.ai && e.ai.invuln)) { e.hp = Math.min(e.hp, 1); s.player.x = e.x - 70; s.player.y = e.y; }`,
      );
      await page.keyboard.press(i % 2 ? 'KeyE' : 'KeyQ');
      await page.waitForTimeout(200);
    }
    await collect();
    const end = await qa<{ defeated: boolean; ranked: boolean }>(
      page,
      'return { defeated: s.nem.defeatedAt >= 0, ranked: !!s.plan.ranked };',
    );
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${p02RunDir()}/rival-${rid}-result.png` });
    report(`rival-${rid}.json`, { tags: [...tags], won, lost, end, errors: e, missing: miss });
    expect(won).toBe(1);
    expect(lost).toBe(1);
    expect([...tags]).toEqual(expect.arrayContaining(['phase', 'fusion', 'reform']));
    expect(end).toEqual({ defeated: true, ranked: false });
    expect(e).toEqual([]);
    expect(miss).toEqual([]);
  });
