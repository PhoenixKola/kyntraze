/** The last runs, newest first, in the same table as the records. */
import type { RunNote } from '../../b22/save';
import { ARENAS } from '../../content/arenas';
import { capital, mmss } from '../../core/format';
import { heroFace } from '../../presentation/forms/heroArt';
import { MODE_TITLE } from './modeTitle';
import { nice } from './b29/Kit';

const DAY = 86_400_000;
const when = (at: number) => {
  const d = new Date(at),
    days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / DAY),
    time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return days <= 0
    ? `Today, ${time}`
    : days === 1
      ? `Yesterday, ${time}`
      : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};
export function LastRuns({ log }: { log: RunNote[] }) {
  return (
    <>
      <div className="lib-scroll">
        <table className="lib-board" data-testid="last-runs">
          <thead>
            <tr>
              <th colSpan={2}>Run</th>
              <th>Score</th>
              <th>Time</th>
              <th>Result</th>
              <th>Kills</th>
              <th>Level</th>
              <th>Played</th>
            </tr>
          </thead>
          <tbody>
            {log.map(r => (
              <tr key={`${r.at}${r.mode}`}>
                <td className="face">
                  <img src={heroFace(r.hero)} alt="" draggable={false} />
                </td>
                <td className="run">
                  <b>{MODE_TITLE[r.mode] ?? capital(r.mode.replace(/_/g, ' '))}</b>
                  <small>
                    {nice(r.hero)}
                    {r.party === 2 ? ' in co-op' : ''} · {(ARENAS as Record<string, { name: string }>)[r.arena]?.name ?? r.arena}
                  </small>
                </td>
                <td className="best">{r.score.toLocaleString('en-US')}</td>
                <td>{mmss(r.seconds)}</td>
                <td data-won={r.won ? 1 : 0}>{r.won ? 'Won' : 'Lost'}</td>
                <td>{r.kills.toLocaleString('en-US')}</td>
                <td>{r.level}</td>
                <td>{when(r.at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="lib-foot">The last twenty runs on this device.</p>
    </>
  );
}
