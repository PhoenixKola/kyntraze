/** Party and storage: four team slots, sixty storage slots, creature detail with technique loadout, bond, evolution, care, rename, favourite, lock and a safe release. */
import { useMemo, useState } from 'react';
import type { Creature } from '../core/types';
import { SPECIES_BY_ID } from '../content/species';
import { MOVE } from '../content/moves';
import { ZONE_BY_ID } from '../content/campaign';
import { ITEM } from '../content/items';
import { STORAGE_MAX, TEAM_MAX, addBond, bondTier, canRelease, equipMove, evolutionReady, moveToStorage, moveToTeam, release, shareBerry, swapTeamStorage, type Journal } from '../core/progress';
import { maxHp, statsFor, xpToNext, LEVEL_CAP } from '../core/stats';
import { AFF_COLOR, AffChip, AffIcon, AFF_NAME, Bar, Btn, CreatureImg, Icon, Modal, evoSceneUrl, nameOf, paintingUrl, type IconId } from './kit';
import { AFFINITIES } from '../core/types';
import { sfx } from '../presentation/audio';

const TALENT: Record<string, string> = { fracture: 'Fracture: shatters cracked stone', mistguide: 'Mistguide: reads fog', trailsight: 'Trailsight: follows hidden trails', wade: 'Wade: crosses shallows', glide: 'Glide: crosses wind gaps', lumen: 'Lumen: lights dark alcoves' };
function PA({ icon, label, on, tone, why, className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconId; label: string; on?: boolean; tone?: 'danger'; why?: string }) {
  return <button type="button" {...p} className={`bs-pa ${tone ?? ''} ${on ? 'on' : ''} ${className}`} aria-pressed={on} aria-disabled={why ? true : undefined} title={why ?? p.title} onClick={e => { if (why) { e.preventDefault(); return; } p.onClick?.(e); }}><span className="bs-pa-i"><Icon n={icon} size={18}/></span><span>{label}</span></button>;
}
const STAT_NAME = { hp: 'Health', pow: 'Power', grd: 'Guard', spi: 'Spirit', spd: 'Speed' } as const;
export function Party({ journal, edit, onClose, onEvolve }: { journal: Journal; edit: (fn: (j: Journal) => void) => void; onClose: () => void; onEvolve: (uid: string) => void }) {
  const all = useMemo(() => [...journal.team, ...journal.storage], [journal]);
  const [sel, setSel] = useState<string>(journal.team[0]?.uid ?? ''), [filter, setFilter] = useState<'all' | (typeof AFFINITIES)[number]>('all'), [confirm, setConfirm] = useState(false), [rename, setRename] = useState(false), [nick, setNick] = useState('');
  const c = all.find(x => x.uid === sel) ?? journal.team[0]; const sp = c ? SPECIES_BY_ID[c.species] : null; const inTeam = !!c && journal.team.some(x => x.uid === c.uid);
  const art = c ? paintingUrl(c.species) : null;
  const storage = journal.storage.filter(x => filter === 'all' || SPECIES_BY_ID[x.species].aff === filter);
  const slot = (x: Creature | undefined, i: number, team: boolean) =>
    x ? (
      <button
        key={x.uid}
        type="button"
        className={`bs-slot ${sel === x.uid ? 'on' : ''} ${x.hp <= 0 ? 'down' : ''} ${team ? 'team' : ''}`}
        style={{ ['--aff' as string]: AFF_COLOR[SPECIES_BY_ID[x.species].aff] }}
        onClick={() => {
          setSel(x.uid);
          sfx('ui');
        }}
        data-testid={`slot-${x.uid}`}
        aria-label={`${nameOf(x)} level ${x.level}`}
      >
        <CreatureImg id={x.species} className="mini" />
        <span>
          <b>{nameOf(x)}</b>
          <small>
            Lv {x.level}
            {x.fav ? ' ★' : ''}
            {x.lock ? ' 🔒' : ''}
          </small>
        </span>
        <Bar value={x.hp} max={maxHp(x)} kind="hp" />
        {evolutionReady(x, journal.zone) && (
          <i className="bs-evo-dot" title="Ready to evolve">
            ▲
          </i>
        )}
      </button>
    ) : (
      <div key={`e${i}`} className="bs-slot empty" aria-label="Empty slot">
        <span>Empty</span>
      </div>
    );
  const mut = (fn: (c: Creature, j: Journal) => void) => edit(j => { const t = [...j.team, ...j.storage].find(x => x.uid === sel); if (t) fn(t, j); });
  return (
    <main className="bs-party" data-testid="bs-party">
      {c && sp && (
        <div key={c.species} className={`bs-party-art ${art ? '' : 'scene'}`} aria-hidden>
          <img src={art ?? evoSceneUrl(sp.aff)} alt="" draggable={false} />
          {!art && <CreatureImg id={c.species} />}
        </div>
      )}
      <header className="bs-screen-h">
        <h2>Party &amp; Storage</h2>
        <span className="bs-count">
          Team {journal.team.length}/{TEAM_MAX} · Storage {journal.storage.length}/{STORAGE_MAX}
        </span>
        <Btn v="quiet" onClick={onClose} data-pad-cancel data-testid="party-close">
          Close
        </Btn>
      </header>
      <div className="bs-party-grid">
        <section className="bs-roster" aria-label="Team and storage">
          <div className="bs-slots team">{Array.from({ length: TEAM_MAX }, (_, i) => slot(journal.team[i], i, true))}</div>
          <div className="bs-filter" role="radiogroup" aria-label="Storage filter">
            <button type="button" role="radio" aria-checked={filter === 'all'} className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>
              All
            </button>
            {AFFINITIES.map(a => (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={filter === a}
                className={filter === a ? 'on' : ''}
                onClick={() => setFilter(a)}
                aria-label={AFF_NAME[a]}
              >
                <AffIcon a={a} size={16} />
              </button>
            ))}
          </div>
          <div className="bs-slots store" data-testid="storage">
            {storage.length ? (
              storage.map((x, i) => slot(x, i, false))
            ) : (
              <p className="bs-note">{journal.storage.length ? 'No creature matches this filter.' : 'Bound creatures beyond four wait here.'}</p>
            )}
          </div>
        </section>
        {c && sp ? (
          <>
            <section className="bs-hero">
              <h3>{nameOf(c)}</h3>
              <div className="bs-hero-k">
                <AffChip a={sp.aff} />
                <span className="bs-chip role">{sp.role}</span>
                <span className="bs-chip role">{sp.temperament}</span>
                {sp.talent && <span className="bs-chip role">{TALENT[sp.talent]}</span>}
              </div>
              <p>{sp.blurb}</p>
              <div className="bs-gauges">
                <div>
                  <b>Level {c.level}</b>
                  <small>{c.level < LEVEL_CAP ? `${c.xp}/${xpToNext(c.level)} XP` : 'Level cap'}</small>
                  <Bar value={c.level < LEVEL_CAP ? c.xp : 1} max={c.level < LEVEL_CAP ? xpToNext(c.level) : 1} kind="xp" label="Experience" />
                </div>
                <div>
                  <b>Bond {c.bond}</b>
                  <small>Tier {bondTier(c.bond)}</small>
                  <Bar value={c.bond} max={100} kind="bond" label="Bond" />
                </div>
              </div>
              <div className="bs-detail-acts">
              {(evolutionReady(c, journal.zone) || (sp.to && sp.evo)) && (
                <>
                  {evolutionReady(c, journal.zone) ? (
                    <Btn v="primary" onClick={() => onEvolve(c.uid)} data-testid="evolve">
                      Evolve into {SPECIES_BY_ID[sp.to!].name}
                    </Btn>
                  ) : (
                    <span className="bs-evo-req">
                      Evolves at Lv {sp.evo!.level}
                      {sp.evo!.bond ? `, Bond ${sp.evo!.bond}` : ''}
                      {sp.evo!.zone ? `, in ${sp.evo!.zone}` : ''}
                    </span>
                  )}
                </>
              )}
                  {inTeam ? (
                    <PA
                      icon="box"
                      label="Send to storage"
                      onClick={() =>
                        edit(j => {
                          moveToStorage(j, c.uid);
                        })
                      }
                      why={
                        journal.team.length <= 1
                          ? 'Your team needs at least one creature.'
                          : journal.storage.length >= STORAGE_MAX
                            ? 'Storage is full.'
                            : undefined
                      }
                      data-testid="to-storage"
                    />
                  ) : (
                    <PA
                      icon="party"
                      label={journal.team.length < TEAM_MAX ? 'Add to team' : 'Swap into team'}
                      onClick={() =>
                        edit(j => {
                          if (!moveToTeam(j, c.uid)) {
                            const w = j.team.find(x => x.hp > 0 && x.uid !== c.uid) ?? j.team[0];
                            if (w) swapTeamStorage(j, w.uid, c.uid);
                          }
                        })
                      }
                      data-testid="to-team"
                    />
                  )}
                  <PA
                    icon="star"
                    label="Favourite"
                    on={c.fav}
                    onClick={() =>
                      mut(x => {
                        x.fav = !x.fav;
                      })
                    }
                  />
                  <PA
                    icon="lock"
                    label={c.lock ? 'Locked' : 'Lock'}
                    on={c.lock}
                    onClick={() =>
                      mut(x => {
                        x.lock = !x.lock;
                      })
                    }
                  />
                  <PA
                    icon="pen"
                    label="Rename"
                    onClick={() => {
                      setNick(c.nick);
                      setRename(true);
                    }}
                  />
                  {(journal.items.berry ?? 0) > 0 && (
                    <PA
                      icon="leaf"
                      label="Bond Berry"
                      onClick={() =>
                        edit(j => {
                          shareBerry(j, c.uid);
                        })
                      }
                      why={journal.restBerries >= 5 ? 'Enough treats for this rest.' : undefined}
                    />
                  )}
                  {(['tonic', 'draught'] as const).map(it =>
                    (journal.items[it] ?? 0) > 0 && c.hp < maxHp(c) && c.hp > 0 ? (
                      <PA
                        key={it}
                        icon="potion"
                        label={`${ITEM[it].name} (${journal.items[it]})`}
                        onClick={() =>
                          edit(j => {
                            const t = [...j.team, ...j.storage].find(x => x.uid === c.uid)!;
                            j.items[it]--;
                            if (j.items[it] <= 0) delete j.items[it];
                            t.hp = Math.min(maxHp(t), t.hp + Math.floor((maxHp(t) * (ITEM[it].amount ?? 0)) / 100));
                            addBond(t, 1);
                          })
                        }
                      />
                    ) : null,
                  )}
                  {(journal.items.seed ?? 0) > 0 && c.hp <= 0 && (
                    <PA
                      icon="plus"
                      label="Revive Seed"
                      onClick={() =>
                        edit(j => {
                          const t = [...j.team, ...j.storage].find(x => x.uid === c.uid)!;
                          j.items.seed--;
                          if (j.items.seed <= 0) delete j.items.seed;
                          t.hp = Math.floor(maxHp(t) / 2);
                        })
                      }
                    />
                  )}
                  <PA
                    icon="trash"
                    label="Release"
                    tone="danger"
                    onClick={() => setConfirm(true)}
                    why={canRelease(journal, c.uid).ok ? undefined : canRelease(journal, c.uid).why}
                    data-testid="release"
                  />
            </div>
            </section>
            <section className="bs-detail" aria-label="Stats and techniques">
              <h4>
                Stats <small>{c.caught === 'starter' ? 'Your first partner' : c.caught === 'trial' ? 'Won in a trial' : c.caught === 'gift' ? 'A gift' : `Bound in ${ZONE_BY_ID[c.caught as keyof typeof ZONE_BY_ID]?.name ?? c.caught}`}</small>
              </h4>
              <div className="bs-statlist">
                {(['hp', 'pow', 'grd', 'spi', 'spd'] as const).map(k => (
                  <div key={k}>
                    <small>{STAT_NAME[k]}</small>
                    <Bar value={statsFor(sp, c.level)[k]} max={statsFor({ ...sp, base: { hp: 110, pow: 110, grd: 110, spi: 110, spd: 110 } }, c.level)[k]} kind="bond" label={STAT_NAME[k]} />
                    <b>{statsFor(sp, c.level)[k]}</b>
                  </div>
                ))}
              </div>
              <h4>
                Techniques <small>{c.moves.length} of 4 in use, choose to swap</small>
              </h4>
              <div className="bs-known" role="list" aria-label="Known techniques">
                {[...c.moves, ...c.known.filter(id => !c.moves.includes(id))].map(id => {
                  const m = MOVE[id], eq = c.moves.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      role="listitem"
                      className={`bs-kmove ${eq ? 'eq' : ''}`}
                      style={{ ['--aff' as string]: AFF_COLOR[m.aff as keyof typeof AFF_COLOR] ?? '#9a8660' }}
                      aria-pressed={eq}
                      data-testid={`known-${id}`}
                      onClick={() =>
                        mut(x => {
                          if (eq) {
                            if (x.moves.length > 1) x.moves = x.moves.filter(y => y !== id);
                          } else if (x.moves.length < 4) x.moves.push(id);
                          else equipMove(x, 3, id);
                        })
                      }
                    >
                      <span className="bs-kmove-gem">
                        <AffIcon a={m.aff} size={20} />
                      </span>
                      <span className="bs-kmove-t">
                        <b>
                          {m.name}
                          {m.signature ? ' ✦' : ''}
                        </b>
                        <em>{m.text}</em>
                      </span>
                      <span className="bs-kmove-n">
                        <span>{m.cat === 'status' ? 'Support' : `${m.power} power`}</span>
                        <i>⚡{m.cost}</i>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        ) : null}
      </div>
      {confirm && c && (
        <Modal
          title={`Release ${nameOf(c)}?`}
          onClose={() => setConfirm(false)}
          actions={
            <>
              <Btn onClick={() => setConfirm(false)} data-pad-default>
                Keep
              </Btn>
              <Btn
                v="danger"
                onClick={() => {
                  edit(j => {
                    release(j, c.uid);
                  });
                  setConfirm(false);
                  setSel(journal.team[0]?.uid ?? '');
                }}
                data-testid="release-confirm"
              >
                Release for good
              </Btn>
            </>
          }
        >
          <p>It will return to the wild. This cannot be undone.</p>
        </Modal>
      )}
      {rename && c && (
        <Modal
          title="Rename"
          onClose={() => setRename(false)}
          actions={
            <>
              <Btn onClick={() => setRename(false)}>Cancel</Btn>
              <Btn
                v="primary"
                onClick={() => {
                  mut(x => {
                    x.nick = nick.trim().slice(0, 14);
                  });
                  setRename(false);
                }}
              >
                Save
              </Btn>
            </>
          }
        >
          <input
            className="bs-input"
            value={nick}
            maxLength={14}
            onChange={e => setNick(e.target.value)}
            placeholder={sp?.name}
            aria-label="Nickname"
            data-pad-default
          />
        </Modal>
      )}
    </main>
  );
}
