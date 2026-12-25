import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { shotDir } from './te-run';

/** Boss motion sheets in the real game: every attack of the Warden and the Seraph drawn in the view it is aimed in, the walk, the phase break and the death. */
const sim = (page: Page, f: string) =>
  page.evaluate(
    new Function('return (function(){ const s = window.__KYNT_QA__.sim(), b = s.enemies[0], p = s.player; ' + f + ' })()') as never,
  );
const drawn = (page: Page) =>
  page.evaluate(() => {
    const sc = (
      window as unknown as {
        __KYNT_QA__: {
          scene: () => {
            children: {
              list: { texture?: { key: string }; frame: { name: string }; visible: boolean; alpha: number; blendMode: number }[];
            };
          };
        };
      }
    ).__KYNT_QA__.scene();
    const o = sc.children.list.find(
      o => o.visible && o.alpha > 0.1 && o.blendMode === 0 && String(o.texture?.key).startsWith('boss-sheet-'),
    );
    return o ? ([o.texture!.key.replace('boss-sheet-', ''), Number(o.frame.name)] as const) : null;
  });

for (const [kind, attacks] of [
  ['warden', ['sweep', 'rupture', 'rush']],
  ['seraph', ['volley', 'ring', 'blink', 'spiral']],
] as const)
  test(`${kind}: every attack in three views, phase and death`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(`/?seed=9&qa=1&encounter=${kind}`);
    await page.getByTestId('play-button').click();
    await page.getByTestId('nexus-heroes').click();
    await page.getByTestId('start-run').click();
    await page.waitForFunction(() => Boolean((window as unknown as { __KYNT_QA__?: unknown }).__KYNT_QA__));
    await page.waitForTimeout(1500);
    const dir = shotDir(process.env.TE_TAG ?? 'boss', kind);
    await page.screenshot({ path: join(dir, 'intro.png') });
    await page.waitForFunction(
      () => {
        const b = (window as unknown as { __KYNT_QA__: { sim: () => { enemies: { mode: string }[] } } }).__KYNT_QA__.sim().enemies[0];
        return b && b.mode !== 'intro';
      },
      null,
      { timeout: 15000 },
    );
    await sim(page, 'p.attackClock = 1e9; p.hp = p.maxHp = 1e7; p.nextXp = 1e9; b.maxHp = b.hp = 1e7; b.attackCd = 99;');
    const clip = { x: 340, y: 60, width: 600, height: 560 },
      poses = new Map<string, Set<number>>();
    const note = async () => {
      const d = await drawn(page);
      if (d) {
        if (!poses.has(d[0])) poses.set(d[0], new Set());
        poses.get(d[0])!.add(d[1]);
      }
      return d;
    };
    for (const [view, dx, dy] of process.env.BOSS_DEATH_ONLY
      ? []
      : ([
          ['east', 170, 0],
          ['south', 0, 150],
          ['north', 0, -150],
        ] as const)) {
      await sim(page, `b.mode = 'move'; b.attackCd = 99; b.x = p.x - (${dx}); b.y = p.y - (${dy});`);
      await page.waitForTimeout(250);
      expect((await note())![0]).toBe(`${kind}-${view}`);
      await page.screenshot({ path: join(dir, `${view}-move.png`), clip });
      for (const atk of attacks) {
        const pat = {
          warden: { sweep: [1, 0], rupture: [1, 1], rush: [1, 2] },
          seraph: { volley: [1, 0], ring: [1, 1], blink: [1, 3], spiral: [2, 0] },
        }[kind][atk as never] as [number, number];
        await sim(
          page,
          `b.mode = 'move'; b.x = p.x - (${dx}); b.y = p.y - (${dy}); b.ai.phase = ${pat[0]}; b.ai.pat = ${pat[1]}; b.attackCd = 0; s.hazards.length = 0; s.enemyShots.length = 0;`,
        );
        let n = 0,
          last = -1;
        for (let i = 0; i < 34; i++) {
          const d = await note();
          if (d && d[1] !== last && d[1] > 7 && n < 5) {
            last = d[1];
            await page.screenshot({ path: join(dir, `${view}-${atk}-${n++}-f${d[1]}.png`), clip });
          } else await page.waitForTimeout(50);
        }
        await sim(page, 'b.attackCd = 99;');
      }
    }
    for (const [k, v] of poses) {
      console.log(k, [...v].sort((a, b) => a - b).join(' '));
      expect(v.size).toBeGreaterThanOrEqual(14);
    }
    await sim(
      page,
      `b.mode = 'move'; b.ai.phase = 1; b.attackCd = 99; b.ai.invuln = false; b.x = p.x - 170; b.y = p.y; b.hp = b.maxHp * 0.49;`,
    );
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(dir, 'phase.png'), clip });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: join(dir, 'phase2-move.png'), clip });
    await sim(
      page,
      `b.ai.invuln = false; b.mode = 'move'; b.x = p.x - 130; b.y = p.y; b.hp = 1; p.attackClock = 0.01; p.attackRange = 900;`,
    );
    for (let i = 0; i < 26; i++) {
      await page.waitForTimeout(90);
      await page.screenshot({ path: join(dir, `death-${String(i).padStart(2, '0')}.png`), clip });
    }
    expect(errors).toEqual([]);
  });
