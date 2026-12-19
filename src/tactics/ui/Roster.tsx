/** Party management: each hero's level and numbers, the three equipment slots with a before / after comparison, and the path to every form and the Ultimate. Gear never heals. */
import { useState } from 'react';
import { ABILITIES, HEROES, HERO_IDS, ULTIMATES } from '../content';
import { ITEMS, PERKS, SLOTS, SLOT_NAME, type Slot } from '../content/items';
import { portraitUrl } from '../presentation/views';
import { LEVEL_CAP, xpFor } from '../progression/levels';
import { equip, temper, temperCost, whyNotTemper, hasUltimate, levelOf, milestoneFor, numbersOf, numbersWith, ownedOf, requirementText, ultimateMilestone, unequip, unlockedForms, wearer, type Done, type Profile } from '../progression/profile';
import { icon, itemEffects } from './format';
import { IdleSprite } from './PartySelect';

export function Roster({ profile, onApply, joined = HERO_IDS, leader, onLead }: { profile: Profile; onApply: (d: Done) => void; /** the heroes who have joined */ joined?: string[]; leader?: string; onLead?: (hero: string) => void }) {
  const [hero, setHero] = useState(HERO_IDS[0]), [slot, setSlot] = useState<Slot>('focus'), [look, setLook] = useState<number | null>(null);
  const def = HEROES[hero], state = profile.heroes[hero], level = levelOf(profile, hero), now = numbersOf(profile, hero), then = look !== null && ownedOf(profile, look) ? numbersWith(profile, hero, look) : null, forms = unlockedForms(profile, hero);
  const bag = profile.inventory.filter(o => ITEMS[o.item].slot === slot).sort((a, b) => ITEMS[b.item].level - ITEMS[a.item].level || a.uid - b.uid);
  const floor = xpFor(level), ceil = xpFor(Math.min(LEVEL_CAP, level + 1)), share = level >= LEVEL_CAP ? 1 : (state.xp - floor) / (ceil - floor);
  const rows: [string, number, number | null][] = [['HP', now.maxHp, then?.maxHp ?? null], ['ATK', now.stats.atk, then?.stats.atk ?? null], ['POW', now.stats.pow, then?.stats.pow ?? null], ['DEF', now.stats.def, then?.stats.def ?? null], ['SPD', now.stats.spd, then?.stats.spd ?? null], ['CRIT %', Math.round(now.stats.crit * 100), then ? Math.round(then.stats.crit * 100) : null]];
  return <section className="tx-roster" aria-label="Party">
    <nav aria-label="Heroes">{joined.map(id => { const s = profile.heroes[id]; return (
      <button
        key={id}
        type="button"
        className={hero === id ? 'on' : ''}
        onClick={() => {
          setHero(id);
          setLook(null);
        }}
        data-testid={`tx-roster-${id}`}
      >
        <img src={portraitUrl(id, 0)} alt="" />
        <span>
          <b>
            {HEROES[id].name}
            {leader === id && (
              <i className="crown" title="Leads the party">
                ♛
              </i>
            )}
          </b>
          <small>
            Lv {levelOf(profile, id)} · {HEROES[id].role}
          </small>
          <i className={`hpbar ${s.ko ? 'ko' : ''}`}>
            <u style={{ width: `${s.ko ? 0 : Math.max(1, Math.round(s.hp * 100))}%` }} />
          </i>
        </span>
      </button>
    ); })}</nav>
    <div className="tx-sheet" data-testid="tx-sheet">
      <header><IdleSprite hero={hero} form={forms[forms.length - 1]}/><div className="id"><h2>{def.name}{leader === hero && <span className="leads">Leader</span>}</h2><p className="role"><span>{def.title}</span><span>{def.role}</span></p>
        <div className="lvrow"><p className="lv" data-testid="tx-level">Level {level}</p><small>{level >= LEVEL_CAP ? 'Level cap' : `${state.xp - floor} / ${ceil - floor} XP to level ${level + 1}`}</small></div><div className="tx-xp" role="progressbar" aria-label="Experience" aria-valuenow={state.xp}><i style={{ width: `${Math.round(share * 100)}%` }}/></div>
        {onLead && <div className="leadrow"><button type="button" className="tx-lead" disabled={leader === hero} onClick={() => onLead(hero)} data-testid="tx-lead">{leader === hero ? '✓ LEADING THE PARTY' : 'LEAD THE PARTY'}</button><small>{leader === hero ? 'Walks first on the map.' : 'Make this hero walk first on the map.'}</small></div>}</div></header>
      <dl className="stats">{rows.map(([k, v, w]) => <div key={k} className={w !== null && w !== v ? (w > v ? 'gain' : 'loss') : ''}><dt>{k}</dt><dd>{v}{w !== null && w !== v && <em className={w > v ? 'up' : 'down'}> → {w}</em>}</dd></div>)}</dl>
      {now.perks.length > 0 && <ul className="perks">{now.perks.map(p => <li key={p}>{PERKS[p]}</li>)}</ul>}
      <div className="slots">{SLOTS.map(s => { const o = ownedOf(profile, state.gear[s]), it = o ? ITEMS[o.item] : null; return <div key={s} className={`tx-slot ${slot === s ? 'on' : ''} ${it?.rarity ?? ''}`}>
        <button type="button" onClick={() => { setSlot(s); setLook(null); }} data-testid={`tx-slot-${s}`}>{it ? <img src={icon(it.icon)} alt=""/> : <i aria-hidden="true">+</i>}<span><small>{SLOT_NAME[s]}</small><b>{it?.name ?? 'Empty'}{o?.plus ? <u> +{o.plus}</u> : null}</b></span></button>
        {o && temperCost(profile, o.uid) !== null && <button type="button" className="temper" disabled={!!whyNotTemper(profile, o.uid)} title={whyNotTemper(profile, o.uid) ?? `Temper: +15% of this piece’s bonuses`} onClick={() => onApply(temper(profile, o.uid))} data-testid={`tx-temper-${s}`}>TEMPER <img src={icon('cur_shard')} alt="shards"/>{temperCost(profile, o.uid)}</button>}
        {it && <button type="button" className="off" onClick={() => onApply(unequip(profile, hero, s))} data-testid={`tx-unequip-${s}`} aria-label={`Remove ${it.name}`}>REMOVE</button>}</div>; })}</div>
    </div>
    <div className="tx-bag" aria-label={`${SLOT_NAME[slot]} inventory`}><h3>{SLOT_NAME[slot]}</h3>
      {bag.length === 0 && <p className="empty">Nothing for this slot yet. Battles, quests and the shop supply it.</p>}
      <ul>{bag.map(o => { const it = ITEMS[o.item], who = wearer(profile, o.uid), mine = who === hero, low = level < it.level; return <li key={o.uid} className={`${it.rarity} ${mine ? 'mine' : ''}`} onMouseEnter={() => setLook(o.uid)}>
        <img src={icon(it.icon)} alt=""/><div><b>{it.name}{o.plus ? ` +${o.plus}` : ''} <em>{it.keepsake ? 'keepsake' : it.rarity}</em></b><small>{itemEffects(it)}</small><small className="meta">Level {it.level}{who && !mine ? ` · worn by ${HEROES[who].name}` : ''}</small></div>
        <button type="button" disabled={mine || low} onFocus={() => setLook(o.uid)} onClick={() => onApply(equip(profile, hero, o.uid))} data-testid={`tx-equip-${it.id}`}>{mine ? 'WORN' : low ? `LV ${it.level}` : who ? 'TAKE' : 'EQUIP'}</button></li>; })}</ul>
    </div>
    <div className="tx-path" aria-label="Awakening path" data-testid="tx-path"><h3>Awakening path</h3><ul>
      {def.forms.slice(1).map(f => { const open = forms.includes(f.id), m = milestoneFor(hero, f.id)!; return <li key={f.id} className={open ? 'open' : ''}><img src={portraitUrl(hero, f.id)} alt=""/><div><b>{f.name}</b><small>{open ? f.edge : requirementText(m, profile)}</small></div><em>{open ? 'AWAKENED' : 'LOCKED'}</em></li>; })}
      {(() => { const open = hasUltimate(profile, hero), ab = ABILITIES[ULTIMATES[hero]]; return <li className={`ult ${open ? 'open' : ''}`}><img src={icon(ab.icon)} alt=""/><div><b>{ab.name}</b><small>{open ? ab.text : requirementText(ultimateMilestone(hero), profile)}</small></div><em>{open ? 'ULTIMATE' : 'LOCKED'}</em></li>; })()}
    </ul></div>
  </section>;
}
