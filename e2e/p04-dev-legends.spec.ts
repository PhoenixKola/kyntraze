import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 Legends review films. The QA hook lays out a showcase table (awakening conditions waived, as in the ?unlock=all duel) and tops up energy between actions;
   every action is a real `ctl.act` played by the real scene at Normal pace while the computer answers on its own. P04_LG=kai,ren,sora,vex,astra,pairs. */
type Q = {
  ctl: {
    state: { players: Record<string, unknown>[] } & Record<string, unknown>;
    load: (s: unknown) => void;
    act: (a: unknown) => string | null;
  };
};
const SETS = (process.env.P04_LG ?? 'kai').split(',').filter(Boolean);
const TECH: Record<string, string[]> = {
  kai: ['kai_lance', 'kai_bloom', 'kai_cannon', 'kai_fang', 'kai_vortex'],
  ren: ['ren_chain', 'ren_meteor', 'ren_cyclone', 'ren_maul', 'ren_cataclysm', 'ren_catastrophe'],
  sora: ['sora_volley', 'sora_spear', 'sora_prison', 'sora_lance', 'sora_judgment', 'sora_horizon'],
  vex: ['vex_ruin', 'vex_oathbind', 'vex_execution', 'vex_legion', 'vex_horizon', 'vex_severance'],
  astra: [
    'astra_shards',
    'astra_crush',
    'astra_blades',
    'astra_horizon',
    'astra_crown',
    'astra_imperial',
    'astra_worldbreaker',
    'astra_collapse',
  ],
};
const PAIRS: [string, string, string][] = [
  ['kai', 'ren', 'kai_dragonfall'],
  ['sora', 'kai', 'sora_convergence'],
  ['ren', 'sora', 'ren_singularity'],
  ['sora', 'vex', 'sora_horizon_link'],
];
const ready = (page: Page) =>
  page.waitForSelector('[data-testid="lg-duel"][data-ready="1"], [data-testid="lg-result"]', { timeout: 120000 });
async function table(page: Page, mine: (string | null)[], theirs: (string | null)[], hand: string[]) {
  await page.evaluate(
    ([mine, theirs, hand]) => {
      const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
        s = structuredClone(c.state);
      let iid = 900;
      const unit = (card: string, owner: number, slot: number) => ({
        iid: ++iid,
        card,
        owner,
        slot,
        damage: 0,
        atk: 0,
        hp: card === 'n_mimic' ? 40 : 0,
        roundAtk: 0,
        roundHp: 0,
        keywords: {},
        exhausted: false,
        relic: null,
        marks: {},
        guard: 0,
        form: 0,
        overdrive: false,
        progress: {},
        hurtBy: [],
        uses: {},
      });
      [mine, theirs].forEach((row, side) =>
        Object.assign(s.players[side], {
          energy: side ? 0 : 10,
          maxEnergy: 10,
          reserve: 0,
          fused: null,
          field: null,
          showcase: true,
          hand: side ? [] : (hand as string[]).map(card => ({ iid: ++iid, card })),
          units: [0, 1, 2, 3, 4].map(slot => ((row as (string | null)[])[slot] ? unit((row as string[])[slot], side, slot) : null)),
        }),
      );
      s.players[1].core = 60;
      s.players[0].core = 60;
      Object.assign(s, {
        revision: (s.revision as number) + 100,
        round: 6,
        phase: 'main',
        priority: 0,
        token: 0,
        tokenUsed: false,
        initiator: 0,
        stack: [],
        attack: null,
        outcome: null,
      });
      c.load(s);
    },
    [mine, theirs, hand] as const,
  );
  await page.waitForTimeout(1200);
}
/** tops up, then performs one real action; returns the engine's refusal, if any */
async function act(page: Page, kind: string, arg: string, marks: Record<string, number>, frame: () => number, errs: string[]) {
  await ready(page);
  await page.waitForTimeout(300);
  // let open windows close with real passes; if the turn has moved on, the fixture hands the main turn and the attack token back
  for (let i = 0; i < 6; i++) {
    const st = await page.evaluate(() => {
      const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
        s = c.state as unknown as { phase: string; priority: number; token: number; tokenUsed: boolean };
      if (s.phase === 'main' && s.priority === 0 && s.token === 0 && !s.tokenUsed) return 'ok';
      if (s.priority === 0 && s.phase !== 'main') {
        c.act({ type: 'pass', side: 0 });
        return 'passed';
      }
      return 'wait';
    });
    if (st === 'ok') break;
    await page.waitForTimeout(700);
    await ready(page);
  }
  await page.evaluate(() => {
    const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
      s = c.state as unknown as Record<string, unknown>;
    if (s.phase === 'main' && s.priority === 0 && s.token === 0 && !s.tokenUsed) return;
    const n = structuredClone(s);
    Object.assign(n, {
      revision: (n.revision as number) + 10,
      phase: 'main',
      priority: 0,
      token: 0,
      tokenUsed: false,
      initiator: 0,
      stack: [],
      attack: null,
      mainPasses: 0,
      windowPasses: 0,
    });
    c.load(n);
  });
  await page.waitForTimeout(500);
  marks[`${kind}:${arg}`] = frame();
  const why = await page.evaluate(
    ([kind, arg]) => {
      const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
        s = c.state as unknown as {
          phase: string;
          priority: number;
          players: {
            energy: number;
            reserve: number;
            core: number;
            hand: { iid: number; card: string }[];
            units: ({ iid: number; card: string; exhausted: boolean; damage: number } | null)[];
          }[];
        };
      const me = s.players[0],
        them = s.players[1];
      me.energy = 10;
      me.core = Math.max(me.core, 40);
      them.core = Math.max(them.core, 40);
      for (const u of [...me.units, ...them.units])
        if (u) {
          u.exhausted = false;
          u.damage = 0;
        }
      for (const u of me.units) if (u) (u as unknown as { hp: number }).hp = Math.max((u as unknown as { hp: number }).hp, 60);
      const foe = them.units.find(Boolean),
        champ = me.units.find(u => u && (u.card.endsWith('_champion') || u.card === arg));
      if (kind === 'play') {
        const inst = me.hand.find(h => h.card === arg);
        if (!inst) return `no ${arg} in hand`;
        const r = c.act({ type: 'play', side: 0, card: inst.iid, targets: foe ? [`u:${foe.iid}`] : [] });
        return r && foe ? c.act({ type: 'play', side: 0, card: inst.iid, targets: [] }) && r : r;
      }
      if (kind === 'attack') return champ ? c.act({ type: 'attack', side: 0, attackers: [champ.iid] }) : 'no champion';
      if (kind === 'awaken') return champ ? c.act({ type: 'awaken', side: 0, unit: champ.iid }) : 'no champion';
      if (kind === 'fuse') {
        const beast = me.units.find(u => u && u.card.endsWith('_beast'));
        return champ && beast ? c.act({ type: 'fuse', side: 0, unit: champ.iid, beast: beast.iid }) : 'no pair';
      }
      return 'unknown';
    },
    [kind, arg] as const,
  );
  if (why) errs.push(`${kind}:${arg} -> ${why}`);
  await page.waitForTimeout(400);
}
async function film(page: Page, dir: string, run: (frame: () => number) => Promise<void>) {
  let i = 0,
    done = false;
  const loop = (async () => {
    while (!done) await page.screenshot({ path: `${dir}/f-${String(i++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 72 });
  })();
  await run(() => i);
  done = true;
  await loop;
  return i;
}
for (const set of SETS)
  test(`legends film: ${set}`, async ({ browser }) => {
    test.setTimeout(900_000);
    const dir = `${p04RunDir()}/lg-${set}`;
    mkdirSync(dir, { recursive: true });
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir, size: { width: 1280, height: 720 } },
    });
    const page = await ctx.newPage();
    const errors: string[] = [],
      refused: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => {
      if (m.type() === 'error' || m.text().includes('[legends]')) errors.push(m.text());
    });
    const marks: Record<string, number> = {};
    await page.goto('/?seed=31&unlock=all');
    await page.getByTestId('legends-button').click();
    await page.getByTestId('lg-duel-open').click();
    await page.getByTestId('lg-deck-kai').click();
    await page.getByTestId('lg-start').click();
    await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 30000 });
    await page.getByTestId('lg-mulligan-ok').click();
    await ready(page);
    const foes = ['n_mimic', 'n_mimic', 'n_mimic', null, null];
    const n = await film(page, dir, async frame => {
      if (TECH[set]) {
        await table(page, [`${set}_champion`, `${set}_beast`, null, null, null], foes, TECH[set]);
        await act(page, 'attack', set, marks, frame, refused);
        for (let f = 1; f <= 3; f++) {
          await act(page, 'awaken', `${set}${f}`, marks, frame, refused);
          await act(page, 'attack', `${set}${f}`, marks, frame, refused);
          if (TECH[set][f - 1]) await act(page, 'play', TECH[set][f - 1], marks, frame, refused);
        }
        await act(page, 'fuse', set, marks, frame, refused);
        await act(page, 'attack', `${set}-od`, marks, frame, refused);
        for (const t of TECH[set].slice(3)) await act(page, 'play', t, marks, frame, refused);
      } else if (set === 'pairs') {
        for (const [a, b, card] of PAIRS) {
          await table(page, [`${a}_champion`, `${b}_champion`, null, null, null], foes, [card]);
          await act(page, 'play', card, marks, frame, refused);
        }
      }
      await page.waitForTimeout(1200);
    });
    report(`lg-${set}.json`, { frames: n, marks, refused, errors });
    const v = page.video();
    await ctx.close();
    await v?.saveAs(`${dir}/${set}.webm`);
    await v?.delete();
    expect(errors).toEqual([]);
  });
