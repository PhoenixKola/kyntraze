import { test, type Page } from '@playwright/test';
/** Short normal-speed videos of representative moments (strongest moves, a reveal, a foe attack answered). Evidence only: TX_CLIPS=<folder under test-results/tx/clips>. */
const OUT = `test-results/tx/clips/${process.env.TX_CLIPS ?? 'run'}`;
test.skip(!process.env.TX_CLIPS, 'opt-in recording: set TX_CLIPS=<name>');
type Actor = {
  id: string;
  side: string;
  hp: number;
  maxHp: number;
  energy: number;
  drive: number;
  form: number;
  formLeft: number;
  cooldowns: Record<string, number>;
  nextAct: number;
  brk: { cur: number; max: number } | null;
};
type Q = {
  ctl: {
    mode: string;
    prompt: { elapsed: number; live: boolean; kinds: string[] } | null;
    choose: (c: { ability: string; target?: string; form?: number }) => string | null;
    state: { active: string | null; actors: Actor[] };
  };
};
const wait = (page: Page, m: string) =>
  page.waitForFunction(mm => (window as unknown as { __TX_QA__?: Q }).__TX_QA__?.ctl.mode === mm, m, { timeout: 90000 });
/** keep everyone alive and ready; push the foes' turns away unless they should act */
const prep = (page: Page, foes: boolean) =>
  page.evaluate(f => {
    const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
    for (const a of c.state.actors) {
      a.hp = a.maxHp = 100000;
      if (a.side === 'hero') {
        a.energy = 100;
        a.cooldowns = {};
        a.drive = 100;
        if (a.form) a.formLeft = 9;
      } else {
        if (a.brk) a.brk.cur = a.brk.max = 1e6;
        if (!f) a.nextAct += 100000;
      }
    }
  }, foes);
const cast = async (page: Page, cmd: { ability: string; target?: string; form?: number }) => {
  await wait(page, 'command');
  await prep(page, false);
  await page.waitForTimeout(250);
  await page.evaluate(c => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.choose(c), cmd);
  await page.waitForTimeout(200);
  await wait(page, 'command');
};
const FINISHERS: Record<string, [number, string, string?][]> = {
  kai: [
    [0, 'kai_r0'],
    [1, 'kai_v1', 'e1'],
    [2, 'kai_r2'],
    [2, 'kai_e2', 'e1'],
    [3, 'kai_v3', 'e1'],
    [2, 'kai_v2', 'e1'],
    [3, 'kai_r3', 'e1'],
  ],
  ren: [
    [0, 'ren_r0'],
    [1, 'ren_v1', 'e1'],
    [2, 'ren_r2'],
    [1, 'ren_r1', 'e1'],
    [2, 'ren_v2', 'e1'],
  ],
  sora: [
    [0, 'sora_r0'],
    [1, 'sora_v1', 'e1'],
    [2, 'sora_r2'],
    [1, 'sora_r1'],
    [2, 'sora_v2', 'e1'],
  ],
  vex: [
    [0, 'vex_r0'],
    [1, 'vex_v1', 'e1'],
    [2, 'vex_v2', 'e1'],
    [1, 'vex_r1'],
    [2, 'vex_r2'],
  ],
};
async function open(page: Page, encounter: string, party: string[], timing: string) {
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-opt-training').check();
  await page.getByTestId('tx-opt-timing').click();
  await page.getByTestId(`tx-opt-timing-${timing}`).click();
  await page.getByTestId(`tx-card-${encounter}`).click();
  if (!party.includes('kai')) await page.getByTestId('tx-hero-kai').click();
  for (const h of party) if (h !== 'kai') await page.getByTestId(`tx-hero-${h}`).click();
  await page.getByTestId('tx-begin').click();
  await wait(page, 'command');
}
for (const hero of Object.keys(FINISHERS))
  test(`clip: ${hero} finishers and reveals`, async ({ browser }) => {
    test.setTimeout(400000);
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: OUT, size: { width: 1280, height: 720 } },
    });
    const page = await ctx.newPage();
    await open(page, 'patrol', [hero], 'auto');
    let form = 0;
    for (const [f, ability, target] of FINISHERS[hero]) {
      if (f !== form) {
        if (form) await cast(page, { ability: 'revert' });
        await cast(page, { ability: 'transform', form: f });
        form = f;
      }
      await cast(page, { ability, target });
    }
    const v = page.video();
    await ctx.close();
    await v?.saveAs(`${OUT}/${hero}.webm`);
    await v?.delete();
  });
test('clip: foes attack and are answered', async ({ browser }) => {
  test.setTimeout(300000);
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: OUT, size: { width: 1280, height: 720 } },
  });
  const page = await ctx.newPage();
  for (const encounter of ['patrol', 'warden']) {
    await open(page, encounter, ['kai', 'ren'], 'standard');
    let reactions = 0,
      turns = 0;
    while (reactions < 6 && turns++ < 4000) {
      const s = await page.evaluate(() => {
        const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
        return { mode: c.mode, live: !!c.prompt?.live, el: c.prompt?.elapsed ?? 0, kinds: c.prompt?.kinds ?? [] };
      });
      if (s.mode === 'over') break;
      if (s.mode === 'reaction' && s.live && s.el >= (reactions % 3 === 2 ? 130 : 275)) {
        await page.keyboard.press(s.kinds.includes('parry') && reactions % 2 === 0 ? 'f' : 'Space');
        reactions++;
        await page.waitForTimeout(80);
        continue;
      }
      if (s.mode === 'timing' && s.el >= 495) {
        await page.keyboard.press('Space');
        await page.waitForTimeout(40);
        continue;
      }
      if (s.mode === 'command') {
        await page.evaluate(() => {
          const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
          for (const a of c.state.actors) a.hp = a.maxHp = 100000;
        });
        await page.waitForTimeout(150);
        await page.evaluate(() => {
          const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
          const foe = c.state.actors.find(a => a.side === 'enemy' && a.hp > 0)!;
          const me = c.state.actors.find(a => a.id === c.state.active)! as Actor & { defId: string };
          c.choose({ ability: `${me.defId}_attack0`, target: foe.id });
        });
        await page.waitForTimeout(100);
        continue;
      }
      await page.waitForTimeout(12);
    }
    await page.waitForTimeout(1500);
  }
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${OUT}/foes.webm`);
  await v?.delete();
});
/** B42: every Ultimate and team technique at normal speed. B43: the story opening, walking the sanctuary, travel and a first fight. */
test('clip: the story opens, the party walks and fights', async ({ browser }) => {
  test.setTimeout(300000);
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: OUT, size: { width: 1280, height: 720 } },
  });
  const page = await ctx.newPage();
  const world = () =>
    page.waitForFunction(() => (window as unknown as { __TXW_QA__?: { ctl: { ready: boolean } } }).__TXW_QA__?.ctl.ready === true);
  const walk = (t: string) =>
    page.evaluate(id => {
      (window as unknown as { __TXW_QA__: { ctl: { request: string } } }).__TXW_QA__.ctl.request = id;
    }, t);
  await page.goto('/?qa=1');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.waitForTimeout(2500);
  await page.getByTestId('tx-newgame').click();
  await page.waitForTimeout(900);
  await page.getByTestId('tx-opt-timing').click();
  await page.getByTestId(`tx-opt-timing-${'auto'}`).click();
  await page.getByTestId('tx-new-confirm').click();
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(3200);
    await page.getByTestId('tx-story-next').click();
  }
  await page.waitForTimeout(3000);
  await page.getByTestId('tx-chapter-go').click();
  await world();
  await page.waitForTimeout(1500);
  for (const [key, ms] of [
    ['w', 1300],
    ['a', 900],
    ['d', 1700],
    ['w', 600],
  ] as const) {
    await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    await page.keyboard.up(key);
  }
  await walk('gate');
  await page.getByTestId('tx-worldmap').waitFor();
  await page.waitForTimeout(2000);
  await page.getByTestId('tx-area-gloam').click();
  await page.waitForTimeout(3200);
  await page.getByTestId('tx-story-skip').click();
  await world();
  await page.waitForTimeout(1800);
  await walk('fight:patrol');
  await page.getByTestId('tx-plate').waitFor();
  await page.waitForTimeout(2200);
  await page.getByTestId('tx-plate-fight').click();
  await page.waitForTimeout(1500);
  await page.getByTestId('tx-begin').click();
  await wait(page, 'command');
  await page.waitForTimeout(2500);
  for (let i = 0; i < 80; i++) {
    const m = await page.evaluate(() => {
      const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
      if (c.mode === 'command') {
        for (const a of c.state.actors) if (a.side === 'enemy') a.hp = Math.min(a.hp, 40);
        const me = c.state.actors.find(a => a.id === c.state.active) as Actor & { defId: string };
        c.choose({ ability: `${me.defId}_attack0`, target: c.state.actors.find(a => a.side === 'enemy' && a.hp > 0)!.id });
      }
      return c.mode;
    });
    if (m === 'over') break;
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(3500);
  await page.getByTestId('tx-exit').click();
  await page.waitForTimeout(4000);
  await page.getByTestId('tx-story-skip').click();
  await world();
  await page.waitForTimeout(1500);
  await page.keyboard.press('m');
  await page.waitForTimeout(1500);
  for (const t of ['camp', 'quests', 'codex']) {
    await page.getByTestId(`tx-tab-${t}`).click();
    await page.waitForTimeout(1200);
  }
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${OUT}/story.webm`);
  await v?.delete();
});
const ARTS: [string, string[], [string, string][]][] = [
  [
    'arts-a',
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
    'arts-b',
    ['ren', 'sora', 'vex'],
    [
      ['vex', 'ult_vex'],
      ['vex', 'link_ren_vex'],
      ['sora', 'link_sora_vex'],
      ['ren', 'trio_ren_sora_vex'],
    ],
  ],
  ['arts-c', ['kai', 'vex'], [['vex', 'link_kai_vex']]],
];
for (const [name, party, moves] of ARTS)
  test(`clip: ${name}`, async ({ browser }) => {
    test.setTimeout(400000);
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: OUT, size: { width: 1280, height: 720 } },
    });
    const page = await ctx.newPage();
    await open(page, 'patrol', party, 'auto');
    for (const [hero, ability] of moves) {
      await wait(page, 'command');
      await page.waitForTimeout(300);
      await page.evaluate(
        ([h, a]) => {
          const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl,
            s = c.state as unknown as { active: string; link: number; actors: (Actor & { defId: string; ult: number; famCd: number })[] };
          for (const x of s.actors) {
            x.hp = x.maxHp = 100000;
            if (x.side === 'enemy') x.nextAct = 1e9;
            else {
              x.ult = 100;
              x.nextAct = 0;
              x.famCd = 9;
            }
          }
          s.link = 100;
          s.active = s.actors.find(x => x.defId === h)!.id;
          c.choose({
            ability: a,
            target: ['ult_kai', 'ult_sora', 'link_kai_sora', 'link_ren_sora', 'link_sora_vex', 'trio_kai_ren_sora'].includes(a)
              ? undefined
              : s.actors.find(x => x.side === 'enemy')!.id,
          });
        },
        [hero, ability] as const,
      );
      await page.waitForTimeout(300);
      await wait(page, 'command');
    }
    const v = page.video();
    await ctx.close();
    await v?.saveAs(`${OUT}/${name}.webm`);
    await v?.delete();
  });
