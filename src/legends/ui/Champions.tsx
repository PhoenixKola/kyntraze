/** What both players may know about a champion: its forms as paintings, what each one asks for and how far it has come. */
import { useState, type CSSProperties } from 'react';
import { DECKS } from '../content/decks';
import { CARD } from '../content/cards';
import { goalsOf, nextForm } from '../core/board';
import { RULES, type HeroId, type SnapUnit } from '../core/types';
import { CardArt, CardFace } from './Card';
import { Page, Painting, Tilt, artUrl, paintingOf, statesOf } from './Kit';

const stageName = (id: string, i: number) => {
  const c = CARD[id];
  return c.kind === 'familiar' ? 'Familiar' : c.kind === 'overdrive' ? 'Fusion' : i === 0 ? 'Summoned' : `Form ${i}`;
};
/** The champion's whole path in one row: every form, the fusion and the familiar. The chosen one is shown large by whoever holds the strip. */
export function FormStrip({ hero, at, onAt, unit }: { hero: HeroId; at: string; onAt: (id: string) => void; unit?: SnapUnit }) {
  const list = [...statesOf(hero), `${hero}_beast`];
  return (
    <div className="lm-strip" role="radiogroup" aria-label={`Forms of ${CARD[`${hero}_champion`].name}`} data-testid={`lg-chain-${hero}`}>
      {list.map((id, i) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={at === id}
          className={`${at === id ? 'on' : ''} ${unit?.def === id ? 'now' : ''} ${CARD[id].kind}`}
          onClick={() => onAt(id)}
          data-testid={`lg-chain-${id}`}
          style={{ '--i': i } as CSSProperties}
        >
          <img src={artUrl(`cards/${id}`)} alt="" draggable={false} />
          <span>
            <small>{unit?.def === id ? 'Now' : stageName(id, i)}</small>
            <b>{CARD[id].name}</b>
          </span>
        </button>
      ))}
    </div>
  );
}
/** What the state does, what it costs and what it asks before the next one. */
export function FormFacts({ hero, id, unit, waived }: { hero: HeroId; id: string; unit?: SnapUnit; waived?: boolean }) {
  const c = CARD[id],
    stage = statesOf(hero).indexOf(id),
    beast = CARD[`${hero}_beast`],
    here = !!unit && !unit.overdrive && unit.form === stage,
    cost = c.kind === 'overdrive' ? RULES.fusion : c.cost;
  return (
    <>
      <p className="lm-costs">
        <b>{cost}</b> energy to {c.kind === 'overdrive' ? 'fuse' : c.kind === 'form' ? 'awaken' : 'summon'}{' '}
        <span>
          <i>{c.atk}</i> attack
        </span>{' '}
        <span>
          <i>{c.hp}</i> health
        </span>
      </p>
      <p>{c.text}</p>
      {c.kind === 'familiar' ? (
        <p className="lm-goal-note">Lies within the first {RULES.call} cards you see, and fuses with its champion at the highest form.</p>
      ) : c.kind === 'overdrive' ? (
        <ul className="lm-goals">
          <li>Needs the highest form and a living {beast.name}</li>
          <li>Lasts this round and {RULES.overdrive} more; once per duel</li>
        </ul>
      ) : c.goals && waived ? (
        <p className="lm-goal-note">No conditions in this duel: awaken as soon as you have the energy.</p>
      ) : c.goals ? (
        <>
          <h3>To reach the next form</h3>
          <ul className="lm-goals">
            {here
              ? goalsOf(unit).map(g => (
                  <li key={g.on} className={g.done ? 'done' : ''}>
                    <b>
                      {g.have}/{g.need}
                    </b>{' '}
                    {g.label}
                  </li>
                ))
              : c.goals.map(g => (
                  <li key={g.on}>
                    <b>{g.need}×</b> {g.label}
                  </li>
                ))}
          </ul>
        </>
      ) : (
        <p className="lm-goal-note">The highest form. From here it may fuse with {beast.name}.</p>
      )}
    </>
  );
}

/** The champions page: one hero fills the screen, in whichever form you choose. */
export function Showcase({ first, onBack }: { first: HeroId; onBack: () => void }) {
  const [hero, setHero] = useState<HeroId>(first),
    [at, setAt] = useState(`${first}_champion`),
    c = CARD[at],
    beast = c.kind === 'familiar',
    p = paintingOf(hero, beast ? undefined : at);
  return (
    <Page
      testId="lg-champions"
      title="Champions"
      onBack={onBack}
      backTestId="lg-panel-x"
      className={`lm-show ${hero}`}
      mid={
        <div className="lm-faces" role="tablist" aria-label="Champions">
          {DECKS.map(d => d.heroes[0]).map(h => (
            <button
              key={h}
              type="button"
              role="tab"
              aria-selected={h === hero}
              className={h === hero ? 'on' : ''}
              onClick={() => {
                setHero(h);
                setAt(`${h}_champion`);
              }}
              data-testid={`lg-tab-${h}`}
              {...(h === hero ? { 'data-pad-default': true } : {})}
            >
              <img src={artUrl(`table/pt_${h}`)} alt="" draggable={false} />
              <span>{CARD[`${h}_champion`].name.split(',')[0]}</span>
            </button>
          ))}
        </div>
      }
    >
      <div key={p.back} className="lm-sky" aria-hidden="true" style={{ backgroundImage: `url(${p.back})` }} />
      {beast ? (
        <div key={at} className="lm-beast" aria-hidden="true">
          <CardArt card={at} />
        </div>
      ) : (
        <Painting key={at} hero={hero} card={at} />
      )}
      <section className="lm-show-say" key={`s${at}`}>
        <h2>{c.name}</h2>
        <FormFacts hero={hero} id={at} />
      </section>
      <Tilt className="lm-show-card">
        <CardFace card={at} />
      </Tilt>
      <FormStrip hero={hero} at={at} onAt={setAt} />
    </Page>
  );
}

/** The small always-visible tracker for a champion on the table: its stages and how far the next one is. Pointing at it spells the goals out. */
export function Tracker({
  unit,
  index,
  mine,
  fusedUntil,
  round,
  waived,
  onOpen,
}: {
  unit: SnapUnit;
  index: number;
  mine: boolean;
  fusedUntil: number | null;
  round: number;
  /** the showcase duel: this side awakens without conditions */
  waived: boolean;
  onOpen: () => void;
}) {
  const hero = CARD[unit.card].hero!,
    next = nextForm(unit),
    goals = next && !waived ? goalsOf(unit) : [],
    left = fusedUntil === null ? 0 : Math.max(1, fusedUntil - round + 1);
  return (
    <button
      type="button"
      className={`lg-tracker ${mine ? 'you' : 'them'} ${index ? 'second' : ''} ${hero}`}
      onClick={onOpen}
      data-testid={`lg-tracker-${mine ? 0 : 1}${index ? '-b' : ''}`}
      aria-label={`${mine ? 'Your' : 'Enemy'} champion ${CARD[unit.def].name}. Open its chain`}
    >
      <span className="next" aria-hidden="true">
        <CardArt card={next?.id ?? unit.def} />
      </span>
      <span className="pips" aria-hidden="true">
        {statesOf(hero)
          .slice(0, -1)
          .map((id, i) => (
            <u key={id} className={i <= unit.form ? 'on' : ''} />
          ))}
        <u className={`od ${unit.overdrive ? 'on' : ''}`} />
      </span>
      <b>
        {unit.overdrive ? (
          `OVERDRIVE${left ? ` · ${left}` : ''}`
        ) : next && waived ? (
          <i className="done">READY</i>
        ) : next ? (
          <>
            {goals.map(g => (
              <i key={g.on} className={g.done ? 'done' : ''}>
                {g.have}/{g.need}
              </i>
            ))}{' '}
            <span className="words">TO AWAKEN</span>
          </>
        ) : (
          'TOP FORM'
        )}
      </b>
      <span className="more">
        <strong>{CARD[unit.def].name}</strong>
        {unit.overdrive ? (
          <small className="done">
            {left > 1 ? `Overdrive lasts ${left} rounds, this one included` : 'Overdrive ends with this round'}
          </small>
        ) : next && waived ? (
          <small className="done">No conditions in this duel</small>
        ) : next ? (
          goals.map(g => (
            <small key={g.on} className={g.done ? 'done' : ''}>
              <i>
                {g.have}/{g.need}
              </i>{' '}
              {g.label}
            </small>
          ))
        ) : (
          <small className="done">May fuse with {CARD[`${hero}_beast`].name}</small>
        )}
        {next && (
          <em>
            Next: {next.name} · {next.cost} energy
          </em>
        )}
      </span>
    </button>
  );
}
