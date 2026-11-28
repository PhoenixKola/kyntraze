/** Seeded battle policies for the Tactics tests and the balance report. They use only public queries and the real preview. */
import { ABILITIES, HEROES, STATUSES } from '../../tactics/content';
import { abilitiesOf, actorOf, createBattle, delayedDamage, guardFactor, needsTarget, preview, react, submit, whyNot, whyNotForm, type BattleOptions } from '../../tactics/core/engine';
import type { Actor, BattleState, Command, ReactionInput } from '../../tactics/core/types';

export const STD: ReactionInput = { kind: 'standard', grade: 'standard' };
const alive = (s: BattleState, side: 'hero' | 'enemy') => s.actors.filter(a => a.side === side && !a.ko);
/** what a delayed status is worth when applied now (it still has to land) */
const delayedWorth = (src: Actor, tgt: Actor, id: string, stacks: number) => { const d = STATUSES[id].delayed!; return Math.min(tgt.hp, delayedDamage(tgt, { id, source: src.id, turns: 1, stacks, appliedAt: 0, power: (d.stat === 'atk' ? src.stats.atk : src.stats.pow) * (HEROES[src.defId].forms[src.form].dmg), stored: 0 })) * 0.85; };

export function legalCommands(s: BattleState): Command[] {
  const a = actorOf(s, s.active!), out: Command[] = [];
  for (const ab of abilitiesOf(s, a)) {
    if (ab.kind === 'transform') { for (const f of HEROES[a.defId].forms.slice(1)) if (!whyNot(s, a, ab, undefined, f.id)) out.push({ ability: ab.id, form: f.id }); continue; }
    if (needsTarget(ab)) { for (const t of preview(s, a.id, ab.id).legalTargets) if (!whyNot(s, a, ab, t)) out.push({ ability: ab.id, target: t }); } else if (!whyNot(s, a, ab)) out.push({ ability: ab.id });
  }
  return out;
}
/** Attack only. */
export const basicOnly = (s: BattleState): Command => { const a = actorOf(s, s.active!), ability = HEROES[a.defId].forms[a.form].abilities[0], foes = alive(s, 'enemy'); return { ability, target: (foes.find(f => guardFactor(s, f) > 0) ?? foes[0]).id }; };
/** A sensible player: transforms in long fights, uses the best damage per time, sets up and defends when it matters. `form` pins which transformation it picks (0 = never). */
export function smart(form: number | 'first' = 'first') {
  return (s: BattleState): Command => {
    const a = actorOf(s, s.active!), foes = alive(s, 'enemy'), def = HEROES[a.defId], threatened = foes.some(f => f.intent?.targets.includes(a.id));
    const want = form === 'first' ? 1 : form;
    if (want && !a.form && !whyNotForm(a, want) && foes.reduce((t, f) => t + f.hp, 0) > 350) return { ability: 'transform', form: want };
    let best: Command | null = null, score = -1;
    for (const c of legalCommands(s)) {
      const ab = ABILITIES[c.ability]; if (ab.kind === 'transform' || ab.kind === 'revert') continue;
      let v = 0;
      if (ab.kind === 'overdrive') v = foes.reduce((t, f) => t + f.hp, 0) > 250 ? 160 : 5;
      else if (ab.kind === 'guard') v = foes.some(f => f.intent?.targets.includes(a.id) && ABILITIES[f.intent.ability].tags.includes('heavy')) && a.hp < a.maxHp * 0.22 ? 70 : 1;
      else if (ab.kind === 'charge') v = a.energy < 12 && a.form === 0 ? 20 : 2;
      else {
        const pv = preview(s, a.id, ab.id, c.target);
        for (const t of pv.targets) { const tg = actorOf(s, t.id); v += Math.min(t.total, tg.hp) + (t.lethal ? 40 : 0); }
        for (const st of ab.status ?? []) {
          const d = STATUSES[st.id], to = st.to === 'all' ? foes : st.to === 'self' ? [a] : [actorOf(s, c.target ?? foes[0].id)];
          for (const t of to) {
            const has = t.statuses.some(x => x.id === st.id);
            if (d.delayed) v += has ? 0 : delayedWorth(a, t, st.id, st.stacks ?? 1) + (d.delayed.splash ? 25 : 0);
            else if (d.kind === 'mark') v += 12; else if (d.dot) v += has ? 0 : 30; else if (d.stance || d.evade) v += threatened && !has ? 65 : 0; else if (d.echo || d.pulse) v += has ? 0 : 75; else if (d.spdMul) v += has ? 0 : 25;
          }
        }
        v += (ab.gain.energy ?? 0) * 0.5;
        if (ab.cost) v -= ab.cost * 0.35;
      }
      const rate = v / ab.delay; if (rate > score) { score = rate; best = c; }
    }
    void def; return best ?? basicOnly(s);
  };
}
export function playOut(s: BattleState, pick: (s: BattleState) => Command, rx: (s: BattleState) => ReactionInput = () => STD, max = 800): BattleState {
  for (let i = 0; i < max && !s.outcome; i++) { if (s.phase === 'reaction') react(s, rx(s)); else { const r = submit(s, pick(s)); if (!r.ok) throw new Error(`policy chose an illegal command: ${r.reason}`); } }
  return s;
}
export function winRate(encounter: string, opts: BattleOptions, pick: (s: BattleState) => Command, n = 60) {
  let wins = 0, turns = 0, longest = 0, settled = 0;
  for (let seed = 1; seed <= n; seed++) { const s = playOut(createBattle(encounter, seed, opts), pick); if (s.outcome) settled++; if (s.outcome === 'won') wins++; turns += s.stats.turns; longest = Math.max(longest, s.stats.turns); }
  return { wins: wins / n, turns: turns / n, longest, settled: settled / n };
}
