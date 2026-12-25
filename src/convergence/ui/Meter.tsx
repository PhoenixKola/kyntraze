/** The damage meter: who dealt, took and mended how much. During a fight it follows the blows as they land; afterwards it holds the final numbers. */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BattleResult } from '../core/battle/shared';
import { meterAt, type MeterRow } from '../core/meter';
import type { ReportUnit } from '../core/report';
import { defOf } from '../content/units';
import { Portrait } from './kit';

type Page = 'dealt' | 'taken' | 'support';
const PAGES: { v: Page; label: string }[] = [
  { v: 'dealt', label: 'DAMAGE' },
  { v: 'taken', label: 'TANKED' },
  { v: 'support', label: 'SUPPORT' },
];
const read = (r: MeterRow | undefined, p: Page) => (!r ? 0 : p === 'support' ? r.healed + r.shielded : r[p]);
export function Meter({
  r,
  units,
  clock,
  names,
}: {
  r: BattleResult;
  units: readonly (ReportUnit & { rank?: number })[] /** the fight's clock in ticks; absent once it is over */;
  clock?: () => number;
  names: readonly [string, string];
}) {
  const [page, setPage] = useState<Page>('dealt'),
    [side, setSide] = useState<0 | 1>(0),
    [tick, setTick] = useState(0),
    last = useRef(0),
    live = !!clock;
  useEffect(() => {
    if (!clock) return;
    const id = setInterval(() => {
      const t = Math.floor(clock());
      if (t !== last.current) {
        last.current = t;
        setTick(t);
      }
    }, 150);
    return () => clearInterval(id);
  }, [clock]);
  const at = useMemo(() => meterAt(r.events, live ? tick : Infinity), [r, live, tick]),
    dead = useMemo(() => new Set(r.events.filter(e => e.kind === 'death' && (!live || e.tick <= tick)).map(e => e.actor)), [r, live, tick]);
  const mine = units.filter(u => u.side === side),
    top = Math.max(1, ...units.map(u => read(at.get(u.uid), page))),
    order = [...mine].sort((a, b) => read(at.get(b.uid), page) - read(at.get(a.uid), page) || a.uid - b.uid).map(u => u.uid);
  return (
    <section className={`cv-meter s${side} p-${page}`} data-testid="cv-meter" aria-label="Damage meter">
      <div className="who" role="radiogroup" aria-label="Side">
        {([0, 1] as const).map(s => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={side === s}
            className={side === s ? 'on' : ''}
            onClick={() => setSide(s)}
          >
            {names[s]}
          </button>
        ))}
      </div>
      <div className="what" role="radiogroup" aria-label="Numbers">
        {PAGES.map(x => (
          <button
            key={x.v}
            type="button"
            role="radio"
            aria-checked={page === x.v}
            className={page === x.v ? 'on' : ''}
            onClick={() => setPage(x.v)}
          >
            {x.label}
          </button>
        ))}
      </div>
      <ul style={{ ['--n' as string]: mine.length }}>
        {mine.map(u => {
          const v = read(at.get(u.uid), page);
          return (
            <li
              key={u.uid}
              className={dead.has(u.uid) ? 'ko' : ''}
              style={{ ['--k' as string]: order.indexOf(u.uid) }}
              data-uid={u.uid}
              data-n={v}
            >
              <Portrait def={u.def} />
              <span className="n">{defOf(u.def).name}</span>
              <b>{v}</b>
              <i className="bar">
                <u style={{ transform: `scaleX(${v / top})` }} />
              </i>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
