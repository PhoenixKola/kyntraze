/** A new journey in two steps: who you are, then which of the three walks beside you. */
import { useState, type CSSProperties } from 'react';
import { SPECIES_BY_ID, STARTERS } from '../content/species';
import { statsFor } from '../core/stats';
import { AffIcon, AFF_NAME, CreatureImg, bArt, evoSceneUrl } from './kit';
import { Act, Page, affVar, pic, walk } from './Page';
import { ROLE_SAY, STAT_NAMES } from './words';

type Starter = (typeof STARTERS)[number];
const LOOKS: { v: 0 | 1 | 2; name: string }[] = [
  { v: 0, name: 'Wayfarer' },
  { v: 1, name: 'Braid' },
  { v: 2, name: 'Starlit' },
];
export function NewJourney({
  onStart,
  onBack,
}: {
  onStart: (name: string, look: 0 | 1 | 2, starter: Starter) => void;
  onBack: () => void;
}) {
  const [name, setName] = useState('Keeper'),
    [look, setLook] = useState<0 | 1 | 2>(0),
    [pick, setPick] = useState<Starter>('cinderling'),
    [step, setStep] = useState<'who' | 'partner'>('who');
  if (step === 'who')
    return (
      <Page testId="bs-newjourney" title="A new journey" sub="Step 1 of 2" scene={bArt('bg/water.webp')} onBack={onBack} className="bm-who">
        <form
          className="bm-paper"
          onSubmit={e => {
            e.preventDefault();
            if (name.trim()) setStep('partner');
          }}
        >
          <h2>Who are you, Keeper?</h2>
          <label className="bm-name">
            <span>Your name</span>
            <input
              value={name}
              maxLength={14}
              onChange={e => setName(e.target.value)}
              data-testid="bs-name"
              data-pad-default
              aria-label="Keeper name"
            />
          </label>
          <p>The people of Haven will greet you by it. Pick how you look too: it changes nothing else.</p>
          <Act main big type="submit" data-testid="bs-next" why={name.trim() ? undefined : 'Enter a name.'}>
            Choose a partner
          </Act>
        </form>
        <div className="bm-looks" role="radiogroup" aria-label="Keeper look" onKeyDown={walk}>
          {LOOKS.map(l => (
            <button
              key={l.v}
              type="button"
              role="radio"
              aria-checked={look === l.v}
              className={look === l.v ? 'on' : ''}
              onClick={() => setLook(l.v)}
              data-testid={`look-${l.v}`}
            >
              <img src={bArt(`npc/keeper${l.v}.webp`)} alt="" draggable={false} />
              <b>{l.name}</b>
            </button>
          ))}
        </div>
      </Page>
    );
  const sp = SPECIES_BY_ID[pick],
    st = statsFor(sp, 5),
    line = [sp.id, sp.to!, SPECIES_BY_ID[sp.to!].to!];
  return (
    <Page
      testId="bs-newjourney"
      title="Choose your first partner"
      sub="Step 2 of 2. The other two still live in the wild."
      scene={evoSceneUrl(sp.aff)}
      onBack={() => setStep('who')}
      className="bm-partner"
    >
      <div className="bm-three" role="radiogroup" aria-label="Starter" onKeyDown={walk}>
        {STARTERS.map((id, i) => {
          const s = SPECIES_BY_ID[id],
            on = pick === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              className={on ? 'on' : ''}
              style={{ ...affVar(id), '--i': i } as CSSProperties}
              onClick={() => setPick(id)}
              data-testid={`starter-${id}`}
              data-pad-default={on || undefined}
            >
              <i style={pic(evoSceneUrl(s.aff))} aria-hidden="true" />
              <CreatureImg id={id} />
              <span>
                <b>{s.name}</b>
                <small>
                  <AffIcon a={s.aff} size={18} />
                  {AFF_NAME[s.aff]} · {ROLE_SAY[s.role]}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      <section className="bm-paper bm-chosen" aria-live="polite" key={pick}>
        <div className="is">
          <h2>{sp.name}</h2>
          <p>{sp.blurb}</p>
        </div>
        <ul className="bm-line" aria-label="Grows into">
          {line.map(id => (
            <li key={id}>
              <CreatureImg id={id} />
              <small>{SPECIES_BY_ID[id].name}</small>
            </li>
          ))}
        </ul>
        <dl className="bm-ink5">
          {STAT_NAMES.map(([k, n]) => (
            <div key={k}>
              <dt>{n}</dt>
              <dd>
                <i style={{ width: `${Math.min(100, sp.base[k] / 1.1)}%` }} />
              </dd>
              <dd>{st[k]}</dd>
            </div>
          ))}
        </dl>
        <Act main big onClick={() => onStart(name.trim() || 'Keeper', look, pick)} data-testid="bs-start">
          Begin with {sp.name}
        </Act>
      </section>
    </Page>
  );
}
