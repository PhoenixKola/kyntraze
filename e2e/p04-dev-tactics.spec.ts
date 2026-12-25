import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 Tactics review films. Labelled QA (?qa=1, Practice > training): survival and ready resources are arranged on the controller's state between commands; every action
   is a real command (ctl.choose) played by the real scene at Standard pace with auto timing. Stills every frame-ish into test-results/p04-<run>/tx-<set>/, plus a video.
   P04_TX=kai,ren,sora,vex,astra,arts,foes (default kai). */
type Actor = {
  id: string;
  defId: string;
  side: string;
  hp: number;
  maxHp: number;
  energy: number;
  drive: number;
  form: number;
  formLeft: number;
  cooldowns: Record<string, number>;
  nextAct: number;
  ult: number;
  famCd: number;
  od: number;
  brk: { cur: number; max: number } | null;
  ko: boolean;
  partOf: string | null;
  intent: { ability: string; targets: string[] } | null;
  queued: string | null;
  spent: string[];
};
type Q = {
  ctl: {
    mode: string;
    prompt: { elapsed: number; live: boolean; kinds: string[] } | null;
    choose: (c: { ability: string; target?: string; form?: number }) => string | null;
    abilities: () => { id: string; target: string }[];
    state: { tick: number; active: string | null; link: number; actors: Actor[] };
  };
};
const SETS = (process.env.P04_TX ?? 'kai').split(',').filter(Boolean);
const FORMS: Record<string, number> = { kai: 4, ren: 3, sora: 3, vex: 3, astra: 3 };
const ARTS: Record<string, [string[], [string, string][]]> = {
  'arts-a': [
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
  'arts-b': [
    ['ren', 'sora', 'vex'],
    [
      ['vex', 'ult_vex'],
      ['vex', 'link_ren_vex'],
      ['sora', 'link_sora_vex'],
      ['ren', 'trio_ren_sora_vex'],
    ],
  ],
  'arts-c': [
    ['kai', 'vex', 'astra'],
    [
      ['vex', 'link_kai_vex'],
      ['astra', 'ult_astra'],
      ['astra', 'link_kai_astra'],
      ['vex', 'link_vex_astra'],
    ],
  ],
  'arts-d': [
    ['ren', 'sora', 'astra'],
    [
      ['ren', 'link_ren_astra'],
      ['sora', 'link_sora_astra'],
    ],
  ],
};
const NO_TARGET = new Set(['self', 'all', 'ally', 'fallen']);
const wait = (page: Page, m: string) =>
  page.waitForFunction(mm => (window as unknown as { __TX_QA__?: Q }).__TX_QA__?.ctl.mode === mm, m, { timeout: 120000 });
const BOSSES: [string, string][] = [
  ['gloam', 'oathkeeper'],
  ['ashen', 'mirror_tyrant'],
  ['aetherfall', 'castellan'],
  ['aetherfall', 'hollow_choir'],
  ['paradox', 'paradox_regent'],
  ['paradox', 'chronophage'],
  ['paradox', 'void_sovereign'],
];
const FRIENDLY = ['cantor_rally', 'bulwark_bastion', 'harmony'];
const OWN = [
  'stalker_coil',
  'breaker_raise',
  'aegis_raise',
  'lance_lock',
  'scribe_inscribe',
  'harrier_blink',
  'seraph_vanish',
  'regent_split',
  'oath_stance',
  'oath_feint',
  'oath_step',
  'mirror_aspect',
  'overload_charge',
  'collapse_charge',
];
const ALL = [
  'shard_volley',
  'breaker_slam',
  'sigil_pulse',
  'husk_well',
  'fracture_quake',
  'seraph_ring',
  'seraph_spiral',
  'crystal_sweep',
  'pillar_fall',
  'core_burst',
  'fold_collapse',
  'echo_barrage',
  'oath_wave',
  'prism_volley',
  'mirror_nova',
  'time_wells',
  'time_ring',
  'overload_burst',
  'dirge',
  'voice_ring',
  'void_sweep',
  'void_lanes',
  'void_beams',
  'collapse_pulse',
];
/** the foe acts now with this move (same targeting as the B41 adversaries spec); everyone survives */
async function forceFoe(page: Page, foe: string, ab: string) {
  await wait(page, 'command');
  await page.evaluate(
    ({ id, ab, F, O, A }) => {
      const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl,
        s = c.state;
      for (const a of s.actors) {
        if (a.ko) continue;
        a.hp = a.maxHp = 100000;
        if (a.side === 'hero') {
          a.energy = 100;
          a.cooldowns = {};
        } else {
          a.nextAct = s.tick + 100000;
          if (a.brk) a.brk.cur = a.brk.max = 1e6;
        }
      }
      const f = s.actors.find(a => a.id === id)!,
        heroes = s.actors.filter(a => a.side === 'hero' && !a.ko).map(a => a.id),
        foes = s.actors.filter(a => a.side === 'enemy' && !a.ko).map(a => a.id);
      f.intent = { ability: ab, targets: F.includes(ab) ? foes : O.includes(ab) ? [f.id] : A.includes(ab) ? heroes : [heroes[0]] };
      f.queued = null;
      f.spent = [];
      f.nextAct = s.tick;
      c.choose({ ability: 'guard' });
    },
    { id: foe, ab, F: FRIENDLY, O: OWN, A: ALL },
  );
  await page.waitForTimeout(500);
  await wait(page, 'command');
}
async function open(page: Page, encounter: string, party: string[], realm?: string) {
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-opt-training').check();
  await page.getByTestId('tx-opt-timing').click();
  await page.getByTestId('tx-opt-timing-auto').click();
  if (realm) await page.getByTestId(`tx-arena-${realm}`).click();
  await page.getByTestId(`tx-card-${encounter}`).click();
  if (!party.includes('kai')) await page.getByTestId('tx-hero-kai').click();
  for (const h of party) if (h !== 'kai') await page.getByTestId(`tx-hero-${h}`).click();
  await page.getByTestId('tx-begin').click();
  await wait(page, 'command');
  await page.waitForTimeout(1200);
}
/** everyone alive and ready; the chosen hero acts next; foes wait */
const ready = (page: Page, hero: string) =>
  page.evaluate(h => {
    const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl,
      s = c.state;
    for (const a of s.actors) {
      a.hp = a.maxHp = 100000;
      if (a.side === 'hero') {
        a.energy = 100;
        a.cooldowns = {};
        a.drive = 100;
        a.ult = 100;
        a.od = 100;
        a.famCd = 9;
        a.nextAct = 0;
        if (a.form) a.formLeft = 9;
      } else {
        if (a.brk) a.brk.cur = a.brk.max = 1e6;
        a.nextAct = 1e9;
      }
    }
    s.link = 100;
    s.active = s.actors.find(a => a.defId === h)!.id;
  }, hero);
async function cast(
  page: Page,
  hero: string,
  cmd: { ability: string; target?: string; form?: number },
  marks: Record<string, number>,
  frame: () => number,
) {
  await wait(page, 'command');
  await ready(page, hero);
  await page.waitForTimeout(350);
  marks[`${hero}:${cmd.ability}${cmd.form ?? ''}`] = frame();
  const err = await page.evaluate(
    ({ NO, ...c }) => {
      const q = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
      const ab = q.abilities().find(a => a.id === c.ability);
      const foe = q.state.actors.find(a => a.side === 'enemy' && a.hp > 0)!;
      const me = q.state.actors.find(a => a.id === q.state.active)!;
      const t = c.target ?? (ab && NO.includes(ab.target) ? (ab.target === 'ally' ? me.id : undefined) : foe.id);
      return q.choose({ ...c, target: t });
    },
    { ...cmd, NO: [...NO_TARGET] },
  );
  expect(err, cmd.ability).toBeNull();
  await page.waitForTimeout(250);
  await wait(page, 'command');
}
async function film(page: Page, dir: string, act: (frame: () => number) => Promise<void>) {
  let i = 0,
    done = false;
  await page.goto('/?qa=1');
  await page.waitForTimeout(500);
  const loop = (async () => {
    while (!done) await page.screenshot({ path: `${dir}/f-${String(i++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 72 });
  })();
  await act(() => i);
  done = true;
  await loop;
  return i;
}
for (const set of SETS)
  test(`tactics film: ${set}`, async ({ browser }) => {
    test.setTimeout(set === 'bosses' ? 2_400_000 : 900_000);
    const dir = `${p04RunDir()}/tx-${set}`;
    mkdirSync(dir, { recursive: true });
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir, size: { width: 1280, height: 720 } },
    });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => {
      if (m.type() === 'error') errors.push(m.text());
    });
    const marks: Record<string, number> = {};
    const n = await film(page, dir, async frame => {
      if (FORMS[set]) {
        const party = [set];
        await open(page, 'patrol', party);
        for (let f = 0; f < FORMS[set]; f++) {
          if (f) await cast(page, set, { ability: 'transform', form: f }, marks, frame);
          await ready(page, set);
          const kit = await page.evaluate(() =>
            (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl
              .abilities()
              .map(a => a.id)
              .filter(id => !['transform', 'revert', 'overdrive'].includes(id)),
          );
          for (const id of kit) await cast(page, set, { ability: id }, marks, frame);
          if (f) {
            await cast(page, set, { ability: 'overdrive' }, marks, frame);
            await cast(page, set, { ability: kit[0] }, marks, frame);
            await cast(page, set, { ability: 'revert' }, marks, frame);
          }
        }
      } else if (ARTS[set]) {
        const [party, moves] = ARTS[set];
        await open(page, 'patrol', party);
        for (const [h, a] of moves) await cast(page, h, { ability: a }, marks, frame);
      } else if (set === 'world') {
        type W = { ctl: { ready: boolean; near: string | null; request: string | null; pos: [number, number] } };
        const ready = () =>
          page.waitForFunction(() => (window as unknown as { __TXW_QA__?: W }).__TXW_QA__?.ctl.ready === true, null, { timeout: 60000 });
        const skip = async () => {
          for (let i = 0; i < 30; i++) {
            await page.waitForTimeout(150);
            if (await page.getByTestId('tx-chapter').count()) {
              await page.waitForTimeout(1200);
              await page.getByTestId('tx-chapter-go').click();
              continue;
            }
            if (await page.getByTestId('tx-story').count()) {
              await page.getByTestId('tx-story-skip').click();
              continue;
            }
            return;
          }
        };
        const hold = async (k: string, ms: number) => {
          await page.keyboard.down(k);
          await page.waitForTimeout(ms);
          await page.keyboard.up(k);
          await page.waitForTimeout(450);
        };
        await page.goto('/?qa=1');
        await page.evaluate(() => {
          localStorage.removeItem('kyntraze-tactics-v1-qa');
          localStorage.removeItem('kyntraze-tactics-v1-qa.bak');
        });
        await page.getByTestId('tactics-button').click();
        await page.getByTestId('tx-newgame').click();
        await page.getByTestId('tx-opt-timing').click();
        await page.getByTestId('tx-opt-timing-auto').click();
        await page.getByTestId('tx-new-confirm').click();
        await page.getByTestId('tx-story').waitFor();
        await skip();
        await ready();
        await page.waitForTimeout(900);
        marks.sanctuaryWalk = frame();
        for (const [k, ms] of [
          ['w', 900],
          ['d', 700],
          ['s', 600],
          ['a', 900],
        ] as const)
          await hold(k, ms);
        marks.clickWalk = frame();
        const box = (await page.locator('canvas').first().boundingBox())!;
        await page.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.58);
        await page.waitForTimeout(1600);
        marks.keeper = frame();
        await page.evaluate(() => {
          (window as unknown as { __TXW_QA__: W }).__TXW_QA__.ctl.request = 'npc:hesta';
        });
        await page.getByTestId('tx-story').waitFor({ timeout: 40000 });
        await page.waitForTimeout(900);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
        await page.keyboard.press('Escape');
        marks.gate = frame();
        await page.evaluate(() => {
          (window as unknown as { __TXW_QA__: W }).__TXW_QA__.ctl.request = 'gate';
        });
        await page.getByTestId('tx-worldmap').waitFor({ timeout: 40000 });
        await page.waitForTimeout(900);
        await page.getByTestId('tx-area-gloam').click();
        await page.waitForTimeout(1500);
        await skip();
        await ready();
        await page.waitForTimeout(600);
        await skip();
        await page.waitForTimeout(600);
        marks.gloamWalk = frame();
        for (const [k, ms] of [
          ['w', 800],
          ['a', 700],
          ['d', 1200],
        ] as const)
          await hold(k, ms);
        await skip();
        await ready();
        marks.toFight = frame();
        await page.evaluate(() => {
          (window as unknown as { __TXW_QA__: W }).__TXW_QA__.ctl.request = 'fight:patrol';
        });
        await page.getByTestId('tx-plate').waitFor({ timeout: 40000 });
        await page.waitForTimeout(1200);
      } else if (set === 'bosses') {
        for (const [realm, enc] of BOSSES.filter(([, e]) => !process.env.P04_BOSSES || process.env.P04_BOSSES.split(',').includes(e))) {
          await open(page, enc, ['kai', 'ren', 'sora'], realm);
          const core = await page.evaluate(
            () => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.actors.find(a => a.side === 'enemy' && !a.partOf)!,
          );
          const abilities = await page.evaluate(async id => {
            const m = await import(/* @vite-ignore */ '/src/tactics/content/foes.ts' as string);
            return (m as { ENEMIES: Record<string, { abilities: string[] }> }).ENEMIES[id].abilities;
          }, core.defId);
          for (const ab of abilities) {
            marks[`${enc}:${ab}`] = frame();
            await forceFoe(page, core.id, ab);
          }
          marks[`${enc}:fall`] = frame();
          for (let k = 0; k < 48; k++) {
            await page.waitForFunction(
              () => ['command', 'over'].includes((window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.mode),
              undefined,
              { timeout: 120000 },
            );
            if ((await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.mode)) === 'over') break;
            await page.evaluate(() => {
              const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl,
                s = c.state;
              for (const a of s.actors) {
                if (a.ko) continue;
                if (a.side === 'hero') {
                  a.hp = a.maxHp = 100000;
                  a.energy = 100;
                  a.cooldowns = {};
                } else {
                  a.nextAct = 1e9;
                  if (a.brk) a.brk.cur = a.brk.max = 1e6;
                }
              }
              const t = s.actors.filter(a => a.side === 'enemy' && !a.ko).sort((a, b) => (a.partOf ? 0 : 1) - (b.partOf ? 0 : 1))[0];
              if (!t) return;
              t.hp = 1;
              const me = s.actors.find(a => a.id === s.active)!;
              c.choose({ ability: `${me.defId}_attack${me.form}`, target: t.id });
            });
            await page.waitForTimeout(400);
          }
          await page.waitForTimeout(3200);
        }
      } else if (set === 'foes') {
        for (const enc of ['patrol', 'warden']) {
          await open(page, enc, ['kai', 'ren']);
          for (let k = 0; k < 6; k++) {
            await wait(page, 'command');
            await page.evaluate(() => {
              const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl,
                s = c.state;
              for (const a of s.actors) {
                a.hp = a.maxHp = 100000;
                if (a.side === 'enemy' && a.brk) a.brk.cur = a.brk.max = 1e6;
              }
              c.choose({ ability: 'guard' });
            });
            await page.waitForTimeout(200);
          }
        }
      }
      await page.waitForTimeout(800);
    });
    report(`tx-${set}.json`, { frames: n, marks, errors });
    const v = page.video();
    await ctx.close();
    await v?.saveAs(`${dir}/${set}.webm`);
    await v?.delete();
    expect(errors).toEqual([]);
  });
