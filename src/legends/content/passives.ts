/** B50: encounter passives (public Fracture-style rules cards for the nine bosses and the elites) and adventure-only upgrade variants. Neither is ever a standard deck card: CARDS stays at 120. */
import type { CardDef, Effect } from '../core/types';

const hurt = (who: 'enemies' | 'weakest' | 'strongest', amount: number): Effect => ({ op: 'damage', who, amount });
const guard = (amount: number): Effect => ({ op: 'guard', who: 'allies', amount });
const heal = (amount: number): Effect => ({ op: 'heal', who: 'allies', amount });
const oath = (): Effect => ({ op: 'mark', who: 'enemies', mark: 'oath', n: 1 });
const rule = (id: string, name: string, text: string, triggers: CardDef['triggers']): CardDef => ({
  id,
  name,
  allegiance: 'neutral',
  kind: 'fracture',
  cost: 0,
  rarity: 'epic',
  text,
  triggers,
});

export const PASSIVES: readonly CardDef[] = [
  rule('rule_warden_1', 'Bulwark Protocol', 'Each round begins with Guard 1 on every unit of the Warden.', [
    { when: 'roundStart', effects: [guard(1)] },
  ]),
  rule('rule_warden_2', 'Cracked Bulwark', 'Guard 2 each round, and each round begins with 1 damage to your weakest unit.', [
    { when: 'roundStart', effects: [guard(2), hurt('weakest', 1)] },
  ]),
  rule('rule_choir_1', 'Dirge', 'Each round ends with the Choir healing 1 damage from each of its units.', [
    { when: 'roundEnd', effects: [heal(1)] },
  ]),
  rule('rule_choir_2', 'Crescendo', 'Heals 1 each round end, and each round begins with the Choir drawing a card.', [
    { when: 'roundEnd', effects: [heal(1)] },
    { when: 'roundStart', effects: [{ op: 'draw', amount: 1 }] },
  ]),
  rule('rule_oath_1', 'Binding Oath', 'Each round begins with 1 Oath Mark on every one of your units.', [
    { when: 'roundStart', effects: [oath()] },
  ]),
  rule('rule_oath_2', 'Sworn Verdict', 'Oath on every unit each round, and each round ends with 1 damage to your strongest unit.', [
    { when: 'roundStart', effects: [oath()] },
    { when: 'roundEnd', effects: [hurt('strongest', 1)] },
  ]),
  rule('rule_castellan_1', 'Rising Walls', 'Each round begins with the Castellan’s units gaining +1 health, for good.', [
    { when: 'roundStart', effects: [{ op: 'buff', who: 'allies', hp: 1, until: 'permanent' }] },
  ]),
  rule('rule_castellan_2', 'The Last Gate', 'Walls rise and every unit gains Guard 1 each round.', [
    { when: 'roundStart', effects: [{ op: 'buff', who: 'allies', hp: 1, until: 'permanent' }, guard(1)] },
  ]),
  rule('rule_seraph_1', 'Silence Descends', 'Each round begins with your strongest unit exhausted.', [
    { when: 'roundStart', effects: [{ op: 'exhaust', who: 'strongest' }] },
  ]),
  rule('rule_seraph_2', 'Rings of Silence', 'Your strongest unit is exhausted and every unit of yours takes 1 damage each round.', [
    { when: 'roundStart', effects: [{ op: 'exhaust', who: 'strongest' }, hurt('enemies', 1)] },
  ]),
  rule(
    'rule_tyrant_1',
    'Shatterglass',
    'Each round begins with Ward on the Tyrant’s units: your targeted Techniques fizzle against them.',
    [{ when: 'roundStart', effects: [{ op: 'keyword', who: 'allies', keyword: 'ward', until: 'round' }] }],
  ),
  rule('rule_tyrant_2', 'Every Reflection', 'Ward each round, and Oath Marks on all your units.', [
    { when: 'roundStart', effects: [{ op: 'keyword', who: 'allies', keyword: 'ward', until: 'round' }, oath()] },
  ]),
  rule('rule_regent_1', 'Borrowed Hours', 'Each round begins with the Regent banking 2 reserve energy.', [
    { when: 'roundStart', effects: [{ op: 'reserve', amount: 2 }] },
  ]),
  rule('rule_regent_2', 'Stuttering Time', 'Banks 2 reserve energy and exhausts your strongest unit each round.', [
    {
      when: 'roundStart',
      effects: [
        { op: 'reserve', amount: 2 },
        { op: 'exhaust', who: 'strongest' },
      ],
    },
  ]),
  rule('rule_chrono_1', 'Hunger of Hours', 'Each round ends with 1 damage to your Core.', [
    { when: 'roundEnd', effects: [{ op: 'core', amount: 1 }] },
  ]),
  rule('rule_chrono_2', 'Devoured Time', '1 damage to your Core each round end, and the Chronophage draws a card each round.', [
    { when: 'roundEnd', effects: [{ op: 'core', amount: 1 }] },
    { when: 'roundStart', effects: [{ op: 'draw', amount: 1 }] },
  ]),
  rule('rule_sovereign_1', 'The Void Throne', 'Each round begins with 1 damage to every unit of yours.', [
    { when: 'roundStart', effects: [hurt('enemies', 1)] },
  ]),
  rule(
    'rule_sovereign_2',
    'Crown of Fragments',
    'Each round: 1 damage to your units, exhausts your strongest, and 1 damage to your Core.',
    [
      { when: 'roundStart', effects: [hurt('enemies', 1), { op: 'exhaust', who: 'strongest' }] },
      { when: 'roundEnd', effects: [{ op: 'core', amount: 1 }] },
    ],
  ),
  rule('rule_ember_elite', 'Ashen Pressure', 'Each round begins with 1 damage to your weakest unit.', [
    { when: 'roundStart', effects: [hurt('weakest', 1)] },
  ]),
  rule('rule_relay_elite', 'Relay Cascade', 'Each round begins with the encounter drawing an extra card.', [
    { when: 'roundStart', effects: [{ op: 'draw', amount: 1 }] },
  ]),
  rule('rule_mist_elite', 'Gloam Veil', 'Each round begins with Guard 1 on the encounter’s units.', [
    { when: 'roundStart', effects: [guard(1)] },
  ]),
];

/** The adventure-only upgraded copy of a card (`id+`). Units grow, Techniques get cheaper or draw, relics and fields gain a little. Never accepted by standard deck rules. */
export function upgradeOf(c: CardDef): CardDef | null {
  if (c.kind === 'form' || c.kind === 'overdrive' || c.id.endsWith('+')) return null;
  const out: CardDef = { ...c, id: `${c.id}+`, name: `${c.name}+`, base: c.id, text: '' };
  if (c.kind === 'champion') {
    out.goals = (c.goals ?? []).map(g => ({ ...g, need: Math.max(1, g.need - 1) }));
    out.text = `${c.text} (Attuned: each first-stage goal needs 1 less.)`;
  } else if (c.kind === 'unit' || c.kind === 'familiar') {
    out.atk = (c.atk ?? 0) + 1;
    out.hp = (c.hp ?? 0) + 1;
    out.text = `${c.text} (Upgraded: +1 attack, +1 health.)`;
  } else if (c.kind === 'technique') {
    if (c.cost >= 2) {
      out.cost = c.cost - 1;
      out.text = `${c.text} (Upgraded: costs 1 less.)`;
    } else {
      out.effects = [...(c.effects ?? []), { op: 'draw', amount: 1 }];
      out.text = `${c.text} Draw 1 card. (Upgraded.)`;
    }
  } else if (c.kind === 'relic') {
    const g = c.grant ?? {};
    out.grant = { atk: (g.atk ?? 0) + 1, hp: g.hp ?? 0 };
    out.text = `${c.text} (Upgraded: +1 attack to the wearer.)`;
  } else {
    out.cost = Math.max(0, c.cost - 1);
    out.text = `${c.text} (Upgraded: costs 1 less.)`;
  }
  return out;
}
