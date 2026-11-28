/** The camp between contracts: rest (the checkpoint that heals and raises the party), buy supplies and equipment, sell what nobody wears. */
import { HEROES, HERO_IDS } from '../content';
import { ITEMS, ITEM_IDS, MATERIALS, SUPPLIES, SUPPLY_CAP, SUPPLY_IDS } from '../content/items';
import { portraitUrl } from '../presentation/views';
import { buy, rest, sell, sellPrice, stockOpen, wearer, whyNotBuy, type Done, type Profile } from '../progression/profile';
import { icon, itemEffects } from './format';

export function Camp({ profile, onApply }: { profile: Profile; onApply: (d: Done) => void }) {
  const hurt = HERO_IDS.some(h => profile.heroes[h].ko || profile.heroes[h].hp < 1);
  const spare = profile.inventory.filter(o => !wearer(profile, o.uid));
  return <section className="tx-camp" aria-label="Camp">
    <div className="tx-rest"><h3>Rest</h3><ul>{HERO_IDS.map(h => { const s = profile.heroes[h]; return <li key={h} className={s.ko ? 'ko' : ''}><img src={portraitUrl(h, 0)} alt=""/><span>{HEROES[h].name}</span><div className="tx-xp hp"><i style={{ width: `${s.ko ? 0 : Math.max(1, Math.round(s.hp * 100))}%` }}/></div><small>{s.ko ? 'Down' : `${Math.max(1, Math.round(s.hp * 100))}%`}</small></li>; })}</ul>
      <button type="button" className="tx-btn primary" disabled={!hurt} onClick={() => onApply({ ok: true, profile: rest(profile) })} data-testid="tx-rest">{hurt ? 'REST BY THE FIRE' : 'EVERYONE IS READY'}</button><small>Contracts leave their wounds. Resting is free and restores everyone.</small></div>
    <div className="tx-shop" aria-label="Shop"><h3>Supplies</h3><ul>{SUPPLY_IDS.map(id => { const s = SUPPLIES[id], why = whyNotBuy(profile, id); return <li key={id}><img src={icon(s.icon)} alt=""/><div><b>{s.name} <em data-testid={`tx-have-${id}`}>×{profile.supplies[id]} / {SUPPLY_CAP}</em></b><small>{s.text}</small>{why && <small className="no">{why}</small>}</div><button type="button" disabled={!!why} onClick={() => onApply(buy(profile, id))} data-testid={`tx-buy-${id}`}><img src={icon('cur_shard')} alt="shards"/>{s.price}</button></li>; })}</ul>
      <h3>Equipment</h3><ul>{ITEM_IDS.map(id => ITEMS[id]).filter(it => stockOpen(profile, it.rarity)).map(it => { const why = whyNotBuy(profile, it.id), have = profile.inventory.filter(o => o.item === it.id).length; return <li key={it.id} className={it.rarity}><img src={icon(it.icon)} alt=""/><div><b>{it.name} <em>{it.rarity} · Lv {it.level}{have ? ` · owned ${have}` : ''}</em></b><small>{itemEffects(it)}</small>{Object.entries(it.materials ?? {}).map(([m, n]) => <small key={m} className="mat"><img src={icon(`mat_${m}`)} alt=""/>{profile.materials[m] ?? 0} / {n} {MATERIALS[m]}</small>)}{why && <small className="no">{why}</small>}</div><button type="button" disabled={!!why} onClick={() => onApply(buy(profile, it.id))} data-testid={`tx-buy-${it.id}`}><img src={icon('cur_shard')} alt="shards"/>{it.price}</button></li>; })}</ul>
      {!stockOpen(profile, 'rare') && <p className="empty">Rare pieces arrive once the Fracture Warden falls; relics once the Null Seraph does.</p>}</div>
    <div className="tx-sell" aria-label="Sell"><h3>Sell spares</h3>{spare.length === 0 && <p className="empty">Nothing spare: everything you own is being worn.</p>}<ul>{spare.map(o => { const it = ITEMS[o.item]; return <li key={o.uid} className={it.rarity}><img src={icon(it.icon)} alt=""/><div><b>{it.name}</b><small>{itemEffects(it)}</small></div><button type="button" onClick={() => onApply(sell(profile, o.uid))} data-testid={`tx-sell-${it.id}`}>+<img src={icon('cur_shard')} alt="shards"/>{sellPrice(it.id)}</button></li>; })}</ul></div>
  </section>;
}
