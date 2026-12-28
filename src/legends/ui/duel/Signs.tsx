/** The signs of the duel table: the round with its Surge, and the word that ends a duel. */
import { RULES, type Outcome, type Snap } from '../../core/types';
import { THEM, YOU, type DuelController } from '../../presentation/controller';
import { artUrl, lgArt } from '../Kit';
import { faceOf } from '../TablePieces';
import type { Duel } from './useDuel';

/** What the Surge takes from both Cores when that round starts. */
const toll = (round: number) => Math.max(0, round - RULES.surge + 1);
export function RoundSign({ shown }: { shown: Snap }) {
  const round = Math.max(1, shown.round),
    next = toll(round + 1),
    now = toll(round);
  return (
    <div
      className={`lg-round ${next ? 'surging' : ''}`}
      title={
        next
          ? `Fracture Surge: ${now ? `both Cores took ${now} when this round began and` : 'both Cores'} take ${next} when the next one begins`
          : `From round ${RULES.surge} the Fracture Surge hurts both Cores at the start of every round, one more each time`
      }
    >
      <span className="no">
        <small>ROUND</small>
        <b key={round}>{round}</b>
      </span>
      <span className="surge">
        <img src={artUrl('ui/surge')} alt="" draggable={false} />
        <span>
          <small>{next ? 'NEXT SURGE' : 'SURGE IN'}</small>
          <b>{next ? `−${next} each` : `${RULES.surge - round} rounds`}</b>
        </span>
      </span>
      <i className="heat" aria-hidden="true" style={{ width: `${Math.min(100, (round / RULES.surge) * 100)}%` }} />
    </div>
  );
}
/** Why the duel ended, from your side of the table. */
export function endLine(o: Outcome): string {
  const won = o.winner === YOU;
  switch (o.reason) {
    case 'core':
      return o.winner === null ? 'Both Cores broke at once.' : won ? 'The enemy Core is broken.' : 'Your Core is broken.';
    case 'deckout':
      return o.winner === null ? 'Both decks ran out.' : won ? 'The opponent had no card left to draw.' : 'You had no card left to draw.';
    case 'concede':
      return won ? 'The opponent conceded.' : 'You conceded.';
    default:
      return `Round ${RULES.rounds} ended with both Cores standing.`;
  }
}
export function Finale({ duel, ctl }: { duel: Duel; ctl: DuelController }) {
  const o = duel.view.outcome;
  if (!ctl.finale || ctl.over || !o) return null;
  return (
    <div className={`lg-finale ${o.winner === null ? 'draw' : o.winner === YOU ? 'won' : 'lost'}`} role="status" data-testid="lg-finale">
      <b>{o.winner === null ? 'Draw' : o.winner === YOU ? 'Victory' : 'Defeat'}</b>
      <small>{endLine(o)}</small>
    </div>
  );
}
/** Both Cores side by side, for the pause menu. */
export function Stakes({ duel, foe, name }: { duel: Duel; foe: ReturnType<typeof faceOf>; name: string }) {
  const { view, me } = duel,
    them = view.players[THEM],
    row = (label: string, core: number, face: ReturnType<typeof faceOf>, side: 'you' | 'them') => (
      <div className={side}>
        <i style={{ backgroundImage: `url(${face.url})`, backgroundPosition: face.at, backgroundSize: face.zoom }} aria-hidden="true" />
        <span>{label}</span>
        <b>
          {Math.max(0, core)}
          <small>/{RULES.core}</small>
        </b>
        <u aria-hidden="true">
          <s style={{ width: `${Math.min(100, (Math.max(0, core) / RULES.core) * 100)}%` }} />
        </u>
      </div>
    );
  return (
    <div className="lg-stakes" role="group" aria-label="The duel so far">
      {row('Your Core', me.core, faceOf(duel.hero), 'you')}
      {row(name, them.core, foe, 'them')}
      <p>
        <img src={lgArt('back_you')} alt="" draggable={false} />
        <span>
          <b>{me.hand.length}</b> in hand
        </span>
        <span>
          <b>{me.deckCount}</b> in your deck
        </span>
      </p>
    </div>
  );
}
