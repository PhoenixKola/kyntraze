/** Conductor portraits and the live standings list: eight compact rows (portrait, name, Integrity, record, state) that double as the scouting selector. */
import { useState } from 'react';
import type { Identity, Standing } from '../core/tournament';
import { RULES } from '../core/match';
import { PERSONALITY_INFO } from '../core/ai';
import { cvArt } from './kit';

const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
export { ordinal };
export function Face({ id, you = false, size = 36, className = '' }: { id: Identity; you?: boolean; size?: number; className?: string }) {
  const [bad, setBad] = useState(false),
    initials = id.name
      .split(' ')
      .map(w => w[0])
      .join('')
      .slice(0, 2);
  return (
    <span
      className={`cv-cface ${you ? 'you' : ''} ${className}`}
      style={{ width: size, height: size, ['--hue' as string]: `${(id.portrait * 47 + 190) % 360}` }}
      role="img"
      aria-label={you ? 'You' : id.name}
    >
      {!bad ? (
        <img src={cvArt(`conductors/c${id.portrait}.webp`)} alt="" draggable={false} onError={() => setBad(true)} />
      ) : (
        <b>{initials}</b>
      )}
    </span>
  );
}
export type Presence = { human: boolean; ready: boolean; away: boolean; off: boolean };
export function Standings({
  rows,
  you = 0,
  scouting,
  onScout,
  next,
  canScout,
  compact = false,
  rail = false,
  marks,
}: {
  /** faces only, for small screens */ rail?: boolean;
  rows: Standing[];
  you?: number;
  scouting: number | null;
  onScout: (seat: number | null) => void;
  next: number | null;
  canScout: boolean;
  compact?: boolean /** online: who is a player, ready, away or offline */;
  marks?: Record<number, Presence>;
}) {
  return (
    <section className={`cv-stand ${rail ? 'rail' : ''}`} data-testid={rail ? undefined : 'cv-standings'} aria-label="Standings">
      <ol>
        {rows.map(r => {
          const me = r.seat === you,
            sel = scouting === r.seat,
            hp = Math.max(0, r.integrity) / RULES.integrity;
          const label = `${ordinal(r.place ?? 0)}: ${me ? 'You' : r.id.name}, ${r.eliminated ? 'eliminated' : `${r.integrity} Integrity`}, ${r.wins} wins ${r.losses} losses${r.seat === next ? ', next opponent' : ''}${sel ? ', scouting' : ''}${marks?.[r.seat]?.ready ? ', ready' : ''}${marks?.[r.seat]?.off ? ', offline' : ''}${marks?.[r.seat]?.away ? ', a bot is playing' : ''}`;
          const pm = marks?.[r.seat],
            pres = pm && !r.eliminated ? (pm.off ? 'OFFLINE' : pm.away ? 'BOT' : pm.human ? (pm.ready ? 'READY' : 'PLAN') : 'AI') : null;
          const body = (
            <>
              <span className="pl">{r.place}</span>
              <Face id={r.id} you={me} size={rail ? 28 : compact ? 32 : 40} />
              <span className="nm">
                <span className="nt">{me ? 'You' : r.id.name.split(' ')[0]}</span>
                {r.seat === next && <em title="Next opponent">NEXT</em>}
                {pres && (
                  <i
                    className="pres"
                    data-p={pres}
                    title={
                      pm?.human
                        ? pm.off
                          ? 'Disconnected'
                          : pm.away
                            ? 'A bot is playing this seat'
                            : pm.ready
                              ? 'Ready'
                              : 'Still planning'
                        : 'AI conductor'
                    }
                  >
                    {pres}
                  </i>
                )}
              </span>
              <i className="bar" aria-hidden="true">
                <u style={{ width: `${hp * 100}%` }} data-low={hp < 0.35 ? '1' : '0'} />
              </i>
              <b>{r.eliminated ? '✕' : r.integrity}</b>
              <small>
                {r.wins}-{r.losses}
              </small>
            </>
          );
          return (
            <li
              key={r.seat}
              data-seat={r.seat}
              data-out={r.eliminated ? '1' : '0'}
              className={`${me ? 'me' : ''} ${sel ? 'sel' : ''} ${r.seat === next ? 'next' : ''}`}
            >
              {me || r.eliminated || !canScout ? (
                <div role="group" className="row" aria-label={label}>
                  {body}
                </div>
              ) : (
                <button
                  type="button"
                  className="row"
                  aria-label={label}
                  aria-pressed={sel}
                  data-testid={rail ? undefined : `cv-scout-${r.seat}`}
                  title={rail ? `Scout ${r.id.name}` : 'Scout this board'}
                  onClick={() => onScout(sel ? null : r.seat)}
                >
                  {body}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
export function ScoutCard({ id, level, units, doctrines }: { id: Identity; level: number; units: number; doctrines: string[] }) {
  return (
    <section className="cv-scout" data-testid="cv-scout-card">
      <Face id={id} size={44} />
      <div>
        <strong>{id.name}</strong>
        <small>
          {id.label ?? (id.profile ? PERSONALITY_INFO[id.profile.personality].name : 'You')} · Level {level}
        </small>
        <small>
          {units ? `${units} units` : 'Nothing fielded yet'}
          {doctrines.length ? ` · ${doctrines.length} doctrine${doctrines.length > 1 ? 's' : ''}` : ''}
        </small>
      </div>
    </section>
  );
}
