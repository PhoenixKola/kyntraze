/** The tournament result: a highlighted placement, the full eight-seat board, your best unit, build, damage and fight history, and what this run added to your records. No confetti: nothing sits over the numbers. */
import { RULES } from '../core/match';
import { DIFFICULTY_INFO, type Difficulty } from '../core/ai';
import { MILESTONE, type MatchRecord } from '../core/progress';
import type { Standing, Tournament } from '../core/tournament';
import { defOf } from '../content/units';
import { TRAIT, type TraitId } from '../content/synergy';
import { Btn, Portrait, cvArt } from './kit';
import { Face, ordinal } from './Standings';
import type { Acc } from './MatchScreen';
import type { OnlineNote } from '../save/save';
export type { OnlineNote };

export interface EndData { rows: Standing[]; traits: { id: string; tier: number; count: number }[]; field: string[]; best: string | null; seed: number; difficulty: Difficulty }
export interface After { earned: string[]; duplicate: boolean; best: number | null; played: number; wins: number; top4: number; newBest: boolean; crest?: string }
const LINE: Record<number, string> = {
  1: 'The board converges on you. Tournament champion.',
  2: 'One step from the crown. The final was close.',
  3: 'A podium finish against seven conductors.',
  4: 'Top four: you read the field well.',
  5: 'Eliminated in the middle of the pack. Your build was close to turning.',
  6: 'An early exit. The shop, the economy or the front line asked more than you gave.',
  7: 'An early exit. Try banking Aether for interest and training sooner.',
  8: 'First out. The Academy lessons cover the opening rounds step by step.',
};
/** an online table: the unranked local note, who is still at the table, and the way back to the lobby */
export interface OnlineEnd { note: OnlineNote; humans: number; abandoned: boolean; here: number; saved: boolean; onRematch: () => void; link: string }
export function EndScreen({ t, data, acc, rec, after, onExit, onAgain, onSetup, online }: { t: Tournament; data: EndData; acc: Acc; rec: MatchRecord | null; after?: After | null; onExit: () => void; onAgain?: () => void; onSetup?: () => void; online?: OnlineEnd }) {
  const place = t.match.placements.indexOf(0) + 1, win = place === 1, top = place <= 4, me = data.rows.find(r => r.seat === 0)!;
  return (
    <div className="cv-scrim over" data-pad-root="">
      <section
        className={`cv-end ${win ? 'win' : top ? 'top' : 'low'}`}
        role="dialog"
        aria-modal="true"
        aria-label="Tournament result"
        data-testid="cv-over"
        data-place={place}
      >
        <div className="cv-end-art" style={{ backgroundImage: `url(${cvArt(win || top ? 'outcome/win.webp' : 'outcome/loss.webp')})` }} aria-hidden="true" />
        <div className="cv-end-shade" aria-hidden="true" />
        <div className="cv-end-grid">
          <header className="cv-end-hero">
            <span className="cv-herowrap">
              <Face id={me.id} you size={92} />
              {after?.crest && after.crest !== 'none' && (
                <img className="cv-crestpin" src={cvArt(`cosmetics/${after.crest}.webp`)} alt="" width={40} height={40} />
              )}
            </span>
            <div>
              <small>
                {online
                  ? `ONLINE TOURNAMENT · ${online.humans} PLAYER${online.humans > 1 ? 'S' : ''} · AI ${DIFFICULTY_INFO[data.difficulty].name.toUpperCase()}`
                  : `${DIFFICULTY_INFO[data.difficulty].name.toUpperCase()} TOURNAMENT`}{' '}
                · {online ? t.match.round : t.match.history.length} ROUNDS
              </small>
              <h2 data-testid="cv-over-title">
                <span className="ord">{ordinal(place)}</span>
                <span className="of"> of 8</span>
              </h2>
              <p>{LINE[place]}</p>
            </div>
          </header>
          <ol className="cv-board" data-testid="cv-board" aria-label="Final placements">
            {data.rows.map((r, i) => (
              <li key={r.seat} className={`${r.seat === 0 ? 'me' : ''} ${i === 0 ? 'first' : ''}`} style={{ ['--i' as string]: i }}>
                <span className="pl">{r.place}</span>
                <Face id={r.id} you={r.seat === 0} size={34} />
                <span className="nm">
                  <b>{r.seat === 0 ? 'You' : r.id.name}</b>
                  <small>{online ? (r.seat === 0 ? 'You' : r.id.label) : r.seat === 0 ? 'The Conductor' : r.id.title}</small>
                </span>
                <i className="bar">
                  <u style={{ width: `${(Math.max(0, r.integrity) / RULES.integrity) * 100}%` }} />
                </i>
                <b className="hp">{r.eliminated ? '✕' : r.integrity}</b>
                <small className="wl">
                  {r.wins}W {r.losses}L
                </small>
              </li>
            ))}
          </ol>
          <div className="cv-end-cards">
            <section className="cv-card">
              <h3>YOUR BUILD</h3>
              <div className="cv-endbuild">
                {data.best && (
                  <div className="best" title="Most damage dealt">
                    <Portrait def={data.best} />
                    <span>
                      <small>BEST UNIT</small>
                      <b>{defOf(data.best).name}</b>
                      <em>{acc.byDef[data.best] ?? 0} damage</em>
                    </span>
                  </div>
                )}
                <ul className="cv-endfield">
                  {data.field.map(d => (
                    <li key={d} title={defOf(d).name}>
                      <Portrait def={d} />
                    </li>
                  ))}
                  {data.field.length === 0 && <li className="empty">No units fielded</li>}
                </ul>
                <p className="cv-sub">
                  {data.traits.length ? data.traits.map(x => `${TRAIT[x.id as TraitId]?.id ?? x.id} ${x.count}`).join(' · ') : 'No trait breakpoints active'}
                </p>
              </div>
            </section>
            <section className="cv-card">
              <h3>YOUR FIGHTS</h3>
              <p className="cv-sub">
                <b>{acc.damage}</b> damage dealt · {me.wins}W {me.losses}L{acc.forms ? ` · ${acc.forms} awakening${acc.forms > 1 ? 's' : ''}` : ''}
                {acc.fusions ? ` · ${acc.fusions} fusion${acc.fusions > 1 ? 's' : ''}` : ''}
              </p>
              <ol className="cv-rounds" aria-label="Fight history">
                {acc.hist.map(h => (
                  <li
                    key={h.round}
                    className={h.res === 'win' ? 'w' : h.res === 'loss' ? 'l' : 'd'}
                    title={`Round ${h.round} vs ${h.foe}: ${h.res}${h.lost ? `, −${h.lost} Integrity` : ''}`}
                  >
                    <b>R{h.round}</b>
                    <span>{h.kind === 'neutral' ? (h.res === 'win' ? 'Clear' : 'Fail') : h.res === 'win' ? 'Won' : h.res === 'loss' ? 'Lost' : 'Draw'}</span>
                  </li>
                ))}
              </ol>
            </section>
            {online ? (
              <section className="cv-card cv-progress cv-ol-result" data-testid="cv-ol-note">
                <h3>ONLINE RESULT</h3>
                <p className="cv-sub">
                  {online.saved ? (
                    <>
                      Saved to this device as a private, unranked note. <b>Receipt {online.note.receipt.slice(0, 8).toUpperCase()}</b> · match{' '}
                      {online.note.id.slice(4, 14)}.
                    </>
                  ) : (
                    'Could not save the note on this device (storage blocked).'
                  )}
                </p>
                <p className="cv-sub">
                  Friend tables never touch your leaderboard, badges or unlocks.
                  {online.abandoned ? ' This table closed early because every player left; placements are the standings at that moment.' : ''}
                </p>
              </section>
            ) : (
              <section className="cv-card cv-progress" data-testid="cv-progress">
                <h3>RECORDS</h3>
                {after && !after.duplicate ? (
                  <>
                    <p className="cv-sub">
                      {after.newBest ? (
                        <b className="cv-gold">New best finish: {ordinal(after.best ?? place)}.</b>
                      ) : (
                        <>Best finish {after.best ? ordinal(after.best) : '–'}.</>
                      )}{' '}
                      {after.played} played · {after.wins} won · {after.top4} top-four.
                    </p>
                    {after.earned.length > 0 ? (
                      <ul className="cv-earned">
                        {after.earned.map(id => (
                          <li key={id}>
                            <b>{MILESTONE[id].name}</b>
                            <small>{MILESTONE[id].text}</small>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="cv-sub">No new milestone this time.</p>
                    )}
                  </>
                ) : (
                  <p className="cv-sub">{after?.duplicate ? 'This match was already recorded.' : rec ? 'Saving your result…' : ''}</p>
                )}
              </section>
            )}
          </div>
          <div className="cv-modal-actions cv-end-actions">
            {online ? (
              <>
                <Btn
                  v="primary"
                  onClick={online.onRematch}
                  why={online.here < 1 || online.link !== 'open' ? 'Reconnecting to the server…' : undefined}
                  data-testid="cv-ol-rematch"
                  data-pad-default
                >
                  REMATCH <small>back to the lobby · new seed</small>
                </Btn>
                <Btn onClick={onExit} data-testid="cv-over-exit" data-pad-cancel>
                  LEAVE TABLE
                </Btn>
              </>
            ) : (
              <>
                <Btn v="primary" onClick={onAgain} data-testid="cv-again" data-pad-default>
                  PLAY AGAIN <small>new seed</small>
                </Btn>
                {onSetup && (
                  <Btn onClick={onSetup} data-testid="cv-over-setup">
                    CHANGE SETUP
                  </Btn>
                )}
                <Btn onClick={onExit} data-testid="cv-over-exit" data-pad-cancel>
                  BACK TO THE MENU
                </Btn>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
