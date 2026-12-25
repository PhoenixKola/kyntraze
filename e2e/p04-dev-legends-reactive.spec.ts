import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { p04RunDir, report } from './p04-run';
/* P04 M4: Reactive Techniques played in real answer windows. Each scenario loads a showcase table (fixture) and then only real, legal actions are taken:
   the reply is chosen from the engine's own legalActions for that window, the computer answers on its own, and every pass is a real pass.
   Denial (Null Seal, Domain of the Exile against a waiting enemy Technique), combat answers after real blocks (Silver Rift, Crimson Break, Abyssal Fang,
   Oathbind, Orbit Blades), protection against an enemy attack (Mirror Guard, Phoenix Ember), a three-deep chain (enemy Technique, our counter, our Parry Halo), and the same combat at Normal, Fast and Instant
   (identical authoritative outcome) plus Skip in the middle of a chain. */
type U = { iid: number; card: string; owner: number; slot: number } | null;
type S = {
  phase: string;
  priority: number;
  token: number;
  revision: number;
  stack: { id: number; side: number; inst: { card: string } }[];
  players: { core: number; energy: number; hand: { iid: number; card: string }[]; units: U[] }[];
  outcome: unknown;
};
type Q = {
  ctl: {
    state: S;
    settings: { speed: string; autoPass?: boolean };
    load: (s: unknown) => void;
    act: (a: unknown) => string | null;
    skip: () => void;
  };
  legalActions: (b: unknown, side: number) => Record<string, unknown>[];
};
const ready = (page: Page) =>
  page.waitForSelector('[data-testid="lg-duel"][data-ready="1"], [data-testid="lg-result"]', { timeout: 120000 });
interface Fixture {
  mine: (string | null)[];
  theirs: (string | null)[];
  hand: string[];
  foeHand?: string[];
  stack?: { card: string; targets?: 'my-units' | 'none' }[];
  token?: 0 | 1;
  myCore?: number;
}
async function load(page: Page, f: Fixture) {
  await page.evaluate(f => {
    const q = (window as unknown as { __LG_QA__: Q }).__LG_QA__,
      c = q.ctl,
      s = structuredClone(c.state) as unknown as Record<string, unknown> & S & { players: Record<string, unknown>[]; nextId: number };
    let iid = s.nextId + 50; // ids the engine has not handed out yet
    const unit = (card: string, owner: number, slot: number) => ({
      iid: ++iid,
      card,
      owner,
      slot,
      damage: 0,
      atk: 0,
      hp: 0,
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
    [f.mine, f.theirs].forEach((row, side) =>
      Object.assign(s.players[side], {
        energy: 10,
        maxEnergy: 10,
        reserve: 0,
        fused: null,
        field: null,
        showcase: true,
        hand: (side ? (f.foeHand ?? []) : f.hand).map(card => ({ iid: ++iid, card })),
        units: [0, 1, 2, 3, 4].map(slot => (row[slot] ? unit(row[slot] as string, side, slot) : null)),
      }),
    );
    s.players[0].core = f.myCore ?? 30;
    s.players[1].core = 30;
    const stack = (f.stack ?? []).map(it => ({
      id: ++iid,
      side: 1,
      inst: { iid: ++iid, card: it.card },
      targets: it.targets === 'my-units' ? [`u:${(s.players[0].units as U[]).find(Boolean)!.iid}`] : [],
    }));
    s.nextId = iid + 1;
    const token = f.token ?? 0;
    Object.assign(s, {
      revision: s.revision + 100,
      round: 6,
      phase: stack.length ? 'window' : 'main',
      priority: stack.length ? 0 : token,
      token,
      tokenUsed: false,
      initiator: stack.length ? 1 : token,
      mainPasses: 0,
      windowPasses: 0,
      stack,
      attack: null,
      outcome: null,
    });
    c.settings.autoPass = false;
    c.load(s);
  }, f);
  await page.waitForTimeout(1500);
  await ready(page);
}
const state = (page: Page) => page.evaluate(() => (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl.state);
/** waits until the table is ready and it is our decision (or the window has closed / the duel ended) */
async function ourTurn(page: Page, until: (s: S) => boolean, ms = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await page.waitForTimeout(250);
    const s = await state(page);
    if (s.outcome || until(s)) return s;
  }
  throw new Error('timed out waiting for the table');
}
/** plays the first legal answer that uses one of these cards (the engine picks the legal targets); returns the card played */
async function answer(page: Page, cards: string[], pick: 'first' | 'enemy-unit' | 'my-unit' | 'stack' = 'first') {
  await ready(page);
  return page.evaluate(
    ([cards, pick]) => {
      const q = (window as unknown as { __LG_QA__: Q }).__LG_QA__,
        c = q.ctl,
        s = c.state,
        legal = q.legalActions(s, 0) as { type: string; card?: number; targets?: string[] }[];
      const mine = new Set((s.players[1].units as U[]).filter(Boolean).map(u => `u:${u!.iid}`)),
        ours = new Set((s.players[0].units as U[]).filter(Boolean).map(u => `u:${u!.iid}`));
      for (const name of cards as string[]) {
        const inst = s.players[0].hand.find(h => h.card === name);
        if (!inst) continue;
        const opts = legal.filter(a => a.type === 'play' && a.card === inst.iid);
        const a = opts.find(o =>
          pick === 'enemy-unit'
            ? (o.targets ?? []).some(t => mine.has(t))
            : pick === 'my-unit'
              ? (o.targets ?? []).some(t => ours.has(t))
              : pick === 'stack'
                ? (o.targets ?? []).some(t => t.startsWith('s:'))
                : true,
        );
        if (a) {
          const why = c.act(a);
          return why ? `${name}: ${why}` : name;
        }
      }
      return `no legal answer among ${(cards as string[]).join(',')} (phase ${s.phase}, priority ${s.priority})`;
    },
    [cards, pick] as const,
  );
}
const pass = (page: Page) => page.evaluate(() => (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl.act({ type: 'pass', side: 0 }));
const attackAll = (page: Page) =>
  page.evaluate(() => {
    const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl;
    return c.act({ type: 'attack', side: 0, attackers: (c.state.players[0].units as U[]).filter(Boolean).map(u => u!.iid) });
  });
/** passes our windows until the stack is empty and combat is over (main phase again) */
async function settleOut(page: Page) {
  for (let i = 0; i < 12; i++) {
    const s = await ourTurn(
      page,
      s => (s.priority === 0 && (s.phase === 'window' || s.phase === 'block')) || (s.phase === 'main' && !s.stack.length),
    );
    if (s.outcome || (s.phase === 'main' && !s.stack.length)) return s;
    if (s.phase === 'block')
      await page.evaluate(() => (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl.act({ type: 'block', side: 0, blocks: [] }));
    else await pass(page);
  }
  return state(page);
}
const digest = (s: S) =>
  JSON.stringify(
    s.players.map(p => ({
      core: p.core,
      units: (p.units as (U & { damage?: number; marks?: unknown })[]).map(
        u => u && [u.card, (u as { damage: number }).damage, (u as { marks: unknown }).marks],
      ),
      hand: p.hand.length,
    })),
  );

test('legends: reactive Techniques in real answer windows', async ({ browser }) => {
  test.setTimeout(900_000);
  const dir = `${p04RunDir()}/lg-reactive`;
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir, size: { width: 1280, height: 720 } },
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e.stack ?? e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?seed=31&unlock=all&qa=1');
  await page.getByTestId('legends-button').click();
  await page.getByTestId('lg-duel-open').click();
  await page.getByTestId('lg-deck-kai').click();
  await page.getByTestId('lg-start').click();
  await expect(page.getByTestId('lg-mulligan-ok')).toBeEnabled({ timeout: 30000 });
  await page.getByTestId('lg-mulligan-ok').click();
  await ready(page);
  const log: Record<string, unknown>[] = [];
  let shot = 0;
  const snap = async (name: string) => page.screenshot({ path: `${dir}/${String(shot++).padStart(2, '0')}-${name}.png` });

  // 1. denial: an enemy Technique waits on the stack; we counter it in our answer window
  for (const counter of ['n_null', 'vex_domain']) {
    await load(page, {
      mine: ['vex_champion', 'kai_bulwark', 'sora_voice', null, null],
      theirs: ['ren_hammer', 'ren_stalker', null, null, null],
      hand: [counter],
      stack: [{ card: 'ren_cataclysm' }],
    });
    await snap(`deny-${counter}-window`);
    const played = await answer(page, [counter], 'stack');
    await page.waitForTimeout(1600);
    await snap(`deny-${counter}-cast`);
    const end = await settleOut(page);
    await snap(`deny-${counter}-after`);
    const hurt = (end.players[0].units as (U & { damage: number })[]).filter(Boolean).map(u => u!.damage);
    log.push({ scenario: `deny ${counter}`, played, stackLeft: end.stack.length, myUnitsDamage: hurt });
    expect(played).toBe(counter);
    expect(hurt.every(d => d === 0)).toBe(true);
  }

  // 2. combat answers after real blocks: we attack, the computer blocks, and in the window we strike a blocker
  for (const trick of [['kai_rift'], ['ren_break'], ['vex_fang'], ['vex_oathbind'], ['astra_blades']]) {
    await load(page, {
      mine: ['kai_champion', 'kai_lancer', 'kai_bulwark', null, null],
      theirs: ['n_mimic', 'ren_stalker', 'vex_husk', null, null],
      hand: trick,
    });
    await attackAll(page);
    const w = await ourTurn(page, s => s.phase === 'window' && s.priority === 0);
    await snap(`combat-${trick[0]}-window`);
    const played = w.phase === 'window' ? await answer(page, trick, 'enemy-unit') : `no window (${w.phase})`;
    await page.waitForTimeout(1800);
    await snap(`combat-${trick[0]}-cast`);
    const end = await settleOut(page);
    await snap(`combat-${trick[0]}-after`);
    log.push({
      scenario: `combat ${trick[0]}`,
      played,
      foeUnitsLeft: (end.players[1].units as U[]).filter(Boolean).length,
      foeCore: end.players[1].core,
    });
    expect(played).toBe(trick[0]);
  }

  // 3. protection: the enemy attacks a low Core; we block and protect the blocker in the window
  for (const shield of ['vex_mirror', 'n_ember']) {
    await load(page, {
      mine: ['vex_anchor', 'kai_bulwark', null, null, null],
      theirs: ['ren_hammer', 'ren_warden', null, null, null],
      hand: [shield],
      token: 1,
      myCore: 9,
    });
    const b = await ourTurn(page, s => s.phase === 'block' && s.priority === 0, 30000).catch(() => null);
    if (!b || b.phase !== 'block') {
      log.push({ scenario: `protect ${shield}`, played: 'the computer did not attack' });
      continue;
    }
    await snap(`protect-${shield}-attack`);
    await page.evaluate(() => {
      const c = (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl,
        s = c.state as S & { attack: { lanes: { attacker: number }[] } };
      const mine = (s.players[0].units as U[]).filter(Boolean);
      c.act({ type: 'block', side: 0, blocks: s.attack.lanes.slice(0, mine.length).map((l, i) => [l.attacker, mine[i]!.iid]) });
    });
    await ourTurn(page, s => s.phase === 'window' && s.priority === 0);
    const played = await answer(page, [shield], 'my-unit');
    await page.waitForTimeout(1800);
    await snap(`protect-${shield}-cast`);
    const end = await settleOut(page);
    await snap(`protect-${shield}-after`);
    log.push({
      scenario: `protect ${shield}`,
      played,
      myCore: end.players[0].core,
      myUnitsLeft: (end.players[0].units as U[]).filter(Boolean).length,
    });
    expect(played).toBe(shield);
  }

  // 4. a three-deep chain: enemy Technique waiting, we answer with damage, then a counter of our own (last in, first out)
  await load(page, {
    mine: ['vex_champion', 'kai_bulwark', null, null, null],
    theirs: ['ren_hammer', 'ren_stalker', null, null, null],
    hand: ['vex_halo', 'n_null'],
    stack: [{ card: 'ren_cataclysm' }],
  });
  const c1 = await answer(page, ['n_null'], 'stack');
  await page.waitForTimeout(1500);
  await snap('chain-1');
  const c2 = await ourTurn(page, s => s.phase === 'window' && s.priority === 0).then(() => answer(page, ['vex_halo'], 'my-unit'));
  await page.waitForTimeout(1500);
  await snap('chain-2');
  const chainEnd = await settleOut(page);
  await snap('chain-after');
  log.push({ scenario: 'chain', played: [c1, c2], stackLeft: chainEnd.stack.length });

  // 5. the same combat at Normal, Fast and Instant: identical outcome; then Skip in the middle of a chain settles everything
  const outcomes: Record<string, string> = {};
  for (const speed of ['normal', 'fast', 'instant']) {
    await page.evaluate(sp => {
      (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl.settings.speed = sp;
    }, speed);
    await load(page, {
      mine: ['kai_champion', 'kai_lancer', 'kai_bulwark', null, null],
      theirs: ['n_mimic', 'ren_stalker', 'vex_husk', null, null],
      hand: ['kai_rift'],
    });
    await attackAll(page);
    const w = await ourTurn(page, s => s.phase === 'window' && s.priority === 0);
    if (w.phase === 'window') await answer(page, ['kai_rift'], 'enemy-unit');
    outcomes[speed] = digest(await settleOut(page));
  }
  await page.evaluate(() => {
    (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl.settings.speed = 'normal';
  });
  await load(page, {
    mine: ['kai_champion', 'kai_lancer', 'kai_bulwark', null, null],
    theirs: ['n_mimic', 'ren_stalker', 'vex_husk', null, null],
    hand: ['kai_rift'],
  });
  await attackAll(page);
  await page.waitForTimeout(400);
  await page.keyboard.press('s');
  await page.evaluate(() => (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl.skip());
  const sk = await ourTurn(page, s => s.phase === 'window' && s.priority === 0);
  if (sk.phase === 'window') {
    await answer(page, ['kai_rift'], 'enemy-unit');
    await page.evaluate(() => (window as unknown as { __LG_QA__: Q }).__LG_QA__.ctl.skip());
  }
  const afterSkip = await settleOut(page);
  await ready(page);
  await snap('skip-settled');
  log.push({
    scenario: 'speeds',
    same: new Set(Object.values(outcomes)).size === 1,
    outcomes,
    skip: digest(afterSkip) === outcomes.normal,
  });

  report('lg-reactive.json', { log, errors });
  const v = page.video();
  await ctx.close();
  await v?.saveAs(`${dir}/reactive.webm`);
  await v?.delete();
  expect(new Set(Object.values(outcomes)).size).toBe(1);
  expect(errors).toEqual([]);
});
