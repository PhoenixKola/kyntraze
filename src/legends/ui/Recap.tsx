/** What decided a duel, under its numbers: your best card, the damage of each of your cards, and the round that turned it. */
import type { CSSProperties } from 'react';
import { CARD } from '../content/cards';
import { YOU, type DuelController } from '../presentation/controller';
import { CardFace } from './Card';

export function Recap({ ctl }: { ctl: DuelController }) {
  const list = ctl.deeds.of(YOU),
    best = list[0],
    winner = ctl.view.outcome?.winner ?? null,
    turn = winner === null ? null : ctl.deeds.turn(winner);
  if (!best && !turn) return null;
  const mine = turn?.side === YOU,
    parts = turn
      ? [
          turn.from !== turn.to ? `${mine ? 'your' : 'the enemy'} Core went from ${turn.from} to ${turn.to}` : '',
          turn.fallen ? `${turn.fallen} ${mine ? 'of your units' : `enemy unit${turn.fallen === 1 ? '' : 's'}`} fell` : '',
        ].filter(Boolean)
      : [];
  return (
    <div className="lm-recap" data-testid="lg-recap">
      {best && (
        <>
          <CardFace card={best.card} className="mini" />
          <div className="deeds">
            <h3>Your damage</h3>
            {list.map((d, i) => (
              <p key={d.card} data-testid={i ? undefined : 'lg-best-card'} style={{ '--p': d.damage / best.damage } as CSSProperties}>
                <span>{CARD[d.card].name}</span>
                <b>{d.damage}</b>
                <i aria-hidden="true" />
              </p>
            ))}
          </div>
        </>
      )}
      {turn && (
        <p className="turn" data-testid="lg-turning-point">
          <b>Round {turn.round} decided it:</b> {parts.join(' and ')}.
        </p>
      )}
    </div>
  );
}
