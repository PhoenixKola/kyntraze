/** B68: turns a finalised run into bond progress. Pure and deterministic: no clock, no storage. Progress comes only from resolved authority events summarised at the end of an eligible run (never from animation or HUD callbacks), is deduplicated per (run, slot) and credits a fighter only for what that fighter's own slot recorded. */
import { BOND_RULES, bondOfHero, type BondStage, type TrialId } from './model';
import { blankBond, stageFromTrials, type BondProfile, type CompanionBond } from './profile';

/** what one fighter's slot recorded during the run (kept in the slot's RunState, so co-op never mixes two fighters) */
export interface BondRunStats {
  assist: number;
  merges: number;
  bosses: string[];
  realms: string[];
}
export const blankStats = (): BondRunStats => ({ assist: 0, merges: 0, bosses: [], realms: [] });
export interface SlotResult {
  slot: number;
  hero: string;
  stats: BondRunStats /** still standing (not permanently out) when the run ended */;
  standing: boolean;
}
export interface BondRunInput {
  runId: string /** false for practice, campaign, QA / unlock-all, online, debug pickers */;
  eligible: boolean;
  won: boolean;
  seconds: number;
  odyssey: boolean;
  slots: SlotResult[];
}
export interface BondAward {
  companion: string;
  hero: string;
  trial: TrialId;
}
const OTHER = (b: string) => b !== 'warden' && b !== 'seraph';

/** the trials this one fighter completed (trial C and F accumulate across runs, so they read and update the stored bond) */
function trialsFor(b: CompanionBond, r: SlotResult, input: BondRunInput): { trials: TrialId[]; next: CompanionBond } {
  const next: CompanionBond = { ...b, trials: { ...b.trials }, counters: { ...b.counters }, foes: [...b.foes] },
    got: TrialId[] = [],
    st = r.stats;
  const grant = (t: TrialId, ok: boolean) => {
    if (ok && !next.trials[t]) {
      next.trials[t] = true;
      got.push(t);
    }
  };
  next.counters.merges = Math.min(BOND_RULES.counterCap, next.counters.merges + Math.max(0, Math.min(20, Math.floor(st.merges))));
  next.counters.best = Math.max(next.counters.best, Math.min(9999, Math.floor(st.assist)));
  if (r.standing) for (const x of st.bosses) if (OTHER(x) && !next.foes.includes(x)) next.foes.push(x);
  next.foes = next.foes.slice(-12);
  grant('A', r.standing && st.bosses.includes('warden'));
  grant('B', st.assist >= BOND_RULES.assistHits && (input.won || input.seconds >= BOND_RULES.survive));
  grant('C', next.counters.merges >= BOND_RULES.merges);
  grant('D', r.standing && st.bosses.includes('seraph'));
  grant('E', input.odyssey && new Set(st.realms).size >= BOND_RULES.realms);
  grant('F', next.foes.length >= BOND_RULES.rivals);
  return { trials: got, next };
}
/** Applies one finished run. Tier-3 evidence is kept even before Stage II (stage logic only opens Stage III once Stage II is owned); the ledger makes a replay of the same run a no-op. */
export function ingestRun(
  p: BondProfile,
  input: BondRunInput,
): { profile: BondProfile; awards: BondAward[]; ups: { companion: string; hero: string; stage: BondStage }[] } {
  const awards: BondAward[] = [],
    ups: { companion: string; hero: string; stage: BondStage }[] = [];
  if (!input.eligible) return { profile: p, awards, ups };
  let out = p;
  for (const r of input.slots) {
    const def = bondOfHero(r.hero),
      key = `${input.runId}#${r.slot}`;
    if (!def || out.ledger.includes(key)) continue;
    const before = out.c[def.companion] ?? blankBond(),
      { trials, next } = trialsFor(before, r, input);
    const was = before.stage,
      now = Math.max(was, stageFromTrials(next.trials)) as BondStage;
    next.stage = now;
    if (now > was) next.look = now;
    out = { ...out, c: { ...out.c, [def.companion]: next }, ledger: [...out.ledger, key].slice(-BOND_RULES.ledger) };
    for (const t of trials) awards.push({ companion: def.companion, hero: def.hero, trial: t });
    if (now > was) ups.push({ companion: def.companion, hero: def.hero, stage: now });
  }
  return { profile: out, awards, ups };
}
/** The existing save is read only where its records name the hero and the boss reliably: Warden (A) and Null Seraph (D) wins that unlocked a form as that hero. No assist counts or merges are invented. */
export interface SaveEvidence {
  unlocks?: Record<string, boolean | undefined>;
  b22?: { renF2?: boolean; soraF2?: boolean };
  earned?: Record<string, number>;
}
export function importFromSave(p: BondProfile, ev: SaveEvidence): { profile: BondProfile; imported: string[] } {
  if (p.imported.includes('save1')) return { profile: p, imported: [] };
  const grants: [string, TrialId, boolean][] = [
    ['kai', 'A', !!ev.unlocks?.cometheart],
    ['kai', 'D', !!ev.unlocks?.stillfire],
    ['ren', 'A', !!ev.unlocks?.ren],
    ['ren', 'D', !!ev.b22?.renF2],
    ['sora', 'A', !!ev.unlocks?.sora],
    ['sora', 'D', !!ev.b22?.soraF2],
    ['astra', 'A', (ev.earned?.astra ?? 0) >= 1],
  ];
  let out: BondProfile = { ...p, imported: [...p.imported, 'save1'] };
  const done: string[] = [];
  for (const [hero, t, ok] of grants) {
    const def = bondOfHero(hero);
    if (!ok || !def) continue;
    const b = out.c[def.companion] ?? blankBond();
    if (b.trials[t]) continue;
    const next: CompanionBond = { ...b, trials: { ...b.trials, [t]: true } };
    next.stage = Math.max(next.stage, stageFromTrials(next.trials)) as BondStage;
    next.look = next.stage;
    out = { ...out, c: { ...out.c, [def.companion]: next } };
    done.push(`${hero}:${t}`);
  }
  return { profile: out, imported: done };
}
