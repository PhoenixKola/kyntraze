/** The codex: lessons, the keepers' forms, a painted bestiary of every foe faced, seen story scenes (replayable) and the controls. Each page is a short list beside one large subject. */
import { useState } from 'react';
import { ABILITIES, ENCOUNTERS, ENEMIES, familiarName, HEROES } from '../content';
import { LESSONS, type LessonId } from '../campaign/lessons';
import { CHAPTERS, SCENES } from '../campaign/story';
import { roster, seenScenes, type CampaignState } from '../campaign/state';
import { unlockedForms, type Profile } from '../progression/profile';
import { portraitUrl } from '../presentation/views';
import { Empty } from '../../ui/Frame';
import { Choices, Face, Painting, bg, foeScene } from './Kit';
import { art, icon } from './format';

type Page = 'lessons' | 'keepers' | 'foes' | 'story' | 'controls';
const PAGES: [Page, string, string][] = [
  ['lessons', 'How to fight', 'menu_lessons'],
  ['keepers', 'Keepers', 'menu_keepers'],
  ['foes', 'Bestiary', 'menu_bestiary'],
  ['story', 'Story', 'menu_story'],
  ['controls', 'Controls', 'menu_controls'],
];
const KIND: Record<string, string> = { attack: 'Attack', technique: 'Technique', signature: 'Signature' };
const PICTURE: Record<LessonId, string> = {
  commands: art('cmd/attack.webp'),
  queue: icon('menu_tactics'),
  strike: art('cmd/techs.webp'),
  defence: art('cmd/guard.webp'),
  energy: art('cmd/charge.webp'),
  party: icon('menu_keepers'),
  break: icon('menu_enter'),
  transform: art('cmd/form.webp'),
  overdrive: art('cmd/overdrive.webp'),
  ultimate: art('fx/fx_ult_sigil.webp'),
  link: art('cmd/link.webp'),
  items: art('cmd/items.webp'),
  equipment: icon('menu_equipment'),
};
const CONTROLS: [string, [string, string, string][]][] = [
  [
    'Exploring',
    [
      ['Walk', 'WASD · Arrows · Click', 'Left stick · D-pad'],
      ['Use or talk', 'E · Enter · Click', 'A'],
      ['Camp menu', 'Esc · M', 'Start'],
    ],
  ],
  [
    'Menus',
    [
      ['Move', 'Arrows', 'D-pad'],
      ['Confirm', 'Enter', 'A'],
      ['Back', 'Esc', 'B'],
    ],
  ],
  [
    'Your turn',
    [
      ['Attack', 'Space · Click a foe', 'A'],
      ['Choose a foe', 'Left · Right', 'D-pad'],
      ['Techniques', 'Q', 'X'],
      ['Guard', 'E', 'B'],
      ['Charge', 'R', 'LB'],
      ['Transform', 'F', 'Y'],
      ['Overdrive', 'V', 'RT'],
      ['Items', 'T', 'LT'],
      ['Link', 'C', 'RB'],
    ],
  ],
  [
    'Their turn',
    [
      ['Dodge', 'Space', 'A'],
      ['Parry', 'F', 'X'],
      ['Timed strike', 'Space', 'A'],
      ['Skip a sequence', 'Tab', 'Y'],
      ['Pause', 'Esc', 'Start'],
    ],
  ],
];
const Keys = ({ k, pad = false }: { k: string; pad?: boolean }) => (
  <span className={`keys ${pad ? 'pad' : ''}`}>
    {k.split(' · ').map(x => (
      <kbd key={x}>{x}</kbd>
    ))}
  </span>
);

export function Codex({ campaign, profile, onReplay }: { campaign: CampaignState; profile: Profile; onReplay: (scene: string) => void }) {
  const [page, setPage] = useState<Page>('lessons'),
    [hero, setHero] = useState('kai'),
    [lesson, setLesson] = useState(0),
    [formAt, setFormAt] = useState(0),
    [foeAt, setFoeAt] = useState(0);
  const foes = [
      ...new Set(
        Object.entries(ENCOUNTERS)
          .filter(([id]) => profile.cleared[id])
          .flatMap(([, e]) => e.sizes.flatMap(s => s.enemies)),
      ),
    ],
    joined = roster(campaign),
    seen = seenScenes(campaign),
    forms = unlockedForms(profile, hero);
  const counts: Record<Page, number | undefined> = {
    lessons: LESSONS.length,
    keepers: joined.length,
    foes: foes.length,
    story: seen.length,
    controls: undefined,
  };
  const L = LESSONS[Math.min(lesson, LESSONS.length - 1)],
    H = HEROES[hero],
    F = H.forms[Math.min(formAt, H.forms.length - 1)],
    known = forms.includes(F.id),
    foe = foes.length ? ENEMIES[foes[Math.min(foeAt, foes.length - 1)]] : null;
  return (
    <section className="tm-codex" aria-label="Codex" data-testid="tx-codex">
      <nav aria-label="Codex pages">
        {PAGES.map(([id, label, ico]) => (
          <button
            key={id}
            type="button"
            className={page === id ? 'on' : ''}
            aria-pressed={page === id}
            onClick={() => setPage(id)}
            data-testid={`tx-codex-${id}`}
          >
            <img src={icon(ico)} alt="" />
            <b>{label}</b>
            {counts[id] !== undefined && <em>{counts[id]}</em>}
          </button>
        ))}
      </nav>
      {page === 'lessons' && (
        <div className="lessons">
          <ol>
            {LESSONS.map((l, i) => (
              <li key={l.id}>
                <button type="button" className={lesson === i ? 'on' : ''} aria-pressed={lesson === i} onClick={() => setLesson(i)}>
                  <i>{i + 1}</i>
                  {l.title}
                </button>
              </li>
            ))}
          </ol>
          <article key={L.id}>
            <img src={PICTURE[L.id]} alt="" />
            <h2>{L.title}</h2>
            <p>{L.text}</p>
            <footer>
              <button type="button" className="kz-b" disabled={lesson === 0} onClick={() => setLesson(lesson - 1)}>
                Previous
              </button>
              <button type="button" className="kz-b primary" disabled={lesson >= LESSONS.length - 1} onClick={() => setLesson(lesson + 1)}>
                Next
              </button>
            </footer>
          </article>
        </div>
      )}
      {page === 'keepers' && (
        <div className={`keeper ${hero}`}>
          <Painting hero={hero} form={F.id} className={known ? '' : 'sealed'} />
          <div className="faces" role="group" aria-label="Keepers">
            {joined.map(h => (
              <button
                key={h}
                type="button"
                className={`${h} ${hero === h ? 'on' : ''}`}
                aria-pressed={hero === h}
                onClick={() => {
                  setHero(h);
                  setFormAt(0);
                }}
              >
                <img src={portraitUrl(h, 0)} alt="" />
                <b>{HEROES[h].name}</b>
              </button>
            ))}
          </div>
          <article key={`${hero}-${F.id}`}>
            <h2>{known ? (F.id ? F.name : H.name) : 'Not awakened yet'}</h2>
            <p className="role">{F.id ? `${H.name}, form ${F.id}` : `${H.title}. ${H.role}`}</p>
            {known ? (
              <>
                <p>{F.edge}</p>
                <ul>
                  {F.abilities
                    .map(a => ABILITIES[a])
                    .filter(a => KIND[a.kind])
                    .map(a => (
                      <li key={a.id} className={a.kind}>
                        <img src={icon(a.icon)} alt="" />
                        <span>
                          <b>{a.name}</b>
                          <em>
                            {KIND[a.kind]}
                            {a.cost > 0 && ` · ${a.cost} Energy`}
                            {!!a.cooldown && ` · rests ${a.cooldown} turns`}
                          </em>
                          <small>{a.text}</small>
                        </span>
                      </li>
                    ))}
                </ul>
              </>
            ) : (
              <p>The party page shows how to awaken this form.</p>
            )}
            <p className="fam">Bonded with {familiarName(hero)}</p>
          </article>
          <Choices
            label="Forms"
            className="big"
            value={String(formAt)}
            onChange={v => setFormAt(Number(v))}
            testId="tx-codex-form"
            options={H.forms.map((f, i) => ({ value: String(i), label: forms.includes(f.id) ? (f.id ? f.name : 'Base') : 'Sealed' }))}
          />
        </div>
      )}
      {page === 'foes' &&
        (!foe ? (
          <Empty title="No foe on record" ghosts={['pursuer', 'channeler', 'aegis'].map(f => <i key={f} style={bg(foeScene(f))} />)}>
            Foes are painted here once you have beaten them.
          </Empty>
        ) : (
          <div className="foes">
            <article key={foe.name}>
              <span className="pic" style={bg(foeScene(foe.art))} aria-hidden="true" />
              <div>
                <h2>{foe.name}</h2>
                <p className="tags">
                  {foe.weak.length ? (
                    foe.weak.map(w => (
                      <i key={w} className="weak">
                        Weak to {w}
                      </i>
                    ))
                  ) : (
                    <i>No weakness</i>
                  )}
                  {foe.resist.map(r => (
                    <i key={r} className="resist">
                      Resists {r}
                    </i>
                  ))}
                </p>
                <ul>
                  {[...new Set(foe.abilities)]
                    .map(m => ABILITIES[m])
                    .filter(Boolean)
                    .map(m => (
                      <li key={m.id}>
                        <img src={icon(m.icon)} alt="" />
                        <span>
                          <b>{m.name}</b>
                          <small>{m.text}</small>
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            </article>
            <ul className="grid">
              {foes.map((id, i) => (
                <li key={id}>
                  <button
                    type="button"
                    className={foeAt === i ? 'on' : ''}
                    aria-pressed={foeAt === i}
                    onClick={() => setFoeAt(i)}
                    aria-label={ENEMIES[id].name}
                    title={ENEMIES[id].name}
                  >
                    <Face foe={ENEMIES[id].art} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      {page === 'story' &&
        (!seen.length ? (
          <Empty title="The story has not begun">Every scene you see can be watched again here.</Empty>
        ) : (
          <div className="scenes">
            {[...new Set(seen.map(id => SCENES[id].chapter))].map(n => (
              <section key={n}>
                <h2>
                  {CHAPTERS[n - 1]?.name ?? 'Prologue'}
                  <small>{CHAPTERS[n - 1] ? `Chapter ${n}` : ''}</small>
                </h2>
                <ul>
                  {seen
                    .filter(id => SCENES[id].chapter === n)
                    .map(id => {
                      const s = SCENES[id];
                      return (
                        <li key={id}>
                          <button type="button" onClick={() => onReplay(id)} data-testid={`tx-replay-${id}`}>
                            <span
                              className="pic"
                              style={bg(art(s.art.startsWith('map_') ? `maps/${s.art.slice(4)}.webp` : `story/${s.art}.webp`))}
                              aria-hidden="true"
                            />
                            <b>{s.title}</b>
                            <small>{s.place}</small>
                          </button>
                        </li>
                      );
                    })}
                </ul>
              </section>
            ))}
          </div>
        ))}
      {page === 'controls' && (
        <div className="controls">
          {CONTROLS.map(([group, rows]) => (
            <section key={group}>
              <h2>{group}</h2>
              <table>
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Keyboard and mouse</th>
                    <th>Controller</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r[0]}>
                      <th scope="row">{r[0]}</th>
                      <td>
                        <Keys k={r[1]} />
                      </td>
                      <td>
                        <Keys k={r[2]} pad />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
