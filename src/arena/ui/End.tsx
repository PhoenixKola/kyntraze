/** Full time: the player of the match, the score, and what each side did with the core. */
import type { CSSProperties, ReactNode } from 'react';
import { Num } from '../../ui/Num';
import { HEROES } from '../content/kits';
import { COSMETIC_BY_ID, MILESTONE_BY_ID } from '../content/progression';
import type { MatchResult } from '../core/results';
import type { Advice } from '../core/advice';
import { DRILLS } from '../core/drills';
import { TRICKS, TRICK_TEXT } from '../core/chain';
import type { Team } from '../core/types';
import { Crest, Figure, bg, tint } from './Page';
import { Ic } from './icons';
import { arArt, fmtClock, moveIcon, portrait } from './kit';

const pts = (n: number) => n.toFixed(1).replace('.0', ''),
  sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
interface EndProps {
  result: MatchResult;
  teams: [{ name: string; crest: number }, { name: string; crest: number }];
  onRematch: () => void;
  onSetup?: () => void;
  onMenu: () => void;
  earned: string[];
  extra?: ReactNode;
  rematchLabel?: string;
  playerSeats: number[];
  /** one thing to practise */ advice?: Advice | null;
  onDrill?: (id: string) => void;
  /** a closer game after a one-sided one */ other?: { name: string; go: () => void } | null;
  /** which goals can go into the collection, and which are in it */
  keep?: { can: boolean[]; kept: boolean[]; full: boolean; toggle: (i: number) => void };
}
export function EndScreen({
  result: r,
  teams,
  onRematch,
  onSetup,
  onMenu,
  earned,
  extra,
  rematchLabel = 'Rematch',
  playerSeats,
  advice,
  onDrill,
  other,
  keep,
}: EndProps) {
  const mine = (r.players.find(p => playerSeats.includes(p.idx))?.team ?? 0) as Team,
    won = r.winner === mine,
    draw = r.winner < 0,
    ts = r.teamStats,
    mv = r.players.find(p => p.idx === r.mvp);
  const both = (k: 'kos' | 'tricks'): [number, number] =>
    [0, 1].map(t => sum(r.players.filter(p => p.team === t).map(p => p.stats[k]))) as [number, number];
  const stats: [string, [number, number]][] = [
    ['Shots on target', ts.shots],
    ['Saves', ts.saves],
    ['Completed passes', ts.passes],
    ['Knockouts', both('kos')],
    ['Tricks', both('tricks')],
  ];
  const me = r.players.find(p => playerSeats.includes(p.idx)),
    done = me ? TRICKS.map((id, i) => ({ id, n: me.stats.byTrick[i] ?? 0 })).filter(t => t.n > 0) : [];
  const hardest = r.goals.length > 1 ? Math.max(...r.goals.map(g => g.speed)) : -1;
  const how = [
    r.cup ? 'Fracture Cup' : r.mode,
    r.overtime && 'after overtime',
    r.shootout && `shoot-out ${sum(r.shootout[0])}–${sum(r.shootout[1])}`,
  ]
    .filter(Boolean)
    .join(', ');
  const side = (t: 0 | 1) => (
    <span className={`club t${t} ${mine === t ? 'mine' : ''}`}>
      <Crest i={teams[t].crest} />
      <b>{teams[t].name}</b>
    </span>
  );
  return (
    <main className="am am-page am-end" data-result={draw ? 'draw' : won ? 'win' : 'loss'} data-testid="ar-end">
      <div className="am-bg" style={bg(arArt(`stad/${r.arena}.webp`))} aria-hidden="true" />
      {mv && (
        <aside className={`am-best t${mv.team}`} style={tint(mv.hero)}>
          <Figure h={mv.hero} />
          <div data-testid="ar-potm">
            <small>Player of the match</small>
            <h2>{mv.name}</h2>
            <p>
              {HEROES[mv.hero].name}, {pts(mv.contribution)} points
            </p>
            <dl>
              {(
                [
                  ['Goals', mv.stats.goals],
                  ['Assists', mv.stats.assists],
                  ['Saves', mv.stats.saves],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </aside>
      )}
      <section className="am-full">
        <header>
          <small>{how}</small>
          <h1>{draw ? 'Draw' : won ? 'Victory' : 'Defeat'}</h1>
          <div className="line">
            {side(0)}
            <strong data-testid="ar-final">
              <Num value={r.score[0]} from={0} />
              <em>–</em>
              <Num value={r.score[1]} from={0} />
            </strong>
            {side(1)}
          </div>
        </header>
        <div className="sheet">
          <div className="left">
            <div className="duel">
              {stats.map(([l, [a, b]], i) => (
                <div key={l} style={{ '--a': a || (b ? 0 : 1), '--b': b || (a ? 0 : 1), '--i': i } as CSSProperties}>
                  <b>{a}</b>
                  <small>{l}</small>
                  <b>{b}</b>
                  <i />
                  <i />
                </div>
              ))}
            </div>
            <ol className="goals" aria-label="Goals">
              {r.goals.length ? (
                r.goals.map((g, i) => (
                  <li key={i} className={`t${g.team}`} style={{ '--i': i } as CSSProperties}>
                    <time>{fmtClock(g.time)}</time>
                    <b>
                      {r.players[g.scorer]?.name ?? '–'}
                      {g.own ? ', own goal' : g.points > 1 ? ', sky ring, 2 points' : ''}
                    </b>
                    {g.assist >= 0 && <small>from {r.players[g.assist]?.name}</small>}
                    <em
                      className={g.speed === hardest ? 'top' : ''}
                      title={g.speed === hardest ? 'The hardest shot of the match' : undefined}
                    >
                      {Math.round(g.speed / 10)} km/h
                    </em>
                    {keep?.can[i] && (
                      <button
                        type="button"
                        className="keep"
                        aria-pressed={keep.kept[i]}
                        aria-disabled={keep.full && !keep.kept[i]}
                        onClick={() => (keep.kept[i] || !keep.full) && keep.toggle(i)}
                        title={
                          keep.kept[i]
                            ? 'In your goal collection. Press to take it out.'
                            : keep.full
                              ? 'Your collection is full. Take a goal out under Records, Goals.'
                              : 'Keep this goal. Watch it again under Records, Goals.'
                        }
                        aria-label={`Keep the goal at ${fmtClock(g.time)}`}
                        data-testid={`ar-keep-${i}`}
                      >
                        <Ic n="star" size={14} />
                        {keep.kept[i] ? 'Kept' : 'Keep'}
                      </button>
                    )}
                  </li>
                ))
              ) : (
                <li className="none">No goals scored.</li>
              )}
            </ol>
          </div>
          <table>
            <thead>
              <tr>
                <th>Player</th>
                <th title="Goals">G</th>
                <th title="Assists">A</th>
                <th title="Saves">Sv</th>
                <th title="Shots on target">SoT</th>
                <th title="Passes">Ps</th>
                <th title="3 per goal, 2 per assist or save, half per shot on target or completed pass, 2 less per own goal">Pts</th>
              </tr>
            </thead>
            <tbody>
              {[...r.players]
                .sort((a, b) => a.team - b.team || b.contribution - a.contribution)
                .map((p, i) => (
                  <tr
                    key={p.idx}
                    className={`t${p.team}`}
                    data-me={playerSeats.includes(p.idx) ? 1 : 0}
                    style={{ '--i': i } as CSSProperties}
                  >
                    <td>
                      <img src={portrait(p.hero)} alt="" />
                      <span>
                        <b>
                          {p.name}
                          {p.idx === r.mvp && <Ic n="star" size={14} />}
                        </b>
                        <small>{HEROES[p.hero].name}</small>
                      </span>
                    </td>
                    <td>{p.stats.goals}</td>
                    <td>{p.stats.assists}</td>
                    <td>{p.stats.saves}</td>
                    <td>{p.stats.shotsOn}</td>
                    <td>{p.stats.passes}</td>
                    <td>
                      <strong>{pts(p.contribution)}</strong>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {done.length > 0 && me && (
          <section className="tricks" aria-label="Your tricks" data-testid="ar-tricks">
            <h3>
              Your tricks
              <small>{me.stats.chain > 1 ? `Best chain ${me.stats.chain}` : 'Two different ones in a row make a chain'}</small>
            </h3>
            <ul>
              {done
                .sort((a, b) => b.n - a.n)
                .slice(0, 8)
                .map((t, i) => (
                  <li key={t.id} style={{ '--i': i } as CSSProperties} title={TRICK_TEXT[t.id].how}>
                    <img src={moveIcon(t.id)} alt="" />
                    <span>{TRICK_TEXT[t.id].name}</span>
                    <b>{t.n}</b>
                  </li>
                ))}
            </ul>
          </section>
        )}
        {earned.length > 0 && (
          <ul className="won" aria-label="Milestones earned">
            {earned.map((id, i) => {
              const m = MILESTONE_BY_ID[id],
                c = m?.reward ? COSMETIC_BY_ID[m.reward] : null;
              return (
                m && (
                  <li key={id} style={{ '--i': i } as CSSProperties}>
                    {c && (
                      <i
                        className={c.kind}
                        style={bg(arArt(`cosm/${c.kind === 'celebration' ? 'celeb' : c.kind}${c.index}.webp`))}
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      <small>Milestone</small>
                      <b>{m.name}</b>
                      {c && <em>{c.name} is yours</em>}
                    </span>
                  </li>
                )
              );
            })}
          </ul>
        )}
        {extra}
        {advice && onDrill && (
          <p className="tip" data-testid="ar-advice">
            <span>{advice.text}</span>
            <button type="button" className="kz-b" onClick={() => onDrill(advice.drill)} data-testid="ar-advice-drill">
              Practise {DRILLS.find(d => d.id === advice.drill)?.name}
            </button>
          </p>
        )}
        <footer>
          <button type="button" className="kz-b primary am-go" onClick={onRematch} data-testid="ar-rematch" autoFocus>
            {rematchLabel}
          </button>
          {other && (
            <button type="button" className="kz-b" onClick={other.go} data-testid="ar-other-level">
              Play {other.name} bots
            </button>
          )}
          {onSetup && (
            <button type="button" className="kz-b" onClick={onSetup} data-testid="ar-setup-again">
              Change setup
            </button>
          )}
          <button type="button" className="kz-b" onClick={onMenu} data-testid="ar-menu">
            Back to menu
          </button>
        </footer>
      </section>
    </main>
  );
}
