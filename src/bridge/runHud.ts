/** The clock panel, the arrival countdown and the names of what was beaten, read from the run's own plan so every mode shows its own bosses and times. */
import { mmss } from '../core/format';
import { BOSSES } from '../content/bosses';
import { isBoss, type BossKind } from '../content/enemies';
import { CLASSIC_PLAN, ENDLESS_BOSS_ROTATION, ENDLESS_CYCLE, type EncounterStep } from '../b22/plan';
import { RIVALS } from '../nemesis/rivals';
import type { GameState } from '../sim/GameState';
import { BANNER_S } from '../sim/EnemyDirector';
import type { RunHud, RunTrack } from './UiSnapshot';

const full = (k: BossKind) => BOSSES[k].name.toUpperCase();
const short = (k: BossKind) => full(k).replace(/^THE /, '');
const stepsOf = (s: GameState) => (s.plan ?? CLASSIC_PLAN).steps;
const doneAt = (s: GameState, st: EncounterStep) => s.encounter.doneAt[st.id];
const open = (s: GameState, st: EncounterStep) => !!s.encounter.spawned[st.id] && doneAt(s, st) === undefined;
const stepName = (st: EncounterStep) =>
  st.kind === 'boss' ? short(st.boss!) : st.kind === 'relic' ? 'RELIC SHRINE' : st.kind === 'hold' ? 'THE HOLD' : 'ELITE WAVE';
const liveBoss = (s: GameState) => s.enemies.find(e => isBoss(e.kind) && !e.part && e.hp > 0)?.kind as BossKind | undefined;

/** The boss that fell last, whichever mode sent it ('' when none has). */
export function lastBeaten(s: GameState): string {
  const kindOf = (id: string): BossKind | undefined => {
    const st = stepsOf(s).find(x => x.id === id);
    if (st) return st.boss;
    const cyc = /^endless_(\d+)$/.exec(id);
    if (cyc) return ENDLESS_BOSS_ROTATION[Number(cyc[1]) % ENDLESS_BOSS_ROTATION.length];
    return id in BOSSES ? (id as BossKind) : undefined;
  };
  let at = -1,
    name = '';
  for (const [id, t] of Object.entries(s.encounter.doneAt)) {
    const k = t >= at ? kindOf(id) : undefined;
    if (k) {
      at = t;
      name = short(k);
    }
  }
  return name;
}
/** What the victory was, in one line. */
function wonText(s: GameState): string {
  if (s.b22?.endless?.extracted) return `EXTRACTED AFTER ${mmss(s.time - s.b22.endless.fromT)}`;
  const last = stepsOf(s).at(-1);
  if (last && last.kind !== 'boss') return s.plan.mode === 'vex_trial' ? 'TRIAL COMPLETE' : 'MISSION COMPLETE';
  const name = lastBeaten(s);
  return name ? `${name} DEFEATED` : 'THE RUN IS WON';
}

function nextUp(s: GameState): { label: string; in: number } {
  const e = s.b22?.endless,
    boss = liveBoss(s);
  if (e) {
    const cyc = Math.floor((s.time - e.fromT) / ENDLESS_CYCLE),
      start = e.fromT + cyc * ENDLESS_CYCLE;
    if (boss) return { label: `DEFEAT ${short(boss)}`, in: 0 };
    return s.encounter.spawned[`endless_${cyc}`]
      ? { label: 'EXTRACTION', in: start + ENDLESS_CYCLE - s.time }
      : { label: short(ENDLESS_BOSS_ROTATION[cyc % ENDLESS_BOSS_ROTATION.length]), in: start + 120 - s.time };
  }
  const steps = stepsOf(s);
  if (steps.some(st => st.kind === 'elite_wave' && open(s, st))) return { label: 'BREAK THE WAVE', in: 0 };
  const i = steps.findIndex(st => !s.encounter.spawned[st.id]),
    next = steps[i],
    prev = steps[i - 1];
  if (next?.trigger === 'time') return { label: stepName(next), in: next.at - s.time };
  if (next && prev && doneAt(s, prev) !== undefined) return { label: stepName(next), in: doneAt(s, prev) + next.at - s.time };
  return { label: boss ? `DEFEAT ${short(boss)}` : '', in: 0 };
}
/** The thin rail on the clock panel: time toward the last step, fights won in a chained gauntlet, or the current Endless cycle. */
function trackOf(s: GameState): RunTrack | null {
  if (s.odyssey || s.plan?.dojo || s.plan?.room || s.plan?.mode === 'rival_hunt') return null;
  const e = s.b22?.endless;
  if (e) {
    const cyc = Math.max(0, Math.floor((s.time - e.fromT) / ENDLESS_CYCLE)),
      id = `endless_${cyc}`;
    return {
      fill: (s.time - e.fromT - cyc * ENDLESS_CYCLE) / ENDLESS_CYCLE,
      marks: [
        { at: 120 / ENDLESS_CYCLE, state: s.encounter.doneAt[id] !== undefined ? 'done' : s.encounter.spawned[id] ? 'live' : 'ahead' },
        { at: 1, state: 'ahead' },
      ],
    };
  }
  const steps = stepsOf(s);
  if (!steps.length) return null;
  const state = (st: EncounterStep) =>
    (doneAt(s, st) !== undefined ? 'done' : s.encounter.spawned[st.id] ? 'live' : 'ahead') as RunTrack['marks'][number]['state'];
  if (steps.some(st => st.trigger === 'after_prev'))
    return {
      fill: steps.filter(st => doneAt(s, st) !== undefined).length / steps.length,
      marks: steps.map((st, i) => ({ at: (i + 1) / steps.length, state: state(st) })),
    };
  const last = steps.at(-1)!,
    end = last.at + (last.hold ?? 0);
  if (end < 60) return null;
  return { fill: s.time / end, marks: steps.map(st => ({ at: (st.at + (st === last ? (last.hold ?? 0) : 0)) / end, state: state(st) })) };
}

/** B31A: what the player is doing right now in a Chronicles mission, from the plan and the live encounter state. */
function campaignObjective(s: GameState): string {
  const st = s.plan.steps.find(x => doneAt(s, x) === undefined);
  if (!st) return 'MISSION COMPLETE';
  const up = !!s.encounter.spawned[st.id];
  if (st.kind === 'hold') return up ? `HOLD THE LINE · ${mmss(Math.max(0, st.at + (st.hold ?? 0) - s.time))}` : 'PREPARE';
  if (st.kind === 'elite_wave') {
    const n = (s.encounter.waves?.[st.id] ?? []).filter(id => s.enemies.some(e => e.id === id && e.hp > 0)).length;
    return up ? `BREAK THE WAVE · ${n} LEFT` : st.trigger === 'time' ? `ASSAULT IN ${mmss(Math.max(0, st.at - s.time))}` : 'BRACE';
  }
  if (st.kind === 'boss')
    return up ? `DEFEAT ${(st.warnText ?? 'THE BOSS').replace(/^(THE|AN ECHO OF THE|A SHADOW OF THE) /, '')}` : 'BRACE';
  return 'MISSION';
}
/** P02: a Rival Hunt has one duel and no Classic boss clock: the warm-up counts down to the rival, then the line names the fight. */
function rivalObjective(s: GameState): string {
  const st = s.plan.steps.find(x => x.kind === 'boss'),
    name = s.plan.rival ? RIVALS[s.plan.rival.id].name.toUpperCase() : 'THE RIVAL';
  if (!st || doneAt(s, st) !== undefined) return 'DUEL WON';
  return s.encounter.spawned[st.id] ? `DEFEAT ${name}` : `${name} IN ${mmss(Math.max(0, st.at - s.time))}`;
}
export function runHud(s: GameState): RunHud {
  const mode = s.plan?.mode,
    next = nextUp(s);
  return {
    track: trackOf(s),
    nextLabel: next.label,
    nextIn: Math.max(0, next.in),
    announce:
      s.announce && s.time - s.announce.at < BANNER_S ? { text: s.announce.text, sub: s.announce.sub, age: s.time - s.announce.at } : null,
    objText: s.plan?.dojo
      ? 'MASTERY DOJO · PRACTICE'
      : s.plan?.room
        ? 'PRACTICE ROOM'
        : mode === 'campaign'
          ? campaignObjective(s)
          : mode === 'rival_hunt'
            ? rivalObjective(s)
            : s.odyssey
              ? s.odyssey.node.name.toUpperCase()
              : undefined,
    beaten: lastBeaten(s),
    wonText: s.phase === 'victory' ? wonText(s) : '',
    bossTotal: stepsOf(s).filter(st => st.kind === 'boss').length,
  };
}
