import { CARD, KEYWORDS } from '../../content/cards';
import type { Change } from '../../ai/lookAhead';
import { THEM, YOU } from '../../presentation/controller';
import type { Duel } from './useDuel';
import type { Reading } from './useReading';

const word = (k: string) => KEYWORDS[k as keyof typeof KEYWORDS]?.name ?? k;
const say = (c: Change): string => {
  if (c.fate === 'falls') return 'falls';
  if (c.fate === 'leaves') return 'leaves the table';
  const parts = [
    ...(c.saved ? ['survives'] : []),
    ...(c.health[0] !== c.health[1] ? [`health ${c.health[0]} → ${c.health[1]}`] : []),
    ...(c.attack[0] !== c.attack[1] ? [`attack ${c.attack[0]} → ${c.attack[1]}`] : []),
    ...(c.gains.length ? [`gains ${c.gains.map(word).join(', ')}`] : []),
    ...(c.loses.length ? [`loses ${c.loses.map(word).join(', ')}`] : []),
  ];
  return parts.join(', ') || 'unharmed';
};
/** What happens if you confirm now and nobody answers, in words. */
export function Outcome({ duel, reading }: { duel: Duel; reading: Reading }) {
  const { ahead, trying } = reading,
    inst = trying?.type === 'play' ? duel.me.hand.find(c => c.iid === trying.card) : null,
    card = inst ? CARD[inst.card] : null;
  if (!duel.peek || !ahead || !duel.act) return null;
  const cores = ([YOU, THEM] as const).filter(s => ahead.core[s] !== 0);
  return (
    <aside className="lg-outcome" role="status" data-testid="lg-outcome-panel">
      <h3>{card ? `If you play ${card.name}` : 'If you let it resolve'}</h3>
      {card && <p>{card.text}</p>}
      <ul>
        {ahead.units.map(c => (
          <li key={c.iid} className={`${c.owner === YOU ? 'you' : 'them'} ${c.fate} ${c.saved ? 'saved' : ''}`}>
            <b>
              {c.owner === YOU ? 'Your' : 'Enemy'} {c.name}
            </b>
            <span>{say(c)}</span>
          </li>
        ))}
        {cores.map(s => (
          <li key={`core${s}`} className={s === YOU ? 'you' : 'them'}>
            <b>{s === YOU ? 'Your' : 'Enemy'} Core</b>
            <span>
              {duel.view.players[s].core} → {Math.max(0, duel.view.players[s].core - ahead.core[s])}
            </span>
          </li>
        ))}
        {ahead.notes.map((n, i) => (
          <li key={`n${i}`} className="note">
            {n}
          </li>
        ))}
        {!ahead.units.length && !cores.length && !ahead.notes.length && <li className="note">No unit or Core on the table changes</li>}
      </ul>
      <small>If nobody answers</small>
    </aside>
  );
}
