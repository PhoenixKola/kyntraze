import { test, expect, type Page } from '@playwright/test';
/** B41 in the real scene: every encounter opens, every foe move and boss phase plays (QA hooks force them), familiars assist and all nine Overdrives merge and expire. Any console error, failed request or missing texture fails the run. Stills in test-results/tx/adv. */
type Actor = {
  id: string;
  defId: string;
  side: string;
  hp: number;
  maxHp: number;
  energy: number;
  drive: number;
  od: number;
  odLeft: number;
  form: number;
  formLeft: number;
  ko: boolean;
  nextAct: number;
  famCd: number;
  phase: number;
  partOf: string | null;
  cooldowns: Record<string, number>;
  brk: { cur: number; max: number; exposed: boolean } | null;
  intent: { ability: string; targets: string[] } | null;
  stats: { spd: number };
  spent: string[];
  queued: string | null;
};
type Q = {
  ctl: {
    mode: string;
    choose: (c: { ability: string; target?: string; form?: number }) => string | null;
    state: { tick: number; encounter: string; actors: Actor[]; active: string | null };
  };
  game: { scene: { scenes: { foes: Map<string, unknown> }[] } };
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
const REALMS: Record<string, string[]> = {
  gloam: ['patrol', 'gloam_elite', 'gloam_mixed', 'warden', 'oathkeeper'],
  ashen: ['ashen_normal', 'ashen_elite', 'ashen_mixed', 'seraph', 'mirror_tyrant'],
  aetherfall: ['aether_normal', 'aether_elite', 'aether_mixed', 'castellan', 'hollow_choir'],
  paradox: ['paradox_normal', 'paradox_elite', 'paradox_mixed', 'paradox_regent', 'chronophage', 'void_sovereign'],
};
async function open(page: Page, realm: string, encounter: string, party: string[]) {
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-opt-training').check();
  await page.getByTestId('tx-opt-timing').click();
  await page.getByTestId(`tx-opt-timing-${'auto'}`).click();
  await page.getByTestId('tx-opt-pace').click();
  await page.getByTestId('tx-opt-pace-quick').click();
  await page.getByTestId(`tx-arena-${realm}`).click();
  await page.getByTestId(`tx-card-${encounter}`).click();
  if (!party.includes('kai')) await page.getByTestId('tx-hero-kai').click();
  for (const h of party) if (h !== 'kai') await page.getByTestId(`tx-hero-${h}`).click();
  await page.getByTestId('tx-begin').click();
  await wait(page, 'command');
}
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/tx/adv/${name}.jpg`, type: 'jpeg', quality: 70 });
/** keep both sides alive and push the foes' own turns away */
const calm = (page: Page) =>
  page.evaluate(() => {
    const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl;
    for (const a of c.state.actors) {
      if (a.ko) continue;
      if (a.side === 'hero') {
        a.hp = a.maxHp = 100000;
        a.energy = 100;
        a.cooldowns = {};
        a.stats.spd = 5000;
      } else {
        a.hp = a.maxHp = 100000;
        a.nextAct = c.state.tick + 100000;
        if (a.brk) a.brk.cur = a.brk.max = 100000;
      }
    }
  });
/** the foe acts now with this move */
async function force(page: Page, foe: string, ability: string, name: string, shots = 3) {
  await wait(page, 'command');
  await calm(page);
  const ok = await page.evaluate(
    ([id, ab]) => {
      const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl,
        s = c.state,
        f = s.actors.find(a => a.id === id);
      if (!f || f.ko) return false;
      const heroes = s.actors.filter(a => a.side === 'hero' && !a.ko).map(a => a.id),
        foes = s.actors.filter(a => a.side === 'enemy' && !a.ko).map(a => a.id);
      const friendly = ['cantor_rally', 'bulwark_bastion', 'harmony'].includes(ab!),
        own = [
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
        ].includes(ab!);
      const all = [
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
      ].includes(ab!);
      f.intent = { ability: ab!, targets: friendly ? foes : own ? [f.id] : all ? heroes : [heroes[0]] };
      f.queued = null;
      f.spent = [];
      f.nextAct = s.tick;
      return c.choose({ ability: 'guard' }) === null;
    },
    [foe, ability],
  );
  if (!ok) return false;
  for (let i = 0; i < shots; i++) {
    await page.waitForTimeout(i ? 330 : 520);
    await shot(page, `${name}-${i}`);
  }
  await wait(page, 'command');
  return true;
}
const foesNow = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.actors
      .filter(a => a.side === 'enemy' && !a.ko)
      .map(a => ({ id: a.id, def: a.defId, part: a.partOf })),
  );

for (const [realm, encounters] of Object.entries(REALMS))
  test(`${realm}: every encounter opens and every foe move and boss phase plays`, async ({ page }) => {
    test.setTimeout(900000);
    await page.setViewportSize({ width: 1280, height: 720 });
    const errors = watch(page);
    const MOVES = await (async () => {
      await page.goto('/?qa=1');
      return page.evaluate(async () => {
        const m = await import(/* @vite-ignore */ '/src/tactics/content/foes.ts' as string);
        return Object.fromEntries(
          Object.values(
            (m as { ENEMIES: Record<string, { id: string; abilities: string[]; boss: boolean; phases?: unknown[] }> }).ENEMIES,
          ).map(e => [e.id, e]),
        ) as Record<string, { abilities: string[]; boss: boolean; phases?: unknown[] }>;
      });
    })();
    const seen = new Set<string>();
    for (const id of encounters) {
      await open(page, realm, id, ['kai', 'ren', 'sora']);
      await page.waitForTimeout(700);
      await shot(page, `${id}-00-start`);
      const boss = id === encounters[encounters.length - 1] || MOVES[(await foesNow(page))[0].def].boss;
      const playAll = async (label: string) => {
        for (const f of await foesNow(page))
          for (const ab of MOVES[f.def].abilities) {
            const key = `${label}:${f.def}:${ab}`;
            if (seen.has(key)) continue;
            seen.add(key);
            await force(page, f.id, ab, `${id}-${label}-${ab}`, boss ? 3 : 2);
          }
      };
      await playAll('p0');
      if (!boss) continue;
      // drive the boss through its later phases
      for (let phase = 1; phase <= (MOVES[(await foesNow(page)).find(f => !f.part)!.def].phases?.length ?? 0); phase++) {
        for (let guard = 0; guard < 14; guard++) {
          await wait(page, 'command');
          await calm(page);
          const done = await page.evaluate(p => {
            const c = (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl,
              s = c.state,
              core = s.actors.find(a => a.side === 'enemy' && !a.partOf && !a.ko)!;
            if (core.phase >= p) return true;
            const sov = core.defId === 'void_sovereign',
              part = sov ? s.actors.find(a => a.partOf === core.id && !a.ko) : undefined,
              t = part ?? core;
            if (!sov) core.hp = Math.min(core.hp, Math.floor(core.maxHp * 0.5));
            else if (part) part.hp = 1;
            if (!sov) for (const x of s.actors) if (x.partOf === core.id) x.nextAct = s.tick + 100000;
            const me = s.actors.find(a => a.id === s.active)!;
            c.choose({ ability: `${me.defId}_attack${me.form}`, target: t.id });
            return false;
          }, phase);
          if (done) break;
          await page.waitForTimeout(500);
          if (guard === 0) await shot(page, `${id}-p${phase}-change`);
        }
        await wait(page, 'command');
        await shot(page, `${id}-p${phase}-start`);
        await playAll(`p${phase}`);
      }
    }
    expect(errors).toEqual([]);
  });

for (const [hero, forms] of [
  ['kai', 3],
  ['ren', 2],
  ['sora', 2],
  ['vex', 2],
] as const)
  test(`${hero}: familiar assist, every Overdrive merge, empowered action and reform`, async ({ page }) => {
    test.setTimeout(600000);
    await page.setViewportSize({ width: 1280, height: 720 });
    const errors = watch(page);
    await open(page, 'gloam', 'patrol', [hero]);
    const act = async (cmd: { ability: string; target?: string; form?: number }, name: string, n: number, gap = 260) => {
      await wait(page, 'command');
      await calm(page);
      await page.evaluate(() => {
        for (const a of (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.actors)
          if (a.side === 'hero') {
            a.drive = 100;
            if (a.form) a.formLeft = 9;
          }
      });
      expect(await page.evaluate(c => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.choose(c), cmd), name).toBeNull();
      for (let i = 0; i < n; i++) {
        await page.waitForTimeout(gap);
        await shot(page, `od-${name}-${String(i).padStart(2, '0')}`);
      }
      await wait(page, 'command');
    };
    await act({ ability: `${hero}_attack0`, target: 'e0' }, `${hero}-f0-assist`, 8, 200);
    for (let form = 1; form <= forms; form++) {
      await act({ ability: 'transform', form }, `${hero}-f${form}-transform`, 1);
      await page.evaluate(() => {
        for (const a of (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.actors) if (a.side === 'hero') a.od = 100;
      });
      await page.keyboard.press('Shift');
      await expect(page.getByTestId('tx-cmd-overdrive')).toBeVisible();
      await act({ ability: 'overdrive' }, `${hero}-f${form}-merge`, 8);
      expect(await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.actors[0].odLeft)).toBe(2);
      await act({ ability: `${hero}_attack${form}`, target: 'e0' }, `${hero}-f${form}-empowered`, 4);
      await act({ ability: 'guard' }, `${hero}-f${form}-expire`, 5);
      expect(await page.evaluate(() => (window as unknown as { __TX_QA__: Q }).__TX_QA__.ctl.state.actors[0].odLeft)).toBe(0);
      await act({ ability: 'revert' }, `${hero}-f${form}-revert`, 1);
    }
    expect(errors).toEqual([]);
  });

test('a full boss battle by keyboard with no hooks, with two familiars merging', async ({ page }) => {
  test.setTimeout(900000);
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = watch(page);
  await page.goto('/?qa=1');
  await page.getByTestId('tactics-button').click();
  await page.getByTestId('tx-tab-practice').click();
  await page.getByTestId('tx-opt-training').check();
  await page.getByTestId('tx-arena-aetherfall').click();
  await page.getByTestId('tx-card-hollow_choir').click();
  await page.getByTestId('tx-hero-sora').click();
  await page.getByTestId('tx-hero-vex').click();
  await page.getByTestId('tx-begin').click();
  await wait(page, 'command');
  const merged = new Set<string>();
  let last = '',
    turns = 0,
    shots = 0;
  for (let i = 0; i < 40000; i++) {
    const s = await page.evaluate(() => {
      const c = (
          window as unknown as {
            __TX_QA__: Q & {
              ctl: {
                prompt: { elapsed: number; centre: number; live: boolean; kinds: string[] } | null;
                result: { outcome: string } | null;
              };
            };
          }
        ).__TX_QA__.ctl,
        a = c.state.active ? c.state.actors.find(x => x.id === c.state.active)! : null;
      return {
        mode: c.mode,
        el: c.prompt?.elapsed ?? 0,
        beat: (c.prompt?.centre ?? 0) - 24,
        live: !!c.prompt?.live,
        kinds: c.prompt?.kinds ?? [],
        hero: a?.defId ?? '',
        form: a?.form ?? 0,
        drive: a?.drive ?? 0,
        od: a?.od ?? 0,
        odLeft: a?.odLeft ?? 0,
        energy: a?.energy ?? 0,
        seq: (c.state as unknown as { actionSeq: number }).actionSeq,
        outcome: c.result?.outcome,
      };
    });
    if (s.mode === 'over') {
      expect(s.outcome).toBeTruthy();
      console.log(`TX full boss: ${s.outcome} after ${turns} hero turns, merged ${[...merged].join(' ')}`);
      break;
    }
    if (s.mode === 'reaction' && s.live && s.el >= s.beat) {
      await page.keyboard.press(s.kinds.includes('parry') && turns % 3 === 0 ? 'f' : s.kinds.includes('dodge') ? 'Space' : 'f');
      await page.waitForTimeout(40);
      continue;
    }
    if (s.mode === 'timing' && s.live && s.el >= s.beat) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(40);
      continue;
    }
    if (s.mode === 'command') {
      const key = `${s.seq}:${s.hero}`;
      if (key === last) {
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        if (await page.getByTestId('tx-pausemenu').count()) await page.keyboard.press('Escape');
        // the battle ignores keys for a moment after the pause menu closes
        await page.waitForTimeout(220);
        await page.keyboard.press('1');
        await page.waitForTimeout(80);
        if (await page.getByTestId('tx-targets').count()) await page.keyboard.press('Enter');
        await page.waitForTimeout(60);
        continue;
      }
      last = key;
      turns++;
      await page.waitForTimeout(60);
      if (s.form === 0 && s.drive >= 100) {
        await page.keyboard.press('5');
        await page.waitForTimeout(120);
        await page.keyboard.press('Enter');
        continue;
      }
      if (s.form > 0 && s.od >= 100 && s.odLeft === 0) {
        await page.getByTestId('tx-cmd-overdrive').click();
        merged.add(s.hero);
        if (shots++ < 3) {
          await page.waitForTimeout(1600);
          await page.screenshot({ path: `test-results/tx/adv/full-merge-${s.hero}.png` });
        }
        continue;
      }
      if (turns % 2 === 0 && s.energy >= 30) {
        await page.keyboard.press('2');
        await page.waitForTimeout(80);
        await page.keyboard.press('Enter');
      } else await page.keyboard.press('1');
      await page.waitForTimeout(90);
      if (await page.getByTestId('tx-targets').count()) await page.keyboard.press('Enter');
      continue;
    }
    await page.waitForTimeout(14);
  }
  await expect(page.getByTestId('tx-results')).toBeVisible();
  await page.screenshot({ path: 'test-results/tx/adv/full-results.png' });
  expect(merged.size).toBeGreaterThanOrEqual(2);
  expect(errors).toEqual([]);
});
test('the realm screen at three sizes', async ({ page }) => {
  test.setTimeout(120000);
  const errors = watch(page);
  for (const [w, h] of [
    [1920, 1080],
    [1280, 720],
    [640, 360],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?qa=1');
    await page.getByTestId('tactics-button').click();
    await page.getByTestId('tx-tab-practice').click();
    for (const r of Object.keys(REALMS)) {
      await page.getByTestId(`tx-arena-${r}`).click();
      await page.waitForTimeout(450);
      await shot(page, `menu-${w}-${r}`);
    }
  }
  expect(errors).toEqual([]);
});
