/** B50 profile settlement: one-time boss and victory rewards through the B48 ledger (`save.claimed`), run results, unlocks and badges. Pure: each returns a new save and what to tell the player. Adventure fights never touch the duel record. */
import { CARDS } from '../content/cards';
import { cap } from '../collection/economy';
import type { HeroId } from '../core/types';
import type { LegendsSave } from '../save/save';
import { RUN } from './data';
import { bossById } from './encounters';
import { summary, type Run } from './run';
import { BADGES, type AdvProfile } from './store';

export const BOSS_SHARDS = { mainline: 30, optional: 20, final: 100, win: 60 } as const;
export interface Settled {
  save: LegendsSave;
  notes: string[];
}
const withProfile = (s: LegendsSave, p: AdvProfile): LegendsSave => ({ ...s, adventure: { ...s.adventure, profile: p } });
const beyondHero = (h: HeroId, owned: Record<string, number>) =>
  CARDS.filter(c => c.allegiance === h && (owned[c.id] ?? 0) < cap(c.id))
    .slice(0, 2)
    .map(c => c.id);

/** Record what a run has shown the player: bosses met, relics held, scenes read. Codex only. */
export function noteSeen(s: LegendsSave, seen: Partial<AdvProfile['seen']>): LegendsSave {
  const p = s.adventure.profile,
    add = (a: string[], b?: string[]) => (b ? [...new Set([...a, ...b])] : a);
  const next = {
    bosses: add(p.seen.bosses, seen.bosses),
    relics: add(p.seen.relics, seen.relics),
    scenes: add(p.seen.scenes, seen.scenes),
    encounters: add(p.seen.encounters, seen.encounters),
  };
  const same = (['bosses', 'relics', 'scenes', 'encounters'] as const).every(k => next[k].length === p.seen[k].length);
  return same ? s : withProfile(s, { ...p, seen: next });
}
/** A boss has fallen. Its kill counts every time; its one-time shards are paid once, ever. */
export function claimBoss(s: LegendsSave, boss: string): Settled {
  const b = bossById(boss),
    p = s.adventure.profile,
    id = `adv:boss:${boss}`,
    notes: string[] = [],
    pay = b.id === 'sovereign' ? BOSS_SHARDS.final : b.optional ? BOSS_SHARDS.optional : BOSS_SHARDS.mainline;
  let save = withProfile(s, { ...p, bossKills: { ...p.bossKills, [boss]: (p.bossKills[boss] ?? 0) + 1 } });
  if (!save.claimed.includes(id)) {
    save = { ...save, shards: save.shards + pay, claimed: [...save.claimed, id] };
    notes.push(`First defeat of ${b.name}: +${pay} Echo Shards`);
  }
  return { save: refreshBadges(save, notes), notes };
}
/** A run ended: counted once (the same run id never counts twice), difficulty unlocked, first victory per hero rewarded. */
export function finishRun(s: LegendsSave, run: Run): Settled {
  const p = s.adventure.profile;
  if (!run.result || p.settledRuns.includes(run.id)) return { save: s, notes: [] };
  const notes: string[] = [],
    won = run.result === 'victory';
  let save = s;
  const profile: AdvProfile = {
    ...p,
    runs: p.runs + 1,
    victories: p.victories + (won ? 1 : 0),
    defeats: p.defeats + (won ? 0 : 1),
    heroWins: { ...p.heroWins, [run.hero]: p.heroWins[run.hero] + (won ? 1 : 0) },
    settledRuns: [...p.settledRuns, run.id].slice(-40),
    last: summary(run),
    bestChapter: Math.max(p.bestChapter, run.chapter),
    seen: { ...p.seen, relics: [...new Set([...p.seen.relics, ...run.relics])] },
  };
  if (won && run.ascension >= profile.unlocked && profile.unlocked < RUN.maxAscension) {
    profile.unlocked = run.ascension + 1;
    notes.push(`Difficulty ${profile.unlocked} unlocked`);
  }
  save = withProfile(save, profile);
  const id = `adv:win:${run.hero}`;
  if (won && !save.claimed.includes(id)) {
    const cards = beyondHero(run.hero, save.owned),
      owned = { ...save.owned };
    for (const c of cards) owned[c] = Math.min(cap(c), (owned[c] ?? 0) + 1);
    save = { ...save, shards: save.shards + BOSS_SHARDS.win, owned, claimed: [...save.claimed, id] };
    notes.push(
      `First victory as ${run.hero}: +${BOSS_SHARDS.win} Echo Shards${cards.length ? ` and ${cards.length} new card${cards.length > 1 ? 's' : ''}` : ''}`,
    );
  }
  return { save: refreshBadges(save, notes), notes };
}
/** New badges are announced once. */
function refreshBadges(s: LegendsSave, notes: string[] = []): LegendsSave {
  const p = s.adventure.profile,
    have = BADGES.filter(b => b.have(p)).map(b => b.id),
    fresh = have.filter(b => !p.badges.includes(b));
  for (const b of fresh) notes.push(`Badge: ${BADGES.find(x => x.id === b)!.name}`);
  return fresh.length ? withProfile(s, { ...p, badges: have }) : s;
}
