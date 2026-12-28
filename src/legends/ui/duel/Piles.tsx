/** The piles: which cards you can still draw, and what each side has used. The order of a deck is never shown. */
import { useEffect, useState } from 'react';
import { CARD } from '../../content/cards';
import { maxCopies } from '../../content/decks';
import { RULES } from '../../core/types';
import { THEM, YOU } from '../../presentation/controller';
import { CardArt } from '../Card';
import { Dialog, Tabs } from '../Kit';
import type { Duel } from './useDuel';

type Pile = 'left' | 'mine' | 'theirs';
function counted(cards: readonly string[]) {
  const n = new Map<string, number>();
  for (const c of cards) n.set(c, (n.get(c) ?? 0) + 1);
  return [...n].sort(([a], [b]) => CARD[a].cost - CARD[b].cost || CARD[a].name.localeCompare(CARD[b].name));
}
export function Piles({ duel }: { duel: Duel }) {
  const { piles, setPiles, setLook, view } = duel,
    [at, setAt] = useState<Pile>('left');
  useEffect(() => {
    if (piles !== null) setAt(piles === YOU ? 'left' : 'theirs');
  }, [piles]);
  if (piles === null) return null;
  const lists: Record<Pile, { label: string; cards: readonly string[]; none: string }> = {
    left: {
      label: 'Left in your deck',
      cards: view.players[YOU].deckLeft ?? [],
      none: 'Your deck is empty: the next draw loses the duel.',
    },
    mine: { label: 'You used', cards: view.players[YOU].discard.map(c => c.card), none: 'You have used no cards yet.' },
    theirs: { label: 'They used', cards: view.players[THEM].discard.map(c => c.card), none: 'They have used no cards yet.' },
  };
  const now = lists[at],
    rows = counted(now.cards),
    me = view.players[YOU],
    met = [...me.hand, ...me.discard, ...me.units.flatMap(u => u ?? [])].some(c => CARD[c.card].kind === 'champion' || CARD[c.card].recall),
    star = at === 'left' && !met && now.cards.find(c => CARD[c].kind === 'champion');
  return (
    <Dialog title="Decks" onClose={() => setPiles(null)} closeTestId="lg-piles-x" testId="lg-piles">
      <Tabs
        value={at}
        tabs={(Object.keys(lists) as Pile[]).map(id => ({ id, label: lists[id].label, count: lists[id].cards.length }))}
        onChange={setAt}
        label="Piles"
        testPrefix="lg-pile"
      />
      {star && (
        <p className="lg-pile-note">
          {CARD[star].name} always comes within the first {RULES.call} cards you see, counting your opening hand.
        </p>
      )}
      {at === 'theirs' && now.cards.length > 0 && (
        <p className="lg-pile-note">A used card can come again: the dots show how many copies a deck may hold.</p>
      )}
      {now.cards.length ? (
        <ul className="lg-pile" data-testid="lg-pile-list">
          {rows.map(([c, n]) => (
            <li key={c} className={CARD[c].allegiance}>
              <button
                type="button"
                onClick={() => setLook({ id: c, list: rows.map(([id]) => id) })}
                title={CARD[c].text}
                aria-label={`${CARD[c].name}, cost ${CARD[c].cost}, ${n} ${n === 1 ? 'copy' : 'copies'}. Read it`}
                data-testid={`lg-pile-card-${c}`}
              >
                <i>{CARD[c].cost}</i>
                <span className="pic">
                  <CardArt card={c} />
                </span>
                <span className="nm">{CARD[c].name}</span>
                {at === 'theirs' ? (
                  <em role="img" aria-label={`${n} of up to ${maxCopies(c)} used`}>
                    {Array.from({ length: maxCopies(c) }, (_, k) => (
                      <u key={k} className={k < n ? 'on' : ''} />
                    ))}
                  </em>
                ) : (
                  <b>×{n}</b>
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="lg-pile-note">{now.none}</p>
      )}
    </Dialog>
  );
}
