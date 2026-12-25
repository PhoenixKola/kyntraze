import { test, expect, type Page } from '@playwright/test';
/** Every Ultimate and team technique in the real scene: each plays through and leaves the heroes back on their marks. Stills in test-results/tx/arts. */
type Actor = {
  id: string;
  defId: string;
  side: string;
  hp: number;
  maxHp: number;
  ult: number;
  nextAct: number;
  famCd: number;
  brk: { cur: number; max: number } | null;
};
type Spr = { x: number; y: number; visible: boolean; alpha: number; angle: number };
type Q = {
  ctl: {
    mode: string;
    choose: (c: { ability: string; target?: string }) => string | null;
    state: { active: string | null; link: number; actors: Actor[] };
  };
  game: { scene: { scenes: { heroes?: Map<string, { spr: Spr; bx: number; by: number }> }[] } };
};
const wait = (page: Page, m: string) =>
  page.waitForFunction(mm => (window as unknown as { __TX_QA__?: Q }).__TX_QA__?.ctl.mode === mm, m, { timeout: 90000 });
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('response', r => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
};
const ARTS: [party: string[], moves: [hero: string, ability: string][]][] = [
  [
    ['kai', 'ren', 'sora'],
    [
      ['kai', 'ult_kai'],
      ['ren', 'ult_ren'],
      ['sora', 'ult_sora'],
      ['kai', 'link_kai_ren'],
      ['sora', 'link_kai_sora'],
      ['ren', 'link_ren_sora'],
      ['kai', 'trio_kai_ren_sora'],
    ],
  ],
  [
    ['ren', 'sora', 'vex'],
    [
      ['vex', 'ult_vex'],
      ['vex', 'link_ren_vex'],
      ['sora', 'link_sora_vex'],
      ['ren', 'trio_ren_sora_vex'],
    ],
  ],
  [['kai', 'vex'], [['vex', 'link_kai_vex']]],
  [
    ['kai', 'ren', 'astra'],
    [
      ['astra', 'ult_astra'],
      ['astra', 'link_kai_astra'],
      ['ren', 'link_ren_astra'],
    ],
  ],
  [
    ['sora', 'vex', 'astra'],
    [
      ['sora', 'link_sora_astra'],
      ['vex', 'link_vex_astra'],
    ],
  ],
];
for (const [party, moves] of ARTS)
  test(`arts in the scene: ${party.join(' + ')}`, async ({ page }) => {
    test.setTimeout(420000);
    await page.setViewportSize({ width: 1280, height: 720 });
    const errors = watch(page);
    await page.goto('/?qa=1');
    await page.getByTestId('tactics-button').click();
    await page.getByTestId('tx-tab-practice').click();
    await page.getByTestId('tx-opt-timing').click();
    await page.getByTestId(`tx-opt-timing-${'auto'}`).click();
    await page.getByTestId('tx-opt-training').check();
    await page.getByTestId('tx-card-patrol').click();
    if (!party.includes('kai')) await page.getByTestId('tx-hero-kai').click();
    for (const h of party) if (h !== 'kai') await page.getByTestId(`tx-hero-${h}`).click();
    await page.getByTestId('tx-begin').click();
    await wait(page, 'command');
    for (const [hero, ability] of moves) {
      await wait(page, 'command');
      await page.waitForTimeout(300);
      const err = await page.evaluate(
        ([h, a]) => {
          const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl,
            s = c.state;
          for (const x of s.actors) {
            x.hp = x.maxHp = 1e6;
            if (x.side === 'enemy') {
              x.nextAct = 1e9;
              if (x.brk) x.brk.cur = x.brk.max = 1e6;
            } else {
              x.ult = 100;
              x.nextAct = 0;
              x.famCd = 9;
            }
          }
          s.link = 100;
          const me = s.actors.find(x => x.defId === h)!;
          s.active = me.id;
          const foe = s.actors.find(x => x.side === 'enemy')!;
          return c.choose({
            ability: a!,
            target: ['ult_kai', 'ult_sora', 'link_kai_sora', 'link_ren_sora', 'link_sora_vex', 'trio_kai_ren_sora'].includes(a!)
              ? undefined
              : foe.id,
          });
        },
        [hero, ability] as const,
      );
      expect(err, ability).toBeNull();
      await page.waitForTimeout(700);
      await page.screenshot({ path: `test-results/tx/arts/${ability}.jpg`, type: 'jpeg', quality: 70 });
      await page.waitForTimeout(300);
      await wait(page, 'command');
      await page.waitForTimeout(500);
      const rest = await page.evaluate(() =>
        [...(window as unknown as { __TX_QA__: Q }).__TX_QA__.game.scene.scenes.find(s => s.heroes)!.heroes!.values()].map(h => ({
          dx: Math.round(h.spr.x - h.bx),
          dy: Math.round(h.spr.y - h.by),
          visible: h.spr.visible,
          alpha: h.spr.alpha,
          angle: h.spr.angle,
        })),
      );
      for (const r of rest) expect(r, ability).toEqual({ dx: 0, dy: 0, visible: true, alpha: 1, angle: 0 });
    }
    expect(errors).toEqual([]);
  });
