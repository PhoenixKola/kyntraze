import type { Reading } from './useReading';
import { box } from './shared';
import { CARD } from '../../content/cards';
import { RULES, type Side, type SnapUnit } from '../../core/types';
import { YOU } from '../../presentation/controller';
import { CARD_H, CARD_W, SH, SW, cardAt, coreAt, deckAt, fieldAt } from '../../presentation/layout';
import { CardArt } from '../Card';
import { lgArt } from '../Kit';
import { arrow, type Pt } from '../tableMath';
import type { Duel } from './useDuel';
/** An open field takes over the ground of its side: its painting lies across the whole row, breathing, with motes in its colour. */
export function Realms({ duel }: { duel: Duel }) {
  const { shown } = duel;
  return ([1, 0] as Side[]).map(side => {
    const f = shown.players[side].field;
    if (!f) return null;
    const c = CARD[f.card];
    return (
      <div
        key={`${side}${f.iid}`}
        className={`lg-realm ${side === YOU ? 'you' : 'them'} ${c.allegiance}`}
        aria-hidden="true"
        data-testid={`lg-realm-${side}`}
      >
        <span className="ground">
          <CardArt card={f.card} />
        </span>
        <span className="veil" />
        {Array.from({ length: 12 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${4 + ((i * 41) % 92)}%`,
              animationDelay: `${-((i * 7) % 11) * 0.6}s`,
              animationDuration: `${5 + ((i * 3) % 5)}s`,
            }}
          />
        ))}
      </div>
    );
  });
}
/** The cards lying in perspective. */
export function TableSurface({ duel }: { duel: Duel }) {
  const { shown } = duel;
  return (
    <div className="lg-table" aria-hidden="true">
      {([1, 0] as Side[]).flatMap(side =>
        Array.from({ length: RULES.slots }, (_, slot) => {
          const at = cardAt(side, slot),
            x = shown.players[side].units[slot];
          return (
            <span
              key={`${side}-${slot}`}
              className={`lg-lay ${side === YOU ? 'you' : 'them'} ${x ? 'filled' : 'empty'}`}
              style={box(at.x, at.y, CARD_W * at.scale, CARD_H * at.scale)}
            >
              {!x && shown.players[side].fused?.slot === slot && (
                <span className={`lg-laid held ${CARD[shown.players[side].fused!.card].allegiance}`}>
                  <CardArt card={shown.players[side].fused!.card} />
                </span>
              )}
            </span>
          );
        }),
      )}
      {([1, 0] as Side[]).map(side => {
        const at = fieldAt(side),
          f = shown.players[side].field;
        return (
          <span
            key={`f${side}`}
            className={`lg-lay field ${side === YOU ? 'you' : 'them'} ${f ? 'filled' : 'empty'}`}
            style={box(at.x, at.y, CARD_W * at.scale, CARD_H * at.scale)}
          >
            {f ? (
              <span className={`lg-laid open ${CARD[f.card].allegiance}`}>
                <CardArt card={f.card} />
              </span>
            ) : null}
          </span>
        );
      })}
      {([1, 0] as Side[]).map(side => {
        const at = deckAt(side),
          n = shown.players[side].deckCount;
        return (
          <span
            key={`d${side}`}
            className={`lg-lay deck ${side === YOU ? 'you' : 'them'}`}
            style={box(at.x, at.y, CARD_W * at.scale, CARD_H * at.scale)}
          >
            {n > 0 && (
              <span
                className={`lg-back ${n < 6 ? 'thin' : ''}`}
                style={{ backgroundImage: `url(${lgArt(side === YOU ? 'back_you' : 'back_foe')})` }}
              />
            )}
          </span>
        );
      })}
    </div>
  );
}

/** Lines between units that will meet. */
export function Lanes({ reading, duel }: { reading: Reading; duel: Duel }) {
  const { lanes } = reading;
  const { units } = duel;
  return (
    <svg className="lg-lanes" viewBox={`0 0 ${SW} ${SH}`} aria-hidden="true">
      {lanes.map(l => {
        const a = units.find(x => x.iid === l.attacker),
          b = units.find(x => x.iid === l.blocker);
        if (!a) return null;
        // arrows run between the cards, never over their pictures
        const edge = (x: SnapUnit): Pt => ({ x: cardAt(x.owner, x.slot).x, y: x.owner === YOU ? 352 : 298 }),
          from = edge(a),
          c = coreAt((1 - a.owner) as Side);
        return (
          <path
            key={l.attacker}
            className={`${b ? 'blocked' : 'open'} ${a.owner === YOU ? 'you' : 'them'}`}
            d={
              b
                ? arrow(from, edge(b), Math.abs(from.x - edge(b).x) > 60 ? 9 : 17, 0.05)
                : arrow({ x: from.x, y: from.y - 6 }, { x: c.x + 70, y: c.y + (a.owner === YOU ? 26 : -26) }, 9)
            }
          />
        );
      })}
    </svg>
  );
}
