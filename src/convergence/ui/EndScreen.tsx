/** The tournament result as a scene: your place, the team that got you there in tall slices, the eight-seat board, every fight, and what this run added to your records. */
import type { CSSProperties } from 'react';
import { RULES } from '../core/match';
import { DIFFICULTY_INFO, type Difficulty } from '../core/ai';
import { MILESTONE, type MatchRecord } from '../core/progress';
import type { Standing, Tournament } from '../core/tournament';
import { TRAIT, type TraitId } from '../content/synergy';
import { cvArt } from './kit';
import { Act, Slice, bg } from './Page';
import { Face, ordinal } from './Standings';
import type { Acc } from './match/shared';
import type { OnlineNote } from '../save/save';
export type { OnlineNote };

export interface EndData {
  rows: Standing[];
  traits: { id: string; tier: number; count: number }[];
  field: string[];
  best: string | null;
  seed: number;
  difficulty: Difficulty;
}
export interface After {
  earned: string[];
  duplicate: boolean;
  best: number | null;
  played: number;
  wins: number;
  top4: number;
  newBest: boolean;
  crest?: string;
}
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
export interface OnlineEnd {
  note: OnlineNote;
  humans: number;
  abandoned: boolean;
  here: number;
  saved: boolean;
  onRematch: () => void;
  link: string;
}
export function EndScreen({
  t,
  data,
  acc,
  rec,
  after,
  onExit,
  onAgain,
  onSetup,
  online,
}: {
  t: Tournament;
  data: EndData;
  acc: Acc;
  rec: MatchRecord | null;
  after?: After | null;
  onExit: () => void;
  onAgain?: () => void;
  onSetup?: () => void;
  online?: OnlineEnd;
}) {
  const place = t.match.placements.indexOf(0) + 1,
    win = place === 1,
    top = place <= 4,
    me = data.rows.find(r => r.seat === 0)!;
  const scene = win ? 'outcome/win.webp' : top ? 'home/play.webp' : 'outcome/loss.webp',
    hits = data.best ? (acc.byDef[data.best] ?? 0) : 0;
  return (
    <div
      className={`cm cm-end ${win ? 'win' : top ? 'top' : 'low'}`}
      role="dialog"
      aria-modal="true"
      aria-label="Tournament result"
      data-testid="cv-over"
      data-place={place}
      data-pad-root=""
    >
      <div className="cm-bg" style={bg(cvArt(scene))} aria-hidden="true" />
      {win && <div className="rays" aria-hidden="true" />}
      <header>
        <h2 data-testid="cv-over-title">
          <b>{ordinal(place)}</b> <span>of 8</span>
        </h2>
        <div>
          <p className="line">{LINE[place]}</p>
          <p>
            {DIFFICULTY_INFO[data.difficulty].name}{' '}
            {online ? `rivals, ${online.humans} player${online.humans > 1 ? 's' : ''} online` : 'rivals'},{' '}
            {online ? t.match.round : t.match.history.length} rounds, {me.wins} won and {me.losses} lost
          </p>
        </div>
        {after?.crest && after.crest !== 'none' && <img src={cvArt(`cosmetics/${after.crest}.webp`)} alt="" />}
      </header>
      <section className="cm-team" aria-label="Your team">
        {data.field.length ? (
          <div className="cm-slices">
            {data.field.map((d, i) => (
              <Slice
                key={i}
                def={d}
                i={i}
                className={d === data.best ? 'best' : ''}
                note={
                  d === data.best && hits
                    ? `${hits.toLocaleString('en-US')} damage, your best`
                    : acc.byDef[d]
                      ? `${acc.byDef[d].toLocaleString('en-US')} damage`
                      : undefined
                }
              />
            ))}
          </div>
        ) : (
          <p>You had no unit on the board at the end.</p>
        )}
        <p>
          {data.traits.length ? data.traits.map(x => `${TRAIT[x.id as TraitId]?.id ?? x.id} ${x.count}`).join(', ') : 'No trait was awake'}.{' '}
          {acc.damage.toLocaleString('en-US')} damage in all{acc.forms ? `, ${acc.forms} awakening${acc.forms > 1 ? 's' : ''}` : ''}
          {acc.fusions ? `, ${acc.fusions} fusion${acc.fusions > 1 ? 's' : ''}` : ''}.
        </p>
        <ol className="cm-fights" aria-label="Fight history">
          {acc.hist.map(h => (
            <li
              key={h.round}
              className={h.res === 'win' ? 'w' : h.res === 'loss' ? 'l' : 'd'}
              title={`Round ${h.round} against ${h.foe}: ${h.res === 'win' ? 'won' : h.res === 'loss' ? 'lost' : 'drawn'}${h.lost ? `, ${h.lost} Integrity lost` : ''}`}
            >
              {h.round}
            </li>
          ))}
        </ol>
      </section>
      <section className="cm-board">
        <ol data-testid="cv-board" aria-label="Final placements">
          {data.rows.map((r, i) => (
            <li
              key={r.seat}
              className={`${r.seat === 0 ? 'me' : ''} ${i === 0 ? 'first' : ''}`}
              style={{ '--i': i, '--hp': Math.max(0, r.integrity) / RULES.integrity } as CSSProperties}
            >
              <b className="pl">{r.place}</b>
              <Face id={r.id} you={r.seat === 0} size={34} />
              <span>
                <b>{r.seat === 0 ? 'You' : r.id.name}</b>
                <small>{r.seat === 0 ? 'The Conductor' : online ? r.id.label : r.id.title}</small>
              </span>
              <small className="wl">
                {r.wins} won, {r.losses} lost
              </small>
              <b className="hp" title="Integrity left">
                {r.eliminated ? 'Out' : r.integrity}
              </b>
            </li>
          ))}
        </ol>
        {online ? (
          <div className="cm-news" data-testid="cv-ol-note">
            <p>
              {online.saved ? (
                <>
                  Saved here as a private note, receipt <b>{online.note.receipt.slice(0, 8).toUpperCase()}</b>.
                </>
              ) : (
                'The note could not be saved on this device (storage blocked).'
              )}{' '}
              Friend tables are unranked and never touch your records or badges.
              {online.abandoned ? ' This table closed early because every player left.' : ''}
            </p>
          </div>
        ) : (
          <div className="cm-news" data-testid="cv-progress">
            {after && !after.duplicate ? (
              <>
                {after.earned.map((id, i) => (
                  <div key={id} className="badge" style={{ '--i': i } as CSSProperties}>
                    <img src={cvArt(`badges/b${MILESTONE[id].icon}.webp`)} alt="" />
                    <span>
                      <small>New badge</small>
                      <b>{MILESTONE[id].name}</b>
                    </span>
                  </div>
                ))}
                <p>
                  {after.newBest ? (
                    <b>New best finish: {ordinal(after.best ?? place)}.</b>
                  ) : (
                    <>Best finish {after.best ? ordinal(after.best) : '–'}.</>
                  )}{' '}
                  {after.played} played, {after.wins} won, {after.top4} in the top four.
                </p>
              </>
            ) : (
              <p>{after?.duplicate ? 'This match was already recorded.' : rec ? 'Saving your result…' : ''}</p>
            )}
          </div>
        )}
      </section>
      <footer>
        {online ? (
          <>
            <Act
              main
              big
              onClick={online.onRematch}
              why={online.here < 1 || online.link !== 'open' ? 'Reconnecting to the server…' : undefined}
              data-testid="cv-ol-rematch"
              data-pad-default
            >
              Rematch
            </Act>
            <Act onClick={onExit} data-testid="cv-over-exit" data-pad-cancel>
              Leave table
            </Act>
          </>
        ) : (
          <>
            <Act main big onClick={onAgain} data-testid="cv-again" data-pad-default>
              Play again
            </Act>
            {onSetup && (
              <Act onClick={onSetup} data-testid="cv-over-setup">
                Change setup
              </Act>
            )}
            <Act onClick={onExit} data-testid="cv-over-exit" data-pad-cancel>
              Back to the menu
            </Act>
          </>
        )}
      </footer>
    </div>
  );
}
