import { useMemo, useState } from 'react';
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
import { branchArt, legendArt, outfitArt, relicArt, ultArt } from '../../b22/artIcons';
import { Card, Chip, Frame, Panel, Tabs } from './b29/Kit';
import { StoryPanel } from './StoryPanel';
import { STORY, type StoryBeat } from '../../b22/story';
import { CHRONICLES, CHRONICLE_BY_ID, chronicleDone, chronicleLock, sceneUnlocked, type ChronicleId } from '../../b31/chronicles';
const FORM_PIC: Partial<Record<string, string>> = { flarebound: 'ui/kit/crest-f1.webp', cometheart: 'ui/kit/crest-f2.webp', stillfire: 'ui/kit/crest-f3.webp', riftbound: 'art/b22/vex_riftbound.png', voidheart_exile: 'art/b22/vex_voidheart.png', crimson_ascendant: 'ui/heroes/ren-portrait-f1.webp', azure_sovereign: 'ui/heroes/sora-portrait-f1.webp', ashen_eclipse: 'ui/heroes/ren-portrait-f2.webp', eventide_seraph: 'ui/heroes/sora-portrait-f2.webp', astral_dominion: 'ui/heroes/astra-portrait-f1.webp', singularity_empress: 'ui/heroes/astra-portrait-f2.webp' };
const MODE_TITLE: Record<string, string> = { classic: 'Classic', endless: 'Endless', fracture_expedition: 'Fracture Expedition', odyssey: 'Fracture Odyssey', rival_hunt: 'Rival Hunt', boss_rush: 'Boss Rush', daily_challenge: 'Daily Challenge', weekly_challenge: 'Weekly Challenge', vex_trial: 'Trial of the Oathbroken', campaign: 'Campaign' };
const hide = (e: React.SyntheticEvent<HTMLImageElement>) => { e.currentTarget.style.display = 'none'; };
const Ic = ({ n, big }: { n: string; big?: boolean }) => <img className={big ? 'ar-pic' : 'arv-ico'} src={`${ASSET_BASE}art/b22/${n}.png`} alt="" draggable={false} onError={hide}/>;

type Tab = 'story' | 'chronicles' | 'mastery' | 'cosmetics' | 'codex' | 'records' | 'boards';
type Codex = 'relics' | 'branches' | 'recipes' | 'bosses' | 'ults';
interface Props { save: SaveV1; onBack: () => void; onSave: (b: B22Save) => void }
const TABS: [Tab, string][] = [['story', 'STORY'], ['chronicles', 'CHRONICLES'], ['mastery', 'MASTERY'], ['cosmetics', 'OUTFITS & CRESTS'], ['codex', 'CODEX'], ['records', 'RECORDS'], ['boards', 'BOARDS']];
const TITLE: Record<Tab, string> = { story: 'TRIAL OF THE OATHBROKEN', chronicles: 'FRACTURE CHRONICLES', mastery: 'MASTERY', cosmetics: 'OUTFITS & CRESTS', codex: 'CODEX', records: 'LOCAL RECORDS', boards: 'CHALLENGE BOARDS' };
/** Archives: everything B22 adds that is not a run: eleven mastery paths (33 milestones), outfits with real unlock conditions, a codex of relics / branches / recipes / bosses / pair attacks, local records by mode, and the leaderboard status (LOCAL unless a server verified it). */
export function ArchivesScreen({ save, onBack, onSave }: Props) {
  const [tab, setTab] = useState<Tab>('mastery'); const [replay, setReplay] = useState<StoryBeat | null>(null); const b22 = save.b22 ?? blankB22();
  const [form, setForm] = useState<(typeof FORM_KEYS)[number]>(FORM_KEYS[0]); const [cx, setCx] = useState<Codex>('relics');
  const heroWins = useMemo(() => Object.fromEntries(HERO_IDS.map(h => [h, save.meta.heroes[h]?.wins ?? 0])), [save]);
  const have = (id: string) => b22.owned.includes(id);
  const total = MILESTONES.length, earned = MILESTONES.filter(m => b22.mastery[m.id]).length;
  const formDone = (f: string) => MILESTONES.filter(m => m.form === f && b22.mastery[m.id]).length;
  const equipBtn = (id: string, ok: boolean, on: boolean, run: () => void, locked = 'LOCKED') => <button type="button" className={`ar-equip ${on ? 'on' : ''}`} disabled={!ok} data-testid={`equip-${id}`} onClick={run}>{ok ? (on ? 'EQUIPPED · REMOVE' : 'EQUIP') : locked}</button>;
  return (
    <Frame
      testId="archives"
      className="ar"
      eyebrow="THE ARCHIVE LIBRARY"
      title={TITLE[tab].charAt(0) + TITLE[tab].slice(1).toLowerCase()}
      bg="art/menu/library.webp"
      lit
      onBack={onBack}
      hints={[
        { key: 'ENTER', pad: 'A', label: 'SELECT' },
        { key: 'TAB', pad: 'D-PAD', label: 'NAVIGATE' },
        { key: 'ESC', pad: 'B', label: 'BACK' },
      ]}
      right={
        <span
          className={`ar-total ${earned >= total ? 'full' : ''}`}
          role="img"
          aria-label={`${earned} of ${total} mastery milestones`}
          style={{ '--p': `${Math.round((earned / Math.max(1, total)) * 100)}%` } as React.CSSProperties}
        >
          <span className="arv-ring" aria-hidden="true">
            <b>{earned}</b>
            <small>/{total}</small>
          </span>
          <span className="arv-tl" aria-hidden="true">
            <em>Mastery</em>
            <small>Milestones</small>
          </span>
        </span>
      }
    >
      <div className="ar-col">
        <div className="b29-tabs arv-tabs" role="tablist">
          {TABS.map(([k, n]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              className={`b29-tab ${tab === k ? 'on' : ''}`}
              data-testid={`arc-${k}`}
              onClick={() => setTab(k)}
            >
              <img className="tab-ico" src={`${ASSET_BASE}ui/icons/tab_${k}.png`} alt="" draggable={false} />
              {n}
            </button>
          ))}
        </div>
        <section className="ar-body">
          {tab === 'story' && (
            <div className="b29-scroll ar-scroll">
              <div className="ar-story">
                {STORY.map(c => {
                  const open = c.n === 1 || (b22.story.done as number[]).includes(c.n - 1),
                    done = (b22.story.done as number[]).includes(c.n);
                  return (
                    <Panel key={c.n} className={`ar-chapter ${done ? 'done' : open ? '' : 'locked'}`}>
                      <div className="ar-chead">
                        <span className="ar-num">{done ? '✓' : open ? c.n : '🔒'}</span>
                        <div>
                          <b>{c.name}</b>
                          <Chip tone={done ? 'gold' : open ? 'teal' : 'mute'}>{done ? 'COMPLETE' : open ? 'AVAILABLE' : 'LOCKED'}</Chip>
                        </div>
                      </div>
                      {open ? (
                        <div className="ar-btns">
                          <button type="button" className="ar-equip" data-testid={`replay-intro-${c.n}`} onClick={() => setReplay(c.intro)}>
                            REPLAY OPENING
                          </button>
                          <button type="button" className="ar-equip" disabled={!done} data-testid={`replay-outro-${c.n}`} onClick={() => setReplay(c.outro)}>
                            REPLAY ENDING
                          </button>
                        </div>
                      ) : (
                        <small>Finish the previous chapter to unlock.</small>
                      )}
                    </Panel>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'chronicles' &&
            (() => {
              const pg = { chronicles: b22.chronicles, story: { done: b22.story.done as number[] } },
                got = CHRONICLES.filter(c => chronicleDone(pg, c.id)).length;
              const play = (id: ChronicleId, part: 'intro' | 'outro') => {
                const sid = `${id}.${part}`;
                if (!b22.chronicles.seen.includes(sid)) onSave({ ...b22, chronicles: { ...b22.chronicles, seen: [...b22.chronicles.seen, sid] } });
                setReplay(CHRONICLE_BY_ID[id][part]);
              };
              return (
                <div className="b29-scroll ar-scroll" data-testid="archives-chronicles">
                  <p className="ar-wide ar-note">
                    <b>
                      {got}/{CHRONICLES.length}
                    </b>{' '}
                    chapters finished. Scenes you have not played stay sealed; lore appears when a chapter is complete.
                  </p>
                  <div className="ar-list">
                    {CHRONICLES.map(c => {
                      const done = chronicleDone(pg, c.id),
                        lock = chronicleLock(pg, c.id);
                      return (
                        <Panel key={c.id} className={`ar-entry-card ${done ? '' : 'dim'}`} data-testid={`arch-chron-${c.id}`}>
                          <div className="ar-chead">
                            <span className="ar-num">{done ? '✓' : lock ? '🔒' : '▶'}</span>
                            <div>
                              <b>{lock && !done ? 'SEALED CHAPTER' : c.name}</b>
                              <Chip tone={done ? 'gold' : lock ? 'mute' : 'teal'}>{c.kicker}</Chip>
                            </div>
                          </div>
                          {done ? (
                            <p className="ar-lore">
                              <b>{c.lore.title}.</b> {c.lore.text}
                            </p>
                          ) : (
                            <small>{lock ?? c.objective}</small>
                          )}
                          <div className="ar-btns">
                            {(['intro', 'outro'] as const).map(p => (
                              <button
                                key={p}
                                type="button"
                                className="ar-equip"
                                disabled={!sceneUnlocked(pg, c.id, p)}
                                data-testid={`arch-scene-${c.id}-${p}`}
                                onClick={() => play(c.id, p)}
                              >
                                {p === 'intro' ? 'OPENING' : 'ENDING'}
                              </button>
                            ))}
                          </div>
                        </Panel>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          {tab === 'mastery' && (
            <div className="arv-split">
              <div className="b29-scroll ar-rail" role="list" aria-label="Mastery paths">
                {FORM_KEYS.map(f => {
                  const n = formDone(f),
                    master = !!b22.mastery[`${f}.master`];
                  return (
                    <Card key={f} on={form === f} accent={FORM_INFO[f].accent} onClick={() => setForm(f)} className="ar-form">
                      <img
                        className={`ar-crest ${master ? 'earned' : ''}`}
                        src={`${ASSET_BASE}ui/crests/crest_${f}.png`}
                        alt=""
                        draggable={false}
                        data-testid={`crest-art-${f}`}
                        onError={hide}
                      />
                      <span className="ar-ftxt">
                        <b>{FORM_INFO[f].name.toUpperCase()}</b>
                        <small>{FORM_INFO[f].hero.toUpperCase()}</small>
                        <i className="ar-bar">
                          <u style={{ width: `${(n / 3) * 100}%` }} />
                        </i>
                      </span>
                      <em className="arv-count">{n}/3</em>
                    </Card>
                  );
                })}
              </div>
              <Panel className="ar-detail" style={{ '--acc': FORM_INFO[form].accent } as React.CSSProperties}>
                <div className="ar-dhead">
                  {FORM_PIC[form] && <img className="arv-hero" src={`${ASSET_BASE}${FORM_PIC[form]}`} alt="" draggable={false} onError={hide} />}
                  <div>
                    <b>{FORM_INFO[form].name.toUpperCase()}</b>
                    <small>
                      {FORM_INFO[form].hero.toUpperCase()} · {formDone(form)}/3 MILESTONES
                    </small>
                    <i className="ar-bar big">
                      <u style={{ width: `${(formDone(form) / 3) * 100}%` }} />
                    </i>
                  </div>
                </div>
                <div className="b29-scroll ar-ms">
                  {MILESTONES.filter(m => m.form === form).map((m, i) => {
                    const done = !!b22.mastery[m.id];
                    return (
                      <div key={m.id} className={`ar-milestone ${done ? 'done' : ''}`} data-testid={`ms-${m.id}`}>
                        <span className="ar-node">{done ? '✓' : i + 1}</span>
                        <div>
                          <b>
                            {m.tier.toUpperCase()} · {m.name}
                          </b>
                          <p>{m.blurb}</p>
                          <Chip tone={done ? 'gold' : 'mute'}>
                            {done ? 'OWNED' : 'REWARD'} · {m.reward.label}
                          </Chip>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Panel>
            </div>
          )}

          {tab === 'cosmetics' && (
            <div className="b29-scroll ar-scroll">
              <div className="ar-grid">
                {OUTFITS.map(o => {
                  const ok = outfitUnlocked(o, { heroWins, b22 }),
                    on = b22.equipped.outfit[o.hero] === o.id;
                  return (
                    <Panel
                      key={o.id}
                      className={`ar-outfit ${ok ? '' : 'locked'} ${on ? 'on' : ''}`}
                      style={{ '--acc': o.palette.secondary } as React.CSSProperties}
                    >
                      <Ic n={outfitArt(o.id)} big />
                      <div className="ar-oname">
                        <b>{o.name.toUpperCase()}</b>
                        <Chip tone={ok ? 'teal' : 'mute'}>{o.hero.toUpperCase()}</Chip>
                      </div>
                      <p>{o.blurb}</p>
                      <small>{o.silhouette}</small>
                      <small className={ok ? 'ok' : 'warn'}>{ok ? 'Unlocked' : 'Locked: ' + describeUnlock(o.unlock)}</small>
                      <div className="swatches">
                        {[o.palette.primary, o.palette.secondary, o.palette.glow].map(c => (
                          <i key={c} style={{ background: c }} />
                        ))}
                      </div>
                      {equipBtn(o.id, ok, on, () => onSave(equipOutfit(b22, o.hero, on ? null : o.id, { heroWins })))}
                    </Panel>
                  );
                })}
                <Panel title="EDGE DETAILS" className="ar-wide" data-testid="edge-details">
                  <small>
                    Cosmetic only. A detail changes how your transformation's outline flows; the form keeps its colour and gains no power. Earned finishers play
                    on their own on boss and elite kills in that form.
                  </small>
                  <div className="ar-edges">
                    {FORM_KEYS.map(f => {
                      const id = `aura_detail_${f}`,
                        own = have(id),
                        on = b22.equipped.aura[f] === id,
                        key = Object.keys(CONTOUR_FORM).find(k => CONTOUR_FORM[k] === f)!,
                        pal = AURA_DETAIL[key],
                        hex = (v: number[]) => `rgb(${v.map(x => Math.round(x * 255)).join(',')})`;
                      return (
                        <div key={id} className={`ar-edge ${own ? '' : 'locked'}`}>
                          <b>{FORM_INFO[f].name}</b>
                          <small>{MILESTONES.find(m => m.reward.id === id)!.reward.label}</small>
                          <span
                            className="edge-prev"
                            aria-hidden
                            style={{ background: `linear-gradient(90deg, ${hex(pal.c1)}, ${hex(pal.c2)}, ${hex(pal.c3)}, ${hex(pal.c2)}, ${hex(pal.c1)})` }}
                          />
                          {equipBtn(id, own, on, () => onSave(equipAura(b22, f, !on)))}
                        </div>
                      );
                    })}
                  </div>
                </Panel>
                <Panel title="CRESTS & REWARDS" className="ar-wide" data-testid="crests">
                  <div className="ar-crests">
                    {COSMETICS.map(c => {
                      const own = have(c.id),
                        isCrest = c.kind === 'crest' || c.kind === 'crest_mode',
                        on = b22.equipped.crest === c.id;
                      return (
                        <div key={c.id} className={`ar-crow ${own ? 'own' : ''}`}>
                          {c.kind === 'crest' && (
                            <img
                              className={`ar-cmini ${own ? '' : 'locked'}`}
                              src={`${ASSET_BASE}ui/crests/${c.id}_s.png`}
                              alt=""
                              draggable={false}
                              onError={hide}
                            />
                          )}
                          <span>
                            <b>{c.name}</b>
                            <small>
                              {own ? '✓ ' : '○ '}
                              {c.source}
                            </small>
                          </span>
                          {isCrest && own && equipBtn(c.id, true, on, () => onSave(equipB22Crest(b22, on ? null : c.id)))}
                        </div>
                      );
                    })}
                  </div>
                </Panel>
              </div>
            </div>
          )}

          {tab === 'codex' && (
            <div className="ar-codex">
              <Tabs
                value={cx}
                onChange={setCx}
                testPrefix="cx"
                tabs={[
                  { id: 'relics', label: 'RELICS', badge: `${b22.seen.relics.length}/${RELICS.length}` },
                  { id: 'branches', label: 'BRANCHES', badge: `${b22.seen.branches.length}/${BRANCHES.length}` },
                  { id: 'recipes', label: 'RECIPES', badge: `${b22.seen.legends.length}/${LEGENDARIES.length}` },
                  { id: 'bosses', label: 'BOSSES', badge: `${b22.seen.bosses.length}/${BOSS_KINDS.length}` },
                  { id: 'ults', label: 'ULTIMATES & PAIRS' },
                ]}
              />
              <div className="b29-scroll ar-scroll">
                <div className="ar-list">
                  {cx === 'relics' &&
                    RELICS.map(r => {
                      const s = b22.seen.relics.includes(r.id);
                      return (
                        <div key={r.id} className={`ar-entry ${s ? '' : 'dim'}`}>
                          <Ic n={relicArt(r.id)} />
                          <span>
                            <b>
                              {s ? r.name : '???'} <Chip tone="mute">{r.realm}</Chip>
                            </b>
                            <small>{s ? `${r.trigger}. ${r.effect}` : 'Found through Expedition shrines, wave rewards and bosses.'}</small>
                          </span>
                        </div>
                      );
                    })}
                  {cx === 'branches' &&
                    BRANCHES.map(b => {
                      const s = b22.seen.branches.includes(b.id);
                      return (
                        <div key={b.id} className={`ar-entry ${s ? '' : 'dim'}`}>
                          <Ic n={branchArt(b.id)} />
                          <span>
                            <b>
                              {b.hero.toUpperCase()} {b.slot.toUpperCase()} · {b.name} <Chip tone="mute">{b.skill}</Chip>
                            </b>
                            <small>
                              {b.gain} {b.cost}
                            </small>
                          </span>
                        </div>
                      );
                    })}
                  {cx === 'recipes' &&
                    LEGENDARIES.map(l => {
                      const s = b22.seen.legends.includes(l.id);
                      return (
                        <div key={l.id} className={`ar-entry ${s ? '' : 'dim'}`}>
                          <Ic n={legendArt(l.id)} />
                          <span>
                            <b>
                              {l.name} <Chip tone="gold">{l.hero.toUpperCase()}</Chip>
                              {!s && <Chip tone="mute">NOT FORGED YET</Chip>}
                            </b>
                            <small>
                              Needs {l.needs.map(n => `${UPGRADE_BY_ID[n.id].name} ×${n.stacks}`).join(' + ')}. {l.effect}
                            </small>
                          </span>
                        </div>
                      );
                    })}
                  {cx === 'bosses' &&
                    BOSS_KINDS.map(k => {
                      const s = b22.seen.bosses.includes(k);
                      return (
                        <div key={k} className={`ar-entry ${s ? '' : 'dim'}`}>
                          <img
                            className={`arv-ico ar-boss ${s ? '' : 'sil'}`}
                            src={`${ASSET_BASE}art/tactics/chip/${k}.webp`}
                            alt=""
                            draggable={false}
                            data-testid={`cx-boss-art-${k}`}
                            onError={hide}
                          />
                          <span>
                            <b>
                              {s ? BOSSES[k].name : '???'} {!s && <Chip tone="mute">UNRECORDED</Chip>}
                            </b>
                            <small>{s ? BOSSES[k].title : 'Defeat it in Fracture Rush to record it.'}</small>
                          </span>
                        </div>
                      );
                    })}
                  {cx === 'ults' && (
                    <>
                      {Object.values(ULTIMATES).map(u => (
                        <div key={u.id} className="ar-entry">
                          <Ic n={ultArt(u.hero)} />
                          <span>
                            <b>
                              {u.name} <Chip tone="gold">{u.hero.toUpperCase()}</Chip>
                            </b>
                            <small>{u.blurb}</small>
                          </span>
                        </div>
                      ))}
                      {PAIRS.map(p => (
                        <div key={p.id} className="ar-entry">
                          <span className="arv-ico ar-duo" aria-hidden="true" style={{ '--c1': p.colors[0], '--c2': p.colors[1] } as React.CSSProperties}>
                            <i>{p.heroes[0][0].toUpperCase()}</i>
                            <i>{p.heroes[1][0].toUpperCase()}</i>
                          </span>
                          <span>
                            <b>
                              {p.name} <Chip tone="teal">{p.heroes.join(' + ').toUpperCase()}</Chip>
                            </b>
                            <small>
                              {p.setup} {p.payoff}
                            </small>
                          </span>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'records' && (
            <div className="b29-scroll ar-scroll">
              <Panel className="ar-wide arv-records">
                {(() => {
                  const rows = Object.entries(b22.records).sort((x, y) => y[1].bestScore - x[1].bestScore),
                    runs = rows.reduce((n, [, r]) => n + r.runs, 0),
                    wins = rows.reduce((n, [, r]) => n + r.wins, 0);
                  if (!rows.length)
                    return (
                      <div className="arv-none">
                        <img src={`${ASSET_BASE}ui/icons/tab_records.png`} alt="" draggable={false} />
                        <b>No runs filed yet</b>
                        <span>Finish a run in any mode and its best score, time and wins are kept here.</span>
                      </div>
                    );
                  return (
                    <>
                      <div className="arv-sum">
                        {(
                          [
                            [runs, 'Runs filed'],
                            [wins, 'Victories'],
                            [rows[0][1].bestScore.toLocaleString(), 'Top score'],
                            [rows.length, 'Record lines'],
                          ] as const
                        ).map(([v, l]) => (
                          <div key={l}>
                            <em>{v}</em>
                            <small>{l}</small>
                          </div>
                        ))}
                      </div>
                      <div className="arv-head" aria-hidden="true">
                        <span />
                        <span>Run</span>
                        <span>Best score</span>
                        <span>Best time</span>
                        <span>Wins</span>
                        <span>Kills</span>
                        <span>Cycle</span>
                      </div>
                      <ol className="arv-board">
                        {rows.map(([k, r], i) => {
                          const [mode, hero, arena, party] = k.split('|'),
                            wr = r.runs ? r.wins / r.runs : 0;
                          return (
                            <li key={k} className={`arv-row ${i === 0 ? 'top' : ''}`}>
                              <span className="arv-rank">{i + 1}</span>
                              <span className="arv-run">
                                <span className="arv-medal">
                                  <img src={`${ASSET_BASE}art/menu/mode-${mode}.webp`} alt="" draggable={false} onError={hide} />
                                  <img
                                    className="arv-face"
                                    src={hero === 'kai' ? `${ASSET_BASE}ui/kai-portrait-base.png` : `${ASSET_BASE}ui/heroes/${hero}-portrait-base.webp`}
                                    alt=""
                                    draggable={false}
                                    onError={hide}
                                  />
                                </span>
                                <span className="arv-name">
                                  <b>{MODE_TITLE[mode] ?? mode.replace(/_/g, ' ')}</b>
                                  <small>
                                    {hero.charAt(0).toUpperCase() + hero.slice(1)} · {(ARENAS as Record<string, { name: string }>)[arena]?.name ?? arena}
                                    <i className={`arv-party ${party === '2' ? 'duo' : ''}`}>{party === '2' ? 'Co-op' : 'Solo'}</i>
                                  </small>
                                </span>
                              </span>
                              <span className="arv-cell best">
                                <em>{r.bestScore.toLocaleString()}</em>
                              </span>
                              <span className="arv-cell">
                                <em>
                                  {Math.floor(r.bestSeconds / 60)}:{String(r.bestSeconds % 60).padStart(2, '0')}
                                </em>
                              </span>
                              <span className="arv-cell">
                                <em>
                                  {r.wins}
                                  <u>/{r.runs}</u>
                                </em>
                                <i className="arv-wr">
                                  <b style={{ width: `${Math.round(wr * 100)}%` }} />
                                </i>
                              </span>
                              <span className="arv-cell">
                                <em>{r.bestKills ? r.bestKills.toLocaleString() : '—'}</em>
                              </span>
                              <span className="arv-cell">
                                <em>{r.bestCycle || '—'}</em>
                              </span>
                            </li>
                          );
                        })}
                      </ol>
                    </>
                  );
                })()}
                <small className="arv-foot">Kept per mode, hero, arena and party size, so different rules never mix.</small>
              </Panel>
            </div>
          )}

          {tab === 'boards' && (
            <div className="b29-scroll ar-scroll">
              <Panel className="ar-wide">
                {Object.entries(b22.challenges)
                  .sort((a, b) => (a[0] < b[0] ? 1 : -1))
                  .slice(0, 20)
                  .map(([id, c]) => (
                    <div key={id} className="arv-rec">
                      <span>
                        <b>{id}</b>
                        <small>{c.attempts} attempts</small>
                      </span>
                      <span className="arv-stats">
                        <i>
                          <em>{c.best.toLocaleString()}</em>BEST
                        </i>
                        <Chip tone={c.done ? 'gold' : 'mute'}>{c.done ? 'COMPLETED' : 'NOT COMPLETED'}</Chip>
                        <Chip>LOCAL</Chip>
                      </span>
                    </div>
                  ))}
                {Object.keys(b22.challenges).length === 0 && <p className="arv-empty">No challenge attempts yet.</p>}
                <small>
                  LOCAL = measured on this device only. A score is SERVER-VERIFIED only when a game server simulated the run:{' '}
                  {b22.server.url
                    ? `configured server: ${b22.server.url}`
                    : 'no server configured. Friends filters need an account service that is not connected.'}
                </small>
              </Panel>
            </div>
          )}
        </section>
      </div>
      {replay && <StoryPanel beat={replay} onDone={() => setReplay(null)} />}
    </Frame>
  );
}
function describeUnlock(u: (typeof OUTFITS)[number]['unlock']): string {
  switch (u.kind) { case 'wins': return `win ${u.n} runs with ${u.hero.toUpperCase()}`; case 'boss': return `defeat ${u.boss.replace(/_/g, ' ')}`; case 'mastery': return `earn mastery ${u.milestone}`; case 'mode': return `win a ${u.mode.replace(/_/g, ' ')} run`; case 'story': return "finish the Trial of the Oathbroken"; default: return 'always'; }
}
