import { useEffect, useRef } from 'react';
import { FX_COLOR } from '../battleFx';
import { AffIcon, CreatureImg } from '../kit';
import type { Blow, LogRow } from './chronicle';

function Hit({ b }: { b: Blow }) {
  const pc = (n: number) => `${Math.min(100, (Math.max(0, n) / b.max) * 100)}%`,
    was = b.left - b.change;
  return (
    <span className={`bl-blow ${b.change > 0 ? 'heal' : 'hurt'}`}>
      <CreatureImg id={b.species} rare={b.rare} />
      <b>{b.change > 0 ? `+${b.change}` : b.change === 0 ? '0' : `−${-b.change}`}</b>
      <i aria-hidden="true">
        <u style={{ width: pc(Math.min(b.left, was)) }} />
        <s style={{ left: pc(Math.min(b.left, was)), width: pc(Math.abs(b.change)) }} />
      </i>
      <small>
        {b.left}/{b.max}
      </small>
    </span>
  );
}
/** What has happened so far: a chapter per turn, a row per action with who acted, what it did and the health it cost. */
export function BattleLog({ rows, opening, onClose }: { rows: LogRow[]; opening: string; onClose: () => void }) {
  const box = useRef<HTMLOListElement>(null),
    turns = [...new Set(rows.map(r => r.turn))];
  useEffect(() => {
    box.current?.scrollTo({ top: 1e6 });
  }, [rows]);
  return (
    <aside className="bs-log" aria-label="Battle log" data-testid="bs-log">
      <header>
        <b>Battle log</b>
        <button type="button" onClick={onClose} aria-label="Close log">
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2 2l8 8M10 2l-8 8" />
          </svg>
        </button>
      </header>
      <ol ref={box}>
        <li className="bl-open">{opening}</li>
        {turns.map(t => (
          <li key={t} className="bl-turn">
            <h4>Turn {t}</h4>
            <ol>
              {rows
                .filter(r => r.turn === t)
                .map(r => (
                  <li key={r.id} className={`bl-row ${r.side ? 'foe' : 'me'} ${r.fell ? 'fell' : ''}`} data-testid="bs-log-row">
                    <span className="bl-face">
                      <CreatureImg id={r.species} rare={r.rare} />
                    </span>
                    <p>
                      <b>{r.name}</b> {r.verb}{' '}
                      {r.what && (
                        <strong style={{ ['--aff' as string]: FX_COLOR(r.aff ?? 'neutral') }}>
                          {r.aff && <AffIcon a={r.aff} size={14} />}
                          {r.what}
                        </strong>
                      )}
                    </p>
                    {r.blows.map(b => (
                      <Hit key={`${b.side}${b.name}${b.change > 0}`} b={b} />
                    ))}
                    {r.tags.length > 0 && (
                      <span className="bl-tags">
                        {r.tags.map(x => (
                          <em key={x.text} className={x.tone}>
                            {x.text}
                          </em>
                        ))}
                      </span>
                    )}
                  </li>
                ))}
            </ol>
          </li>
        ))}
      </ol>
    </aside>
  );
}
