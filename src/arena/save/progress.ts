import { HEROES } from '../content/kits';
/** Idempotent progression: real finished matches update totals, records and milestones. Rewards are cosmetic only. */
import { MILESTONE_BY_ID, COSMETIC_BY_ID } from '../content/progression';
import type { MatchResult } from '../core/results';
import type { SpecialRule } from '../core/special';
import { HERO_IDS, type Team } from '../core/types';
import type { Profile, RecordRow } from './save';

const finalTier = (hero: string) => (HEROES[hero]?.forms.length ?? 1) - 1;
export const maxDeficit = (r: MatchResult, mine: Team) => {
  let a = 0,
    b = 0,
    worst = 0;
  for (const g of r.goals) {
    if (g.team === mine) a++;
    else b++;
    worst = Math.max(worst, b - a);
  }
  return worst;
};

export function grant(p: Profile, id: string, earned: string[]): void {
  if (p.milestones[id] || !MILESTONE_BY_ID[id]) return;
  p.milestones[id] = Date.now();
  earned.push(id);
  const reward = MILESTONE_BY_ID[id].reward;
  if (reward && COSMETIC_BY_ID[reward] && !p.owned.includes(reward)) p.owned.push(reward);
}
export function checkCounters(p: Profile, earned: string[]): void {
  if (p.totals.matches >= 10) grant(p, 'veteran', earned);
  if (HERO_IDS.every(h => (p.totals.byHero[h] ?? 0) > 0)) grant(p, 'all_heroes', earned);
  if (p.totals.cupsFinished > 0) grant(p, 'cup_finish', earned);
  if (p.totals.cupsWon > 0) grant(p, 'cup_win', earned);
  const meds = Object.values(p.drills);
  if (meds.filter(m => m.medal >= 1).length >= 8) grant(p, 'drill_graduate', earned);
  if (meds.filter(m => m.medal >= 3).length >= 4) grant(p, 'drill_gold', earned);
}

export interface Applied {
  profile: Profile;
  earned: string[];
}
/** Counts only a real finished, non-practice match; `seat` is the local human's seat; `unlockAll` fixtures never touch milestones. */
export function applyMatch(
  prev: Profile,
  r: MatchResult,
  o: { seat: number; kind: RecordRow['kind']; id: string; rule?: SpecialRule },
): Applied {
  if (r.practice || prev.fixture) return { profile: prev, earned: [] };
  const p: Profile = JSON.parse(JSON.stringify(prev)) as Profile,
    earned: string[] = [];
  if (p.records.some(x => x.id === o.id)) return { profile: prev, earned: [] };
  const me = r.players.find(x => x.idx === o.seat);
  if (!me) return { profile: prev, earned: [] };
  const won = r.winner === me.team,
    draw = r.winner < 0,
    conceded = r.score[me.team === 0 ? 1 : 0],
    t = p.totals,
    s = me.stats;
  t.matches++;
  if (won) t.wins++;
  else if (draw) t.draws++;
  else t.losses++;
  t.goals += s.goals;
  t.assists += s.assists;
  t.saves += s.saves;
  t.shots += s.shotsOn;
  t.passes += s.passes;
  t.forms += s.forms;
  t.byHero[me.hero] = (t.byHero[me.hero] ?? 0) + 1;
  t.byMode[r.mode] = (t.byMode[r.mode] ?? 0) + 1;
  const def = maxDeficit(r, me.team);
  if (won) t.maxDeficitWin = Math.max(t.maxDeficitWin, def);
  // a form the rules hand out is not a form that was earned
  const final = o.rule !== 'awakened' && me.tier >= finalTier(me.hero);
  if (final) t.finalForms++;
  p.records.unshift({
    id: o.id,
    at: Date.now(),
    kind: o.kind,
    mode: r.mode,
    score: [r.score[0], r.score[1]],
    winner: (r.winner < 0 ? -1 : r.winner) as -1 | 0 | 1,
    hero: me.hero,
    goals: s.goals,
    assists: s.assists,
    saves: s.saves,
    shots: s.shotsOn,
    passes: s.passes,
    reason: r.reason,
    arena: r.arena,
    overtime: r.overtime,
    rule: o.rule,
  });
  p.records = p.records.slice(0, 120);
  if (s.goals >= 1) grant(p, 'first_goal', earned);
  if (s.assists >= 1) grant(p, 'first_assist', earned);
  if (s.saves >= 1) grant(p, 'first_save', earned);
  if (won) {
    grant(p, 'first_win', earned);
    if (conceded === 0) grant(p, 'clean_sheet', earned);
    if (def >= 2) grant(p, 'comeback', earned);
    if (r.overtime || r.reason === 'shootout') grant(p, 'overtime_win', earned);
  }
  if (s.goals >= 3) grant(p, 'hat_trick', earned);
  if (s.forms > 0) grant(p, 'awakened', earned);
  if (final) grant(p, 'final_form', earned);
  checkCounters(p, earned);
  return { profile: p, earned };
}
