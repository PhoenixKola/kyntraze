/** The Hall of Records: your best finish and most trusted unit, every stored tournament with its team, twelve badges, what you wear, and the save file itself. All numbers derive from stored results. */
import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { ThemedSelect } from '../../ui/ThemedSelect';
import { DIFFICULTIES, DIFFICULTY_INFO, type Difficulty } from '../core/ai';
import {
  BANNERS,
  COSMETIC_NAME,
  CRESTS,
  MILESTONES,
  pageOf,
  stats,
  unlockedArenas,
  unlockedBanners,
  unlockedCrests,
  type Milestone,
  type Progress,
} from '../core/progress';
import { defOf } from '../content/units';
import { ARENAS, type ArenaId } from '../save/save';
import { Portrait, cvArt, unitPainting } from './kit';
import { Act, Page, PageTabs, bg } from './Page';
import { ARENA_INFO, arenaImg } from './Setup';
import { ordinal } from './Standings';
import { Ask, Empty } from '../../ui/Frame';

const DAIS: [string, number][] = [
  ['top_four', 2],
  ['first_win', 1],
  ['first_match', 3],
];
type Tab = 'overview' | 'history' | 'badges' | 'cosmetics' | 'data';
const placeCls = (p: number) => (p === 1 ? 'p1' : p <= 4 ? 'top' : 'low');
interface Peek {
  k: 'arena' | 'banner' | 'crest';
  id: string;
  name: string;
  say: string;
}
export function Records({
  progress,
  unlockAll,
  arena,
  onArena,
  onCosmetic,
  onReset,
  onExport,
  onImport,
  onBack,
}: {
  progress: Progress;
  unlockAll: boolean;
  arena: ArenaId;
  onArena: (a: ArenaId) => void;
  onCosmetic: (k: 'banner' | 'crest', id: string) => void;
  onReset: () => void;
  onExport: () => void;
  onImport: (text: string) => boolean;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<Tab>('overview'),
    [page, setPage] = useState(0),
    [fd, setFd] = useState<Difficulty | 'all'>('all'),
    [fr, setFr] = useState<'all' | 'top4' | 'win'>('all'),
    [confirm, setConfirm] = useState<null | 'reset' | { text: string }>(null),
    [msg, setMsg] = useState(''),
    [peek, setPeek] = useState<Peek | null>(null),
    file = useRef<HTMLInputElement>(null);
  const st = useMemo(() => stats(progress), [progress]),
    hist = useMemo(
      () =>
        progress.history.filter(
          h => (fd === 'all' || h.difficulty === fd) && (fr === 'all' || (fr === 'top4' ? h.place <= 4 : h.place === 1)),
        ),
      [progress.history, fd, fr],
    ),
    pg = pageOf(hist, page);
  const arenas = unlockedArenas(progress.badges, unlockAll),
    banners = unlockedBanners(progress.badges, unlockAll),
    crests = unlockedCrests(progress.badges, unlockAll);
  const look = { arena, banner: progress.banner, crest: progress.crest, ...(peek ? { [peek.k]: peek.id } : {}) };
  const picked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 100_000) {
      setMsg('That file is too large to be a Convergence profile.');
      return;
    }
    f.text()
      .then(t => setConfirm({ text: t }))
      .catch(() => setMsg('The file could not be read.'));
  };
  const fav = st.favoriteHero ?? progress.history.find(h => h.bestUnit)?.bestUnit ?? null,
    form = progress.history.slice(0, 12);
  const crown = (r: Milestone['reward']) => (r.kind === 'arena' ? `${ARENA_INFO[r.id].name} arena` : COSMETIC_NAME[r.id]);
  const tabs = [
    { v: 'overview', label: 'Overview' },
    { v: 'history', label: 'History' },
    { v: 'badges', label: 'Badges', n: `${progress.badges.length}/12` },
    { v: 'cosmetics', label: 'Cosmetics' },
    { v: 'data', label: 'Save file' },
  ] as const;
  return (
    <Page
      testId="cv-records"
      label="Records"
      className={`cm-hall ${tab}`}
      title="Hall of Records"
      scene={cvArt('records/hall.webp')}
      onBack={onBack}
      backId="cv-records-back"
      middle={
        <PageTabs<Tab>
          value={tab}
          onChange={t => {
            setTab(t);
            setMsg('');
          }}
          label="Records sections"
          tabs={tabs}
        />
      }
    >
      <div className="cm-body" role="tabpanel" aria-labelledby={`cv-tab-${tab}`}>
        {tab === 'overview' &&
          (progress.played === 0 ? (
            <div className="cm-dais" data-testid="cv-rec-empty">
              <ol aria-label="First milestones">
                {DAIS.map(([id, step]) => {
                  const m = MILESTONES.find(x => x.id === id)!;
                  return (
                    <li key={id} className={`s${step}`}>
                      <img src={cvArt(`badges/b${m.icon}.webp`)} alt="" />
                      <b>{m.name}</b>
                      <small>{m.text}</small>
                      <i aria-hidden="true" />
                    </li>
                  );
                })}
              </ol>
              <h2>Your place is waiting</h2>
              <p>Your finishes, your best team and your first badges appear here after your first tournament.</p>
            </div>
          ) : (
            <div className="cm-over">
              <section className="cm-feats">
                <div className="top">
                  <b>{st.best ? ordinal(st.best) : '–'}</b>
                  <span>
                    Best finish
                    <small>
                      in <em data-testid="cv-rec-played">{st.played}</em> {st.played === 1 ? 'tournament' : 'tournaments'}
                    </small>
                  </span>
                </div>
                <dl>
                  <div>
                    <dt>Won</dt>
                    <dd>{st.wins}</dd>
                  </div>
                  <div>
                    <dt>Top four</dt>
                    <dd>{st.top4}</dd>
                  </div>
                  <div>
                    <dt>Average place</dt>
                    <dd>{st.avgPlace ?? '–'}</dd>
                  </div>
                  <div>
                    <dt>Damage dealt</dt>
                    <dd>{st.totalDamage.toLocaleString('en-US')}</dd>
                  </div>
                </dl>
                <h2>Latest finishes</h2>
                <ol className="cm-form" aria-label="Latest finishes, newest first">
                  {form.map((h, i) => (
                    <li
                      key={h.id}
                      className={placeCls(h.place)}
                      style={{ '--i': i } as CSSProperties}
                      title={`${ordinal(h.place)}, ${DIFFICULTY_INFO[h.difficulty].name}`}
                    >
                      {h.place}
                    </li>
                  ))}
                </ol>
                <h2>Against each strength</h2>
                <ul className="cm-versus">
                  {DIFFICULTIES.map(d => (
                    <li key={d} className={st.byDiff[d] ? '' : 'none'}>
                      <b>{DIFFICULTY_INFO[d].name}</b>
                      <span>{st.byDiff[d] ? `${st.byDiff[d].n} played, best ${ordinal(st.byDiff[d].best)}` : 'Not played yet'}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="cm-fav" aria-label="How you play" style={fav ? bg(unitPainting(fav)) : undefined}>
                <div>
                  <small>{st.favoriteHero ? 'Your most trusted hero' : 'Your strongest unit'}</small>
                  <h2>{fav ? defOf(fav).name : 'No favourite yet'}</h2>
                  <p>
                    {st.favoriteTrait ? (
                      <>
                        Your teams lean on <b>{st.favoriteTrait}</b>.{' '}
                      </>
                    ) : null}
                    {st.noHeroRuns
                      ? `${st.noHeroRuns} ${st.noHeroRuns === 1 ? 'tournament' : 'tournaments'} finished without a hero.`
                      : 'You have always fielded a hero.'}
                  </p>
                </div>
              </section>
            </div>
          ))}
        {tab === 'history' && (
          <div className="cm-log">
            <div role="group" className="cm-filters" aria-label="History filters">
              <label>
                Strength
                <ThemedSelect
                  label="Difficulty"
                  value={fd}
                  onChange={v => {
                    setFd(v as Difficulty | 'all');
                    setPage(0);
                  }}
                  testId="cv-hist-diff"
                  options={[
                    { value: 'all', label: 'All' },
                    ...DIFFICULTIES.map(d => ({ value: d as string, label: DIFFICULTY_INFO[d].name })),
                  ]}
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
              <span data-testid="cv-hist-count">
                {hist.length} match{hist.length === 1 ? '' : 'es'}
              </span>
              {pg.pages > 1 && (
                <nav aria-label="History pages">
                  <Act onClick={() => setPage(pg.page - 1)} why={pg.page === 0 ? 'First page' : undefined}>
                    Newer
                  </Act>
                  <span>
                    {pg.page + 1} of {pg.pages}
                  </span>
                  <Act onClick={() => setPage(pg.page + 1)} why={pg.page >= pg.pages - 1 ? 'Last page' : undefined}>
                    Older
                  </Act>
                </nav>
              )}
            </div>
            {hist.length === 0 ? (
              <Empty
                title={progress.history.length ? 'No matches fit these filters' : 'No matches recorded'}
                ghosts={[1, 2, 3].map(i => <i key={i} />)}
              >
                {progress.history.length ? 'Clear a filter to see them again.' : 'Finish a tournament to start your history.'}
              </Empty>
            ) : (
              <ol data-testid="cv-hist">
                {pg.items.map((h, i) => (
                  <li key={h.id} className={placeCls(h.place)} style={{ '--i': i } as CSSProperties}>
                    <b className="place">{ordinal(h.place)}</b>
                    <span className="when">
                      <b>{DIFFICULTY_INFO[h.difficulty].name}</b>
                      <small>
                        {new Date(h.ts).toLocaleDateString()}, {h.rounds} rounds{h.short && ', short'}
                      </small>
                    </span>
                    <span className="team">
                      {h.field.slice(0, 8).map((d, n) => (
                        <Portrait key={n} def={d} />
                      ))}
                    </span>
                    <span className="sum">
                      <b>
                        {h.wins} won, {h.losses} lost
                      </b>
                      <small>
                        {h.topTrait === 'none' ? 'No trait' : h.topTrait.split(':')[0]}, {h.integrity} Integrity left
                      </small>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
        {tab === 'badges' && (
          <ul className="cm-badges">
            {MILESTONES.map((m, i) => {
              const got = progress.badges.includes(m.id);
              return (
                <li key={m.id} className={got ? 'got' : ''} style={{ '--i': i } as CSSProperties} data-testid={`cv-badge-${m.id}`}>
                  <img src={cvArt(`badges/b${m.icon}.webp`)} alt="" />
                  <b>{m.name}</b>
                  <span>{m.text}</span>
                  <small>
                    {got ? 'You have the' : 'Gives the'} {crown(m.reward)}
                  </small>
                </li>
              );
            })}
          </ul>
        )}
        {tab === 'cosmetics' && (
          <div className="cm-dress">
            <section className="show" aria-label="How it looks" style={bg(cvArt(`board/${look.arena}.webp`))}>
              {look.banner !== 'none' && <img className="flag" key={look.banner} src={cvArt(`cosmetics/${look.banner}.webp`)} alt="" />}
              {look.crest !== 'none' && <img className="seal" key={look.crest} src={cvArt(`cosmetics/${look.crest}.webp`)} alt="" />}
              <p>
                <b>{peek ? peek.name : ARENA_INFO[arena].name}</b>
                {peek ? peek.say : 'What you take into every tournament'}
              </p>
            </section>
            <div className="rack">
              <section>
                <h2>Arena</h2>
                <ul className="boards">
                  {ARENAS.map(a => {
                    const ok = arenas.includes(a),
                      m = MILESTONES.find(x => x.reward.kind === 'arena' && x.reward.id === a),
                      eye = () =>
                        setPeek({ k: 'arena', id: a, name: ARENA_INFO[a].name, say: ok ? ARENA_INFO[a].blurb : `Locked. ${m?.text}` });
                    return (
                      <li key={a}>
                        <button
                          type="button"
                          className={`${arena === a ? 'on' : ''} ${ok ? '' : 'locked'}`}
                          aria-pressed={arena === a}
                          aria-disabled={!ok || undefined}
                          onClick={() => ok && onArena(a)}
                          onFocus={eye}
                          onPointerEnter={eye}
                          onPointerLeave={() => setPeek(null)}
                          onBlur={() => setPeek(null)}
                          data-testid={`cv-rec-arena-${a}`}
                          aria-label={`${ARENA_INFO[a].name}${ok ? '' : `, locked: ${m?.text}`}`}
                        >
                          <i style={bg(arenaImg(a))} />
                          <b>{ARENA_INFO[a].name}</b>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
              {(['banner', 'crest'] as const).map(k => (
                <section key={k}>
                  <h2>{k === 'banner' ? 'Banner' : 'Crest'}</h2>
                  <ul>
                    {['none', ...(k === 'banner' ? BANNERS : CRESTS)].map(id => {
                      const ok = (k === 'banner' ? banners : crests).includes(id),
                        m = MILESTONES.find(x => x.reward.id === id),
                        short = COSMETIC_NAME[id].replace(/ (Banner|Crest)$/, ''),
                        eye = () =>
                          setPeek({
                            k,
                            id,
                            name: id === 'none' ? `No ${k}` : COSMETIC_NAME[id],
                            say: ok ? (progress[k] === id ? 'In use' : 'Press to use it') : `Locked. ${m?.text}`,
                          });
                      return (
                        <li key={id}>
                          <button
                            type="button"
                            className={`${progress[k] === id ? 'on' : ''} ${ok ? '' : 'locked'}`}
                            aria-pressed={progress[k] === id}
                            aria-disabled={!ok || undefined}
                            onClick={() => ok && onCosmetic(k, id)}
                            onFocus={eye}
                            onPointerEnter={eye}
                            onPointerLeave={() => setPeek(null)}
                            onBlur={() => setPeek(null)}
                            data-testid={`cv-cos-${id}`}
                            aria-label={`${COSMETIC_NAME[id]}${ok ? '' : `, locked: ${m?.text}`}`}
                          >
                            {id === 'none' ? <i className="none" /> : <img src={cvArt(`cosmetics/${id}.webp`)} alt="" />}
                            <b>{short}</b>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        )}
        {tab === 'data' && (
          <div className="cm-save">
            <h2>Your Convergence save</h2>
            <p>
              Records, lessons, cosmetics and settings of this game live on this device only. The other games keep their own. A tournament
              cannot be picked up again after a reload.
            </p>
            <ul>
              <li>
                <div>
                  <b>Keep a copy</b>
                  <span>Saves everything to a file you can store or move to another device.</span>
                </div>
                <Act onClick={onExport} data-testid="cv-export">
                  Export
                </Act>
              </li>
              <li>
                <div>
                  <b>Bring a copy back</b>
                  <span>Replaces this save with an exported file. The file is checked first.</span>
                </div>
                <Act onClick={() => file.current?.click()} data-testid="cv-import">
                  Import
                </Act>
                <input ref={file} type="file" accept="application/json,.json" hidden onChange={picked} data-testid="cv-import-file" />
              </li>
              <li>
                <div>
                  <b>Start over</b>
                  <span>Erases the Convergence save on this device. It cannot be undone.</span>
                </div>
                <Act className="danger" onClick={() => setConfirm('reset')} data-testid="cv-reset">
                  Erase
                </Act>
              </li>
            </ul>
            {msg && (
              <p className="msg" role="status" data-testid="cv-data-msg">
                {msg}
              </p>
            )}
          </div>
        )}
      </div>
      {confirm === 'reset' && (
        <Ask
          title="Erase your Convergence profile?"
          yes="Erase it"
          no="Keep it"
          yesTestId="cv-reset-yes"
          onNo={() => setConfirm(null)}
          onYes={() => {
            onReset();
            setConfirm(null);
            setMsg('Convergence profile reset.');
          }}
        >
          Records, lesson progress, cosmetics and settings of this game are erased on this device. The other games are not touched. This
          cannot be undone.
        </Ask>
      )}
      {confirm && confirm !== 'reset' && (
        <Ask
          title="Replace your profile?"
          yes="Replace it"
          no="Cancel"
          yesTestId="cv-import-yes"
          onNo={() => setConfirm(null)}
          onYes={() => {
            const ok = onImport(confirm.text);
            setConfirm(null);
            setMsg(ok ? 'Profile imported.' : 'That file is not a valid Convergence profile. Nothing was changed.');
          }}
        >
          The file takes the place of your current Convergence profile once it has been checked. Export first if you want to keep a copy.
        </Ask>
      )}
    </Page>
  );
}
