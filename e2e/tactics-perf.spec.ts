import { test, expect, type Page } from '@playwright/test';
/** Tactics frame time during a busy battle, next to a Rush crowd fight measured the same way on the same machine (headless software GL: only the delta means anything). */
type Q = {
  ctl: {
    mode: string;
    choose: (c: { ability: string; target?: string }) => string | null;
    settings: { timing: string };
    state: {
      actors: {
        id: string;
        side: string;
        hp: number;
        maxHp: number;
        energy: number;
        drive: number;
        cooldowns: Record<string, number>;
        form: number;
        brk: { cur: number; max: number } | null;
      }[];
    };
  };
};
const measure = (page: Page, ms: number, each?: () => void) =>
  page
    .evaluate(
      async ([dur]) => {
        const out: number[] = [];
        let last = performance.now();
        const t0 = last;
        await new Promise<void>(res => {
          const tick = (n: number) => {
            out.push(n - last);
            last = n;
            if (n - t0 < (dur as number)) requestAnimationFrame(tick);
            else res();
          };
          requestAnimationFrame(tick);
        });
        out.sort((a, b) => a - b);
        return {
          avg: out.reduce((a, b) => a + b, 0) / out.length,
          p95: out[Math.floor(out.length * 0.95)],
          max: out[out.length - 1],
          n: out.length,
        };
      },
      [ms],
    )
    .then(r => {
      void each;
      return r;
    });
test('Tactics frame time: Crucible / Nova loop on three foes and a Warden slam loop', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1280, height: 720 });
  const errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-opt-training').check();
  await page.getByTestId('tx-opt-timing').click();
  await page.getByTestId(`tx-opt-timing-${'auto'}`).click();
  await page.getByTestId('tx-card-patrol').click();
  await page.getByTestId('tx-begin').click();
  await page.waitForSelector('[data-testid="tx-hud"][data-mode="command"]');
  const loop = setInterval(() => {
    void page
      .evaluate(() => {
        const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
        for (const a of c.state.actors) {
          a.hp = a.maxHp = 1e6;
          if (a.side === 'hero') {
            a.energy = 100;
            a.cooldowns = {};
          }
        }
        if (c.mode === 'command') {
          const h = c.state.actors[0];
          c.choose(h.form === 0 && h.drive >= 65 ? { ability: 'transform' } : { ability: h.form ? 'kai_r1' : 'kai_r0' });
        }
      })
      .catch(() => undefined);
  }, 150);
  const a = await measure(page, 9000);
  clearInterval(loop);
  console.log(
    `TX PERF patrol (3 foes, AoE techniques): avg ${a.avg.toFixed(1)} ms, p95 ${a.p95.toFixed(1)} ms, max ${a.max.toFixed(0)} ms over ${a.n} frames`,
  );
  expect(errs).toEqual([]);
});
test('Rush baseline frame time: Kai against a crowd of 40, Q / E / R pressed (same machine, same method)', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?qa=1');
  await page.getByTestId('play-button').click();
  await page.getByTestId('nexus-heroes').click();
  await page.getByTestId('start-run').click();
  await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
  await page.evaluate(() => {
    const q = (
      window as unknown as {
        __KYNT_QA__: { sim: () => { player: Record<string, number> }; spawn: (k: string, dx?: number, dy?: number) => void };
      }
    ).__KYNT_QA__;
    const s = q.sim();
    s.player.hp = s.player.maxHp = 1e6;
    for (let i = 0; i < 40; i++) q.spawn('pursuer', 60 + (i % 8) * 34, -150 + Math.floor(i / 8) * 60);
  });
  await page.waitForTimeout(500);
  await page.mouse.move(900, 330);
  const t = setInterval(() => {
    void page.keyboard.press('q');
    void page.keyboard.press('e');
    void page.keyboard.press('r');
  }, 1200);
  const a = await measure(page, 9000);
  clearInterval(t);
  console.log(
    `TX PERF rush baseline (Kai vs 40): avg ${a.avg.toFixed(1)} ms, p95 ${a.p95.toFixed(1)} ms, max ${a.max.toFixed(0)} ms over ${a.n} frames`,
  );
});
test('Tactics frame time: three heroes in top forms, area techniques on four foes', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1280, height: 720 });
  const errs: string[] = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-opt-training').check();
  await page.getByTestId('tx-opt-timing').click();
  await page.getByTestId(`tx-opt-timing-${'auto'}`).click();
  await page.getByTestId('tx-card-patrol').click();
  await page.getByTestId('tx-hero-sora').click();
  await page.getByTestId('tx-hero-vex').click();
  await page.getByTestId('tx-begin').click();
  await page.waitForSelector('[data-testid="tx-hud"][data-mode="command"]');
  const loop = setInterval(() => {
    void page
      .evaluate(() => {
        const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
        for (const a of c.state.actors) {
          a.hp = a.maxHp = 1e6;
          if (a.side === 'hero') {
            a.energy = 100;
            a.cooldowns = {};
            a.drive = 100;
          }
        }
        if (c.mode === 'command') {
          const h = c.state.actors.find(
            x => x.side === 'hero' && x.id === (c.state as unknown as { active: string }).active,
          ) as unknown as { form: number; defId: string; formLeft: number };
          h.formLeft = 9;
          c.choose(h.form === 0 ? { ability: 'transform' } : { ability: `${h.defId}_r${h.form}` });
        }
      })
      .catch(() => undefined);
  }, 150);
  await page.waitForTimeout(6000);
  const a = await measure(page, 12000);
  clearInterval(loop);
  console.log(
    `TX PERF party of 3 (4 foes, area techniques): avg ${a.avg.toFixed(1)} ms, p95 ${a.p95.toFixed(1)} ms, max ${a.max.toFixed(0)} ms over ${a.n} frames`,
  );
  const live = await page.evaluate(() => {
    const g = (
      window as unknown as {
        __TX_QA__: { game: { scene: { scenes: { children: { list: unknown[] }; tweens: { getTweens: () => unknown[] } }[] } } };
      }
    ).__TX_QA__.game.scene.scenes[0];
    return { objects: g.children.list.length, tweens: g.tweens.getTweens().length };
  });
  console.log(`TX OBJECTS after the loop: ${live.objects} display objects, ${live.tweens} tweens`);
  await page.waitForTimeout(9000);
  const calm = await page.evaluate(() => {
    const g = (window as unknown as { __TX_QA__: { game: { scene: { scenes: { children: { list: unknown[] } }[] } } } }).__TX_QA__.game
      .scene.scenes[0];
    return g.children.list.length;
  });
  console.log(`TX OBJECTS at rest: ${calm}`);
  expect(calm).toBeLessThan(140);
  expect(errs).toEqual([]);
});
