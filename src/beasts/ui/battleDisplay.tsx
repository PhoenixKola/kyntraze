import type { StatusId } from '../core/types';
import { type BattleState, activeOf } from '../core/battle';
import { useState, useEffect } from 'react';
import { AFF_COLOR, AFF_NAME, AffIcon, Bar, RareMark, STATUS_LABEL } from './kit';
import { Num } from '../../ui/Num';
import type { Threat } from '../core/read';

export type Mood = 'meadow' | 'ember' | 'water' | 'storm' | 'stone' | 'rift';
export const MOOD_OF: Record<string, Mood> = {
  haven: 'meadow',
  canopy: 'meadow',
  ashen: 'ember',
  basin: 'water',
  spire: 'storm',
  quarry: 'stone',
  rift: 'rift',
  heart: 'rift',
};
export interface Disp {
  active: [number, number];
  hp: [number[], number[]];
  fainted: [boolean[], boolean[]];
  energy: [number, number];
  st: [StatusId[], StatusId[]];
  ward: [boolean, boolean];
  turn: number;
}
export const snap = (s: BattleState): Disp => ({
  active: [s.sides[0].active, s.sides[1].active],
  hp: [s.sides[0].fighters.map(f => f.hp), s.sides[1].fighters.map(f => f.hp)],
  fainted: [s.sides[0].fighters.map(f => f.fainted), s.sides[1].fighters.map(f => f.fainted)],
  energy: [activeOf(s, 0).energy, activeOf(s, 1).energy],
  st: [
    Object.keys(activeOf(s, 0).st).filter(k => activeOf(s, 0).st[k as StatusId]) as StatusId[],
    Object.keys(activeOf(s, 1).st).filter(k => activeOf(s, 1).st[k as StatusId]) as StatusId[],
  ],
  ward: [activeOf(s, 0).wardAmt > 0, activeOf(s, 1).wardAmt > 0],
  turn: s.turn,
});
export const STATUS_PHRASE: Record<StatusId, string> = {
  scorch: 'is scorched',
  snare: 'is snared',
  daze: 'is dazed',
  ward: 'is warded',
  exposed: 'is exposed',
  mend: 'is mending',
  silence: 'is silenced',
};
export function Countdown({ deadline }: { deadline: number | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  return (
    <span role="img" className={`bs-clock ${left <= 8 ? 'hot' : ''}`} data-testid="bs-clock" aria-label={`${left} seconds left`}>
      {left}s
    </span>
  );
}
/** One creature's plate, set beside it: element gem, name, level, health (with what the aimed technique would take), statuses, and for the player energy with the aimed cost. */
export function Plate({
  side,
  name,
  level,
  aff,
  hp,
  max,
  sts,
  ward,
  team,
  energy,
  cost = 0,
  hit,
  first,
  shown = [],
  rare,
}: {
  side: 0 | 1;
  rare?: boolean;
  name: string;
  level: number;
  aff: keyof typeof AFF_COLOR;
  hp: number;
  max: number;
  sts: StatusId[];
  ward: boolean;
  team: { i: number; down: boolean; active: boolean }[];
  energy?: number;
  cost?: number;
  hit?: [number, number];
  /** what to say about the order of this turn */ first?: string;
  /** opponent: the attacks it has shown and what they would do to your creature */ shown?: Threat[];
}) {
  const left = Math.max(0, hp),
    pc = (n: number) => `${(Math.max(0, n) / max) * 100}%`;
  return (
    <div
      className={`bs-plate ${side ? 'foe' : 'me'} ${left > 0 && left <= max * 0.2 ? 'low' : ''}`}
      style={{ ['--aff' as string]: AFF_COLOR[aff] }}
      data-testid={side ? 'foe-plate' : 'me-plate'}
    >
      <span className="bs-plate-gem" title={AFF_NAME[aff]}>
        <AffIcon a={aff} size={24} />
      </span>
      <div className="bs-plate-top">
        <b>{name}</b>
        {rare && <RareMark />}
        <span className="lv">Lv {level}</span>
        <span className="hp">
          <Num value={left} />/{max}
        </span>
      </div>
      <Bar value={hp} max={max} kind="hp" label={side ? 'Opponent health' : 'Your health'}>
        {hit && <s className={hit[0] >= left ? 'ko' : ''} style={{ left: pc(left - hit[1]), width: pc(Math.min(left, hit[1])) }} />}
      </Bar>
      {energy !== undefined && (
        <div className="bs-energy">
          <AffIcon a="storm" size={13} title="Energy" />
          <Bar value={energy} max={100} kind="energy" label="Energy">
            {cost > 0 && <s style={{ left: `${energy - cost}%`, width: `${cost}%` }} />}
          </Bar>
          <b>{energy}</b>
        </div>
      )}
      <div className="bs-plate-foot">
        {first && (
          <span className="bs-first" data-testid={side ? 'foe-first' : 'me-first'}>
            {first}
          </span>
        )}
        {team.length > 1 && (
          <span role="img" className="bs-pips" aria-label={side ? 'Opponent team' : 'Your team'}>
            {team.map(r => (
              <i key={r.i} className={r.down ? 'down' : r.active ? 'on' : ''} />
            ))}
          </span>
        )}
        <span className="bs-sts">
          {sts.map(s => (
            <i key={s} title={`${STATUS_LABEL[s].name}: ${STATUS_LABEL[s].text}`}>
              {STATUS_LABEL[s].glyph} {STATUS_LABEL[s].name}
            </i>
          ))}
          {ward && !sts.includes('ward') && <i title="Ward">🛡 Ward</i>}
        </span>
        {shown.length > 0 && (
          <ul className="bs-shown" aria-label="Attacks it has shown, and what they would do to your creature" data-testid="foe-shown">
            {shown.map(t => (
              <li key={t.id} className={t.ko ? 'ko' : ''}>
                {t.name}{' '}
                <b>
                  {t.min === t.max ? t.min : `${t.min}–${t.max}`}
                  {t.ko && ' KO'}
                </b>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
