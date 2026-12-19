/** Home hub (artwork-led, one primary action), Quick Play setup and the sports-style results screen. */
import { useEffect, useMemo, useState } from 'react';
import { HEROES } from '../content/kits';
import { ARENAS, CLUBS, MILESTONE_BY_ID, type ArenaId } from '../content/progression';
import { HERO_IDS, MODE_SIZE, type Difficulty, type HeroId, type ModeId, type Team } from '../core/types';
import { DIFFICULTY } from '../core/bot';
import type { MatchResult } from '../core/results';
import type { Profile, Setup } from '../save/save';
import { Back, Bars, Btn, Chip, Segmented, Toggle, arArt, crestArt, fmtClock, portrait } from './kit';
import { useExitLabel } from '../../ui/exitLabel';
import { useEscapeBack } from '../../ui/useEscapeBack';

export type Dest = 'quick' | 'cup' | 'online' | 'train' | 'heroes' | 'records' | 'options' | 'cosmetics';
const TILES: { id: Dest; title: string; text: string; art: string }[] = [
  { id: 'cup', title: 'Fracture Cup', text: 'Five fixtures, one trophy', art: 'cup' }, { id: 'online', title: 'Online', text: 'Private rooms with friends', art: 'online' },
  { id: 'train', title: 'Training', text: 'Academy drills and freeplay', art: 'train' }, { id: 'heroes', title: 'Heroes', text: 'Kits, forms and familiars', art: 'heroes' }, { id: 'records', title: 'Records & Cosmetics', text: 'Milestones and rewards', art: 'records' },
];
export function Home({ profile, go, onBack, onQuick, cupLabel }: { profile: Profile; go: (d: Dest) => void; onBack: () => void; onQuick: () => void; cupLabel: string }) {
  const exitLabel = useExitLabel(); useEscapeBack(true, onBack);
  const s = profile.setup, t = profile.totals;
  return (
    <main className="ar-home" data-testid="ar-home">
      <div className="ar-home-art" style={{ backgroundImage: `url(${arArt('home/key.webp')})` }} aria-hidden />
      <div className="ar-home-shade" aria-hidden />
      <header className="ar-top">
        <Back onClick={onBack} label={exitLabel} />
        <div className="ar-top-r">
          <div className="ar-club">
            <img src={crestArt(s.crest)} alt="" width={30} height={30} />
            <span>
              <b>{s.clubName}</b>
              <small>
                {t.matches} matches · {t.wins} wins
              </small>
            </span>
          </div>
          <button className="ar-icon-btn" onClick={() => go('options')} aria-label="Options" data-testid="ar-options-btn">
            <svg viewBox="0 0 24 24" width="20" height="20">
              <path
                d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.5 4.3-1.9-.3a6.9 6.9 0 0 0-.7-1.6l1.1-1.6-1.4-1.4-1.6 1.1a6.9 6.9 0 0 0-1.6-.7l-.3-1.9h-2l-.3 1.9c-.6.1-1.1.4-1.6.7L8.6 7.9 7.2 9.3l1.1 1.6c-.3.5-.6 1-.7 1.6l-1.9.3v2l1.9.3c.1.6.4 1.1.7 1.6l-1.1 1.6 1.4 1.4 1.6-1.1c.5.3 1 .6 1.6.7l.3 1.9h2l.3-1.9c.6-.1 1.1-.4 1.6-.7l1.6 1.1 1.4-1.4-1.1-1.6c.3-.5.6-1 .7-1.6l1.9-.3z"
                fill="currentColor"
              />
            </svg>
          </button>
        </div>
      </header>
      <section className="ar-hero">
        <small className="ar-kicker">KYNTRAZE PRESENTS</small>
        <h1 className="ar-logo">
          <span>FRACTURE</span>
          <span>ARENA</span>
        </h1>
        <p className="ar-tag">A celestial 3v3 arena sport. Strike, boost and awaken to put the core in their goal.</p>
      </section>
      <section className="ar-dest" aria-label="Game modes">
        <button
          className="ar-play"
          onClick={onQuick}
          data-testid="ar-quick"
          style={{ backgroundImage: `linear-gradient(90deg, rgba(5,8,20,.82), rgba(5,8,20,.2)), url(${arArt('home/quick.webp')})` }}
        >
          <span className="ar-play-k">QUICK PLAY</span>
          <b>Play a match</b>
          <span className="ar-play-s">
            <Chip>{s.mode}</Chip>
            <Chip>{DIFFICULTY[s.difficulty].name}</Chip>
            <Chip>{ARENAS.find(a => a.id === s.arena)?.name.split(' ')[0]}</Chip>
          </span>
          <i className="ar-play-go">▶</i>
        </button>
        {TILES.map(tile => (
          <button
            key={tile.id}
            className="ar-tile"
            onClick={() => go(tile.id)}
            data-testid={`ar-tile-${tile.id}`}
            style={{ backgroundImage: `linear-gradient(180deg, rgba(5,8,20,.05), rgba(5,8,20,.9)), url(${arArt(`home/${tile.art}.webp`)})` }}
          >
            <b>{tile.title}</b>
            <small>{tile.id === 'cup' ? cupLabel : tile.text}</small>
          </button>
        ))}
      </section>
    </main>
  );
}

const MODES: { v: ModeId; label: string; hint: string }[] = [{ v: '3v3', label: '3 v 3', hint: 'Standard' }, { v: '2v2', label: '2 v 2', hint: 'Doubles' }, { v: '1v1', label: '1 v 1', hint: 'Duel' }];
const CLOCKS = [{ v: 120, label: '2:00' }, { v: 180, label: '3:00' }, { v: 300, label: '5:00' }, { v: 420, label: '7:00' }];
export function HeroCard({ h, on, onPick, small = false, locked = false, note }: { h: HeroId; on?: boolean; onPick?: () => void; small?: boolean; locked?: boolean; note?: string }) {
  const d = HEROES[h];
  return <button type="button" className={`ar-hcard ${on ? 'on' : ''} ${small ? 'small' : ''}`} style={{ '--hc': d.accent } as React.CSSProperties} onClick={onPick} aria-pressed={on} disabled={locked} data-testid={`ar-hero-${h}`}>
    <img src={portrait(h)} alt="" /><span><b>{d.name}</b><small>{note ?? d.role}</small></span>{on && <i className="ar-tick" aria-hidden>✓</i>}
  </button>;
}
export function Setup({ setup, onChange, onStart, onBack, padCount, clubName }: { setup: Setup; onChange: (s: Setup) => void; onStart: () => void; onBack: () => void; padCount: number; clubName: string }) {
  const n = MODE_SIZE[setup.mode], [rules, setRules] = useState(false); const set = (p: Partial<Setup>) => onChange({ ...setup, ...p });
  const hero = HEROES[setup.hero], arena = ARENAS.find(a => a.id === setup.arena)!;
  const mates = useMemo(() => HERO_IDS.filter(h => h !== setup.hero), [setup.hero]);
  const roster: (HeroId | null)[] = [setup.hero, ...(setup.p2 ? [setup.mate ?? null] : []), setup.mate, setup.mate2].slice(0, n);
  return (
    <main className="ar-setup" data-testid="ar-setup">
      <header className="ar-top">
        <Back onClick={onBack} />
        <h2>Quick Play</h2>
        <span />
      </header>
      <div className="ar-setup-grid">
        <section className="ar-card">
          <h3>1 · Format</h3>
          <Segmented
            label="Match format"
            value={setup.mode as ModeId}
            onChange={m => set({ mode: m })}
            options={MODES.map(m => ({
              v: m.v,
              label: (
                <>
                  <b>{m.label}</b>
                  <small>{m.hint}</small>
                </>
              ),
            }))}
          />
          <h3>2 · Your hero</h3>
          <div className="ar-hrow">
            {HERO_IDS.map(h => (
              <HeroCard
                key={h}
                h={h}
                on={setup.hero === h}
                onPick={() => set({ hero: h, mate: setup.mate === h ? null : setup.mate, mate2: setup.mate2 === h ? null : setup.mate2 })}
              />
            ))}
          </div>
          <div className="ar-hint">
            <Chip tone="gold">{hero.role}</Chip>
            <span>{hero.style}</span>
          </div>
          {n > 1 && (
            <>
              <h3>
                3 · Teammates <small>(bots fill the rest)</small>
              </h3>
              <div className="ar-hrow tight">
                {[...Array(n - 1)].map((_, i) => {
                  const cur = i === 0 ? setup.mate : setup.mate2;
                  return (
                    <div key={i} className="ar-slot">
                      <small>Teammate {i + 1}</small>
                      <div className="ar-mini">
                        {[null, ...mates].map(h => {
                          const used = h !== null && (i === 0 ? setup.mate2 === h : setup.mate === h);
                          return (
                            <button
                              key={h ?? 'auto'}
                              type="button"
                              className={cur === h ? 'on' : ''}
                              disabled={used}
                              onClick={() => set(i === 0 ? { mate: h } : { mate2: h })}
                              aria-pressed={cur === h}
                              title={h ? HEROES[h].name : 'Auto'}
                            >
                              {h ? <img src={portrait(h)} alt={HEROES[h].name} width={38} height={38} /> : <span>Auto</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
        <section className="ar-card">
          <h3>4 · Stadium</h3>
          <div className="ar-arenas">
            {ARENAS.map(a => (
              <button
                key={a.id}
                type="button"
                className={setup.arena === a.id ? 'on' : ''}
                onClick={() => set({ arena: a.id as ArenaId })}
                aria-pressed={setup.arena === a.id}
                data-testid={`ar-arena-${a.id}`}
                style={{ backgroundImage: `url(${arArt(`stad/${a.id}.webp`)})`, '--ac': a.accent } as React.CSSProperties}
              >
                <b>{a.name}</b>
              </button>
            ))}
          </div>
          <p className="ar-dim ar-small">{arena.blurb} All stadiums play identically.</p>
          <h3>5 · Opposition</h3>
          <Segmented
            label="Difficulty"
            value={setup.difficulty}
            onChange={d => set({ difficulty: d as Difficulty })}
            options={(['initiate', 'adept', 'ascendant'] as Difficulty[]).map(d => ({
              v: d,
              label: DIFFICULTY[d].name,
              hint: d === 'initiate' ? 'Slower reactions, gentle aim' : d === 'adept' ? 'Competent passes and banks' : 'Fast reactions, sharp rotations',
            }))}
          />
          <button type="button" className="ar-more" onClick={() => setRules(r => !r)} aria-expanded={rules}>
            Match rules{' '}
            <span>
              {CLOCKS.find(c => c.v === setup.duration)?.label ?? '5:00'}
              {setup.goalLimit ? ` · first to ${setup.goalLimit}` : ''}
            </span>
            <i>{rules ? '–' : '+'}</i>
          </button>
          {rules && (
            <div className="ar-rules">
              <div>
                <small>Match clock</small>
                <Segmented label="Match clock" value={setup.duration} onChange={v => set({ duration: v })} options={CLOCKS} />
              </div>
              <div>
                <small>Goal limit</small>
                <Segmented
                  label="Goal limit"
                  value={setup.goalLimit}
                  onChange={v => set({ goalLimit: v })}
                  options={[
                    { v: 0, label: 'None' },
                    { v: 3, label: 'First to 3' },
                    { v: 5, label: 'First to 5' },
                  ]}
                />
              </div>
            </div>
          )}
          <Toggle
            on={setup.p2}
            onChange={v => set({ p2: v })}
            label="Second player on this screen"
            hint={
              padCount > 0
                ? `${padCount} gamepad${padCount > 1 ? 's' : ''} detected: Player 2 uses a pad.`
                : 'Connect a gamepad for Player 2 (press any button on it).'
            }
          />
        </section>
        <aside className="ar-card ar-summary" style={{ '--hc': hero.accent } as React.CSSProperties}>
          <h3>Match summary</h3>
          <div className="ar-vs">
            <div>
              <img src={crestArt(0)} alt="" width={44} height={44} />
              <b>{clubName}</b>
              {roster.map((h, i) => (
                <span key={i}>{h ? HEROES[h].name : 'AUTO'}</span>
              ))}
            </div>
            <i>VS</i>
            <div>
              <img src={crestArt(1)} alt="" width={44} height={44} />
              <b>Opposition</b>
              {[...Array(n)].map((_, i) => (
                <span key={i}>BOT</span>
              ))}
            </div>
          </div>
          <ul className="ar-sumlist">
            <li>
              <b>{MODES.find(m => m.v === setup.mode)?.hint}</b> {setup.mode}
            </li>
            <li>{arena.name}</li>
            <li>{DIFFICULTY[setup.difficulty].name} bots</li>
            <li>
              {fmtClock(setup.duration)} · overtime to 2:00{setup.goalLimit ? ` · first to ${setup.goalLimit}` : ''}
            </li>
          </ul>
          <Bars stats={hero.stats} />
          <Btn kind="primary" className="ar-start" onClick={onStart} data-testid="ar-start">
            Start match
          </Btn>
          <small className="ar-dim">Esc pauses. Records are kept only for finished real matches.</small>
        </aside>
      </div>
    </main>
  );
}

export function EndScreen({ result, teams, onRematch, onSetup, onMenu, earned, extra, rematchLabel = 'Rematch', playerSeats }: { result: MatchResult; teams: [{ name: string; crest: number }, { name: string; crest: number }]; onRematch: () => void; onSetup?: () => void; onMenu: () => void; earned: string[]; extra?: React.ReactNode; rematchLabel?: string; playerSeats: number[] }) {
  const mine: Team = (result.players.find(p => playerSeats.includes(p.idx))?.team ?? 0) as Team, won = result.winner === mine, draw = result.winner < 0;
  const [shown, setShown] = useState(false); useEffect(() => { const t = setTimeout(() => setShown(true), 60); return () => clearTimeout(t); }, []);
  const bar = (label: string, a: number, b: number) => { const tot = Math.max(1, a + b); return <div className="ar-cmp"><b>{a}</b><span><i style={{ width: `${(a / tot) * 100}%` }} data-t="0"/><i style={{ width: `${(b / tot) * 100}%` }} data-t="1"/></span><b>{b}</b><small>{label}</small></div>; };
  const ts = result.teamStats, mv = result.players.find(p => p.idx === result.mvp);
  return (
    <main className={`ar-end ${shown ? 'in' : ''}`} data-result={draw ? 'draw' : won ? 'win' : 'loss'} data-testid="ar-end">
      <div className="ar-end-bg" style={{ backgroundImage: `url(${arArt('stad/' + result.arena + '.webp')})` }} aria-hidden />
      <section className="ar-end-top">
        <small className="ar-kicker">
          {result.cup ? 'FRACTURE CUP' : result.mode.toUpperCase()}
          {result.overtime ? ' · OVERTIME' : ''}
          {result.reason === 'shootout' ? ' · SHOOT-OUT' : ''}
        </small>
        <h1 className="ar-verdict">{draw ? 'Draw' : won ? 'Victory' : 'Defeat'}</h1>
        <div className="ar-final">
          <div className="ar-side" data-t="0" data-mine={mine === 0 ? 1 : 0}>
            <img src={crestArt(teams[0].crest)} alt="" width={64} height={64} />
            <span>{teams[0].name}</span>
          </div>
          <b data-testid="ar-final">
            {result.score[0]}
            <em>–</em>
            {result.score[1]}
          </b>
          <div className="ar-side" data-t="1" data-mine={mine === 1 ? 1 : 0}>
            <img src={crestArt(teams[1].crest)} alt="" width={64} height={64} />
            <span>{teams[1].name}</span>
          </div>
        </div>
        {result.shootout && (
          <p className="ar-dim">
            Skill-shot result: {result.shootout[0].reduce((a, b) => a + b, 0)}–{result.shootout[1].reduce((a, b) => a + b, 0)}
          </p>
        )}
      </section>
      <section className="ar-end-grid">
        <div className="ar-card">
          <h3>Team stats</h3>
          {bar('Shots on target', ts.shots[0], ts.shots[1])}
          {bar('Saves', ts.saves[0], ts.saves[1])}
          {bar('Completed passes', ts.passes[0], ts.passes[1])}
          {bar('Core touches', ts.touches[0], ts.touches[1])}
          <h3 className="ar-gap">Goals</h3>
          <ol className="ar-goals">
            {result.goals.length ? (
              result.goals.map((g, i) => (
                <li key={i} data-t={g.team}>
                  <time>{fmtClock(g.time)}</time>
                  <b>
                    {result.players[g.scorer]?.name ?? '—'}
                    {g.own ? ' (OG)' : ''}
                  </b>
                  {g.assist >= 0 && <small>assist {result.players[g.assist]?.name}</small>}
                  <span>{Math.round(g.speed)} u/s</span>
                </li>
              ))
            ) : (
              <li className="ar-dim ar-nogoal">No goals scored.</li>
            )}
          </ol>
          {mv && (
            <div className="ar-potm" data-t={mv.team} data-testid="ar-potm">
              <img src={portrait(mv.hero)} alt="" width={44} height={44} />
              <span>
                <small>PLAYER OF THE MATCH</small>
                <b>{mv.name}</b>
              </span>
              <em>
                {HEROES[mv.hero].name} · {mv.contribution.toFixed(1).replace('.0', '')} pts
              </em>
            </div>
          )}
        </div>
        <div className="ar-card">
          <h3>Players</h3>
          <table className="ar-table">
            <thead>
              <tr>
                <th>Player</th>
                <th title="Goals">G</th>
                <th title="Assists">A</th>
                <th title="Saves">Sv</th>
                <th title="Shots on target">SoT</th>
                <th title="Passes">Ps</th>
                <th title="Contribution score">Pts</th>
              </tr>
            </thead>
            <tbody>
              {[...result.players]
                .sort((a, b) => a.team - b.team || b.contribution - a.contribution)
                .map(p => (
                  <tr key={p.idx} data-t={p.team} data-me={playerSeats.includes(p.idx) ? 1 : 0}>
                    <td>
                      <img src={portrait(p.hero)} alt="" width={26} height={26} />
                      {p.name} <small>{HEROES[p.hero].name}</small>
                      {p.idx === result.mvp && <Chip tone="gold">★ Top</Chip>}
                    </td>
                    <td>{p.stats.goals}</td>
                    <td>{p.stats.assists}</td>
                    <td>{p.stats.saves}</td>
                    <td>{p.stats.shotsOn}</td>
                    <td>{p.stats.passes}</td>
                    <td>{p.contribution.toFixed(1).replace('.0', '')}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          <p className="ar-dim ar-small">
            Contribution: 3 per goal, 2 per assist, 2 per save, ½ per shot on target and per completed pass, −2 per own goal. Taps score nothing.
            {mv ? ` Top performer: ${mv.name}.` : ''}
          </p>
          <p className="ar-highlight">★ {result.highlight}</p>
        </div>
      </section>
      {earned.length > 0 && (
        <section className="ar-earned" aria-label="Milestones earned">
          {earned.map(id => (
            <div key={id}>
              <small>MILESTONE</small>
              <b>{MILESTONE_BY_ID[id]?.name}</b>
              <span>{MILESTONE_BY_ID[id]?.text}</span>
            </div>
          ))}
        </section>
      )}
      {extra}
      <footer className="ar-end-actions">
        <Btn kind="primary" onClick={onRematch} data-testid="ar-rematch" autoFocus>
          {rematchLabel}
        </Btn>
        {onSetup && (
          <Btn onClick={onSetup} data-testid="ar-setup-again">
            Change setup
          </Btn>
        )}
        <Btn kind="quiet" onClick={onMenu} data-testid="ar-menu">
          Back to menu
        </Btn>
      </footer>
    </main>
  );
}
export { CLUBS };
