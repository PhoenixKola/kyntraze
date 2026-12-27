/** The results screen's account of who hurt the player, worst first, with the lesson of the blow that ended the run. */
import { ENEMIES, isBoss, isRival, type EnemyKind, type MobKind } from '../content/enemies';
import { BOSSES } from '../content/bosses';
import { RIVALS } from '../nemesis/rivals';
import type { GameState } from '../sim/GameState';
import type { Hurter } from '../sim/toll';

export interface TollRow {
  id: Hurter;
  name: string;
  /** picture under public/, or null for the arena and the like */ art: string | null;
  dmg: number;
  /** share of everything taken, 0..1 */ part: number;
}
export interface TollView {
  total: number;
  rows: TollRow[];
  last: { name: string; tip: string } | null;
}
const PLACE: Partial<Record<Hurter, string>> = { zone: 'The arena', fracture: 'A living fracture', lost: 'A fallen foe’s last blow' };
const SHOTS = ['bolt', 'orb', 'prism', 'shard', 'time', 'reflect', 'lance'],
  BLOWS = ['lunge', 'dash', 'ram', 'shove'];

export function hurterName(id: Hurter): string {
  if (PLACE[id]) return PLACE[id];
  if (isRival(id)) return RIVALS[id as keyof typeof RIVALS].name;
  return isBoss(id as EnemyKind) ? BOSSES[id as keyof typeof BOSSES].name : ENEMIES[id as MobKind].name;
}
function artOf(id: Hurter): string | null {
  if (PLACE[id]) return null;
  return isRival(id) ? `art/rivals/${id}/portrait0.webp` : `art/tactics/chip/${id === 'ranged' ? 'channeler' : id}.webp`;
}
const tipFor = (src: string) =>
  src === 'contact'
    ? 'Touching a foe hurts. Keep a step away, or dash straight through.'
    : BLOWS.includes(src)
      ? 'It winds up before it strikes. Sidestep, or dash through the blow.'
      : SHOTS.includes(src)
        ? 'A dash through a shot takes no damage.'
        : 'The ground is marked before it strikes. Step off the mark, or dash as it lands.';

export function tollView(s: GameState, most = 4): TollView | null {
  const t = s.toll;
  if (!t) return null;
  const all = (Object.entries(t.by) as [Hurter, number][]).sort((a, b) => b[1] - a[1]),
    total = all.reduce((n, [, v]) => n + v, 0);
  return {
    total: Math.round(total),
    rows: all.slice(0, most).map(([id, v]) => ({ id, name: hurterName(id), art: artOf(id), dmg: Math.round(v), part: v / total })),
    last: s.phase === 'dead' && t.last ? { name: hurterName(t.last.who), tip: tipFor(t.last.src) } : null,
  };
}
