/** Party and storage: the chosen creature's painting fills the page; the team and storage stand on one sheet, its strengths and techniques on the other. Care, evolution, rename, favourite, lock and a safe release. */
import { Ask } from '../../ui/Frame';
import { useMemo, useState, type ButtonHTMLAttributes } from 'react';
import { type Creature, AFFINITIES, type Affinity } from '../core/types';
import { SPECIES_BY_ID } from '../content/species';
import { MOVE } from '../content/moves';
import { ZONE_BY_ID } from '../content/campaign';
import { ITEM } from '../content/items';
import {
  STORAGE_MAX,
  TEAM_MAX,
  addBond,
  bondTier,
  canRelease,
  equipMove,
  evolutionReady,
  moveToStorage,
  moveToTeam,
  release,
  shareBerry,
  swapTeamStorage,
  wearCharm,
  type Journal,
} from '../core/progress';
import { healPlan, healTeam, sortStorage, type StorageOrder } from '../core/care';
import { maxHp, statsFor, xpToNext, LEVEL_CAP } from '../core/stats';
import { AffIcon, AFF_NAME, Bar, Btn, CreatureImg, Icon, Modal, RareMark, evoSceneUrl, nameOf, paintingUrl, type IconId } from './kit';
import { Act, Page, affVar, walk } from './Page';
import { SwapChoice, TeachChoice } from './PartyChoices';
import { CharmChoice, Nature } from './Nature';
import { ROLE_SAY, STAT_NAMES } from './words';
import { sfx } from '../presentation/audio';

const ORDERS: readonly (readonly [StorageOrder, string])[] = [
  ['new', 'Newest'],
  ['level', 'Level'],
  ['bond', 'Bond'],
  ['name', 'Name'],
];
const TALENT: Record<string, string> = {
  fracture: 'Shatters cracked stone. Your ambushes hit the stance twice as hard.',
  mistguide: 'Reads fog. Wild creatures notice you later.',
  trailsight: 'Follows hidden trails. Shows tracks and what hides in the grass.',
  wade: 'Crosses shallows. Pursuers give up sooner.',
  glide: 'Crosses wind gaps. You walk faster.',
  lumen: 'Lights dark alcoves. Rare colours show themselves twice as often.',
};
function Do({
  icon,
  label,
  on,
  tone = '',
  why,
  onClick,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconId; label: string; on?: boolean; tone?: string; why?: string }) {
  return (
    <button
      type="button"
      {...p}
      className={`bm-do ${tone} ${on ? 'on' : ''}`}
      aria-pressed={on}
      aria-disabled={why ? true : undefined}
      data-why={why}
      title={why}
      onClick={e => {
        if (!why) onClick?.(e);
      }}
    >
      <i>
        <Icon n={icon} size={22} />
      </i>
      <span>{label}</span>
    </button>
  );
}
export function Party({
  journal,
  edit,
  onClose,
  onEvolve,
}: {
  journal: Journal;
  edit: (fn: (j: Journal) => void) => void;
  onClose: () => void;
  onEvolve: (uid: string) => void;
}) {
  const all = useMemo(() => [...journal.team, ...journal.storage], [journal]);
  const [sel, setSel] = useState<string>(journal.team[0]?.uid ?? ''),
    [aff, setAff] = useState<Affinity | null>(null),
    [confirm, setConfirm] = useState(false),
    [rename, setRename] = useState(false),
    [nick, setNick] = useState(''),
    [order, setOrder] = useState<StorageOrder>('new'),
    [find, setFind] = useState(''),
    [swap, setSwap] = useState(false),
    [learn, setLearn] = useState<string | null>(null),
    [sheet, setSheet] = useState<'moves' | 'nature'>('moves'),
    [charm, setCharm] = useState(false);
  const c = all.find(x => x.uid === sel) ?? journal.team[0],
    sp = c ? SPECIES_BY_ID[c.species] : null,
    inTeam = !!c && journal.team.some(x => x.uid === c.uid),
    art = c && !c.rare ? paintingUrl(c.species) : null,
    storage = sortStorage(journal.storage, order, find).filter(x => !aff || SPECIES_BY_ID[x.species].aff === aff),
    { count } = healPlan(journal),
    doses = (['seed', 'draught', 'tonic'] as const).filter(k => count[k] > 0);
  const swapOut = (out: string) => {
    edit(j => {
      swapTeamStorage(j, out, sel);
    });
    setSwap(false);
  };
  const mut = (fn: (c: Creature, j: Journal) => void) =>
    edit(j => {
      const t = [...j.team, ...j.storage].find(x => x.uid === sel);
      if (t) fn(t, j);
    });
  const slot = (x: Creature, team: boolean) => (
    <button
      key={x.uid}
      type="button"
      className={`${sel === x.uid ? 'on' : ''} ${x.hp <= 0 ? 'down' : ''}`}
      style={affVar(x.species)}
      aria-pressed={sel === x.uid}
      onClick={() => {
        setSel(x.uid);
        sfx('ui');
      }}
      data-testid={`slot-${x.uid}`}
      aria-label={`${nameOf(x)} level ${x.level}`}
    >
      <CreatureImg id={x.species} rare={x.rare} />
      <span>
        <b>{nameOf(x).replace(/,.*| Echo$/, '')}</b>
        <small>
          <i>Level</i> {x.level}
          {x.rare && <RareMark />}
          {x.fav && <Icon n="star" size={14} />}
          {x.lock && <Icon n="lock" size={14} />}
        </small>
      </span>
      {team && <Bar value={x.hp} max={maxHp(x)} kind="hp" />}
      {evolutionReady(x, journal.zone) && <i className="up" title="Ready to evolve" />}
    </button>
  );
  const give = (it: 'tonic' | 'draught') =>
    edit(j => {
      const t = [...j.team, ...j.storage].find(x => x.uid === c.uid)!;
      j.items[it]--;
      if (j.items[it] <= 0) delete j.items[it];
      t.hp = Math.min(maxHp(t), t.hp + Math.floor((maxHp(t) * (ITEM[it].amount ?? 0)) / 100));
      addBond(t, 1);
    });
  const from =
    c &&
    (c.caught === 'starter'
      ? 'Your first partner'
      : c.caught === 'trial'
        ? 'Won in a trial'
        : c.caught === 'gift'
          ? 'A gift'
          : `Bound in ${ZONE_BY_ID[c.caught as keyof typeof ZONE_BY_ID]?.name ?? c.caught}`);
  return (
    <Page
      testId="bs-party"
      title="Party"
      sub={`Team ${journal.team.length} of ${TEAM_MAX} · Storage ${journal.storage.length} of ${STORAGE_MAX}${
        journal.waiting.length ? ` · ${journal.waiting.length} waiting for room` : ''
      }`}
      scene={art ?? (sp ? evoSceneUrl(sp.aff) : '')}
      onBack={onClose}
      backId="party-close"
      className={`bm-party ${art ? 'own' : ''}`}
    >
      {c && !art && <CreatureImg key={c.species} id={c.species} rare={c.rare} className="bm-star" />}
      <section className="bm-paper bm-roster" aria-label="Team and storage" onKeyDown={walk}>
        <div className="team">
          {journal.team.map(x => slot(x, true))}
          {Array.from({ length: TEAM_MAX - journal.team.length }, (_, i) => (
            <span key={i} className="none">
              Free place
            </span>
          ))}
        </div>
        {doses.length > 0 && (
          <button
            type="button"
            className="bm-mend"
            onClick={() => {
              edit(healTeam);
              sfx('heal');
            }}
            data-testid="heal-team"
          >
            <Icon n="potion" size={18} />
            <b>Heal team</b>
            <small>uses {doses.map(k => `${count[k]} ${ITEM[k].name}`).join(', ')}</small>
          </button>
        )}
        <div className="bm-sift">
          <b>Storage</b>
          <div role="group" aria-label="Affinity">
            {AFFINITIES.map(a => (
              <button
                key={a}
                type="button"
                aria-pressed={aff === a}
                aria-label={AFF_NAME[a]}
                title={AFF_NAME[a]}
                className={`gem ${aff === a ? 'on' : ''}`}
                onClick={() => setAff(aff === a ? null : a)}
              >
                <AffIcon a={a} size={20} />
              </button>
            ))}
          </div>
        </div>
        {journal.storage.length > 1 && (
          <div className="bm-sift order">
            <input
              type="search"
              value={find}
              maxLength={24}
              onChange={e => setFind(e.target.value)}
              placeholder="Find by name"
              aria-label="Find a stored creature by name"
              data-testid="storage-find"
            />
            <div role="radiogroup" aria-label="Order of the storage">
              {ORDERS.map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={order === v}
                  className={order === v ? 'on' : ''}
                  onClick={() => setOrder(v)}
                  data-testid={`order-${v}`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="store" data-testid="storage">
          {storage.length ? (
            storage.map(x => slot(x, false))
          ) : (
            <p>{journal.storage.length ? 'Nothing here matches.' : 'Creatures beyond four wait here.'}</p>
          )}
        </div>
      </section>
      {c && sp && (
        <>
          <section className="bm-star-of" style={affVar(c.species)} key={c.uid}>
            <h2>
              {nameOf(c)} {c.rare && <RareMark />}
            </h2>
            <p className="kind">
              <AffIcon a={sp.aff} size={20} />
              {AFF_NAME[sp.aff]} · {ROLE_SAY[sp.role]} · {sp.temperament}
            </p>
            {sp.talent && (
              <p className="talent">
                <Icon n="star" size={16} /> {TALENT[sp.talent]}
              </p>
            )}
            <p>{sp.blurb}</p>
            <div className="grow">
              <div>
                <b>Level {c.level}</b>
                <small>{c.level < LEVEL_CAP ? `${c.xp} of ${xpToNext(c.level)} XP` : 'Highest level'}</small>
                <Bar
                  value={c.level < LEVEL_CAP ? c.xp : 1}
                  max={c.level < LEVEL_CAP ? xpToNext(c.level) : 1}
                  kind="xp"
                  label="Experience"
                />
              </div>
              <div>
                <b>Bond {c.bond}</b>
                <small>{bondTier(c.bond) >= 3 ? 'All its gifts are yours' : `Next gift at ${[20, 45, 75][bondTier(c.bond)]}`}</small>
                <Bar value={c.bond} max={100} kind="bond" label="Bond" />
              </div>
            </div>
            {evolutionReady(c, journal.zone) ? (
              <Act main big onClick={() => onEvolve(c.uid)} data-testid="evolve">
                Evolve into {SPECIES_BY_ID[sp.to!].name}
              </Act>
            ) : (
              sp.to &&
              sp.evo && (
                <p className="next">
                  Evolves at level {sp.evo.level}
                  {sp.evo.bond ? ` with Bond ${sp.evo.bond}` : ''}
                  {sp.evo.zone ? ` in ${ZONE_BY_ID[sp.evo.zone].name}` : ''}
                </p>
              )
            )}
            <div className="acts" onKeyDown={walk}>
              {inTeam ? (
                <Do
                  icon="box"
                  label="To storage"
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
                <Do
                  icon="party"
                  label={journal.team.length < TEAM_MAX ? 'Add to team' : 'Swap in'}
                  onClick={() => {
                    if (journal.team.length >= TEAM_MAX) setSwap(true);
                    else
                      edit(j => {
                        moveToTeam(j, c.uid);
                      });
                  }}
                  data-testid="to-team"
                />
              )}
              <Do
                icon="star"
                label="Favourite"
                on={c.fav}
                onClick={() =>
                  mut(x => {
                    x.fav = !x.fav;
                  })
                }
              />
              <Do
                icon="lock"
                label={c.lock ? 'Locked' : 'Lock'}
                on={c.lock}
                onClick={() =>
                  mut(x => {
                    x.lock = !x.lock;
                  })
                }
              />
              <Do
                icon="pen"
                label="Rename"
                onClick={() => {
                  setNick(c.nick);
                  setRename(true);
                }}
              />
              {(journal.items.berry ?? 0) > 0 && (
                <Do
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
                  <Do key={it} icon="potion" label={`${ITEM[it].name} ${journal.items[it]}`} onClick={() => give(it)} />
                ) : null,
              )}
              {(journal.items.seed ?? 0) > 0 && c.hp <= 0 && (
                <Do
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
              <Do
                icon="trash"
                label="Release"
                tone="danger"
                onClick={() => setConfirm(true)}
                why={canRelease(journal, c.uid).ok ? undefined : canRelease(journal, c.uid).why}
                data-testid="release"
              />
            </div>
          </section>
          <section className="bm-paper bm-traits" aria-label="Stats and techniques" style={affVar(c.species)}>
            <header>
              <h3>Strengths</h3>
              <small>{from}</small>
            </header>
            <dl className="bm-ink5">
              {STAT_NAMES.map(([k, n]) => {
                const st = statsFor(sp, c.level),
                  top = statsFor({ ...sp, base: { hp: 110, pow: 110, grd: 110, spi: 110, spd: 110 } }, c.level);
                return (
                  <div key={k}>
                    <dt>{n}</dt>
                    <dd>
                      <i style={{ width: `${Math.min(100, (st[k] / top[k]) * 100)}%` }} />
                    </dd>
                    <dd>{st[k]}</dd>
                  </div>
                );
              })}
            </dl>
            <header className="turn" role="tablist" aria-label="Techniques or nature">
              {(
                [
                  ['moves', 'Techniques'],
                  ['nature', 'Nature'],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={sheet === v}
                  className={sheet === v ? 'on' : ''}
                  onClick={() => setSheet(v)}
                  data-testid={`sheet-${v}`}
                >
                  {l}
                </button>
              ))}
              <small>{sheet === 'moves' ? `${c.moves.length} of 4 in use` : ''}</small>
            </header>
            {sheet === 'nature' ? (
              <Nature c={c} onCharm={() => setCharm(true)} />
            ) : (
              <ul className="bm-know" aria-label="Known techniques" onKeyDown={walk}>
                {[...c.moves, ...c.known.filter(id => !c.moves.includes(id))].map(id => {
                  const m = MOVE[id],
                    eq = c.moves.includes(id);
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        className={eq ? 'on' : ''}
                        aria-pressed={eq}
                        data-testid={`known-${id}`}
                        onClick={() => {
                          if (!eq && c.moves.length >= 4) return setLearn(id);
                          mut(x => {
                            if (!eq) x.moves.push(id);
                            else if (x.moves.length > 1) x.moves = x.moves.filter(y => y !== id);
                          });
                        }}
                      >
                        <AffIcon a={m.aff} size={24} />
                        <span>
                          <b>{m.name}</b>
                          <small>{m.text}</small>
                        </span>
                        <em>
                          {m.cat === 'status' ? 'Support' : m.power}
                          <small>{m.cost} energy</small>
                        </em>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
      {confirm && c && (
        <Ask
          title={`Release ${nameOf(c)}?`}
          yes="Release"
          no="Keep"
          yesTestId="release-confirm"
          onNo={() => setConfirm(false)}
          onYes={() => {
            edit(j => {
              release(j, c.uid);
            });
            setConfirm(false);
            setSel(journal.team[0]?.uid ?? '');
          }}
        >
          It returns to the wild. This cannot be undone.
        </Ask>
      )}
      {charm && c && (
        <CharmChoice
          c={c}
          journal={journal}
          onPick={id => {
            edit(j => {
              wearCharm(j, c.uid, id);
            });
            sfx('ui');
            setCharm(false);
          }}
          onClose={() => setCharm(false)}
        />
      )}
      {swap && c && !inTeam && <SwapChoice c={c} team={journal.team} onPick={swapOut} onClose={() => setSwap(false)} />}
      {learn && c && (
        <TeachChoice
          c={c}
          move={learn}
          onPick={i => {
            mut(x => {
              equipMove(x, i, learn);
            });
            setLearn(null);
          }}
          onClose={() => setLearn(null)}
        />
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
    </Page>
  );
}
