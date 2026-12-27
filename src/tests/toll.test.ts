import { describe, expect, it } from 'vitest';
import { Simulation } from '../sim/Simulation';
import { damagePlayer } from '../sim/CombatSystem';
import { hurterName, tollView } from '../bridge/tollView';
import { ENEMIES, BOSS_KINDS, type EnemyKind } from '../content/enemies';
import { RIVALS } from '../nemesis/rivals';
import { existsSync } from 'node:fs';
import type { Enemy } from '../sim/GameState';

const foe = (id: number, kind: EnemyKind) =>
  ({ id, kind, x: 5000, y: 5000, hp: 25, maxHp: 25, radius: 17, mode: 'move', attackCd: 99 }) as unknown as Enemy;
function run() {
  const s = new Simulation(7).state;
  s.enemies = [foe(901, 'bruiser'), foe(902, 'pursuer')];
  s.player.maxHp = s.player.hp = 100;
  return s;
}
const hit = (s: ReturnType<typeof run>, dmg: number, src: string, owner?: number, by = owner) => {
  s.player.invulnerable = 0;
  damagePlayer(s, dmg, src, undefined, owner, by);
};

describe('what hurt you', () => {
  it('adds up the health each foe took, worst first, and names the last blow only when the run was lost', () => {
    const s = run();
    hit(s, 10, 'contact', 902);
    hit(s, 30, 'slam', undefined, 901);
    hit(s, 10, 'contact', 902);
    expect(tollView(s)).toMatchObject({
      total: 50,
      rows: [
        { id: 'bruiser', dmg: 30, part: 0.6 },
        { id: 'pursuer', dmg: 20, part: 0.4 },
      ],
      last: null,
    });
    hit(s, 500, 'contact', 902);
    expect(s.phase).toBe('dead');
    const v = tollView(s)!;
    expect(v.last?.name).toBe(ENEMIES.pursuer.name);
    expect(v.total).toBe(100); // only health really lost, never the size of the blow
  });
  it('credits a shot without an owner to the foe that fires it, never to an unrelated one', () => {
    const s = run();
    s.enemies.push(foe(1, 'pursuer'));
    hit(s, 5, 'bolt', 1, -1);
    hit(s, 5, 'rupture', 0);
    hit(s, 5, 'lf_blast', 0);
    hit(s, 5, 'nova', 777);
    expect(Object.keys(s.toll!.by)).toEqual(['ranged', 'zone', 'fracture', 'lost']);
  });
  it('a refused hit costs nothing', () => {
    const s = run();
    s.player.invulnerable = 1;
    damagePlayer(s, 20, 'contact', undefined, 902);
    expect(tollView(s)).toBeNull();
  });
  it('has a name and a picture for every foe', () => {
    for (const k of [...(Object.keys(ENEMIES) as EnemyKind[]), ...BOSS_KINDS, ...Object.keys(RIVALS)] as EnemyKind[]) {
      const s = run();
      s.toll = { by: { [k]: 1 }, last: null };
      const row = tollView(s)!.rows[0];
      expect(hurterName(k), k).toBeTruthy();
      expect(existsSync(`public/${row.art}`), row.art!).toBe(true);
    }
  });
});
