/** The sanctuary at night: the party round the fire (the checkpoint that heals them) beside Bram's stall, with one shelf at a time: supplies, equipment filtered by slot, or what nobody wears. */
import { useState, type CSSProperties } from 'react';
import { HEROES, HERO_IDS } from '../content';
import { ITEMS, ITEM_IDS, MATERIALS, SLOTS, SLOT_NAME, SUPPLIES, SUPPLY_CAP, SUPPLY_IDS, type Slot } from '../content/items';
import { buy, rest, sell, sellPrice, stockOpen, wearer, whyNotBuy, type Done, type Profile } from '../progression/profile';
import { portraitUrl } from '../presentation/views';
import { Choices, bg } from './Kit';
import { art, icon, itemEffects } from './format';

type Counter = 'supplies' | 'gear' | 'sell';
const PATTER: Record<Counter, string> = {
  supplies: 'Draughts, vials, embers. Whatever you open in a fight is gone, win or lose.',
  gear: 'Every piece has a road behind it. Try it on before you argue the price.',
  sell: 'Only what nobody is wearing. I am a merchant, not a thief.',
};
const Price = ({ n, plus = false }: { n: number; plus?: boolean }) => (
  <>
    {plus && '+'}
    <img src={icon('cur_shard')} alt="shards" />
    {n}
  </>
);
export function Camp({
  profile,
  onApply,
  canRest = true,
  joined = HERO_IDS,
}: {
  profile: Profile;
  onApply: (d: Done) => void /** resting needs a camp fire or rest crystal */;
  canRest?: boolean;
  joined?: string[];
}) {
  const [counter, setCounter] = useState<Counter>('supplies'),
    [slot, setSlot] = useState<Slot | 'all'>('all');
  const hurt = joined.some(h => profile.heroes[h].ko || profile.heroes[h].hp < 1),
    spare = profile.inventory.filter(o => !wearer(profile, o.uid) && !ITEMS[o.item].keepsake);
  const stock = ITEM_IDS.map(id => ITEMS[id]).filter(it => !it.keepsake && stockOpen(profile, it.rarity)),
    gear = stock.filter(it => slot === 'all' || it.slot === slot);
  return (
    <section className="tm-shop" aria-label="Camp">
      <div className="fire" style={bg(art('story/key_end2.webp'))}>
        <h2>The fire</h2>
        <ul>
          {joined.map((h, i) => {
            const s = profile.heroes[h],
              p = s.ko ? 0 : Math.max(1, Math.round(s.hp * 100));
            return (
              <li key={h} className={`${h} ${s.ko ? 'ko' : ''}`} style={{ '--i': i } as CSSProperties}>
                <img src={portraitUrl(h, 0)} alt="" draggable={false} />
                <b>{HEROES[h].name}</b>
                <i style={{ '--p': p / 100 } as CSSProperties} />
                <small>{s.ko ? 'Down' : `${p}%`}</small>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          className={`kz-b ${hurt && canRest ? 'primary' : ''}`}
          disabled={!hurt || !canRest}
          onClick={() => onApply({ ok: true, profile: rest(profile) })}
          data-testid="tx-rest"
        >
          {!hurt ? 'Everyone is ready' : canRest ? 'Rest by the fire' : 'Find a rest point'}
        </button>
        <p>Free. Restores everyone at a camp fire or rest crystal.</p>
      </div>
      <div className="stall">
        <header>
          <img src={art('npc/portrait_bram.webp')} alt="" draggable={false} />
          <blockquote key={counter}>
            <b>Bram</b>
            {PATTER[counter]}
          </blockquote>
          <Choices
            label="Shop counters"
            className="big"
            value={counter}
            onChange={setCounter}
            testId="tx-counter"
            options={[
              { value: 'supplies', label: 'Supplies' },
              { value: 'gear', label: 'Equipment', count: stock.length },
              { value: 'sell', label: 'Sell spares', count: spare.length },
            ]}
          />
        </header>
        {counter === 'supplies' && (
          <ul className="tx-shop flasks" aria-label="Shop">
            {SUPPLY_IDS.map((id, i) => {
              const s = SUPPLIES[id],
                why = whyNotBuy(profile, id),
                have = profile.supplies[id];
              return (
                <li key={id} className={id} style={{ '--i': i } as CSSProperties}>
                  <img src={icon(s.icon)} alt="" />
                  <h3>{s.name}</h3>
                  <p>{s.text}</p>
                  <span role="img" className="pips" data-testid={`tx-have-${id}`} aria-label={`${have} of ${SUPPLY_CAP} carried`}>
                    {Array.from({ length: SUPPLY_CAP }, (_, k) => (
                      <i key={k} className={k < have ? 'on' : ''} />
                    ))}
                    <small>
                      {have} of {SUPPLY_CAP}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="kz-b primary"
                    disabled={!!why}
                    onClick={() => onApply(buy(profile, id))}
                    data-testid={`tx-buy-${id}`}
                  >
                    <Price n={s.price} />
                  </button>
                  <small className="why">{why}</small>
                </li>
              );
            })}
          </ul>
        )}
        {counter === 'gear' && (
          <div role="group" className="tx-shop goods" aria-label="Equipment">
            <Choices
              label="Slot"
              value={slot}
              onChange={setSlot}
              testId="tx-shelf"
              options={(['all', ...SLOTS] as const).map(s => ({ value: s, label: s === 'all' ? 'Everything' : SLOT_NAME[s] }))}
            />
            <ul>
              {gear.map(it => {
                const why = whyNotBuy(profile, it.id),
                  have = profile.inventory.filter(o => o.item === it.id).length;
                return (
                  <li key={it.id} className={it.rarity}>
                    <img src={icon(it.icon)} alt="" />
                    <div>
                      <b>{it.name}</b>
                      <em>
                        {it.rarity} · {SLOT_NAME[it.slot]} · level {it.level}
                        {have > 0 && ` · you own ${have}`}
                      </em>
                      <small>{itemEffects(it)}</small>
                      {Object.entries(it.materials ?? {}).map(([m, n]) => (
                        <small key={m} className={(profile.materials[m] ?? 0) >= n ? 'ok' : 'no'}>
                          <img src={icon(`mat_${m}`)} alt="" />
                          {profile.materials[m] ?? 0} of {n} {MATERIALS[m]}
                        </small>
                      ))}
                      {why && <small className="no">{why}</small>}
                    </div>
                    <button
                      type="button"
                      className="kz-b primary"
                      disabled={!!why}
                      onClick={() => onApply(buy(profile, it.id))}
                      data-testid={`tx-buy-${it.id}`}
                    >
                      <Price n={it.price} />
                    </button>
                  </li>
                );
              })}
            </ul>
            {!stockOpen(profile, 'rare') && (
              <p className="none">Rare pieces arrive once the Fracture Warden falls; relics once the Null Seraph does.</p>
            )}
          </div>
        )}
        {counter === 'sell' && (
          <div role="group" className="goods" aria-label="Sell">
            {spare.length === 0 && <p className="none">Nothing spare: everything you own is being worn.</p>}
            <ul>
              {spare.map(o => {
                const it = ITEMS[o.item];
                return (
                  <li key={o.uid} className={it.rarity}>
                    <img src={icon(it.icon)} alt="" />
                    <div>
                      <b>{it.name}</b>
                      <em>
                        {it.rarity} · {SLOT_NAME[it.slot]}
                      </em>
                      <small>{itemEffects(it)}</small>
                    </div>
                    <button type="button" className="kz-b" onClick={() => onApply(sell(profile, o.uid))} data-testid={`tx-sell-${it.id}`}>
                      <Price n={sellPrice(it.id)} plus />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
