/** The Field Journal: an open book. Creatures, quests, secrets, the realms as painted maps, and the milestones pressed in as seals. */
import { useState, type CSSProperties } from 'react';
import { SPECIES, SPECIES_BY_ID } from '../content/species';
import { ZONE_BY_ID, ZONE_INFO, wildTable } from '../content/campaign';
import { MILESTONES, QUESTS, SECRETS, type Quest } from '../content/quests';
import { OPPONENTS } from '../content/opponents';
import { questProgress } from '../content/questRules';
import { ITEM } from '../content/items';
import { MOVE } from '../content/moves';
import { completionPct, hasFlag, questState, zoneOpen, chapterOf } from '../core/session';
import { dexCounts, type Journal } from '../core/progress';
import { AFFINITIES, type Affinity, type ZoneId } from '../core/types';
import { statsFor } from '../core/stats';
import { AFF_NAME, AffIcon, Coin, CreatureImg, Painting, RareMark, bArt, creatureUrl } from './kit';
import { Act, Book, Page, Ribbons, affVar, mapOf, pic, walk } from './Page';
import { ROLE_SAY, STAT_NAMES } from './words';
import { Hunts } from './Hunts';
import { HUNTS } from '../content/hunts';
import { huntsWon } from '../core/hunt';

type Tab = 'species' | 'quests' | 'hunts' | 'secrets' | 'atlas' | 'milestones';
const SEALS: Partial<Record<ZoneId, string>> = { canopy: 'seal_canopy', ashen: 'seal_ashen', basin: 'seal_basin', spire: 'seal_spire' };
export function JournalScreen({
  journal: j,
  tab: t0 = 'species',
  onClose,
  onTravel,
}: {
  journal: Journal;
  tab?: Tab;
  onClose: () => void /** absent when no journey is under way */;
  onTravel?: (z: ZoneId) => void;
}) {
  const [tab, setTab] = useState<Tab>(t0),
    cnt = dexCounts(j),
    of = (a: number, b: number) => `${a}/${b}`;
  const tabs = [
    { v: 'species', label: 'Creatures', n: of(cnt.owned, cnt.total) },
    { v: 'quests', label: 'Quests', n: of(QUESTS.filter(q => questState(j, q.id) === 'done').length, QUESTS.length) },
    { v: 'hunts', label: 'Hunts', n: of(huntsWon(j), HUNTS.length) },
    { v: 'secrets', label: 'Secrets', n: of(j.secrets.length, SECRETS.length) },
    { v: 'atlas', label: 'Realms', n: of(ZONE_INFO.filter(z => zoneOpen(j, z.id).open).length, ZONE_INFO.length) },
    { v: 'milestones', label: 'Milestones', n: of(j.milestones.length, MILESTONES.length) },
  ] as const;
  return (
    <Page
      testId="bs-journal"
      title="Field Journal"
      sub={`Keeper ${j.keeper.name}`}
      scene={bArt('key/title.webp')}
      onBack={onClose}
      backId="journal-close"
      className="bm-journal"
      right={
        <dl className="bm-tally">
          <div>
            <dt>seen</dt>
            <dd>{cnt.seen}</dd>
          </div>
          <div>
            <dt>bound</dt>
            <dd>{cnt.owned}</dd>
          </div>
          <div>
            <dt>rare colours</dt>
            <dd>{Object.keys(j.rares).length}</dd>
          </div>
          <div>
            <dt>of the journey</dt>
            <dd>{completionPct(j)}%</dd>
          </div>
        </dl>
      }
    >
      <Ribbons label="Journal sections" value={tab} onChange={setTab} tabs={tabs.map(t => ({ ...t, testId: `tab-${t.v}` }))} />
      {tab === 'species' ? (
        <Species j={j} />
      ) : tab === 'quests' ? (
        <Quests j={j} />
      ) : tab === 'hunts' ? (
        <Hunts j={j} />
      ) : tab === 'secrets' ? (
        <Secrets j={j} />
      ) : tab === 'atlas' ? (
        <Atlas j={j} onTravel={onTravel} />
      ) : (
        <Milestones j={j} />
      )}
    </Page>
  );
}
const SHOW = [
  ['all', 'All'],
  ['owned', 'Bound'],
  ['missing', 'Missing'],
] as const;
function Species({ j }: { j: Journal }) {
  const [sel, setSel] = useState(SPECIES[0].id),
    [aff, setAff] = useState<Affinity | null>(null),
    [only, setOnly] = useState<(typeof SHOW)[number][0]>('all'),
    [hue, setHue] = useState(false);
  const list = SPECIES.filter(s => (!aff || s.aff === aff) && (only === 'all' || (only === 'owned') === !!j.owned[s.id])),
    sp = SPECIES_BY_ID[sel],
    seen = !!j.seen[sel],
    owned = !!j.owned[sel],
    st = statsFor(sp, 25);
  const homes = ZONE_INFO.filter(z => wildTable(z.id).some(e => e.species === sel)),
    line: string[] = [];
  {
    let c = sp;
    while (c.from) c = SPECIES_BY_ID[c.from];
    line.push(c.id);
    while (SPECIES_BY_ID[line[line.length - 1]].to) line.push(SPECIES_BY_ID[line[line.length - 1]].to!);
  }
  const moves = [
    ...sp.learn.map(l => ({ id: l.move, at: `Lv ${l.level}` })),
    ...(sp.signature ? [{ id: sp.signature, at: 'Signature' }] : []),
  ];
  return (
    <Book
      turn="species"
      className="bm-dex"
      left={
        <>
          <div className="bm-sift">
            <div role="radiogroup" aria-label="Which creatures">
              {SHOW.map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={only === v}
                  className={only === v ? 'on' : ''}
                  onClick={() => setOnly(v)}
                >
                  {l}
                </button>
              ))}
            </div>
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
                  <AffIcon a={a} size={22} />
                </button>
              ))}
            </div>
          </div>
          <div className="bm-wall" onKeyDown={walk}>
            {list.map(s => (
              <button
                key={s.id}
                type="button"
                className={`${sel === s.id ? 'on' : ''} ${j.owned[s.id] ? 'own' : j.seen[s.id] ? 'seen' : 'unk'}`}
                style={affVar(s.id)}
                onClick={() => setSel(s.id)}
                aria-pressed={sel === s.id}
                data-testid={`dex-${s.id}`}
                aria-label={j.seen[s.id] ? s.name : 'Unknown creature'}
              >
                <CreatureImg id={s.id} silhouette={!j.seen[s.id]} />
                {j.rares[s.id] && <RareMark title="Met in its rare colour" />}
                <small>{j.seen[s.id] ? s.name : '?'}</small>
              </button>
            ))}
            {!list.length && <p className="none">No creature fits. Try another affinity.</p>}
          </div>
        </>
      }
      right={
        <article className="bm-entry" key={sel} style={affVar(sel)}>
          <div className="art">
            <Painting id={sel} hidden={!seen} rare={hue && !!j.rares[sel]} />
            {j.rares[sel] && (
              <button type="button" className="bm-hue" aria-pressed={hue} onClick={() => setHue(h => !h)} data-testid="dex-rare">
                <RareMark title="" /> Rare colour
              </button>
            )}
          </div>
          <header>
            <small>
              {seen ? (
                <>
                  No. {SPECIES.findIndex(x => x.id === sel) + 1}
                  {owned ? ' · Bound' : ' · Seen, not bound'}
                </>
              ) : (
                'Not met yet'
              )}
            </small>
            <h2>{seen ? sp.name : 'Unknown creature'}</h2>
            {seen && (
              <p className="kind">
                <AffIcon a={sp.aff} size={20} />
                {AFF_NAME[sp.aff]} · {ROLE_SAY[sp.role]} · {sp.temperament}
              </p>
            )}
          </header>
          <p className="lead">{seen ? sp.blurb : 'Only a shape in the grass so far. Walk the realms and it may step out.'}</p>
          <div className="cols">
            {seen && (
              <dl className="bm-ink5" aria-label="Strengths at level 25">
                {STAT_NAMES.map(([k, n]) => (
                  <div key={k}>
                    <dt>{n}</dt>
                    <dd>
                      <i style={{ width: `${Math.min(100, sp.base[k] / 1.1)}%` }} />
                    </dd>
                    <dd>{st[k]}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="more">
              <ul className="bm-line" aria-label="Its forms">
                {line.map(id => (
                  <li key={id} className={id === sel ? 'on' : ''}>
                    <button type="button" onClick={() => setSel(id)} aria-label={j.seen[id] ? SPECIES_BY_ID[id].name : 'Unknown creature'}>
                      <CreatureImg id={id} silhouette={!j.seen[id]} />
                      <small>{j.seen[id] ? SPECIES_BY_ID[id].name : '?'}</small>
                    </button>
                  </li>
                ))}
              </ul>
              {seen && sp.to && sp.evo && (
                <p>
                  Grows at level {sp.evo.level}
                  {sp.evo.bond ? ` with Bond ${sp.evo.bond}` : ''}
                  {sp.evo.zone ? ` in ${ZONE_BY_ID[sp.evo.zone].name}` : ''}.
                </p>
              )}
              <p>
                <b>Where:</b> {seen ? sp.hint : homes.length ? 'somewhere out in the realms.' : 'nobody knows yet.'}
              </p>
            </div>
          </div>
          {owned && (
            <ul className="bm-moves" aria-label="Techniques">
              {moves.map(m => (
                <li key={m.id}>
                  <AffIcon a={MOVE[m.id].aff} size={18} />
                  <b>{MOVE[m.id].name}</b>
                  <small>{m.at}</small>
                </li>
              ))}
            </ul>
          )}
          {seen && !owned && <p className="tell">Bind one to learn its techniques.</p>}
        </article>
      }
    />
  );
}
const faceOf = (q: Quest) => bArt(`npc/${q.giver.toLowerCase().replace(' ', '_')}.webp`);
const ORDER = { open: 0, locked: 1, done: 2 } as const;
function Quests({ j }: { j: Journal }) {
  const all = QUESTS.map(q => ({ q, s: questState(j, q.id) })).sort((a, b) => ORDER[a.s] - ORDER[b.s]),
    [sel, setSel] = useState(all[0].q.id),
    { q, s } = all.find(x => x.q.id === sel)!,
    p = questProgress(j, q.id),
    it = q.reward.item;
  return (
    <Book
      turn="quests"
      className="bm-quests"
      left={
        <div className="bm-asks" onKeyDown={walk}>
          {all.map(({ q: x, s: is }) => (
            <button
              key={x.id}
              type="button"
              className={`${is} ${sel === x.id ? 'on' : ''}`}
              aria-pressed={sel === x.id}
              onClick={() => setSel(x.id)}
              data-testid={`quest-${x.id}`}
            >
              {is === 'locked' ? (
                <i className="no" aria-hidden="true">
                  ?
                </i>
              ) : (
                <img src={faceOf(x)} alt="" draggable={false} />
              )}
              <span>
                <b>{is === 'locked' ? 'Somebody will need you' : x.name}</b>
                <small>{is === 'locked' ? 'In a realm still closed' : is === 'done' ? 'Done' : ZONE_BY_ID[x.zone].name}</small>
              </span>
              {is === 'open' && questProgress(j, x.id).ready && <em>Ready</em>}
              {is === 'done' && <u aria-hidden="true" />}
            </button>
          ))}
        </div>
      }
      right={
        <article className={`bm-ask ${s}`} key={q.id}>
          <div className="art">
            <i style={pic(mapOf(q.zone))} aria-hidden="true" />
            {s !== 'locked' && <img src={faceOf(q)} alt="" draggable={false} />}
          </div>
          {s === 'locked' ? (
            <>
              <h2>A page still blank</h2>
              <p className="lead">Someone in a later realm needs help. Follow the story and they will ask.</p>
            </>
          ) : (
            <>
              <header>
                <small>
                  {q.giver} · {ZONE_BY_ID[q.zone].name}
                </small>
                <h2>{q.name}</h2>
              </header>
              <p className="lead">{q.blurb}</p>
              <p className="goal">{q.goal}</p>
              {s === 'open' && (
                <ol className="steps" aria-label={`${Math.min(p.have, p.need)} of ${p.need}`}>
                  {Array.from({ length: p.need }, (_, i) => (
                    <li key={i} className={i < p.have ? 'ok' : ''} />
                  ))}
                  <li className="say">{p.ready ? `Go back to ${q.giver}` : `${Math.min(p.have, p.need)} of ${p.need}`}</li>
                </ol>
              )}
              <div className="gift">
                <b>{s === 'done' ? 'You received' : 'Reward'}</b>
                {q.reward.coins ? <Coin n={q.reward.coins} /> : null}
                {it && (
                  <span>
                    <img src={bArt(`ui/item_${it[0]}.webp`)} alt="" draggable={false} />
                    {it[1]} × {ITEM[it[0]].name}
                  </span>
                )}
              </div>
              {s === 'done' && (
                <span className="stamp" aria-hidden="true">
                  Done
                </span>
              )}
            </>
          )}
        </article>
      }
    />
  );
}
function Secrets({ j }: { j: Journal }) {
  const one = (s: (typeof SECRETS)[number], i: number) => {
    const f = j.secrets.includes(s.id);
    return (
      <li key={s.id} className={f ? 'got' : ''} style={{ '--i': i } as CSSProperties}>
        <i style={pic(mapOf(s.zone))} aria-hidden="true" />
        <span>
          <b>{f ? s.name : 'Still hidden'}</b>
          <small>{ZONE_BY_ID[s.zone].name}</small>
          <q>{f ? (s.needs ? 'Strays from other realms rest here from time to time.' : s.reward.text) : s.hint}</q>
        </span>
      </li>
    );
  };
  const half = Math.ceil(SECRETS.length / 2);
  return (
    <Book
      turn="secrets"
      className="bm-secrets"
      left={<ul>{SECRETS.slice(0, half).map(one)}</ul>}
      right={<ul>{SECRETS.slice(half).map(one)}</ul>}
    />
  );
}
function Atlas({ j, onTravel }: { j: Journal; onTravel?: (z: ZoneId) => void }) {
  const [sel, setSel] = useState<ZoneId>(j.zone),
    z = ZONE_BY_ID[sel],
    o = zoneOpen(j, sel),
    foes = OPPONENTS.filter(x => x.zone === sel),
    wild = [...new Set(wildTable(sel).map(w => w.species))];
  return (
    <Book
      turn="atlas"
      className="bm-atlas"
      left={
        <article className={`bm-realm ${o.open ? '' : 'shut'}`} key={sel}>
          <div className="art">
            <img src={mapOf(sel)} alt="" draggable={false} />
          </div>
          <header>
            <small>
              Creatures level {z.levels[0]} to {z.levels[1]}
            </small>
            <h2>{z.name}</h2>
          </header>
          <p className="lead">{z.blurb}</p>
          {onTravel && o.open && sel !== j.zone && (
            <Act main onClick={() => onTravel(sel)} data-testid="atlas-travel">
              Travel here
            </Act>
          )}
          {o.open ? (
            <>
              <ul className="wild" aria-label="Creatures that live here">
                {wild.map(id => (
                  <li key={id}>
                    <CreatureImg id={id} silhouette={!j.seen[id]} />
                    <small>{j.seen[id] ? SPECIES_BY_ID[id].name : '?'}</small>
                  </li>
                ))}
              </ul>
              {foes.length > 0 && (
                <p className="foes">
                  <b>
                    {foes.filter(x => j.beaten.includes(x.id)).length} of {foes.length}
                  </b>{' '}
                  opponents beaten here
                </p>
              )}
            </>
          ) : (
            <p className="tell">{o.why}</p>
          )}
        </article>
      }
      right={
        <div className="bm-trail" onKeyDown={walk}>
          <p className="where">
            <b>Chapter {chapterOf(j)}</b> of 5 · you are in {ZONE_BY_ID[j.zone].name}
          </p>
          {ZONE_INFO.map((x, i) => {
            const open = zoneOpen(j, x.id).open,
              seal = SEALS[x.id];
            return (
              <button
                key={x.id}
                type="button"
                className={`${sel === x.id ? 'on' : ''} ${open ? '' : 'shut'} ${j.zone === x.id ? 'here' : ''}`}
                aria-pressed={sel === x.id}
                style={{ '--i': i } as CSSProperties}
                onClick={() => setSel(x.id)}
                data-testid={`atlas-${x.id}`}
                data-pad-default={sel === x.id || undefined}
              >
                <i style={pic(mapOf(x.id))} aria-hidden="true" />
                {seal && (
                  <img
                    className={hasFlag(j, seal) ? '' : 'off'}
                    src={bArt(`ui/${seal}.webp`)}
                    alt={hasFlag(j, seal) ? 'Realm Seal earned' : 'Realm Seal not earned'}
                    draggable={false}
                  />
                )}
                <b>{x.name}</b>
                <small>{open ? `Level ${x.levels[0]} to ${x.levels[1]}` : 'Closed'}</small>
              </button>
            );
          })}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M17 22 H83 C104 22 104 47 83 47 H17 C-4 47 -4 72 17 72 H83" />
          </svg>
        </div>
      }
    />
  );
}
export const WAX: Record<string, string> = {
  m_start: bArt('ui/mark_parcel.webp'),
  m_academy: bArt('ui/mark_academy.webp'),
  m_first_bind: bArt('ui/item_seal.webp'),
  m_seal1: bArt('ui/seal_canopy.webp'),
  m_seal2: bArt('ui/seal_ashen.webp'),
  m_seal3: bArt('ui/seal_basin.webp'),
  m_seal4: bArt('ui/seal_spire.webp'),
  m_titan: creatureUrl('obsidian_titan'),
  m_weaver: creatureUrl('gloom_weaver'),
  m_avatar: creatureUrl('fracture_avatar'),
  m_credits: bArt('ui/mark_sigil.webp'),
  m_evolve: bArt('ui/item_seed.webp'),
  m_final_form: creatureUrl('solcrest'),
  m_echo: creatureUrl('solar_wyrmling_echo'),
  m_dex: bArt('ui/item_lens.webp'),
  m_bond: bArt('ui/mark_heart.webp'),
};
function Milestones({ j }: { j: Journal }) {
  const one = (m: (typeof MILESTONES)[number], i: number) => {
    const got = j.milestones.includes(m.id);
    return (
      <li key={m.id} className={got ? 'got' : ''} style={{ '--i': i } as CSSProperties}>
        <i aria-hidden="true">
          <img src={WAX[m.id]} alt="" draggable={false} />
        </i>
        <b>{m.name}</b>
        <small>{m.text}</small>
      </li>
    );
  };
  return (
    <Book
      turn="milestones"
      className="bm-seals"
      left={<ul>{MILESTONES.slice(0, 8).map(one)}</ul>}
      right={<ul>{MILESTONES.slice(8).map(one)}</ul>}
    />
  );
}
