/** The codex: lessons, the keepers' forms, every foe faced, seen story scenes (replayable) and the controls. Each page is a short list beside one readable detail panel, so nothing turns into a wall of text. */
import { useState } from 'react';
import { ABILITIES, ENCOUNTERS, ENEMIES, familiarName, HEROES } from '../content';
import { LESSONS } from '../campaign/lessons';
import { SCENES } from '../campaign/story';
import { roster, seenScenes, type CampaignState } from '../campaign/state';
import { unlockedForms, type Profile } from '../progression/profile';
import { portraitUrl } from '../presentation/views';
import { art, icon } from './format';

type Page = 'lessons' | 'keepers' | 'foes' | 'story' | 'controls';
const PAGES: [Page, string, string][] = [['lessons', 'How to fight', 'menu_lessons'], ['keepers', 'Keepers', 'menu_keepers'], ['foes', 'Bestiary', 'menu_bestiary'], ['story', 'Story', 'menu_story'], ['controls', 'Controls', 'menu_controls']];
const KIND: Record<string, string> = { attack: 'Attack', technique: 'Technique', signature: 'Signature' };
const CONTROLS: [string, [string, string, string][]][] = [
  ['Exploring', [['Walk', 'WASD · Arrows · Click', 'Left stick · D-pad'], ['Use / talk', 'E · Enter · Click', 'A'], ['Camp menu', 'Esc · M', 'Start']]],
  ['Menus', [['Move', 'Arrows', 'D-pad'], ['Confirm', 'Enter', 'A'], ['Back', 'Esc', 'B']]],
  ['Battle', [['Attack', 'Space · Click a foe', 'A'], ['Choose a foe', 'Left · Right', 'D-pad'], ['Techniques', 'Q', 'X'], ['Guard', 'E', 'B'], ['Charge', 'R', 'LB'], ['Transform', 'F', 'Y'], ['Overdrive', 'V', 'RT'], ['Items', 'T', 'LT'], ['Link', 'C', 'RB'], ['Dodge', 'Space', 'A'], ['Parry', 'F', 'X'], ['Timed strike', 'Space', 'A'], ['Skip a sequence', 'Tab', 'Y'], ['Pause', 'Esc', 'Start']]],
];
const Keys = ({ k }: { k: string }) => <span className="keys">{k.split(' · ').map(x => <kbd key={x}>{x}</kbd>)}</span>;

export function Codex({ campaign, profile, onReplay }: { campaign: CampaignState; profile: Profile; onReplay: (scene: string) => void }) {
  const [page, setPage] = useState<Page>('lessons'), [hero, setHero] = useState('kai'), [lesson, setLesson] = useState(0), [formAt, setFormAt] = useState(0), [foeAt, setFoeAt] = useState(0);
  const met = Object.entries(ENCOUNTERS).filter(([id]) => profile.cleared[id]).flatMap(([id, e]) => e.sizes.flatMap(s => s.enemies).map(x => [x, id] as const));
  const foes = [...new Map(met).keys()], joined = roster(campaign), seen = seenScenes(campaign), forms = unlockedForms(profile, hero);
  const counts: Record<Page, number | null> = { lessons: LESSONS.length, keepers: joined.length, foes: foes.length, story: seen.length, controls: null };
  const L = LESSONS[Math.min(lesson, LESSONS.length - 1)], H = HEROES[hero], F = H.forms[Math.min(formAt, H.forms.length - 1)], foe = foes.length ? ENEMIES[foes[Math.min(foeAt, foes.length - 1)]] : null;
  const chapters = [...new Set(seen.map(id => SCENES[id].chapter ?? 0))];
  return (
    <section className="tx-codex" aria-label="Codex" data-testid="tx-codex">
      <nav aria-label="Codex pages">
        {PAGES.map(([id, label, ico]) => (
          <button key={id} type="button" className={page === id ? 'on' : ''} onClick={() => setPage(id)} data-testid={`tx-codex-${id}`}>
            <img className="crest" src={icon(ico)} alt="" />
            <span>{label}</span>
            {counts[id] !== null && <em>{counts[id]}</em>}
          </button>
        ))}
      </nav>
      <div className={`page p-${page}`} key={page}>
        {page === 'lessons' && (
          <div className="cx-split">
            <ol className="cx-list">
              {LESSONS.map((l, i) => (
                <li key={l.id}>
                  <button type="button" className={lesson === i ? 'on' : ''} onClick={() => setLesson(i)}>
                    <em>{String(i + 1).padStart(2, '0')}</em>
                    {l.title}
                  </button>
                </li>
              ))}
            </ol>
            <article className="cx-detail lesson" key={L.id}>
              <small>
                Lesson {lesson + 1} of {LESSONS.length}
              </small>
              <h3>{L.title}</h3>
              <p>{L.text}</p>
              <footer>
                <button type="button" className="tx-btn quiet" disabled={lesson === 0} onClick={() => setLesson(lesson - 1)}>
                  ‹ Previous
                </button>
                <button type="button" className="tx-btn quiet" disabled={lesson >= LESSONS.length - 1} onClick={() => setLesson(lesson + 1)}>
                  Next ›
                </button>
              </footer>
            </article>
          </div>
        )}
        {page === 'keepers' && (
          <div className="keepers">
            <div className="who">
              {joined.map(h => (
                <button
                  key={h}
                  type="button"
                  className={hero === h ? 'on' : ''}
                  onClick={() => {
                    setHero(h);
                    setFormAt(0);
                  }}
                >
                  <img src={portraitUrl(h, 0)} alt="" />
                  {HEROES[h].name}
                </button>
              ))}
            </div>
            <header className="kp-head">
              <img src={portraitUrl(hero, 0)} alt="" />
              <div>
                <h3>{H.name}</h3>
                <p>
                  <b>{H.title}</b> · {H.role}
                </p>
                <small>Bonded familiar · {familiarName(hero)}</small>
              </div>
            </header>
            <div className="kp-forms" role="tablist" aria-label="Forms">
              {H.forms.map((f, i) => {
                const open = forms.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={formAt === i}
                    className={`${formAt === i ? 'on' : ''} ${open ? '' : 'sealed'}`}
                    onClick={() => setFormAt(i)}
                  >
                    {open ? <img src={portraitUrl(hero, f.id)} alt="" /> : <span className="q">?</span>}
                    <span>{open ? f.name : 'Sealed'}</span>
                  </button>
                );
              })}
            </div>
            {forms.includes(F.id) ? (
              <article className="cx-detail form" key={`${hero}-${F.id}`}>
                <h3>{F.name}</h3>
                <p className="edge">{F.edge}</p>
                <ul className="abil">
                  {F.abilities
                    .map(a => ABILITIES[a])
                    .filter(a => a.kind === 'attack' || a.kind === 'technique' || a.kind === 'signature')
                    .map(a => (
                      <li key={a.id}>
                        <img src={icon(a.icon)} alt="" />
                        <span>
                          <b>{a.name}</b>
                          <span className="tags">
                            <i className={a.kind}>{KIND[a.kind]}</i>
                            {a.cost > 0 && <i className="cost">{a.cost} EN</i>}
                            {!!a.cooldown && <i>CD {a.cooldown}</i>}
                          </span>
                          <small>{a.text}</small>
                        </span>
                      </li>
                    ))}
                </ul>
              </article>
            ) : (
              <article className="cx-detail sealed">
                <h3>An unawakened form</h3>
                <p>The party screen shows how to awaken it.</p>
              </article>
            )}
          </div>
        )}
        {page === 'foes' &&
          (!foe ? (
            <p className="empty">Nothing recorded yet. Foes are written down once you have beaten them.</p>
          ) : (
            <div className="cx-split foes-split">
              <ul className="cx-grid">
                {foes.map((id, i) => (
                  <li key={id}>
                    <button type="button" className={foeAt === i ? 'on' : ''} onClick={() => setFoeAt(i)} title={ENEMIES[id].name}>
                      <img src={art(`chip/${ENEMIES[id].art}.webp`)} alt={ENEMIES[id].name} />
                    </button>
                  </li>
                ))}
              </ul>
              <article className="cx-detail foe" key={foe.name}>
                <header>
                  <img src={art(`chip/${foe.art}.webp`)} alt="" />
                  <div>
                    <small>Bestiary · {foes.length} recorded</small>
                    <h3>{foe.name}</h3>
                  </div>
                </header>
                <div className="tags big">
                  {foe.weak.length ? (
                    foe.weak.map(w => (
                      <i key={w} className="weak">
                        Weak · {w}
                      </i>
                    ))
                  ) : (
                    <i>No weakness</i>
                  )}
                  {foe.resist.map(r => (
                    <i key={r} className="resist">
                      Resists · {r}
                    </i>
                  ))}
                </div>
                <h4>Moves</h4>
                <ul className="moves">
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
              </article>
            </div>
          ))}
        {page === 'story' &&
          (seen.length === 0 ? (
            <p className="empty">No scenes yet.</p>
          ) : (
            <div className="cx-story">
              {chapters.map(n => (
                <section key={n}>
                  <h3>{n ? `Chapter ${n}` : 'Prologue'}</h3>
                  <ul className="scenes">
                    {seen
                      .filter(id => (SCENES[id].chapter ?? 0) === n)
                      .map(id => {
                        const s = SCENES[id];
                        return (
                          <li key={id}>
                            <button type="button" onClick={() => onReplay(id)} data-testid={`tx-replay-${id}`}>
                              <small>{s.place}</small>
                              <b>{s.title}</b>
                              <em>▶ REPLAY</em>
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
          <div className="cx-controls">
            {CONTROLS.map(([group, rows]) => (
              <section key={group}>
                <h3>{group}</h3>
                <table>
                  <thead>
                    <tr>
                      <th>Action</th>
                      <th>Keyboard &amp; mouse</th>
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
                          <Keys k={r[2]} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
