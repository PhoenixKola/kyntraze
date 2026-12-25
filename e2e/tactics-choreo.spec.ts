import { test, expect, type Page } from '@playwright/test';
/** Choreography sweep: every Kai action and every Warden attack (both phases) as a dense burst of stills (test-results/tx/choreo, gitignored). */
type Q = {
  ctl: {
    mode: string;
    choose: (c: { ability: string; target?: string }) => string | null;
    state: {
      actors: {
        id: string;
        side: string;
        hp: number;
        maxHp: number;
        energy: number;
        drive: number;
        form: number;
        cooldowns: Record<string, number>;
        brk: { cur: number; max: number } | null;
        intent: { ability: string } | null;
      }[];
    };
  };
};
const wait = (page: Page, m: string) =>
  page.waitForFunction(mm => (window as unknown as { __TX_QA__?: Q }).__TX_QA__?.ctl.mode === mm, m, { timeout: 60000 });
const prep = (page: Page) =>
  page.evaluate(() => {
    const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
    for (const a of c.state.actors) {
      if (a.side === 'hero') {
        a.hp = a.maxHp = 1e6;
        a.energy = 100;
        a.cooldowns = {};
        a.drive = Math.max(a.drive, a.form ? 100 : 0);
      } else {
        a.hp = a.maxHp = 1e6;
        if (a.brk) a.brk.cur = a.brk.max = 1e6;
      }
    }
  });
const open = async (page: Page, id: string, training = true) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  if (training) await page.getByTestId('tx-opt-training').check();
  await page.getByTestId('tx-opt-timing').click();
  await page.getByTestId(`tx-opt-timing-${'auto'}`).click();
  await page.getByTestId(`tx-card-${id}`).click();
  await page.getByTestId('tx-begin').click();
  await wait(page, 'command');
};
const clip = { x: 140, y: 150, width: 1000, height: 480 };
const burst = async (page: Page, name: string, n = 16) => {
  for (let i = 0; i < n; i++)
    await page.screenshot({ path: `test-results/tx/choreo/${name}-${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 70, clip });
};
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
};

test('kai choreography bursts', async ({ page }) => {
  test.setTimeout(480000);
  const errors = watch(page);
  await open(page, 'patrol');
  const seq: [string, string | undefined][] = [
    ['kai_attack0', 'e0'],
    ['kai_q0', undefined],
    ['kai_e0', 'e1'],
    ['kai_r0', undefined],
    ['transform', undefined],
    ['kai_attack1', 'e0'],
    ['kai_q1', undefined],
    ['kai_e1', 'e1'],
    ['kai_r1', undefined],
    ['kai_v1', 'e0'],
    ['guard', undefined],
    ['charge', undefined],
  ];
  for (const [ab, tg] of seq) {
    await wait(page, 'command');
    await prep(page);
    await page.waitForTimeout(150);
    const err = await page.evaluate(
      ([a, t]) =>
        (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.choose({ ability: a as string, target: (t as string) || undefined }),
      [ab, tg],
    );
    expect(err, ab).toBeNull();
    await burst(page, ab, 14);
  }
  expect(errors).toEqual([]);
});
test('warden choreography bursts, both phases', async ({ page }) => {
  test.setTimeout(480000);
  const errors = watch(page);
  await open(page, 'warden', false);
  const seen = new Set<string>();
  const step = async (phase: number) => {
    for (
      let guard = 0;
      guard < 80 && !(phase === 0 ? ['guard_smash', 'shard_spear'] : ['fracture_quake', 'crushing_charge']).every(a => seen.has(a));
      guard++
    ) {
      await wait(page, 'command');
      await prep(page);
      const ab = await page.evaluate(() => {
        const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
        c.choose({ ability: 'guard' });
        return '';
      });
      void ab;
      const nxt = await page.evaluate(
        () => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.actors.find(a => a.side === 'enemy')?.intent?.ability ?? '',
      );
      if (nxt && !seen.has(nxt)) {
        await page.waitForTimeout(250);
        seen.add(nxt);
        await burst(page, `foe-${nxt}`, 14);
      }
      await page.waitForTimeout(200);
    }
  };
  await step(0);
  await wait(page, 'command');
  await page.evaluate(() => {
    const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
    const w = c.state.actors.find(a => a.side === 'enemy')!;
    const h = c.state.actors[0];
    h.hp = h.maxHp = 1e6;
    h.energy = 100;
    w.maxHp = 1100;
    w.hp = 551;
    if (w.brk) w.brk.cur = w.brk.max = 1e6;
  });
  await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.choose({ ability: 'kai_attack0', target: 'e0' }));
  await burst(page, 'phase-change', 14);
  await step(1);
  expect(seen.size).toBeGreaterThanOrEqual(3);
  expect(errors).toEqual([]);
});
