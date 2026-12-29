/** The five athletes: one fills the page in the form you choose, the kit is read beside it. */
import { useState, type CSSProperties } from 'react';
import { HEROES } from '../content/kits';
import { HERO_IDS, type HeroId } from '../core/types';
import { Page, bg, tint } from './Page';
import { Bars, abilityIcon, arArt, formArt, portrait, starArt } from './kit';

const pct = (x: number) => `${Math.round((x - 1) * 100)}%`;
export function HeroesScreen({ onBack, onTry }: { onBack: () => void; onTry: (h: HeroId) => void }) {
  const [h, setH] = useState<HeroId>('kai'),
    [form, setForm] = useState(0),
    d = HEROES[h],
    fi = Math.min(form, d.forms.length - 1),
    f = d.forms[fi],
    art = formArt(h, fi, 'hero'),
    back = formArt(h, fi, 'back');
  return (
    <Page
      testId="ar-heroes"
      title="Heroes"
      scene={back ? back.src : arArt('home/heroes.webp')}
      onBack={onBack}
      className={`am-heroes ${back ? 'form' : ''}`}
      style={tint(h)}
      middle={
        <div className="am-tabs faces" role="tablist" aria-label="Hero">
          {HERO_IDS.map(id => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={h === id}
              className={h === id ? 'on' : ''}
              style={tint(id)}
              onClick={() => {
                setH(id);
                setForm(0);
              }}
              data-testid={`ar-gal-${id}`}
            >
              <img src={portrait(id)} alt="" />
              <span>{HEROES[id].name}</span>
            </button>
          ))}
        </div>
      }
    >
      <div className="am-body">
        <section className="am-star">
          <img
            key={`${h}${fi}`}
            className={`am-fig ${art ? 'art' : ''}`}
            style={art ? ({ '--ex': art.eyes[0] } as CSSProperties) : undefined}
            src={art ? art.src : starArt(h)}
            alt={`${d.name}, ${f.name}`}
            draggable={false}
          />
          <div className="who" key={h}>
            <small>{d.title}</small>
            <h2>{d.name}</h2>
            <p>
              {d.role}. {d.style}
            </p>
          </div>
          <div className="am-forms" role="tablist" aria-label="Forms">
            {d.forms.map((fm, i) => (
              <button
                key={fm.id}
                type="button"
                role="tab"
                aria-selected={fi === i}
                className={fi === i ? 'on' : ''}
                onClick={() => setForm(i)}
              >
                <b>{fm.name}</b>
                <small>{fm.threshold ? `${fm.threshold} Resonance` : 'From the start'}</small>
              </button>
            ))}
          </div>
        </section>
        <section className="am-kit" key={h}>
          <p className="lead">{d.blurb}</p>
          <div className="row">
            <Bars stats={d.stats} />
            <p>
              <small>Familiar</small>
              <b>{d.familiar}</b>
              <span>Joins the signature</span>
            </p>
          </div>
          <ul>
            {d.abilities.map((a, i) => (
              <li key={a.id} style={{ '--i': i } as CSSProperties}>
                <i style={bg(abilityIcon(h, i, a))} aria-hidden="true" />
                <span>
                  <b>{a.name}</b>
                  <small>
                    {a.slot === 2 ? 'Signature' : `Ability ${i + 1}`}, {a.cd} s, {a.cost} energy
                  </small>
                  <em>{a.blurb}</em>
                </span>
              </li>
            ))}
          </ul>
          <div className="now" key={fi}>
            <h3>{f.name}</h3>
            <p>
              {f.blurb}
              {f.mods.dur ? ` Lasts about ${f.mods.dur} s: ${pct(f.mods.speed)} faster, strikes ${pct(f.mods.strike)} harder.` : ''}
            </p>
            {fi > 0 && (
              <p>
                <b>Finisher: {d.finisher}.</b> Awaken again while awakened, then strike. {d.finisherText}
              </p>
            )}
          </div>
          <button type="button" className="kz-b primary am-go" onClick={() => onTry(h)} data-testid="ar-try">
            Try {d.name} in practice
          </button>
        </section>
      </div>
    </Page>
  );
}
