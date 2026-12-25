/** Seeded battle policies for the Tactics tests and the balance report. They use only public queries and the real preview. */
import { ABILITIES, HEROES, STATUSES } from '../../tactics/content';
import { createBattle, preview, react, submit } from '../../tactics/core/engine';
import { guardFactor } from '../../tactics/core/turns';
import { delayedDamage } from '../../tactics/core/effects';
import { abilitiesOf, extraAbilities, needsTarget, whyNot, whyNotForm } from '../../tactics/core/options';
import { actorOf, type BattleOptions } from '../../tactics/core/actors';
import type { Actor, BattleState, Command, ReactionInput } from '../../tactics/core/types';

export const STD: ReactionInput = { kind: 'standard', grade: 'standard' };
const alive = (s: BattleState, side: 'hero' | 'enemy') => s.actors.filter(a => a.side === side && !a.ko);
/** what a delayed status is worth when applied now (it still has to land) */
const delayedWorth = (src: Actor, tgt: Actor, id: string, stacks: number) => {
  const d = STATUSES[id].delayed!;
  return (
    Math.min(
      tgt.hp,
      delayedDamage(tgt, {
        id,
        source: src.id,
        turns: 1,
        stacks,
        appliedAt: 0,
        power: (d.stat === 'atk' ? src.stats.atk : src.stats.pow) * HEROES[src.defId].forms[src.form].dmg,
        stored: 0,
      }),
    ) * 0.85
  );
};

/** what a policy may reach for beyond the form's own commands */
export interface Uses {
  ultimate?: boolean;
  link?: boolean;
  items?: boolean;
}
export function legalCommands(s: BattleState, uses: Uses = {}): Command[] {
  const a = actorOf(s, s.active!),
    out: Command[] = [];
  const extra = extraAbilities(s, a).filter(
    x => (x.kind === 'ultimate' && uses.ultimate) || (x.kind === 'link' && uses.link) || (x.kind === 'item' && uses.items),
  );
  for (const ab of [...abilitiesOf(s, a), ...extra]) {
    if (ab.kind === 'transform') {
      for (const f of HEROES[a.defId].forms.slice(1)) if (!whyNot(s, a, ab, undefined, f.id)) out.push({ ability: ab.id, form: f.id });
      continue;
    }
    if (needsTarget(ab)) {
      for (const t of preview(s, a.id, ab.id).legalTargets) if (!whyNot(s, a, ab, t)) out.push({ ability: ab.id, target: t });
    } else if (!whyNot(s, a, ab)) out.push({ ability: ab.id });
  }
  return out;
}
/** Attack only. */
export const basicOnly = (s: BattleState): Command => {
  const a = actorOf(s, s.active!),
    ability = HEROES[a.defId].forms[a.form].abilities[0],
    foes = alive(s, 'enemy');
  return { ability, target: (foes.find(f => guardFactor(s, f) > 0) ?? foes[0]).id };
};
/** A sensible player: transforms in long fights, uses the best damage per time, sets up and defends when it matters. `form` pins which transformation it picks (0 = never). */
export function smart(form: number | 'first' | 'best' = 'first', uses: Uses = {}) {
  return (s: BattleState): Command => {
    const a = actorOf(s, s.active!),
      foes = alive(s, 'enemy'),
      def = HEROES[a.defId],
      threatened = foes.some(f => f.intent?.targets.includes(a.id));
    const want = form === 'first' || form === 'best' ? 1 : form;
    // 'best' takes the highest form it can afford right now
    const pick = form === 'best' ? [...HEROES[a.defId].forms.slice(1)].reverse().find(f => !whyNotForm(a, f.id))?.id : want;
    if (pick && !a.form && !whyNotForm(a, pick) && foes.reduce((t, f) => t + f.hp, 0) > 350) return { ability: 'transform', form: pick };
    let best: Command | null = null,
      score = -1;
    for (const c of legalCommands(s, uses)) {
      const ab = ABILITIES[c.ability];
      if (ab.kind === 'transform' || ab.kind === 'revert') continue;
      let v = 0;
      if (ab.kind === 'overdrive') v = foes.reduce((t, f) => t + f.hp, 0) > 250 ? 160 : 5;
      else if (ab.kind === 'item') {
        const t = actorOf(s, c.target!);
        v = ab.restore?.revive ? 900 : ab.restore?.hp ? (t.hp < t.maxHp * 0.35 ? 260 : 0) : t.energy < 15 && t.id === a.id ? 30 : 0;
      } else if (ab.kind === 'guard')
        v =
          foes.some(f => f.intent?.targets.includes(a.id) && ABILITIES[f.intent.ability].tags.includes('heavy')) && a.hp < a.maxHp * 0.22
            ? 70
            : 1;
      else if (ab.kind === 'charge') v = a.energy < 12 && a.form === 0 ? 20 : 2;
      else {
        const pv = preview(s, a.id, ab.id, c.target);
        for (const t of pv.targets) {
          const tg = actorOf(s, t.id);
          v += Math.min(t.total, tg.hp) + (t.lethal ? 40 : 0);
        }
        for (const st of ab.status ?? []) {
          const d = STATUSES[st.id],
            to = st.to === 'all' ? foes : st.to === 'self' ? [a] : [actorOf(s, c.target ?? foes[0].id)];
          for (const t of to) {
            const has = t.statuses.some(x => x.id === st.id);
            if (d.delayed) v += has ? 0 : delayedWorth(a, t, st.id, st.stacks ?? 1) + (d.delayed.splash ? 25 : 0);
            else if (d.kind === 'mark') v += 12;
            else if (d.dot) v += has ? 0 : 30;
            else if (d.stance || d.evade) v += threatened && !has ? 65 : 0;
            else if (d.echo || d.pulse) v += has ? 0 : 75;
            else if (d.spdMul) v += has ? 0 : 25;
          }
        }
        v += (ab.gain.energy ?? 0) * 0.5;
        if (ab.cost) v -= ab.cost * 0.35;
      }
      const rate = v / ab.delay;
      if (rate > score) {
        score = rate;
        best = c;
      }
    }
    void def;
    return best ?? basicOnly(s);
  };
}
export function playOut(
  s: BattleState,
  pick: (s: BattleState) => Command,
  rx: (s: BattleState) => ReactionInput = () => STD,
  max = 800,
): BattleState {
  for (let i = 0; i < max && !s.outcome; i++) {
    if (s.phase === 'reaction') react(s, rx(s));
    else {
      const r = submit(s, pick(s));
      if (!r.ok) throw new Error(`policy chose an illegal command: ${r.reason}`);
    }
  }
  return s;
}
export function winRate(encounter: string, opts: BattleOptions, pick: (s: BattleState) => Command, n = 60) {
  let wins = 0,
    turns = 0,
    longest = 0,
    settled = 0;
  for (let seed = 1; seed <= n; seed++) {
    const s = playOut(createBattle(encounter, seed, opts), pick);
    if (s.outcome) settled++;
    if (s.outcome === 'won') wins++;
    turns += s.stats.turns;
    longest = Math.max(longest, s.stats.turns);
  }
  return { wins: wins / n, turns: turns / n, longest, settled: settled / n };
}
/** Everything the balance report records about one policy in one setup, over `n` seeds. Per-battle averages unless stated. */
export function measure(encounter: string, opts: BattleOptions, pick: (s: BattleState) => Command, n = 40) {
  const m = {
      wins: 0,
      decisions: 0,
      perAction: 0,
      healed: 0,
      formShare: 0,
      odShare: 0,
      links: 0,
      ultimates: 0,
      items: 0,
      downs: 0,
      settled: 0,
    },
    used = new Set<string>(),
    party = (opts.party ?? ['kai']).length;
  for (let seed = 1; seed <= n; seed++) {
    const s = createBattle(encounter, seed, opts);
    let acts = 0,
      formed = 0,
      merged = 0,
      cursor = 0;
    const read = () => {
      for (const e of s.events) {
        if (e.seq < cursor) continue;
        if (e.t === 'mend' && s.actors.find(a => a.id === e.actor)?.side === 'hero') m.healed += e.amount;
        if (e.t === 'ko' && s.actors.find(a => a.id === e.actor)?.side === 'hero') m.downs++;
      }
      cursor = s.evSeq;
    };
    read();
    for (let i = 0; i < 800 && !s.outcome; i++) {
      if (s.phase === 'reaction') react(s, STD);
      else {
        const a = actorOf(s, s.active!),
          c = pick(s),
          ab = ABILITIES[c.ability];
        acts++;
        if (a.form) formed++;
        if (a.odLeft) merged++;
        used.add(c.ability);
        if (ab.kind === 'link') m.links++;
        if (ab.kind === 'ultimate') m.ultimates++;
        if (ab.kind === 'item') m.items++;
        const r = submit(s, c);
        if (!r.ok) throw new Error(`policy chose an illegal command: ${r.reason}`);
      }
      read();
    }
    if (s.outcome) m.settled++;
    if (s.outcome === 'won') m.wins++;
    m.decisions += acts / party;
    m.perAction += s.stats.damageDealt / Math.max(1, acts);
    m.formShare += formed / Math.max(1, acts);
    m.odShare += merged / Math.max(1, acts);
  }
  for (const k of Object.keys(m) as (keyof typeof m)[]) m[k] /= n;
  return { ...m, used };
}
