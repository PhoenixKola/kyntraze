/** Talents: three paths of a hero side by side. A press learns the next step or takes one back, so trying a build costs nothing. */
import { useState, type CSSProperties } from 'react';
import { HEROES, HERO_IDS } from '../content';
import { PERKS } from '../content/items';
import { POINT_EVERY, TALENTS, type TalentNode } from '../content/talents';
import { portraitUrl } from '../presentation/views';
import { LEVEL_CAP } from '../progression/levels';
import {
  freePoints,
  learn,
  levelOf,
  resetTalents,
  talentsOf,
  unlearn,
  unlockedForms,
  whyNotLearn,
  type Done,
  type Profile,
} from '../progression/profile';
import { Painting } from './Kit';
import { STAT_NAME, icon } from './format';
import type { Bonus } from '../content/items';

const gives = (n: TalentNode) =>
  n.perk
    ? PERKS[n.perk]
    : (Object.entries(n.bonus ?? {}) as [keyof Bonus, number][]).map(([k, v]) => `${STAT_NAME[k]} +${Math.round(v * 100)}%`).join(', ');
const nodeIcon = (n: TalentNode) => icon(n.perk ? `perk_${n.perk}` : `perk_${Object.keys(n.bonus ?? {})[0]}`);

export function Talents({ profile, onApply, joined = HERO_IDS }: { profile: Profile; onApply: (d: Done) => void; joined?: string[] }) {
  const [hero, setHero] = useState(joined[0]),
    have = talentsOf(profile, hero),
    free = freePoints(profile, hero),
    level = levelOf(profile, hero),
    forms = unlockedForms(profile, hero),
    wait = POINT_EVERY - (level % POINT_EVERY);
  return (
    <section className={`tm-talents ${hero}`} aria-label="Talents" data-testid="tx-talents">
      <nav aria-label="Heroes">
        {joined.map(id => {
          const n = freePoints(profile, id);
          return (
            <button
              key={id}
              type="button"
              className={`${id} ${hero === id ? 'on' : ''}`}
              aria-pressed={hero === id}
              onClick={() => setHero(id)}
              data-testid={`tx-talents-${id}`}
            >
              <img src={portraitUrl(id, 0)} alt="" draggable={false} />
              <b>{HEROES[id].name}</b>
              <small>{n ? `${n} to spend` : `Lv ${levelOf(profile, id)}`}</small>
            </button>
          );
        })}
      </nav>
      <div className="stand">
        <Painting hero={hero} form={forms[forms.length - 1]} />
        <div className="purse">
          <b data-testid="tx-talent-points">{free}</b>
          <span>
            <strong>{free === 1 ? 'point to spend' : 'points to spend'}</strong>
            <small>{level >= LEVEL_CAP ? 'All points earned' : `Next point at level ${level + wait}`}</small>
          </span>
          <button
            type="button"
            className="kz-b"
            disabled={!have.length}
            onClick={() => onApply({ ok: true, profile: resetTalents(profile, hero) })}
            data-testid="tx-talents-reset"
          >
            Take all back
          </button>
        </div>
      </div>
      <div className="paths" key={hero}>
        {TALENTS[hero].map((p, i) => {
          const n = p.nodes.filter(x => have.includes(x.id)).length;
          return (
            <article key={p.id} className={n === p.nodes.length ? 'full' : ''} style={{ '--i': i, '--n': n } as CSSProperties}>
              <header>
                <img src={icon(p.icon)} alt="" draggable={false} />
                <h3>{p.name}</h3>
                <p>{p.text}</p>
              </header>
              <ol>
                {p.nodes.map(x => {
                  const got = have.includes(x.id),
                    why = got ? null : whyNotLearn(profile, x.id);
                  return (
                    <li key={x.id} className={`${got ? 'got' : why ? 'shut' : 'open'} ${x.perk ? 'perk' : ''}`}>
                      <button
                        type="button"
                        aria-pressed={got}
                        aria-disabled={!!why}
                        title={got ? 'Learned. Press to take it back' : (why ?? 'Learn for one point')}
                        onClick={() => onApply(got ? unlearn(profile, x.id) : learn(profile, x.id))}
                        data-testid={`tx-talent-${x.id}`}
                      >
                        <img src={nodeIcon(x)} alt="" draggable={false} />
                        <span>
                          <b>{x.name}</b>
                          <small>{gives(x)}</small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </article>
          );
        })}
      </div>
    </section>
  );
}
