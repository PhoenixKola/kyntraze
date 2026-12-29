import { clone } from './shared';
import { useCallback, useEffect } from 'react';
import { OPPONENT_BY_ID, type Opponent } from '../../content/opponents';
import * as story from '../../content/story';
import { SPECIES_BY_ID } from '../../content/species';
import type { BattleState } from '../../core/battle';
import { addItem } from '../../core/progress';
import { applyBattle, refreshFlags, setFlag, trainerBattle, wildBattle, wildCreature, type Outcome } from '../../core/session';
import { Rng, hash32 } from '../../core/rng';
import { areaOf } from '../../world/areaData';
import { sfx } from '../../presentation/audio';
import type { Line } from '../Misc';
import { rareUrl } from '../rare';
import type { Journey } from './useJourney';
/** Starting battles and what follows from their result. */
export function useBattles({ journey }: { journey: Journey }) {
  const { jr, edit, setBattle, setScreen, setResult, setShop, setSanct, commit, afterChange, battle, enterWorld, posRef, announce, say } =
    journey;
  // ---------- battles
  const startWild = useCallback(async () => {
    const j = jr.current!;
    const rng = new Rng(hash32(j.seed, j.records.battles, Math.floor(j.records.steps)));
    const foe = wildCreature(j, j.zone, rng);
    if (!foe) return;
    const seed = hash32(j.seed, j.records.battles, 7);
    const state = wildBattle(j, foe, seed);
    edit(x => {
      x.seen[foe.species] = 1;
    });
    if (foe.rare) await rareUrl(foe.species);
    setBattle({ state, zone: j.zone, wildFoe: foe, title: `a wild ${SPECIES_BY_ID[foe.species].name}`, seed });
    setScreen('battle');
    sfx('switch');
  }, [edit, setBattle, setScreen, jr]);
  const startOpponent = useCallback(
    (o: Opponent) => {
      const j = jr.current!;
      const seed = hash32(j.seed, j.records.battles, o.id.length * 31);
      const state = trainerBattle(j, o, seed);
      setBattle({ state, zone: j.zone, opponent: o, title: o.name, seed });
      setScreen('battle');
      sfx('switch');
    },
    [setBattle, setScreen, jr],
  );
  // dev-only QA (labelled fixtures): start a real wild battle against a chosen species and level, or a real campaign opponent; the engine plays it out
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __BS_QA__?: unknown };
    w.__BS_QA__ = {
      journal: () => jr.current,
      result: (o: Partial<Outcome>) =>
        setResult({
          o: { won: false, fled: false, coins: 0, xp: 0, growth: [], flags: [], newMilestones: [], blackout: false, levels: {}, ...o },
          title: 'Warden Moss',
          after: () => undefined,
        }),
      show: (what: 'shop' | 'rest' | 'credits') => {
        if (what === 'shop') setShop(true);
        else if (what === 'rest') setSanct(true);
        else setScreen('credits');
      },
      opponent: (id: string) => {
        const o = OPPONENT_BY_ID[id];
        if (o) startOpponent(o);
      },
      wild: async (species: string, level: number, rare?: true) => {
        const j = jr.current;
        if (!j) return;
        const { makeCreature, newJournal } = await import('../../core/progress');
        const foe = { ...makeCreature(newJournal('x'), species, level, j.zone), ...(rare ? { rare } : {}) };
        if (rare) await rareUrl(species);
        const seed = hash32(j.seed, j.records.battles, 7);
        setBattle({ state: wildBattle(j, foe, seed), zone: j.zone, wildFoe: foe, title: `a wild ${SPECIES_BY_ID[species].name}`, seed });
        setScreen('battle');
      },
      give: (k: string, n: number) => {
        const j = clone(jr.current!);
        addItem(j, k as Parameters<typeof addItem>[1], n);
        commit(j);
      },
      lead: async (species: string, level: number, moves?: string[]) => {
        const { makeCreature } = await import('../../core/progress');
        const j = clone(jr.current!);
        j.team[0] = makeCreature(j, species, level, j.team[0].caught);
        if (moves) {
          j.team[0].moves = moves;
          j.team[0].known = [...new Set([...j.team[0].known, ...moves])];
        }
        commit(j);
      },
      evolveLead: () => {
        const j = clone(jr.current!);
        j.team[0].evoReady = true;
        j.team[0].deferred = false;
        commit(j);
        afterChange(j, () => undefined);
      },
    };
    return () => {
      delete w.__BS_QA__;
    };
  }, [startOpponent, commit, afterChange, setResult, setBattle, setScreen, setShop, setSanct, jr]);
  const winLines = useCallback((o: Opponent): Line[] => {
    const r: Line[] = [{ who: o.name, portrait: o.portrait, text: o.win }];
    if (o.seal) r.push(...(story.SEAL[o.seal] ?? []));
    if (o.id === 'guardian_quarry') r.push(...story.TITAN_WIN);
    if (o.id === 'guardian_rift') r.push(...story.WEAVER_WIN);
    if (o.id === 'rival_4') r.push(...story.RIVAL_END);
    if (o.id === 'heart_avatar') r.push(...story.AVATAR_WIN);
    if (o.id === 'academy_moss') r.push(...story.ACADEMY_POST);
    return r;
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: announce only touches a timer and setters
  const onBattleDone = useCallback(
    (final: BattleState) => {
      const ctx = battle!,
        before = jr.current!;
      const j = clone(before);
      const out = applyBattle(j, final, { zone: ctx.zone, opponent: ctx.opponent, wildFoe: ctx.wildFoe ?? undefined });
      if (out.won && ctx.opponent) {
        const o = ctx.opponent;
        if (o.id === 'academy_moss') addItem(j, 'lens', 1);
        if (o.seal === 'basin') addItem(j, 'charm', 1);
        if (o.id === 'guardian_canopy') j.items.seal = (j.items.seal ?? 0) + 5;
        if (o.id === 'heart_seraph') setFlag(j, 'game_complete');
      }
      refreshFlags(j);
      commit(j);
      setBattle(null);
      const goWorld = () => {
        const jj = jr.current!;
        enterWorld(jj, out.blackout ? areaOf('haven').spawn : (posRef.current ?? undefined));
        if (out.blackout) announce(jj.zone);
      };
      const afterStory = () => {
        const o = ctx.opponent;
        if (!out.won || !o) {
          afterChange(jr.current!, goWorld);
          return;
        }
        const finale = o.id === 'heart_seraph';
        say(winLines(o), () => {
          if (finale) {
            setScreen('credits');
          } else afterChange(jr.current!, goWorld);
        });
      };
      // the team, the bag and the coins go back to how they were; only the count of battles remembers the loss
      const retry = () => {
        const b = clone(before);
        b.records.battles = j.records.battles;
        b.records.turns = j.records.turns;
        b.records.faints = j.records.faints;
        b.records.playMs = jr.current!.records.playMs;
        commit(b);
        if (ctx.opponent) startOpponent(ctx.opponent);
        else if (ctx.wildFoe) {
          const seed = hash32(b.seed, b.records.battles, 7);
          setBattle({ ...ctx, state: wildBattle(b, ctx.wildFoe, seed), seed });
          setScreen('battle');
          sfx('switch');
        }
      };
      setResult({ o: out, title: ctx.title, after: afterStory, ...(out.blackout ? { retry } : {}) });
      setScreen('world');
      if (out.won) sfx('win');
      if (out.blackout) {
        const jj = clone(jr.current!);
        jj.zone = 'haven';
        commit(jj);
      }
    },
    [battle, commit, enterWorld, afterChange, say, winLines, startOpponent],
  );
  return { startOpponent, onBattleDone, startWild };
}
export type Battles = ReturnType<typeof useBattles>;
