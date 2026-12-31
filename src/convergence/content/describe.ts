/** Ability text derived from the same numbers the battle core reads, so a tooltip cannot describe something the rules do not do. */
import { RANK_ABILITY, SUMMONS, type Ability, type Status, type UnitDef } from './units';

const secs = (t: number) => `${(t / 20).toFixed(t % 20 === 0 ? 0 : 1)} s`;
function status(s: Status | undefined): string {
  if (!s) return '';
  if (s.kind === 'stun') return `stuns for ${secs(s.ticks)}`;
  if (s.kind === 'root') return `roots for ${secs(s.ticks)}`;
  if (s.kind === 'slow') return `slows by ${s.pct}% for ${secs(s.ticks)}`;
  return `lowers armor and resistance by ${s.pct}% for ${secs(s.ticks)}`;
}
const join = (xs: string[]) => xs.filter(Boolean).join(', ');
const sentence = (s: string) => (s ? `${s[0].toUpperCase() + s.slice(1)}.` : '');
/** the ability's effect for `rank`, in plain sentences */
export const abilityText = (d: UnitDef, rank: 1 | 2 | 3 = 1): string =>
  castText(d, rank) +
  (d.hatch ? ` When it falls, ${d.hatch.n} ${SUMMONS[d.hatch.summon].name}s crawl out and fight for ${secs(d.hatch.ttl)}.` : '');
function castText(d: UnitDef, rank: 1 | 2 | 3 = 1): string {
  const a: Ability = d.ability,
    p = a.p,
    k = RANK_ABILITY[rank],
    pw = Math.round(a.power * k),
    dmg = `${pw}% attack`;
  const arc = d.type === 'arcane' ? 'arcane' : 'physical';
  switch (a.family) {
    case 'strike':
      return sentence(
        `${p.hits && p.hits > 1 ? `strikes the target ${p.hits} times for ${dmg} ${arc} damage each` : `hits the target for ${dmg} ${arc} damage`}${p.splash ? `, and foes beside it for ${Math.round(p.splash * 100)}% of that` : ''}`,
      );
    case 'spin':
      return sentence(
        join([
          `hits every adjacent foe for ${dmg} ${arc} damage`,
          p.status ? status(p.status) : '',
          p.selfHeal ? `restores ${Math.round(p.selfHeal * k)}% of its max HP` : '',
        ]),
      );
    case 'dash':
      return sentence(
        `leaps beside the ${p.mode === 'strongest' ? 'foe with the highest attack' : 'weakest foe'} within ${p.radius} cells and strikes it for ${dmg} ${arc} damage${p.splash ? `, and the foes beside it for ${Math.round(p.splash * 100)}% of that` : ''}${p.status ? `. It ${status(p.status)}` : ''}. Needs a free cell next to the target`,
      );
    case 'bolt':
      return sentence(
        `fires a bolt for ${dmg} ${arc} damage${p.pierce ? `, ignoring ${Math.round(p.pierce * 100)}% of armor and resistance` : ''}${p.mend ? `; ${Math.round(p.mend * 100)}% of the damage dealt heals the most wounded ally` : ''}`,
      );
    case 'volley':
      return sentence(`looses a shot at each of the ${p.n} nearest foes in range for ${dmg} ${arc} damage`);
    case 'burst':
      return sentence(
        join([
          `${p.center === 'self' ? `shakes every foe within ${p.radius} cell${p.radius! > 1 ? 's' : ''}` : `bursts on ${p.lob ? 'the farthest foe on the field' : 'the target'} and foes within ${p.radius} cell${p.radius! > 1 ? 's' : ''} of it`} for ${dmg} ${arc} damage${p.center !== 'self' && p.splash !== undefined && p.splash < 1 ? ` (${Math.round(p.splash * 100)}% beside the target)` : ''}`,
          status(p.status),
          p.drain ? `takes ${p.drain} energy from every foe it hits` : '',
        ]),
      );
    case 'shield':
      return sentence(
        p.mode === 'self'
          ? `shields itself for ${pw}% of its max HP and the allies next to it for ${Math.round(pw * (p.side ?? 0.6))}%`
          : p.mode === 'ally'
            ? `shields the most wounded ally within 4 cells for ${pw}% of its max HP, and its neighbours for ${Math.round(pw * (p.side ?? 0.5))}%`
            : `shields every ally within ${p.radius} cells for ${pw}% of their max HP`,
      );
    case 'heal':
      return sentence(
        p.mode === 'area'
          ? `heals every wounded ally within ${p.radius} cells for ${pw}% of their max HP`
          : `heals the most wounded ally within 4 cells for ${pw}% of its max HP${p.energy ? ` and grants ${p.energy} energy` : ''}`,
      );
    case 'root':
      return sentence(
        join([
          `${p.center === 'self' ? `grips every foe within ${p.radius} cell for ${dmg} ${arc} damage` : `strikes the target for ${dmg} ${arc} damage`}`,
          status(p.status),
          p.splash ? `then hits the next-nearest foe for ${Math.round(p.splash * 100)}%` : '',
        ]),
      );
    case 'knock':
      if (p.pull)
        return sentence(
          `${join([`drags the farthest foe within ${p.pull} cells to its side and hits it for ${dmg} ${arc} damage`, status(p.status)])}. Needs a free cell beside it; without one it strikes the foe in front`,
        );
      return sentence(`hits the target for ${dmg} ${arc} damage and pushes it ${p.push} cell back if there is open space behind it`);
    case 'summon':
      return sentence(
        `conjures ${p.count} ${p.count! > 1 ? 'fighters' : 'fighter'} for ${secs(p.ttl!)} (at most ${p.cap} at once). They do not count as survivors or for traits`,
      );
    case 'energize':
      return sentence(
        `grants ${Math.round(p.energy! * k)} energy to ${p.n! >= 8 ? 'every ally' : `${p.n} allies`} within ${p.radius} cells`,
      );
    case 'expose':
      return sentence(
        join([
          `${p.center === 'self' ? `exposes every foe within ${p.radius} cells` : `hits the target for ${dmg} ${arc} damage`}`,
          status(p.status),
          p.center === 'self' ? `dealing ${dmg}` : '',
        ]),
      );
    case 'brand':
      return sentence(
        `brands the target for ${dmg} ${arc} damage; a moment later the brand detonates for ${Math.round(pw * 0.9)}% attack ${arc} damage on the target and every foe beside it. The blast needs the target alive`,
      );
    case 'zone':
      return sentence(
        join([
          `${p.center === 'self' ? 'pulses around itself' : 'sets the ground burning around the target'} ${p.pulses} times for ${pw}% attack ${arc} damage to foes within ${p.radius} cell${p.radius! > 1 ? 's' : ''}`,
          status(p.status),
        ]),
      );
  }
}
export const TARGET_TEXT: Record<string, string> = {
  nearest: 'Attacks the nearest foe.',
  weakest: 'Seeks the weakest foe.',
  strongest: 'Seeks the strongest foe.',
  farthest: 'Dives for the farthest foe.',
};
