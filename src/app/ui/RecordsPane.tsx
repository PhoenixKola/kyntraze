/** Local records: the best run of all with its hero, the totals, and the full table beside them. */
import { useState, type CSSProperties } from 'react';
import type { B22Save, RunNote } from '../../b22/save';
import { ARENAS } from '../../content/arenas';
import { capital, mmss } from '../../core/format';
import { heroFace, heroPainting } from '../../presentation/forms/heroArt';
import { LastRuns } from './LastRuns';
import { MODE_TITLE } from './modeTitle';
import { nice } from './b29/Kit';
import '../records.css';

type Row = [string, B22Save['records'][string]];
const read = (key: string) => {
  const [mode, hero, arena, party] = key.split('|');
  return {
    hero,
    mode: MODE_TITLE[mode] ?? capital(mode.replace(/_/g, ' ')),
    where: `${nice(hero)}${party === '2' ? ' in co-op' : ''} · ${(ARENAS as Record<string, { name: string }>)[arena]?.name ?? arena}`,
  };
};
export function RecordsPane({ rows, log }: { rows: Row[]; log: RunNote[] }) {
  const [last, setLast] = useState(false);
  if (!rows.length)
    return (
      <div className="lib-none">
        <b>No runs filed yet</b>
        <p>Finish a run in any mode and its best score, time and wins are kept here.</p>
      </div>
    );
  const [topKey, topRun] = rows[0],
    top = read(topKey),
    art = heroPainting(top.hero),
    runs = rows.reduce((n, [, r]) => n + r.runs, 0),
    wins = rows.reduce((n, [, r]) => n + r.wins, 0);
  return (
    <div className="rec-pane">
      <aside className="rec-top" aria-label="Your best run">
        {art && <img src={art.src} alt="" draggable={false} />}
        <div>
          <small>Best run of all</small>
          <strong>{topRun.bestScore.toLocaleString('en-US')}</strong>
          <b>{top.mode}</b>
          <span>{top.where}</span>
        </div>
        <dl>
          <div>
            <dt>Runs</dt>
            <dd>{runs}</dd>
          </div>
          <div>
            <dt>Won</dt>
            <dd>{wins}</dd>
          </div>
          <div>
            <dt>Win rate</dt>
            <dd>{runs ? Math.round((wins / runs) * 100) : 0}%</dd>
          </div>
        </dl>
      </aside>
      <section className="rec-main">
        {log.length > 0 && (
          <div className="lib-tabs lib-subtabs" role="tablist" aria-label="Record pages">
            {([false, true] as const).map(v => (
              <button
                key={String(v)}
                type="button"
                role="tab"
                aria-selected={last === v}
                className={last === v ? 'on' : ''}
                onClick={() => setLast(v)}
                data-testid={v ? 'rec-last' : 'rec-best'}
              >
                {v ? 'Last runs' : 'Best'}
              </button>
            ))}
          </div>
        )}
        {last && log.length ? (
          <LastRuns log={log} />
        ) : (
          <>
            <div className="lib-scroll">
              <table className="lib-board">
                <thead>
                  <tr>
                    <th aria-label="Place" />
                    <th colSpan={2} className="run">
                      Run
                    </th>
                    <th>Best score</th>
                    <th>Best time</th>
                    <th>Wins</th>
                    <th>Kills</th>
                    <th>Cycle</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([k, r], i) => {
                    const at = read(k);
                    return (
                      <tr key={k}>
                        <td className={`place p${i + 1}`}>
                          <i>{i + 1}</i>
                        </td>
                        <td className="face">
                          <img src={heroFace(at.hero)} alt="" draggable={false} />
                        </td>
                        <td className="run">
                          <b>{at.mode}</b>
                          <small>{at.where}</small>
                        </td>
                        <td className="best" style={{ '--v': r.bestScore / (topRun.bestScore || 1) } as CSSProperties}>
                          {r.bestScore.toLocaleString('en-US')}
                        </td>
                        <td>{mmss(r.bestSeconds)}</td>
                        <td>
                          {r.wins} of {r.runs}
                        </td>
                        <td>{r.bestKills ? r.bestKills.toLocaleString('en-US') : '–'}</td>
                        <td>{r.bestCycle || '–'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="lib-foot">Kept per mode, hero, arena and party size, so different rules never mix.</p>
          </>
        )}
      </section>
    </div>
  );
}
