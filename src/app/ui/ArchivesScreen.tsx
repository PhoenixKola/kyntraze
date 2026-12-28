import { heroFace, heroPainting } from '../../presentation/forms/heroArt';
import { capital } from '../../core/format';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { SaveV1 } from '../../sim/SaveSystem';
import { MILESTONES, FORM_KEYS, FORM_INFO, ULTIMATES } from '../../b22/mastery';
import { OUTFITS, COSMETICS } from '../../b22/cosmetics';
import { RELICS } from '../../b22/relics';
import { BRANCHES } from '../../b22/branches';
import { LEGENDARIES } from '../../b22/legendary';
import { PAIRS } from '../../b22/pairs';
import { BOSSES } from '../../content/bosses';
import { BOSS_KINDS } from '../../content/enemies';
import { HERO_IDS } from '../../content/heroes';
import { UPGRADE_BY_ID } from '../../content/upgrades';
import { blankB22, equipAura, equipB22Crest, equipOutfit, outfitUnlocked, type B22Save } from '../../b22/save';
import { AURA_DETAIL, CONTOUR_FORM } from '../../presentation/rush/edgePalette';
import { ASSET_BASE } from '../assetBase';
import { ARENAS } from '../../content/arenas';
import { branchArt, legendArt, outfitArt, relicArt, ultIcon } from '../../b22/artIcons';
import { Frame, nice } from './b29/Kit';
import { FORMS, formIdOf } from '../../presentation/forms/forms';
import { chronicleArt } from './ChroniclesScreen';
import '../archives.css';
import { StoryPanel } from './StoryPanel';
import { LastRuns } from './LastRuns';
import { MODE_TITLE } from './modeTitle';
import { STORY, type StoryBeat } from '../../b22/story';
import { CHRONICLES, CHRONICLE_BY_ID, chronicleDone, chronicleLock, sceneUnlocked, type ChronicleId } from '../../b31/chronicles';
const hide = (e: React.SyntheticEvent<HTMLImageElement>) => {
  e.currentTarget.style.display = 'none';
};
const Ic = ({ n }: { n: string }) => <img src={`${ASSET_BASE}art/b22/${n}.png`} alt="" draggable={false} onError={hide} />;
const stageOf = (f: (typeof FORM_KEYS)[number]) => FORM_KEYS.filter(k => FORM_INFO[k].hero === FORM_INFO[f].hero).indexOf(f) + 1;

type Tab = 'story' | 'chronicles' | 'mastery' | 'cosmetics' | 'codex' | 'records' | 'boards';
type Codex = 'relics' | 'branches' | 'recipes' | 'bosses' | 'ults';
interface Props {
  save: SaveV1;
  onBack: () => void;
  onSave: (b: B22Save) => void;
}
const TABS: [Tab, string, string][] = [
  ['mastery', 'Mastery', 'Mastery'],
  ['cosmetics', 'Outfits and crests', 'Outfits and crests'],
  ['chronicles', 'Chronicles', 'Fracture Chronicles'],
  ['story', 'Trial', 'Trial of the Oathbroken'],
  ['codex', 'Codex', 'Codex'],
  ['records', 'Records', 'Local records'],
  ['boards', 'Boards', 'Challenge boards'],
];
/** Archives: everything B22 adds that is not a run: eleven mastery paths (33 milestones), outfits with real unlock conditions, a codex of relics / branches / recipes / bosses / pair attacks, local records by mode, and the leaderboard status (LOCAL unless a server verified it). */
export function ArchivesScreen({ save, onBack, onSave }: Props) {
  const [tab, setTab] = useState<Tab>('mastery');
  const [replay, setReplay] = useState<StoryBeat | null>(null);
  const b22 = save.b22 ?? blankB22();
  const [form, setForm] = useState<(typeof FORM_KEYS)[number]>(FORM_KEYS[0]);
  const [cx, setCx] = useState<Codex>('relics');
  const [last, setLast] = useState(false);
  const heroWins = useMemo(() => Object.fromEntries(HERO_IDS.map(h => [h, save.meta.heroes[h]?.wins ?? 0])), [save]);
  const have = (id: string) => b22.owned.includes(id);
  const total = MILESTONES.length,
    earned = MILESTONES.filter(m => b22.mastery[m.id]).length;
  const formDone = (f: string) => MILESTONES.filter(m => m.form === f && b22.mastery[m.id]).length;
  const rows = Object.entries(b22.records).sort((x, y) => y[1].bestScore - x[1].bestScore);
  const equipBtn = (id: string, ok: boolean, on: boolean, run: () => void) => (
    <button
      type="button"
      className={`b29-quiet ${on ? 'on' : ''}`}
      disabled={!ok}
      data-testid={`equip-${id}`}
      onClick={run}
      aria-label={ok ? (on ? 'Equipped, remove' : 'Equip') : 'Locked'}
    >
      {ok ? (on ? 'Equipped' : 'Equip') : 'Locked'}
    </button>
  );
  const seen = b22.seen,
    info = FORM_INFO[form],
    art = heroPainting(info.hero, stageOf(form)),
    line = FORMS[formIdOf(info.hero, stageOf(form)) ?? 'kai1'].line;
  const pg = { chronicles: b22.chronicles, story: { done: b22.story.done as number[] } };
  const play = (id: ChronicleId, part: 'intro' | 'outro') => {
    const sid = `${id}.${part}`;
    if (!b22.chronicles.seen.includes(sid)) onSave({ ...b22, chronicles: { ...b22.chronicles, seen: [...b22.chronicles.seen, sid] } });
    setReplay(CHRONICLE_BY_ID[id][part]);
  };
  const entry = (key: string, known: boolean, pic: ReactNode, name: string, tag: string, text: string) => (
    <li key={key} className={known ? '' : 'dim'}>
      <span className="lib-ic" aria-hidden="true">
        {pic}
      </span>
      <div>
        <b>{name}</b>
        {tag && <em>{tag}</em>}
        <p>{text}</p>
      </div>
    </li>
  );
  return (
    <Frame
      testId="archives"
      className={`lib at-${tab}`}
      eyebrow="The archive library"
      title={TABS.find(t => t[0] === tab)![2]}
      bg="art/menu/library.webp"
      lit
      onBack={onBack}
      right={
        <p className="lib-total" role="img" aria-label={`${earned} of ${total} mastery milestones`}>
          <b>{earned}</b> of {total} milestones
        </p>
      }
    >
      <div className="lib-tabs" role="tablist">
        {TABS.map(([k, n]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={tab === k ? 'on' : ''}
            data-testid={`arc-${k}`}
            onClick={() => setTab(k)}
          >
            {n}
          </button>
        ))}
      </div>
      <section className="lib-pane" key={tab}>
        {tab === 'mastery' && (
          <>
            <ul className="lib-forms" aria-label="Mastery paths">
              {FORM_KEYS.map(f => (
                <li key={f}>
                  <button
                    type="button"
                    className={form === f ? 'on' : ''}
                    aria-pressed={form === f}
                    style={{ '--c': FORM_INFO[f].accent } as CSSProperties}
                    onClick={() => setForm(f)}
                  >
                    <img
                      className={b22.mastery[`${f}.master`] ? '' : 'dim'}
                      src={`${ASSET_BASE}ui/crests/crest_${f}_s.png`}
                      alt=""
                      draggable={false}
                      data-testid={`crest-art-${f}`}
                      onError={hide}
                    />
                    <span>
                      <b>{FORM_INFO[f].name}</b>
                      <small>{nice(FORM_INFO[f].hero)}</small>
                    </span>
                    <i role="img" aria-label={`${formDone(f)} of 3`}>
                      {[0, 1, 2].map(n => (
                        <u key={n} className={n < formDone(f) ? 'on' : ''} />
                      ))}
                    </i>
                  </button>
                </li>
              ))}
            </ul>
            <div className="lib-path" key={form} style={{ '--c': info.accent } as CSSProperties}>
              {art && <img className="lib-art" src={art.src} alt="" draggable={false} />}
              <header>
                <p>{nice(info.hero)}</p>
                <h3>{info.name}</h3>
                <small>{line}</small>
              </header>
              <ol>
                {MILESTONES.filter(m => m.form === form).map((m, i) => (
                  <li key={m.id} className={b22.mastery[m.id] ? 'done' : ''} data-testid={`ms-${m.id}`}>
                    <i aria-hidden="true">{b22.mastery[m.id] ? '✓' : i + 1}</i>
                    <div>
                      <small>{capital(m.tier)}</small>
                      <b>{m.name}</b>
                      <p>{m.blurb}</p>
                      <em>
                        {b22.mastery[m.id] ? 'Yours' : 'Reward'}: {m.reward.label}
                      </em>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}
        {tab === 'cosmetics' && (
          <div className="lib-scroll">
            <ul className="lib-outfits">
              {OUTFITS.map(o => {
                const ok = outfitUnlocked(o, { heroWins, b22 }),
                  on = b22.equipped.outfit[o.hero] === o.id;
                return (
                  <li
                    key={o.id}
                    className={`${ok ? '' : 'locked'} ${on ? 'on' : ''}`}
                    style={{ '--c': o.palette.secondary } as CSSProperties}
                  >
                    <Ic n={outfitArt(o.id)} />
                    <div>
                      <small>{nice(o.hero)}</small>
                      <b>{o.name}</b>
                      <p>{o.blurb}</p>
                      {!ok && <em>{capital(describeUnlock(o.unlock))}</em>}
                      <span className="lib-dye" aria-hidden="true">
                        {[o.palette.primary, o.palette.secondary, o.palette.glow].map(c => (
                          <i key={c} style={{ background: c }} />
                        ))}
                      </span>
                      {equipBtn(o.id, ok, on, () => onSave(equipOutfit(b22, o.hero, on ? null : o.id, { heroWins })))}
                    </div>
                  </li>
                );
              })}
            </ul>
            <section data-testid="edge-details">
              <h3>Edge details</h3>
              <p>
                A detail changes how the outline of a transformation flows. It is cosmetic only. Earned finishers play on their own on boss
                and elite kills in that form.
              </p>
              <ul className="lib-edges">
                {FORM_KEYS.map(f => {
                  const id = `aura_detail_${f}`,
                    own = have(id),
                    on = b22.equipped.aura[f] === id,
                    pal = AURA_DETAIL[Object.keys(CONTOUR_FORM).find(k => CONTOUR_FORM[k] === f)!],
                    hex = (v: number[]) => `rgb(${v.map(x => Math.round(x * 255)).join(',')})`;
                  return (
                    <li key={id} className={own ? '' : 'locked'}>
                      <i
                        aria-hidden="true"
                        style={{
                          background: `linear-gradient(90deg, ${hex(pal.c1)}, ${hex(pal.c2)}, ${hex(pal.c3)}, ${hex(pal.c2)}, ${hex(pal.c1)})`,
                        }}
                      />
                      <span>
                        <b>{FORM_INFO[f].name}</b>
                        <small>{MILESTONES.find(m => m.reward.id === id)!.reward.label}</small>
                      </span>
                      {equipBtn(id, own, on, () => onSave(equipAura(b22, f, !on)))}
                    </li>
                  );
                })}
              </ul>
            </section>
            <section data-testid="crests">
              <h3>Crests and rewards</h3>
              <ul className="lib-crests">
                {COSMETICS.map(c => {
                  const own = have(c.id),
                    isCrest = c.kind === 'crest' || c.kind === 'crest_mode',
                    on = b22.equipped.crest === c.id;
                  return (
                    <li key={c.id} className={own ? '' : 'locked'}>
                      <span className="lib-ic" aria-hidden="true">
                        {c.kind === 'crest' ? (
                          <img src={`${ASSET_BASE}ui/crests/${c.id}_s.png`} alt="" draggable={false} onError={hide} />
                        ) : (
                          <u>{own ? '✓' : ''}</u>
                        )}
                      </span>
                      <span>
                        <b>{c.name}</b>
                        <small>{c.source}</small>
                      </span>
                      {isCrest && own && equipBtn(c.id, true, on, () => onSave(equipB22Crest(b22, on ? null : c.id)))}
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        )}
        {tab === 'chronicles' && (
          <div className="lib-scroll" data-testid="archives-chronicles">
            <ul className="lib-lore">
              {CHRONICLES.map(c => {
                const done = chronicleDone(pg, c.id),
                  lock = chronicleLock(pg, c.id);
                return (
                  <li key={c.id} className={done ? '' : lock ? 'locked' : 'open'} data-testid={`arch-chron-${c.id}`}>
                    <img src={chronicleArt(c.art, true)} alt="" draggable={false} />
                    <div>
                      <small>{c.hero ? `${nice(c.hero)}, chapter ${c.n}` : 'The finale'}</small>
                      <b>{lock && !done ? 'Sealed chapter' : c.name}</b>
                      <p>{done ? c.lore.text : (lock ?? c.objective)}</p>
                      <span>
                        {(['intro', 'outro'] as const).map(p => (
                          <button
                            key={p}
                            type="button"
                            className="b29-quiet"
                            disabled={!sceneUnlocked(pg, c.id, p)}
                            data-testid={`arch-scene-${c.id}-${p}`}
                            onClick={() => play(c.id, p)}
                          >
                            {p === 'intro' ? 'Opening' : 'Ending'}
                          </button>
                        ))}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {tab === 'story' && (
          <ul className="lib-trial">
            {STORY.map(c => {
              const done = (b22.story.done as number[]).includes(c.n),
                open = c.n === 1 || (b22.story.done as number[]).includes(c.n - 1);
              return (
                <li key={c.n} className={done ? 'done' : open ? '' : 'locked'}>
                  <img src={`${ASSET_BASE}art/b22/story_${c.n}.jpg`} alt="" draggable={false} onError={hide} />
                  <small>Chapter {c.n}</small>
                  <b>{c.name}</b>
                  <p>{done ? 'Finished' : open ? 'Ready to fight' : 'Finish the chapter before it first'}</p>
                  {open && (
                    <span>
                      <button type="button" className="b29-quiet" data-testid={`replay-intro-${c.n}`} onClick={() => setReplay(c.intro)}>
                        Opening scene
                      </button>
                      <button
                        type="button"
                        className="b29-quiet"
                        disabled={!done}
                        data-testid={`replay-outro-${c.n}`}
                        onClick={() => setReplay(c.outro)}
                      >
                        Ending scene
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {tab === 'codex' && (
          <>
            <div className="lib-tabs lib-subtabs" role="tablist" aria-label="Codex pages">
              {(
                [
                  ['relics', 'Relics', seen.relics.length, RELICS.length],
                  ['branches', 'Branches', seen.branches.length, BRANCHES.length],
                  ['recipes', 'Recipes', seen.legends.length, LEGENDARIES.length],
                  ['bosses', 'Bosses', seen.bosses.length, BOSS_KINDS.length],
                  ['ults', 'Ultimates and pairs', 0, 0],
                ] as const
              ).map(([k, n, got, of]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={cx === k}
                  className={cx === k ? 'on' : ''}
                  data-testid={`cx-${k}`}
                  onClick={() => setCx(k)}
                >
                  {n}
                  {of > 0 && (
                    <em>
                      {got}/{of}
                    </em>
                  )}
                </button>
              ))}
            </div>
            <div className="lib-scroll" key={cx}>
              <ul className="lib-codex">
                {cx === 'relics' &&
                  RELICS.map(r => {
                    const s = seen.relics.includes(r.id);
                    return entry(
                      r.id,
                      s,
                      <Ic n={relicArt(r.id)} />,
                      s ? r.name : 'Not found yet',
                      ARENAS[r.realm].name,
                      s ? `${r.trigger}. ${r.effect}` : 'Found through Expedition shrines, wave rewards and bosses.',
                    );
                  })}
                {cx === 'branches' &&
                  BRANCHES.map(b =>
                    entry(
                      b.id,
                      seen.branches.includes(b.id),
                      <Ic n={branchArt(b.id)} />,
                      b.name,
                      `${nice(b.hero)}, ${b.slot.toUpperCase()}: ${b.skill}`,
                      `${b.gain} ${b.cost}`,
                    ),
                  )}
                {cx === 'recipes' &&
                  LEGENDARIES.map(l => {
                    const s = seen.legends.includes(l.id);
                    return entry(
                      l.id,
                      s,
                      <Ic n={legendArt(l.id)} />,
                      l.name,
                      `${nice(l.hero)}${s ? '' : ', not forged yet'}`,
                      `Needs ${l.needs.map(n => `${nice(UPGRADE_BY_ID[n.id].name)} ×${n.stacks}`).join(' and ')}. ${l.effect}`,
                    );
                  })}
                {cx === 'bosses' &&
                  BOSS_KINDS.map(k => {
                    const s = seen.bosses.includes(k);
                    return entry(
                      k,
                      s,
                      <img
                        src={`${ASSET_BASE}art/tactics/chip/${k}.webp`}
                        alt=""
                        draggable={false}
                        data-testid={`cx-boss-art-${k}`}
                        onError={hide}
                      />,
                      s ? BOSSES[k].name : 'Not met yet',
                      '',
                      s ? BOSSES[k].title : 'Defeat it in Fracture Rush to record it.',
                    );
                  })}
                {cx === 'ults' &&
                  Object.values(ULTIMATES).map(u =>
                    entry(
                      u.id,
                      true,
                      <img src={`${ASSET_BASE}${ultIcon(u.hero)}`} alt="" draggable={false} onError={hide} />,
                      u.name,
                      nice(u.hero),
                      u.blurb,
                    ),
                  )}
                {cx === 'ults' &&
                  PAIRS.map(p =>
                    entry(
                      p.id,
                      true,
                      <span className="lib-pair">
                        {p.heroes.map(h => (
                          <img key={h} src={heroFace(h)} alt="" draggable={false} onError={hide} />
                        ))}
                      </span>,
                      p.name,
                      p.heroes.map(nice).join(' and '),
                      `${p.setup} ${p.payoff}`,
                    ),
                  )}
              </ul>
            </div>
          </>
        )}
        {tab === 'records' &&
          (rows.length === 0 ? (
            <div className="lib-none">
              <b>No runs filed yet</b>
              <p>Finish a run in any mode and its best score, time and wins are kept here.</p>
            </div>
          ) : (
            <>
              {!!b22.log?.length && (
                <div className="lib-tabs lib-subtabs" role="tablist" aria-label="Record pages">
                  {([false, true] as const).map(v => (
                    <button
                      key={String(v)}
                      type="button"
                      role="tab"
                      aria-selected={last === v}
                      className={last === v ? 'on' : ''}
                      onClick={() => setLast(v)}
                      data-testid={v ? 'rec-last' : 'rec-best'}
                    >
                      {v ? 'Last runs' : 'Best'}
                    </button>
                  ))}
                </div>
              )}
              {last && b22.log?.length ? (
                <LastRuns log={b22.log} />
              ) : (
                <>
                  <dl className="lib-sum">
                    {(
                      [
                        [rows.reduce((n, [, r]) => n + r.runs, 0), 'Runs filed'],
                        [rows.reduce((n, [, r]) => n + r.wins, 0), 'Victories'],
                        [rows[0][1].bestScore.toLocaleString(), 'Top score'],
                        [rows.length, 'Record lines'],
                      ] as const
                    ).map(([v, l]) => (
                      <div key={l}>
                        <dt>{l}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="lib-scroll">
                    <table className="lib-board">
                      <thead>
                        <tr>
                          <th colSpan={2}>Run</th>
                          <th>Best score</th>
                          <th>Best time</th>
                          <th>Wins</th>
                          <th>Kills</th>
                          <th>Cycle</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map(([k, r]) => {
                          const [mode, hero, arena, party] = k.split('|');
                          return (
                            <tr key={k}>
                              <td className="face">
                                <img src={heroFace(hero)} alt="" draggable={false} onError={hide} />
                              </td>
                              <td className="run">
                                <b>{MODE_TITLE[mode] ?? capital(mode.replace(/_/g, ' '))}</b>
                                <small>
                                  {nice(hero)}
                                  {party === '2' ? ' in co-op' : ''} · {(ARENAS as Record<string, { name: string }>)[arena]?.name ?? arena}
                                </small>
                              </td>
                              <td className="best">{r.bestScore.toLocaleString()}</td>
                              <td>
                                {Math.floor(r.bestSeconds / 60)}:{String(r.bestSeconds % 60).padStart(2, '0')}
                              </td>
                              <td>
                                {r.wins} of {r.runs}
                              </td>
                              <td>{r.bestKills ? r.bestKills.toLocaleString() : '–'}</td>
                              <td>{r.bestCycle || '–'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <p className="lib-foot">Kept per mode, hero, arena and party size, so different rules never mix.</p>
                </>
              )}
            </>
          ))}
        {tab === 'boards' && (
          <>
            {Object.keys(b22.challenges).length === 0 ? (
              <div className="lib-none">
                <b>No challenge attempts yet</b>
                <p>Play a daily or weekly challenge and your best score stands here.</p>
              </div>
            ) : (
              <div className="lib-scroll">
                <table className="lib-board">
                  <thead>
                    <tr>
                      <th>Challenge</th>
                      <th>Best score</th>
                      <th>Attempts</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(b22.challenges)
                      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
                      .slice(0, 20)
                      .map(([id, c]) => (
                        <tr key={id}>
                          <td className="run">
                            <b>{id}</b>
                          </td>
                          <td className="best">{c.best.toLocaleString()}</td>
                          <td>{c.attempts}</td>
                          <td>{c.done ? 'Completed' : 'Not yet'}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="lib-foot">
              These scores were measured on this device. A score is verified only when a game server simulated the run
              {b22.server.url ? `; the server in use is ${b22.server.url}.` : ', and no server is set.'}
            </p>
          </>
        )}
      </section>
      {replay && <StoryPanel beat={replay} onDone={() => setReplay(null)} />}
    </Frame>
  );
}
function describeUnlock(u: (typeof OUTFITS)[number]['unlock']): string {
  switch (u.kind) {
    case 'wins':
      return `win ${u.n} runs with ${nice(u.hero)}`;
    case 'boss':
      return `defeat ${BOSSES[u.boss as keyof typeof BOSSES].name}`;
    case 'mastery':
      return `earn ${MILESTONES.find(m => m.id === u.milestone)?.name ?? 'its milestone'} in Mastery`;
    case 'mode':
      return `win a ${u.mode.replace(/_/g, ' ')} run`;
    case 'story':
      return 'finish the Trial of the Oathbroken';
    default:
      return 'always';
  }
}
