/** The moment three copies become one: a painted medal where the unit stands for two stars, and its painting across the whole board for three. It never takes input. */
import { useEffect, useRef, useState } from 'react';
import type { SeatState } from '../core/match';
import { defOf } from '../content/units';
import { cvSfx } from '../presentation/audio';
import { Portrait, Stars } from './kit';
import { TIER } from './data';

interface Rise {
  n: number;
  uid: number;
  def: string;
  rank: 2 | 3;
  x: number;
  y: number;
}
export function Ascend({
  s,
  spot,
  noMotion,
}: {
  s: SeatState /** where a piece stands on screen */;
  spot: (uid: number) => { x: number; y: number } | null;
  noMotion: boolean;
}) {
  const seen = useRef<Map<number, number> | null>(null),
    [list, setList] = useState<Rise[]>([]),
    n = useRef(0),
    timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    const now = new Map(Object.values(s.pieces).map(p => [p.uid, p.rank])),
      was = seen.current;
    seen.current = now;
    if (!was) return;
    for (const [uid, rank] of now) {
      const r0 = was.get(uid);
      if (rank < 2 || (r0 ?? 1) >= rank || (r0 === undefined && ![...was.keys()].some(k => !now.has(k)))) continue;
      const id = ++n.current,
        at = spot(uid) ?? { x: innerWidth / 2, y: innerHeight / 2 };
      setList(l => [...l.filter(x => x.rank < 3 || rank < 3), { n: id, uid, def: s.pieces[uid].def, rank: rank as 2 | 3, ...at }]);
      cvSfx(rank === 3 ? 'rank3' : 'rank2');
      timers.current.push(setTimeout(() => setList(l => l.filter(x => x.n !== id)), rank === 3 ? 2300 : 1250));
    }
  });
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return (
    <>
      {list.map(x => {
        const d = defOf(x.def);
        return x.rank === 3 ? (
          <div
            key={x.n}
            className={`cv-rise3 tier-${d.tier} ${noMotion ? 'cv-calm' : ''}`}
            style={{ ['--tier' as string]: TIER[d.tier].c }}
            data-testid="cv-rise"
            data-rank={3}
            aria-hidden="true"
          >
            <div className="cut">
              <Portrait def={x.def} wide />
              <div className="txt">
                <Stars rank={3} />
                <strong>{d.name}</strong>
              </div>
            </div>
          </div>
        ) : (
          <div
            key={x.n}
            className={`cv-rise2 tier-${d.tier} ${noMotion ? 'cv-calm' : ''}`}
            style={{ left: x.x, top: x.y, ['--tier' as string]: TIER[d.tier].c }}
            data-testid="cv-rise"
            data-rank={2}
            aria-hidden="true"
          >
            <span className="ray" />
            <Portrait def={x.def} />
            <Stars rank={2} />
          </div>
        );
      })}
    </>
  );
}
