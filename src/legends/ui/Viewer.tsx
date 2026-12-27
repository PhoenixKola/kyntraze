/** One card as large as the screen allows: it leans toward the pointer, its words are printed beside it, and a champion shows every form it can take. */
import { useEffect, useState, type ReactNode } from 'react';
import { RARITY_NAME } from '../collection/economy';
import { CARD } from '../content/cards';
import type { HeroId, SnapUnit } from '../core/types';
import { ALLEGIANCE, CardFace, keywordsIn, kindLabel } from './Card';
import { FormFacts, FormStrip } from './Champions';
import { Full, Gem, Tilt, artUrl } from './Kit';

interface Props {
  id: string /** the cards the arrows walk through */;
  list?: string[];
  onId?: (id: string) => void;
  onClose: () => void;
  unit?: SnapUnit;
  /** this duel asks nothing before an awakening */
  waived?: boolean;
  foot?: ReactNode;
  testId?: string;
  closeTestId?: string;
}
export function Viewer({
  id,
  list = [],
  onId,
  onClose,
  unit,
  waived,
  foot,
  testId = 'lg-inspector',
  closeTestId = 'lg-inspector-x',
}: Props) {
  const base = CARD[id],
    hero = ['champion', 'familiar', 'form', 'overdrive'].includes(base.kind) ? (base.hero as HeroId) : null;
  const [form, setForm] = useState<string | null>(unit?.def ?? null),
    [bare, setBare] = useState(false),
    shown = form ?? id,
    c = CARD[shown],
    at = list.indexOf(id);
  const go = (by: number) => {
    const to = list[at + by];
    if (to && onId) {
      setForm(null);
      onId(to);
    }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'PageDown') go(1);
      else if (e.key === 'PageUp') go(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });
  const words = keywordsIn(c);
  return (
    <Full
      label={c.name}
      onClose={onClose}
      testId={testId}
      closeTestId={closeTestId}
      className={`lm-view ${c.allegiance} ${hero ? 'forms' : ''}`}
    >
      <div
        key={shown}
        className="lm-view-glow"
        aria-hidden="true"
        style={{ backgroundImage: `url(${artUrl(`cards/${CARD[shown].base ?? shown}`)})` }}
      />
      <Tilt className="lm-view-card" key={`c${shown}`}>
        {bare ? (
          <img src={artUrl(`cards/${c.base ?? shown}`)} alt={`Painting of ${c.name}`} draggable={false} />
        ) : (
          <CardFace card={shown} />
        )}
      </Tilt>
      <section className="lm-view-say" key={`s${shown}`}>
        <p className="kind">
          <Gem rarity={c.rarity} />
          {RARITY_NAME[c.rarity]} · {ALLEGIANCE[c.allegiance]} {kindLabel(c)}
        </p>
        <h2>{c.name}</h2>
        <div data-testid="lg-rules-full">
          {hero ? (
            <FormFacts hero={hero} id={shown} unit={unit} waived={waived} />
          ) : (
            <>
              <p className="lm-costs">
                <b>{c.cost}</b> energy
                {c.atk !== undefined && (
                  <>
                    {' '}
                    <span>
                      <i>{c.atk}</i> attack
                    </span>{' '}
                    <span>
                      <i>{c.hp}</i> health
                    </span>
                  </>
                )}
              </p>
              <p>{c.text}</p>
            </>
          )}
          {c.boost && (
            <p className="boost">
              <b>{c.boost.with ? 'Linked' : 'Awakened'}</b> {c.boost.text}
            </p>
          )}
        </div>
        {words.length > 0 && (
          <dl>
            {words.map(k => (
              <div key={k.name}>
                <dt>{k.name}</dt>
                <dd>{k.text}</dd>
              </div>
            ))}
          </dl>
        )}
        {foot && !form && <div className="lm-view-own">{foot}</div>}
        <button type="button" className="kz-b" onClick={() => setBare(b => !b)} aria-pressed={bare} data-testid="lg-zoom">
          {bare ? 'Show the card' : 'Show the painting'}
        </button>
      </section>
      {hero && <FormStrip hero={hero} at={shown} onAt={setForm} unit={unit} />}
      {at >= 0 && list.length > 1 && (
        <>
          <button
            type="button"
            className="lm-arrow prev"
            disabled={at === 0}
            onClick={() => go(-1)}
            aria-label="Previous card"
            data-testid="lg-view-prev"
          />
          <button
            type="button"
            className="lm-arrow next"
            disabled={at === list.length - 1}
            onClick={() => go(1)}
            aria-label="Next card"
            data-testid="lg-view-next"
          />
        </>
      )}
    </Full>
  );
}
