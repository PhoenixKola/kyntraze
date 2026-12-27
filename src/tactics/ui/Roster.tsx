/** Party management: the hero at full size with what they wear beside them, their numbers with a before / after comparison, and the path to every form and the Ultimate. Gear never heals. */
import { useState, type CSSProperties } from 'react';
import { ABILITIES, HEROES, HERO_IDS, ULTIMATES } from '../content';
import { ITEMS, PERKS, SLOTS, SLOT_NAME, type Slot } from '../content/items';
import { portraitUrl } from '../presentation/views';
import { LEVEL_CAP, xpFor } from '../progression/levels';
import {
  equip,
  temper,
  temperCost,
  whyNotTemper,
  hasUltimate,
  levelOf,
  milestoneFor,
  numbersOf,
  numbersWith,
  ownedOf,
  requirementText,
  ultimateMilestone,
  unequip,
  unlockedForms,
  wearer,
  type Done,
  type Profile,
} from '../progression/profile';
import { saveSet, setsOf, wearSet, wearsSet } from '../progression/sets';
import { Painting } from './Kit';
import { icon, itemEffects } from './format';

const FULL: Record<string, number> = { HP: 1500, ATK: 150, POW: 150, DEF: 90, SPD: 170, Crit: 40 };
export function Roster({
  profile,
  onApply,
  joined = HERO_IDS,
  leader,
  onLead,
}: {
  profile: Profile;
  onApply: (d: Done) => void /** the heroes who have joined */;
  joined?: string[];
  leader?: string;
  onLead?: (hero: string) => void;
}) {
  const [hero, setHero] = useState(HERO_IDS[0]),
    [slot, setSlot] = useState<Slot>('focus'),
    [look, setLook] = useState<number | null>(null),
    [shown, setShown] = useState<number | null>(null);
  const def = HEROES[hero],
    state = profile.heroes[hero],
    level = levelOf(profile, hero),
    now = numbersOf(profile, hero),
    forms = unlockedForms(profile, hero);
  const then = look !== null && ownedOf(profile, look) ? numbersWith(profile, hero, look) : null,
    form = shown ?? forms[forms.length - 1];
  const bag = profile.inventory
    .filter(o => ITEMS[o.item].slot === slot)
    .sort((a, b) => ITEMS[b.item].level - ITEMS[a.item].level || a.uid - b.uid);
  const floor = xpFor(level),
    ceil = xpFor(Math.min(LEVEL_CAP, level + 1)),
    share = level >= LEVEL_CAP ? 1 : (state.xp - floor) / (ceil - floor),
    pct = (n: number) => Math.round(n * 100);
  const rows: [string, number, number][] = [
    ['HP', now.maxHp, then?.maxHp ?? now.maxHp],
    ...(['atk', 'pow', 'def', 'spd'] as const).map((k): [string, number, number] => [
      k.toUpperCase(),
      now.stats[k],
      then?.stats[k] ?? now.stats[k],
    ]),
    ['Crit', pct(now.stats.crit), pct(then?.stats.crit ?? now.stats.crit)],
  ];
  const pick = (id: string) => {
    setHero(id);
    setLook(null);
    setShown(null);
  };
  const ult = ABILITIES[ULTIMATES[hero]],
    ultOpen = hasUltimate(profile, hero);
  return (
    <section className={`tm-party ${hero}`} aria-label="Party">
      <nav aria-label="Heroes">
        {joined.map(id => {
          const s = profile.heroes[id];
          return (
            <button
              key={id}
              type="button"
              className={`${id} ${hero === id ? 'on' : ''}`}
              aria-pressed={hero === id}
              onClick={() => pick(id)}
              data-testid={`tx-roster-${id}`}
            >
              <img src={portraitUrl(id, 0)} alt="" draggable={false} />
              <b>{HEROES[id].name}</b>
              <small>{leader === id ? 'Leader' : `Lv ${levelOf(profile, id)}`}</small>
              <i
                role="img"
                className={s.ko ? 'ko' : ''}
                style={{ '--p': s.ko ? 0 : Math.max(0.02, s.hp) } as CSSProperties}
                aria-label={s.ko ? 'Down' : `${Math.max(1, pct(s.hp))}% health`}
              />
            </button>
          );
        })}
      </nav>
      <div className="who" data-testid="tx-sheet">
        <h2>{def.name}</h2>
        <p className="role">
          <b>{def.title}</b>
          {def.role}
        </p>
        <div className="lv">
          <b data-testid="tx-level">Level {level}</b>
          <small>{level >= LEVEL_CAP ? 'Highest level' : `${ceil - state.xp} XP to level ${level + 1}`}</small>
          <i role="progressbar" aria-label="Experience" aria-valuenow={state.xp} style={{ '--p': share } as CSSProperties} />
        </div>
        <dl>
          {rows.map(([k, v, w]) => (
            <div key={k} className={w > v ? 'gain' : w < v ? 'loss' : ''}>
              <dt>{k}</dt>
              <dd>
                <i
                  style={{ '--p': Math.min(1, Math.min(v, w) / FULL[k]), '--q': Math.min(1, Math.max(v, w) / FULL[k]) } as CSSProperties}
                />
                <b>
                  {v}
                  {k === 'Crit' ? '%' : ''}
                </b>
                {w !== v && (
                  <em>
                    {w}
                    {k === 'Crit' ? '%' : ''}
                  </em>
                )}
              </dd>
            </div>
          ))}
        </dl>
        {now.perks.length > 0 && (
          <ul className="perks">
            {now.perks.map(p => (
              <li key={p}>{PERKS[p]}</li>
            ))}
          </ul>
        )}
        {onLead &&
          (leader === hero ? (
            <p className="leads">Walks first on the map.</p>
          ) : (
            <button type="button" className="kz-b" onClick={() => onLead(hero)} data-testid="tx-lead">
              Lead the party
            </button>
          ))}
      </div>
      <div className="stand">
        <Painting hero={hero} form={form} className={forms.includes(form) ? '' : 'sealed'} />
        <div className="slots">
          <div className="sets" role="group" aria-label="Saved gear sets">
            <small>Gear sets</small>
            {setsOf(profile, hero).map((set, i) => {
              const on = !!set && wearsSet(profile, hero, set);
              return (
                <span key={i} className={set ? (on ? 'on' : 'full') : ''}>
                  <button
                    type="button"
                    aria-pressed={on}
                    title={!set ? 'Save what is worn now' : on ? 'Worn now' : 'Put this set on'}
                    aria-label={!set ? `Save the worn gear as set ${i + 1}` : on ? `Set ${i + 1}, worn` : `Wear set ${i + 1}`}
                    onClick={() => !on && onApply(set ? wearSet(profile, hero, i) : saveSet(profile, hero, i))}
                    data-testid={`tx-set-${i}`}
                  >
                    {set ? i + 1 : '+'}
                  </button>
                  {set && !on && (
                    <button
                      type="button"
                      className="keep"
                      title="Replace this set with what is worn now"
                      aria-label={`Save the worn gear over set ${i + 1}`}
                      onClick={() => onApply(saveSet(profile, hero, i))}
                      data-testid={`tx-set-save-${i}`}
                    >
                      Save
                    </button>
                  )}
                </span>
              );
            })}
          </div>
          {SLOTS.map(s => {
            const o = ownedOf(profile, state.gear[s]),
              it = o ? ITEMS[o.item] : null,
              cost = o ? temperCost(profile, o.uid) : null,
              why = o ? whyNotTemper(profile, o.uid) : null;
            return (
              <div key={s} className={`slot ${slot === s ? 'on' : ''} ${it?.rarity ?? 'empty'}`}>
                <button
                  type="button"
                  className="worn"
                  onClick={() => {
                    setSlot(s);
                    setLook(null);
                  }}
                  data-testid={`tx-slot-${s}`}
                >
                  <span className="disc">{it ? <img src={icon(it.icon)} alt="" /> : <i aria-hidden="true" />}</span>
                  <span>
                    <small>{SLOT_NAME[s]}</small>
                    <b>
                      {it?.name ?? 'Nothing worn'}
                      {o?.plus ? ` +${o.plus}` : ''}
                    </b>
                  </span>
                </button>
                {it && slot === s && (
                  <span className="do">
                    {cost !== null && (
                      <button
                        type="button"
                        disabled={!!why}
                        title={why ?? 'Temper: +15% of this piece’s bonuses'}
                        onClick={() => onApply(temper(profile, o!.uid))}
                        data-testid={`tx-temper-${s}`}
                      >
                        Temper <img src={icon('cur_shard')} alt="shards" />
                        {cost}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onApply(unequip(profile, hero, s))}
                      data-testid={`tx-unequip-${s}`}
                      aria-label={`Take off ${it.name}`}
                    >
                      Take off
                    </button>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <ol className="path" aria-label="Awakening path" data-testid="tx-path">
        {def.forms.map(f => {
          const open = forms.includes(f.id),
            m = f.id ? milestoneFor(hero, f.id) : null;
          return (
            <li key={f.id} className={`${open ? 'open' : ''} ${form === f.id ? 'on' : ''}`}>
              <button type="button" aria-pressed={form === f.id} onClick={() => setShown(f.id)}>
                <img src={portraitUrl(hero, f.id)} alt="" draggable={false} />
                <span>
                  <b>{f.name}</b>
                  <small>{!f.id ? 'Where it begins' : open ? 'Awakened' : requirementText(m!, profile)}</small>
                </span>
              </button>
            </li>
          );
        })}
        <li className={`ult ${ultOpen ? 'open' : ''}`} title={ultOpen ? ult.text : undefined}>
          <span className="end">
            <img src={icon(ult.icon)} alt="" />
            <span>
              <b>{ult.name}</b>
              <small>{ultOpen ? 'Ultimate, learned' : requirementText(ultimateMilestone(hero), profile)}</small>
            </span>
          </span>
        </li>
      </ol>
      <aside aria-label={`${SLOT_NAME[slot]} inventory`} onMouseLeave={() => setLook(null)}>
        <h3>
          {SLOT_NAME[slot]}
          <small>{bag.length || ''}</small>
        </h3>
        {bag.length === 0 && <p className="none">Nothing for this slot yet. Battles, quests and Bram’s stall supply it.</p>}
        <ul>
          {bag.map(o => {
            const it = ITEMS[o.item],
              who = wearer(profile, o.uid),
              mine = who === hero,
              low = level < it.level;
            return (
              <li
                key={o.uid}
                className={`${it.rarity} ${mine ? 'mine' : ''} ${look === o.uid ? 'at' : ''}`}
                onMouseEnter={() => setLook(o.uid)}
              >
                <img src={icon(it.icon)} alt="" />
                <div>
                  <b>
                    {it.name}
                    {o.plus ? ` +${o.plus}` : ''}
                  </b>
                  <em>
                    {it.keepsake ? 'Keepsake' : it.rarity}
                    {who && !mine ? ` · on ${HEROES[who].name}` : ''}
                  </em>
                  <small>{itemEffects(it)}</small>
                </div>
                <button
                  type="button"
                  className="kz-b"
                  disabled={mine || low}
                  onFocus={() => setLook(o.uid)}
                  onClick={() => onApply(equip(profile, hero, o.uid))}
                  data-testid={`tx-equip-${it.id}`}
                >
                  {mine ? 'Worn' : low ? `Level ${it.level}` : who ? 'Take' : 'Equip'}
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
    </section>
  );
}
