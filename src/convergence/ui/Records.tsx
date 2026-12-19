/** Records: stats derived from stored results, paginated history with filters, milestone badges by category, cosmetics, and the profile's own export / import / reset. */
import { useMemo, useRef, useState } from 'react';
import { ThemedSelect } from '../../ui/ThemedSelect';
import { DIFFICULTIES, DIFFICULTY_INFO, type Difficulty } from '../core/ai';
import { BANNERS, COSMETIC_NAME, CRESTS, MILESTONES, pageOf, stats, unlockedArenas, unlockedBanners, unlockedCrests, type Progress } from '../core/progress';
import { defOf } from '../content/units';
import { ARENAS, type ArenaId } from '../save/save';
import { Btn, Portrait, Tabs, cvArt } from './kit';
import { ARENA_INFO, arenaImg } from './Setup';
import { ordinal } from './Standings';
import { Modal } from './Trial';

const DAIS: [string, number][] = [['top_four', 2], ['first_win', 1], ['first_match', 3]];
type Tab = 'overview' | 'history' | 'badges' | 'cosmetics' | 'data';
const CATS: { id: 'play' | 'skill' | 'learn' | 'build'; name: string }[] = [{ id: 'play', name: 'PLAY' }, { id: 'skill', name: 'SKILL' }, { id: 'learn', name: 'LEARN' }, { id: 'build', name: 'BUILD' }];
export function Records({ progress, unlockAll, arena, onArena, onCosmetic, onReset, onExport, onImport, onBack }: { progress: Progress; unlockAll: boolean; arena: ArenaId; onArena: (a: ArenaId) => void; onCosmetic: (k: 'banner' | 'crest', id: string) => void; onReset: () => void; onExport: () => void; onImport: (text: string) => boolean; onBack: () => void }) {
  const [tab, setTab] = useState<Tab>('overview'), [page, setPage] = useState(0), [fd, setFd] = useState<Difficulty | 'all'>('all'), [fr, setFr] = useState<'all' | 'top4' | 'win'>('all'), [confirm, setConfirm] = useState<null | 'reset' | { text: string }>(null), [msg, setMsg] = useState(''), file = useRef<HTMLInputElement>(null);
  const st = useMemo(() => stats(progress), [progress]), hist = useMemo(() => progress.history.filter(h => (fd === 'all' || h.difficulty === fd) && (fr === 'all' || (fr === 'top4' ? h.place <= 4 : h.place === 1))), [progress.history, fd, fr]), pg = pageOf(hist, page);
  const arenas = unlockedArenas(progress.badges, unlockAll), banners = unlockedBanners(progress.badges, unlockAll), crests = unlockedCrests(progress.badges, unlockAll);
  const picked = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; if (f.size > 100_000) { setMsg('That file is too large to be a Convergence profile.'); return; } f.text().then(t => setConfirm({ text: t })).catch(() => setMsg('The file could not be read.')); };
  return (
    <main className="cv-records" data-testid="cv-records" aria-label="Records">
      <div className="cv-menu-art" style={{ backgroundImage: `url(${cvArt('records/hall.webp')})` }} aria-hidden="true" />
      <div className="cv-menu-shade" aria-hidden="true" />
      <header className="cv-acad-top">
        <Btn v="quiet" onClick={onBack} data-pad-cancel data-testid="cv-records-back">
          ‹ BACK
        </Btn>
        <div>
          <p className="cv-eyebrow">
            <i />
            RECORDS
          </p>
          <h1>HALL OF CONDUCTORS</h1>
        </div>
        {unlockAll && <span className="cv-chip warn">UNLOCK-ALL TEST SAVE</span>}
      </header>
      <Tabs
        value={tab}
        onChange={t => {
          setTab(t);
          setMsg('');
        }}
        label="Records sections"
        tabs={[
          { v: 'overview', label: 'OVERVIEW' },
          { v: 'history', label: 'HISTORY' },
          { v: 'badges', label: `BADGES ${progress.badges.length}/12` },
          { v: 'cosmetics', label: 'COSMETICS' },
          { v: 'data', label: 'DATA' },
        ]}
      />
      <div className="cv-rec-body" role="tabpanel" aria-labelledby={`cv-tab-${tab}`}>
        {tab === 'overview' &&
          (progress.played === 0 ? (
            <div className="cv-empty cv-dais-empty" data-testid="cv-rec-empty">
              <ol className="cv-dais" aria-label="First milestones">
                {DAIS.map(([id, step]) => {
                  const m = MILESTONES.find(x => x.id === id)!;
                  return (
                    <li key={id} className={`s${step}`}>
                      <img src={cvArt(`badges/b${m.icon}.webp`)} alt="" width={96} height={96} />
                      <span className="plinth" aria-hidden="true">
                        <i>{step}</i>
                      </span>
                      <b>{m.name}</b>
                      <small>{m.text}</small>
                    </li>
                  );
                })}
              </ol>
              <h2>No tournaments yet</h2>
              <p>Your finishes, wins and favourite builds will appear here after your first tournament. The Academy is a good place to start.</p>
              <dl className="cv-bigstats ghost" aria-hidden="true">
                <div>
                  <dt>PLAYED</dt>
                  <dd>0</dd>
                </div>
                <div>
                  <dt>BEST FINISH</dt>
                  <dd>–</dd>
                </div>
                <div>
                  <dt>WINS</dt>
                  <dd>0</dd>
                </div>
                <div>
                  <dt>TOP FOUR</dt>
                  <dd>0</dd>
                </div>
              </dl>
            </div>
          ) : (
            <div className="cv-rec-over">
              <dl className="cv-bigstats">
                <div>
                  <dt>PLAYED</dt>
                  <dd data-testid="cv-rec-played">{st.played}</dd>
                </div>
                <div>
                  <dt>BEST FINISH</dt>
                  <dd>{st.best ? ordinal(st.best) : '–'}</dd>
                </div>
                <div>
                  <dt>WINS</dt>
                  <dd>{st.wins}</dd>
                </div>
                <div>
                  <dt>TOP FOUR</dt>
                  <dd>{st.top4}</dd>
                </div>
                <div>
                  <dt>AVERAGE PLACE</dt>
                  <dd>{st.avgPlace ?? '–'}</dd>
                </div>
              </dl>
              <div className="cv-rec-cols">
                <section className="cv-card">
                  <h3>BY DIFFICULTY</h3>
                  <ul className="cv-kv">
                    {DIFFICULTIES.map(d => (
                      <li key={d}>
                        <span>{DIFFICULTY_INFO[d].name}</span>
                        <b>{st.byDiff[d] ? `${st.byDiff[d].n} played · best ${ordinal(st.byDiff[d].best)}` : 'not played'}</b>
                      </li>
                    ))}
                  </ul>
                </section>
                <section className="cv-card">
                  <h3>HOW YOU PLAY</h3>
                  <ul className="cv-kv">
                    <li>
                      <span>Favourite hero</span>
                      <b>{st.favoriteHero ? defOf(st.favoriteHero).name : 'none yet'}</b>
                    </li>
                    <li>
                      <span>Favourite trait</span>
                      <b>{st.favoriteTrait ?? 'none yet'}</b>
                    </li>
                    <li>
                      <span>Hero-free finishes</span>
                      <b>{st.noHeroRuns}</b>
                    </li>
                    <li>
                      <span>Damage dealt in your fights</span>
                      <b>{st.totalDamage.toLocaleString()}</b>
                    </li>
                  </ul>
                </section>
              </div>
            </div>
          ))}
        {tab === 'history' && (
          <div className="cv-rec-hist">
            <div className="cv-filters" aria-label="History filters">
              <label>
                Difficulty
                <ThemedSelect
                  label="Difficulty"
                  value={fd}
                  onChange={v => {
                    setFd(v as Difficulty | 'all');
                    setPage(0);
                  }}
                  testId="cv-hist-diff"
                  options={[{ value: 'all', label: 'All' }, ...DIFFICULTIES.map(d => ({ value: d as string, label: DIFFICULTY_INFO[d].name }))]}
                />
              </label>
              <label>
                Result
                <ThemedSelect
                  label="Result"
                  value={fr}
                  onChange={v => {
                    setFr(v as 'all' | 'top4' | 'win');
                    setPage(0);
                  }}
                  testId="cv-hist-res"
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'top4', label: 'Top four' },
                    { value: 'win', label: 'Wins' },
                  ]}
                />
              </label>
              <span className="cv-count" data-testid="cv-hist-count">
                {hist.length} match{hist.length === 1 ? '' : 'es'}
              </span>
            </div>
            {hist.length === 0 ? (
              <div className="cv-empty cv-ledger-empty">
                <ol className="cv-ghostrows" aria-hidden="true">
                  {[1, 2, 3, 4].map(i => (
                    <li key={i}>
                      <b>{ordinal(i)}</b>
                      <span />
                      <span />
                      <span />
                    </li>
                  ))}
                </ol>
                <h2>{progress.history.length ? 'No matches fit these filters' : 'No matches recorded'}</h2>
                <p>{progress.history.length ? 'Clear a filter to see them again.' : 'Finish a tournament to start your history.'}</p>
              </div>
            ) : (
              <ol className="cv-hist" data-testid="cv-hist">
                {pg.items.map(h => (
                  <li key={h.id}>
                    <b className={`pl p${Math.min(h.place, 5)}`}>{ordinal(h.place)}</b>
                    <span className="meta">
                      <b>{DIFFICULTY_INFO[h.difficulty].name}</b>
                      <small>
                        {h.rounds} rounds · {new Date(h.ts).toLocaleDateString()}
                      </small>
                    </span>
                    <span className="fld">
                      {h.field.slice(0, 6).map(d => (
                        <Portrait key={d} def={d} />
                      ))}
                    </span>
                    <span className="sm">
                      <small>{h.topTrait === 'none' ? 'no trait' : h.topTrait.replace(':', ' tier ')}</small>
                      <small>
                        {h.integrity} Integrity · {h.wins}W {h.losses}L
                      </small>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {pg.pages > 1 && (
              <nav className="cv-pager" aria-label="History pages">
                <Btn v="quiet" onClick={() => setPage(pg.page - 1)} why={pg.page === 0 ? 'First page' : undefined}>
                  ‹ PREV
                </Btn>
                <span>
                  PAGE {pg.page + 1} / {pg.pages}
                </span>
                <Btn v="quiet" onClick={() => setPage(pg.page + 1)} why={pg.page >= pg.pages - 1 ? 'Last page' : undefined}>
                  NEXT ›
                </Btn>
              </nav>
            )}
          </div>
        )}
        {tab === 'badges' && (
          <div className="cv-rec-badges">
            {CATS.map(c => (
              <section key={c.id}>
                <h3>{c.name}</h3>
                <ul>
                  {MILESTONES.filter(m => m.category === c.id).map(m => {
                    const got = progress.badges.includes(m.id);
                    return (
                      <li key={m.id} className={got ? 'got' : ''} data-testid={`cv-badge-${m.id}`}>
                        <img
                          src={cvArt(`badges/b${m.icon}.webp`)}
                          alt=""
                          width={64}
                          height={64}
                          style={{ opacity: got ? 1 : 0.28, filter: got ? 'none' : 'grayscale(1)' }}
                        />
                        <span>
                          <b>{m.name}</b>
                          <small>{m.text}</small>
                          <em>
                            {got ? 'EARNED' : 'Reward'}: {m.reward.kind === 'arena' ? `${ARENA_INFO[m.reward.id].name} arena` : COSMETIC_NAME[m.reward.id]}
                          </em>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
        {tab === 'cosmetics' && (
          <div className="cv-rec-cos">
            <section>
              <h3>
                ARENA SKIN <small>used when you start a tournament</small>
              </h3>
              <ul className="cv-arenapick">
                {ARENAS.map(a => {
                  const ok = arenas.includes(a),
                    m = MILESTONES.find(x => x.reward.kind === 'arena' && x.reward.id === a);
                  return (
                    <li key={a}>
                      <button
                        type="button"
                        className={`${arena === a ? 'on' : ''} ${ok ? '' : 'locked'}`}
                        aria-pressed={arena === a}
                        aria-disabled={!ok || undefined}
                        onClick={() => ok && onArena(a)}
                        data-testid={`cv-rec-arena-${a}`}
                      >
                        <span className="img" style={{ backgroundImage: `url(${arenaImg(a)})` }} />
                        <b>{ARENA_INFO[a].name}</b>
                        <small>{ok ? (arena === a ? 'In use' : 'Use this arena') : `Locked · ${m?.name}`}</small>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
            {(['banner', 'crest'] as const).map(k => {
              const all = k === 'banner' ? BANNERS : CRESTS,
                open = k === 'banner' ? banners : crests,
                cur = progress[k];
              return (
                <section key={k}>
                  <h3>{k === 'banner' ? 'BANNER' : 'CREST'}</h3>
                  <ul className="cv-cospick">
                    {['none', ...all].map(id => {
                      const ok = open.includes(id),
                        m = MILESTONES.find(x => x.reward.id === id);
                      return (
                        <li key={id}>
                          <button
                            type="button"
                            className={`${cur === id ? 'on' : ''} ${ok ? '' : 'locked'}`}
                            aria-pressed={cur === id}
                            aria-disabled={!ok || undefined}
                            onClick={() => ok && onCosmetic(k, id)}
                            data-testid={`cv-cos-${id}`}
                            title={ok ? COSMETIC_NAME[id] : `Locked · ${m?.name}: ${m?.text}`}
                          >
                            {id === 'none' ? <span className="none">NONE</span> : <img src={cvArt(`cosmetics/${id}.webp`)} alt="" width={72} height={72} />}
                            <b>{COSMETIC_NAME[id]}</b>
                            <small>{ok ? (cur === id ? 'Equipped' : 'Equip') : `Locked · ${m?.name}`}</small>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
        {tab === 'data' && (
          <div className="cv-rec-data">
            <section className="cv-data-intro">
              <h3>YOUR PROFILE</h3>
              <p>
                Records, lesson progress, cosmetics and settings for Fracture Convergence are stored on this device under their own key. Other modes are never
                read or changed. Tournaments cannot be resumed after a reload; only finished results are stored.
              </p>
            </section>
            <div className="cv-data-grid">
              <article className="cv-data-card">
                <span className="ico" aria-hidden="true">
                  ↓
                </span>
                <h4>Export a backup</h4>
                <p>Save your whole profile to a file you can keep or move to another device.</p>
                <Btn onClick={onExport} data-testid="cv-export">
                  EXPORT PROFILE
                </Btn>
              </article>
              <article className="cv-data-card">
                <span className="ico" aria-hidden="true">
                  ↑
                </span>
                <h4>Import a backup</h4>
                <p>Replace this profile with a file you exported earlier. It is checked first and nothing changes if it is invalid.</p>
                <Btn onClick={() => file.current?.click()} data-testid="cv-import">
                  IMPORT PROFILE
                </Btn>
                <input ref={file} type="file" accept="application/json,.json" hidden onChange={picked} data-testid="cv-import-file" />
              </article>
              <article className="cv-data-card danger">
                <span className="ico" aria-hidden="true">
                  !
                </span>
                <h4>Reset everything</h4>
                <p>Erase Convergence records, progress, cosmetics and settings on this device. It cannot be undone.</p>
                <Btn v="danger" onClick={() => setConfirm('reset')} data-testid="cv-reset">
                  RESET CONVERGENCE PROFILE
                </Btn>
              </article>
            </div>
            {msg && (
              <p className="cv-data-msg" role="status" data-testid="cv-data-msg">
                {msg}
              </p>
            )}
          </div>
        )}
      </div>
      {confirm === 'reset' && (
        <Modal title="RESET CONVERGENCE PROFILE?" onClose={() => setConfirm(null)}>
          <p className="cv-lede">
            This erases your Convergence records, lesson progress, cosmetics and settings on this device. Fracture Rush, Tactics and Legends are not touched. It
            cannot be undone.
          </p>
          <div className="cv-modal-actions">
            <Btn
              v="danger"
              onClick={() => {
                onReset();
                setConfirm(null);
                setMsg('Convergence profile reset.');
              }}
              data-testid="cv-reset-yes"
            >
              ERASE CONVERGENCE DATA
            </Btn>
            <Btn v="primary" onClick={() => setConfirm(null)} data-pad-default data-pad-cancel>
              KEEP IT
            </Btn>
          </div>
        </Modal>
      )}
      {confirm && confirm !== 'reset' && (
        <Modal title="REPLACE YOUR PROFILE?" onClose={() => setConfirm(null)}>
          <p className="cv-lede">Importing replaces your current Convergence profile with the file, after checking it. Export first if you want a copy.</p>
          <div className="cv-modal-actions">
            <Btn
              v="danger"
              onClick={() => {
                const ok = onImport(confirm.text);
                setConfirm(null);
                setMsg(ok ? 'Profile imported.' : 'That file is not a valid Convergence profile. Nothing was changed.');
              }}
              data-testid="cv-import-yes"
            >
              REPLACE
            </Btn>
            <Btn v="primary" onClick={() => setConfirm(null)} data-pad-default data-pad-cancel>
              CANCEL
            </Btn>
          </div>
        </Modal>
      )}
    </main>
  );
}
