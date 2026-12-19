/** The online pieces of a duel: who is on the clock and for how long, the state of both connections, and the result card with rematch. */
import { useEffect, useState } from 'react';
import { CLOCK_DEFAULT, type EndReason } from '../net/protocol';
import type { OnlineSession } from '../net/session';
import { THEM, YOU, type DuelController } from '../presentation/controller';

const REASON: Record<EndReason, { won: string; lost: string; draw: string }> = {
  core: { won: 'The enemy Core is broken.', lost: 'Your Core is broken.', draw: 'Both Cores broke at once.' },
  deckout: { won: 'Your friend had no card left to draw.', lost: 'You had no card left to draw.', draw: 'Both decks ran out.' },
  concede: { won: 'Your friend conceded.', lost: 'You conceded.', draw: 'The duel was conceded.' },
  rounds: { won: 'The last round ended with you ahead.', lost: 'The last round ended with your friend ahead.', draw: 'The last round ended level.' },
  timeout: { won: `Your friend missed ${CLOCK_DEFAULT.strikes} decisions in a row and forfeited.`, lost: `You missed ${CLOCK_DEFAULT.strikes} decisions in a row, so the duel was forfeited.`, draw: 'The duel timed out.' },
  left: { won: 'Your friend left the table.', lost: 'You left the table.', draw: 'The table closed.' },
  abandoned: { won: 'Both players disconnected. The duel was cancelled.', lost: 'Both players disconnected. The duel was cancelled.', draw: 'Both players disconnected. The duel was cancelled.' },
};

/** Always on screen during an online duel: the countdown for whoever owes a decision, the connection, and a warning before a forfeit. */
export function OnlineBar({ ctl, session }: { ctl: DuelController; session: OnlineSession }) {
  const [, tick] = useState(0); useEffect(() => { const t = window.setInterval(() => tick(n => n + 1), 250); return () => window.clearInterval(t); }, []);
  const c = ctl.clock, net = session.net, mine = !!c?.seats.includes(YOU), theirs = !!c?.seats.includes(THEM);
  const left = !c ? 0 : c.deadline === null ? c.remaining : Math.max(0, c.deadline - (Date.now() + net.serverOffset)), secs = Math.ceil(left / 1000), strikes = c?.strikes ?? [0, 0];
  const total = c ? (c.kind === 'mulligan' ? CLOCK_DEFAULT.mulligan : CLOCK_DEFAULT.main) : 1, frac = Math.max(0, Math.min(1, left / total));
  const away = !ctl.foeLink, link = ctl.link, urgent = !!c && !c.suspended && secs <= 10, say = !c || ctl.over ? '' : c.suspended ? 'The clock is paused while a connection is restored.' : mine ? (secs <= 5 ? `Your decision: ${secs} seconds left.` : secs <= 10 ? 'Your decision: 10 seconds left.' : '') : '';
  const who = ctl.over ? '' : mine ? (c!.kind === 'mulligan' ? 'Your opening hand' : c!.kind === 'block' ? 'Your blocks' : 'Your move') : theirs ? `${session.foe}'s ${c!.kind === 'mulligan' ? 'opening hand' : 'move'}` : '';
  return (
    <aside
      className={`lg-ol-bar ${mine ? 'mine' : ''} ${urgent ? 'urgent' : ''} ${away || link !== 'ok' ? 'warn' : ''}`}
      data-testid="lg-ol-bar"
      aria-label="Online duel status"
    >
      <span className="foe" data-testid="lg-ol-foename">
        <i className={away ? 'off' : 'on'} aria-hidden="true" />
        {session.foe}
      </span>
      {!ctl.over && c && who && (
        <span className="clock" data-testid="lg-ol-clock" data-secs={secs} data-suspended={c.suspended ? '1' : '0'}>
          <b>{who}</b>
          <span className="meter" aria-hidden="true">
            <i style={{ width: `${Math.round(frac * 100)}%` }} />
          </span>
          <em>{c.suspended ? 'PAUSED' : `${secs}s`}</em>
        </span>
      )}
      {!ctl.over && (strikes[YOU] > 0 || strikes[THEM] > 0) && (
        <span className="strikes" data-testid="lg-ol-strikes" title={`${CLOCK_DEFAULT.strikes} missed decisions in a row forfeit`}>
          {strikes[YOU] > 0 && (
            <small>
              You missed {strikes[YOU]}/{CLOCK_DEFAULT.strikes}
            </small>
          )}
          {strikes[THEM] > 0 && (
            <small>
              Friend missed {strikes[THEM]}/{CLOCK_DEFAULT.strikes}
            </small>
          )}
        </span>
      )}
      {link !== 'ok' ? (
        <span className="state" role="status" data-testid="lg-ol-state">
          {link === 'lost' ? 'Connection lost' : 'Reconnecting…'}
        </span>
      ) : away && !ctl.over ? (
        <span className="state" role="status" data-testid="lg-ol-state">
          Friend disconnected: the clock is paused while they rejoin
        </span>
      ) : (
        <span className="ping" aria-label={`Ping ${net.rtt} milliseconds`}>
          {net.rtt ? `${net.rtt} ms` : ''}
        </span>
      )}
      <span className="lg-sr" role="status" aria-live="polite">
        {say}
      </span>
    </aside>
  );
}

/** The online result: what happened and how, then a rematch, a new deck or leaving. A friendly duel is unranked and pays nothing. */
export function OnlineResult({ ctl, session, onTable, onLeave }: { ctl: DuelController; session: OnlineSession; onTable: () => void; onLeave: () => void }) {
  const end = ctl.endInfo ?? (ctl.view.outcome ? { winner: ctl.view.outcome.winner, reason: ctl.view.outcome.reason } : null); if (!end) return null;
  const won = end.winner === null ? null : end.winner === session.net.seat, kind = won === null ? 'draw' : won ? 'won' : 'lost', room = session.net.room, foe = room?.players[room.seat === 0 ? 1 : 0] ?? null, v = ctl.view;
  const waiting = session.rematch, gone = !foe || !foe.connected;
  return <div className="lg-overlay lg-result online" data-pad-root="" data-testid="lg-result" data-outcome={kind} data-reason={end.reason}><section className="lg-modal" role="dialog" aria-label="Duel result">
    <h2>{end.reason === 'abandoned' ? 'DUEL CANCELLED' : won === null ? 'DRAW' : won ? 'VICTORY' : 'DEFEAT'}</h2>
    <p data-testid="lg-ol-why">{REASON[end.reason][kind]}</p>
    <dl><div><dt>Rounds</dt><dd>{v.round}</dd></div><div><dt>Your Core</dt><dd>{Math.max(0, v.players[YOU].core)}</dd></div><div><dt>{session.foe}</dt><dd>{Math.max(0, v.players[THEM].core)}</dd></div></dl>
    <p className="small" data-testid="lg-ol-unranked">Friendly duel: unranked, no Echo Shards, nothing added to your collection.</p>
    {waiting && !gone && <p role="status" className="small" data-testid="lg-ol-waiting">Rematch requested. Waiting for {session.foe}…</p>}
    {gone && <p role="status" className="small" data-testid="lg-ol-gone">{foe ? `${session.foe} is not connected.` : `${session.foe} left the table.`}</p>}
    <div className="lg-column"><button type="button" className="lg-btn primary" disabled={waiting || gone} onClick={() => session.askRematch()} data-testid="lg-rematch" data-pad-default autoFocus>{waiting ? 'WAITING…' : 'REMATCH'}</button>
      <button type="button" className="lg-btn" onClick={onTable} data-testid="lg-change">NEW DECK / TABLE</button><button type="button" className="lg-btn quiet" onClick={onLeave} data-testid="lg-to-title" data-pad-cancel>LEAVE TABLE</button></div>
  </section></div>;
}
