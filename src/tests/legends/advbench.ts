import { think, type Tier } from '../../legends/ai/brain';
import { setupOf } from '../../legends/adventure/data';
import { ENCOUNTERS, type Encounter } from '../../legends/adventure/encounters';
import { legalActions } from '../../legends/core/board';
import { applyAction, createMatch } from '../../legends/core/engine';
import type { Action, Side, State, HeroId } from '../../legends/core/types';
import { viewFor } from '../../legends/core/view';

export interface Fight {
  won: boolean;
  draw: boolean;
  rounds: number;
  phases: number;
  core: number;
  illegal: number;
  reason: string;
  over: boolean;
  state: State;
}
/** One whole adventure fight: a hero deck (any list) against an encounter, both from their own views. */
export function fight(
  enc: Encounter,
  deck: string[],
  tier: Tier,
  seed: number,
  o: { core?: number; ascension?: number; reserve?: number } = {},
): Fight {
  const pve = setupOf(enc, { core: o.core ?? 25, reserve: o.reserve ?? 0, ascension: o.ascension ?? 0 });
  let s: State = createMatch({ seed, decks: [deck, enc.deck], pve }).state,
    illegal = 0,
    phases = 0;
  for (let i = 0; i < 1500 && s.phase !== 'over'; i++) {
    const side: Side = s.phase === 'mulligan' ? (s.players[0].mulliganed ? 1 : 0) : s.priority;
    const act: Action = think(viewFor(s, side), {
      tier: side === 0 ? tier : enc.tier,
      seed: seed * 7 + side,
      deck: side === 0 ? deck : enc.deck,
    }).action;
    if (!legalActions(s, side).length) {
      illegal++;
      break;
    }
    const r = applyAction(s, act);
    if (!r.ok) {
      illegal++;
      const p = applyAction(s, { type: 'pass', side });
      if (!p.ok) break;
      s = p.state;
      continue;
    }
    for (const e of r.events) if (e.type === 'phase') phases++;
    s = r.state;
  }
  return {
    won: s.outcome?.winner === 0,
    draw: s.outcome?.winner === null,
    rounds: s.round,
    phases,
    core: s.players[0].core,
    illegal,
    reason: s.outcome?.reason ?? '',
    over: s.phase === 'over',
    state: s,
  };
}
export const encounter = (id: string) => ENCOUNTERS.find(e => e.id === id)!;

/* ---- a run bot: a reasonable player who takes the best card, rests when hurt, upgrades and trades */
import { CARD } from '../../legends/content/cards';
import {
  available,
  bargain,
  buyHeal,
  buyUpgrade,
  claimReward,
  enter,
  leaveNode,
  mapOf,
  newRun,
  rest,
  restHeal,
  settleFight,
  startChapter,
  upgradable,
  type Run,
} from '../../legends/adventure/run';

const RANK = { common: 1, rare: 2, epic: 3, champion: 4 } as const;
export interface BotRun {
  run: Run;
  bosses: { boss: string; won: boolean; core: number; coreIn: number }[];
  fights: { enc: string; won: boolean; rounds: number }[];
}
export function botRun(hero: HeroId, seed: number, ascension = 0, tier: Tier = 'adept'): BotRun {
  let run = newRun(hero, seed, ascension);
  const out: BotRun = { run, bosses: [], fights: [] };
  for (let guard = 0; guard < 400 && !run.result; guard++) {
    if (run.stage === 'story') {
      run = startChapter(run);
      continue;
    }
    if (run.stage === 'map') {
      const map = mapOf(run),
        opts = available(run).map(id => map.find(n => n.id === id)!);
      const score = (k: string) =>
        k === 'rest'
          ? run.core < 18
            ? 9
            : 1
          : k === 'merchant'
            ? run.glints >= 45
              ? 8
              : 2
            : k === 'reward'
              ? 7
              : k === 'elite'
                ? run.core >= 18
                  ? 6
                  : 0
                : k === 'shrine'
                  ? 3
                  : k === 'boss'
                    ? 10
                    : 5;
      run = enter(run, opts.sort((a, b) => score(b.kind) - score(a.kind))[0].id);
      continue;
    }
    if (run.stage === 'fight') {
      const f = run.fight!,
        enc = encounter(f.enc),
        res = fight(enc, f.deck, tier, f.seed, { core: f.core, ascension: run.ascension, reserve: f.reserve });
      out.fights.push({ enc: enc.id, won: res.won, rounds: res.rounds });
      if (enc.boss) out.bosses.push({ boss: enc.boss, won: res.won, core: res.core, coreIn: f.core });
      run = settleFight(run, f.id, res.won, res.core, res.rounds);
      continue;
    }
    if (run.stage === 'reward') {
      const o = run.offer!;
      if (o.t !== 'cards') break;
      const best = [...o.cards].sort((a, b) => RANK[CARD[b].rarity] - RANK[CARD[a].rarity])[0];
      run = claimReward(run, { card: best, relic: o.relics[0] });
      continue;
    }
    if (run.stage === 'rest') {
      const heal = run.core <= 18 || !upgradable(run.deck).length;
      const how = rest(
        run,
        heal ? 'heal' : 'upgrade',
        heal ? undefined : [...upgradable(run.deck)].sort((a, b) => RANK[CARD[b].rarity] - RANK[CARD[a].rarity])[0],
      );
      run = how.ok ? how.run : leaveNode(run);
      void restHeal;
      continue;
    }
    if (run.stage === 'merchant') {
      const heal = run.core < 17 ? buyHeal(run) : null;
      if (heal?.ok) {
        run = heal.run;
        continue;
      }
      const up = upgradable(run.deck).length
        ? buyUpgrade(run, [...upgradable(run.deck)].sort((a, b) => RANK[CARD[b].rarity] - RANK[CARD[a].rarity])[0])
        : null;
      if (up?.ok) {
        run = up.run;
        continue;
      }
      run = leaveNode(run);
      continue;
    }
    if (run.stage === 'shrine') {
      const o = run.offer!;
      if (o.t !== 'shrine') break;
      let done = false;
      if (o.options.includes('pawn') && run.glints >= 40) {
        const b = bargain(run, 'pawn', [...upgradable(run.deck)].sort((a, b2) => RANK[CARD[b2].rarity] - RANK[CARD[a].rarity])[0]);
        if (b.ok) {
          run = b.run;
          done = true;
        }
      }
      if (!done && o.options.includes('pool') && run.core < 17 && run.glints >= 30) {
        const b = bargain(run, 'pool');
        if (b.ok) {
          run = b.run;
          done = true;
        }
      }
      if (!done) run = leaveNode(run);
      continue;
    }
    break;
  }
  out.run = run;
  return out;
}
