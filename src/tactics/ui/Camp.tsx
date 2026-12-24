/** The camp between contracts: a rest strip on top (the checkpoint that heals the party), then one counter at a time: supplies, equipment filtered by slot, or selling what nobody wears. Cards sit in a grid so nothing becomes a long scroll. */
import { Num } from '../../ui/Num';
import { useState } from 'react';
import { HEROES, HERO_IDS } from '../content';
import { ITEMS, ITEM_IDS, MATERIALS, SLOTS, SLOT_NAME, SUPPLIES, SUPPLY_CAP, SUPPLY_IDS, type Slot } from '../content/items';
import { portraitUrl } from '../presentation/views';
import { buy, rest, sell, sellPrice, stockOpen, wearer, whyNotBuy, type Done, type Profile } from '../progression/profile';
import { icon, itemEffects } from './format';

type Counter = 'supplies' | 'gear' | 'sell';
export function Camp({ profile, onApply, canRest = true, joined = HERO_IDS }: { profile: Profile; onApply: (d: Done) => void; /** resting needs a camp fire or rest crystal */ canRest?: boolean; joined?: string[] }) {
  const [counter, setCounter] = useState<Counter>('supplies'), [slot, setSlot] = useState<Slot | 'all'>('all');
  const hurt = joined.some(h => profile.heroes[h].ko || profile.heroes[h].hp < 1);
  const spare = profile.inventory.filter(o => !wearer(profile, o.uid) && !ITEMS[o.item].keepsake);
  const stock = ITEM_IDS.map(id => ITEMS[id]).filter(it => !it.keepsake && stockOpen(profile, it.rarity)), gear = stock.filter(it => slot === 'all' || it.slot === slot);
  const COUNTERS: [Counter, string, string, number][] = [['supplies', 'Supplies', SUPPLIES[SUPPLY_IDS[0]].icon, SUPPLY_IDS.length], ['gear', 'Equipment', 'menu_equipment', stock.length], ['sell', 'Sell spares', 'menu_sell', spare.length]];
  return (
    <section className="tx-camp b52" aria-label="Camp">
      <div className="tx-rest">
        <h3>
          <img className="crest" src={icon('menu_rest')} alt="" />
          Rest
        </h3>
        <ul>
          {joined.map(h => {
            const s = profile.heroes[h];
            return (
              <li key={h} className={s.ko ? 'ko' : ''}>
                <img src={portraitUrl(h, 0)} alt="" />
                <span>{HEROES[h].name}</span>
                <div className="tx-xp hp">
                  <i style={{ width: `${s.ko ? 0 : Math.max(1, Math.round(s.hp * 100))}%` }} />
                </div>
                <small>{s.ko ? 'Down' : `${Math.max(1, Math.round(s.hp * 100))}%`}</small>
              </li>
            );
          })}
        </ul>
        <div className="rest-go">
          <button
            type="button"
            className="tx-btn primary"
            disabled={!hurt || !canRest}
            onClick={() => onApply({ ok: true, profile: rest(profile) })}
            data-testid="tx-rest"
          >
            {!hurt ? 'EVERYONE IS READY' : canRest ? 'REST BY THE FIRE' : 'FIND A REST POINT'}
          </button>
          <small>Free. Restores everyone at a camp fire or rest crystal.</small>
        </div>
      </div>
      <nav className="camp-tabs" role="tablist" aria-label="Shop counters">
        {COUNTERS.map(([id, label, ico, n]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={counter === id}
            className={counter === id ? 'on' : ''}
            onClick={() => setCounter(id)}
            data-testid={`tx-counter-${id}`}
          >
            <img src={icon(ico)} alt="" />
            {label}
            <em>{n}</em>
          </button>
        ))}
        <span className="purse" title="Fracture Shards">
          <img src={icon('cur_shard')} alt="Fracture Shards" />
          <b><Num value={profile.shards} /></b>
        </span>
      </nav>
      {counter === 'supplies' && (
        <div className="tx-shop" aria-label="Shop">
          <ul className="cards supplies">
            {SUPPLY_IDS.map(id => {
              const s = SUPPLIES[id],
                why = whyNotBuy(profile, id),
                have = profile.supplies[id];
              return (
                <li key={id}>
                  <img src={icon(s.icon)} alt="" />
                  <div>
                    <b>{s.name}</b>
                    <small>{s.text}</small>
                    <span className="stock">
                      <i style={{ width: `${(have / SUPPLY_CAP) * 100}%` }} />
                      <em data-testid={`tx-have-${id}`}>
                        ×{have} / {SUPPLY_CAP}
                      </em>
                    </span>
                    {why && <small className="no">{why}</small>}
                  </div>
                  <button type="button" disabled={!!why} onClick={() => onApply(buy(profile, id))} data-testid={`tx-buy-${id}`}>
                    <img src={icon('cur_shard')} alt="shards" />
                    {s.price}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {counter === 'gear' && (
        <div className="tx-shop" aria-label="Equipment">
          <div className="slot-filter" role="tablist" aria-label="Slot">
            {(['all', ...SLOTS] as const).map(s => (
              <button key={s} type="button" role="tab" aria-selected={slot === s} className={slot === s ? 'on' : ''} onClick={() => setSlot(s)}>
                {s === 'all' ? 'All slots' : SLOT_NAME[s]}
              </button>
            ))}
          </div>
          <ul className="cards">
            {gear.map(it => {
              const why = whyNotBuy(profile, it.id),
                have = profile.inventory.filter(o => o.item === it.id).length;
              return (
                <li key={it.id} className={it.rarity}>
                  <img src={icon(it.icon)} alt="" />
                  <div>
                    <b>{it.name}</b>
                    <span className="meta">
                      <i className={`r ${it.rarity}`}>{it.rarity}</i>
                      <i>{SLOT_NAME[it.slot]}</i>
                      <i>Lv {it.level}</i>
                      {have > 0 && <i className="own">Owned ×{have}</i>}
                    </span>
                    <small>{itemEffects(it)}</small>
                    {Object.entries(it.materials ?? {}).map(([m, n]) => (
                      <small key={m} className={`mat ${(profile.materials[m] ?? 0) >= n ? 'ok' : ''}`}>
                        <img src={icon(`mat_${m}`)} alt="" />
                        {profile.materials[m] ?? 0} / {n} {MATERIALS[m]}
                      </small>
                    ))}
                    {why && <small className="no">{why}</small>}
                  </div>
                  <button type="button" disabled={!!why} onClick={() => onApply(buy(profile, it.id))} data-testid={`tx-buy-${it.id}`}>
                    <img src={icon('cur_shard')} alt="shards" />
                    {it.price}
                  </button>
                </li>
              );
            })}
          </ul>
          {!stockOpen(profile, 'rare') && <p className="empty">Rare pieces arrive once the Fracture Warden falls; relics once the Null Seraph does.</p>}
        </div>
      )}
      {counter === 'sell' && (
        <div className="tx-sell" aria-label="Sell">
          {spare.length === 0 && <p className="empty">Nothing spare: everything you own is being worn.</p>}
          <ul className="cards">
            {spare.map(o => {
              const it = ITEMS[o.item];
              return (
                <li key={o.uid} className={it.rarity}>
                  <img src={icon(it.icon)} alt="" />
                  <div>
                    <b>{it.name}</b>
                    <span className="meta">
                      <i className={`r ${it.rarity}`}>{it.rarity}</i>
                      <i>{SLOT_NAME[it.slot]}</i>
                    </span>
                    <small>{itemEffects(it)}</small>
                  </div>
                  <button type="button" onClick={() => onApply(sell(profile, o.uid))} data-testid={`tx-sell-${it.id}`}>
                    +<img src={icon('cur_shard')} alt="shards" />
                    {sellPrice(it.id)}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
