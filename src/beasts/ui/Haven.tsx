/** The two doors of Haven: Brindle's shop and the sanctuary, each a spread of the same book over the realm behind it. */
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { sealed, useLayer } from '../../ui/Frame';
import { ITEM, ITEMS, SHOP_STOCK } from '../content/items';
import { SHOP_CHARMS, CHARM } from '../content/perks';
import { charmPic } from './Nature';
import { addCharm, addItem, restoreTeam, type Journal } from '../core/progress';
import { maxHp } from '../core/stats';
import { sfx } from '../presentation/audio';
import { Bar, Coin, CreatureImg, bArt, nameOf } from './kit';
import { Act, BackBtn, Book, Ribbons, walk } from './Page';

type Edit = (fn: (j: Journal) => void) => void;
function Visit({
  title,
  sub,
  onClose,
  backId,
  right,
  tabs,
  children,
}: {
  title: string;
  sub: string;
  onClose: () => void;
  backId: string;
  right?: ReactNode;
  tabs?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayer(ref, onClose);
  return createPortal(
    <div className="kz-layer bs-layer bm-over" role="dialog" aria-modal="true" aria-label={title} data-pad-root="" ref={ref} {...sealed}>
      <div className="bm bm-page bm-visit">
        <header className="bm-head">
          <BackBtn onClick={onClose} label="Leave" testId={backId} />
          <div className="bm-ttl">
            <h1>{title}</h1>
            <p>{sub}</p>
          </div>
          {right && <div className="bm-right">{right}</div>}
        </header>
        {tabs}
        {children}
      </div>
    </div>,
    document.body,
  );
}
const itemPic = (id: string) => bArt(`ui/item_${id}.webp`);
export function Shop({ journal, edit, onClose }: { journal: Journal; edit: Edit; onClose: () => void }) {
  const [tab, setTab] = useState<'buy' | 'charms' | 'sell'>('buy'),
    [said, setSaid] = useState<{ n: number; id: string; sold: boolean } | null>(null);
  const deal = (id: string, sold: boolean) => {
    sfx('ui');
    setSaid(s => ({ n: (s?.n ?? 0) + 1, id, sold }));
  };
  const buy = (id: string) => {
    if (journal.coins < ITEM[id].price) return;
    edit(j => {
      const p = ITEM[id].price;
      if (j.coins >= p) {
        j.coins -= p;
        addItem(j, id, 1);
      }
    });
    deal(id, false);
  };
  const sell = (id: string) => {
    edit(j => {
      if ((j.items[id] ?? 0) > 0) {
        j.items[id]--;
        if (j.items[id] <= 0) delete j.items[id];
        j.coins += Math.floor(ITEM[id].price / 2);
      }
    });
    deal(id, true);
  };
  const buyCharm = (id: string) => {
    if (journal.coins < CHARM[id].price) return;
    edit(j => {
      if (j.coins < CHARM[id].price) return;
      j.coins -= CHARM[id].price;
      addCharm(j, id);
    });
    deal(id, false);
  };
  const mine = ITEMS.filter(i => (journal.items[i.id] ?? 0) > 0 && i.price > 0),
    list = tab === 'charms' ? SHOP_CHARMS : tab === 'buy' ? SHOP_STOCK.map(id => ITEM[id]) : mine,
    selling = tab === 'sell',
    act = selling ? sell : tab === 'charms' ? buyCharm : buy;
  return (
    <Visit
      title="Brindle’s Supplies"
      sub="Haven market"
      onClose={onClose}
      backId="shop-close"
      right={
        <span className="bm-purse">
          <img src={bArt('ui/item_coins.webp')} alt="" draggable={false} />
          <Coin n={journal.coins} />
        </span>
      }
      tabs={
        <Ribbons
          label="Buy or sell"
          value={tab}
          onChange={setTab}
          tabs={[
            { v: 'buy', label: 'Buy' },
            { v: 'charms', label: 'Charms' },
            { v: 'sell', label: 'Sell' },
          ]}
        />
      }
    >
      <Book
        turn={tab}
        className="bm-shop"
        left={
          <figure className="bm-host">
            <img src={bArt('npc/shopkeeper.webp')} alt="" draggable={false} />
            <figcaption key={said?.n ?? tab} role="status">
              {said
                ? said.sold
                  ? `I can find a home for that ${ITEM[said.id].name}.`
                  : CHARM[said.id]
                    ? `The ${CHARM[said.id].name}! Put it on someone in your Party.`
                    : `One ${ITEM[said.id].name}. Travel safe!`
                : tab === 'buy'
                  ? 'Fresh weave, honest prices. What does the road need?'
                  : tab === 'charms'
                    ? 'One charm for each creature. Choose what suits its way of fighting.'
                    : 'Half the price back, and no questions.'}
            </figcaption>
          </figure>
        }
        right={
          <ul className="bm-shelves" data-testid="shop-list" onKeyDown={walk}>
            {list.map((it, i) => {
              const n = (tab === 'charms' ? journal.charms : journal.items)[it.id] ?? 0,
                poor = !selling && journal.coins < it.price;
              return (
                <li key={it.id} style={{ '--i': i } as CSSProperties} className={poor ? 'poor' : ''}>
                  <img src={tab === 'charms' ? charmPic(it.id) : itemPic(it.id)} alt="" draggable={false} />
                  <span>
                    <b>{it.name}</b>
                    <small>{it.text}</small>
                  </span>
                  <div>
                    <em>{n ? `You own ${n}` : 'You own none'}</em>
                    <Act
                      main={!selling}
                      onClick={() => act(it.id)}
                      why={poor ? 'Not enough coins.' : undefined}
                      data-testid={`${selling ? 'sell' : 'buy'}-${it.id}`}
                      aria-label={`${selling ? 'Sell' : 'Buy'} ${it.name}`}
                    >
                      {selling ? 'Sell' : 'Buy'} <Coin n={selling ? Math.floor(it.price / 2) : it.price} />
                    </Act>
                  </div>
                </li>
              );
            })}
            {!list.length && <li className="none">Your bag holds nothing to sell.</li>}
          </ul>
        }
      />
    </Visit>
  );
}
export function Sanctuary({ journal, edit, onClose }: { journal: Journal; edit: Edit; onClose: () => void }) {
  const [rested, setRested] = useState(false),
    hurt = [...journal.team, ...journal.storage].filter(c => c.hp < maxHp(c)).length;
  return (
    <Visit title="Haven Sanctuary" sub="Healer Ysolde" onClose={onClose} backId="sanct-close">
      <Book
        turn="rest"
        className={`bm-sanct ${rested ? 'rested' : ''}`}
        left={
          <figure className="bm-host">
            <img src={bArt('npc/healer_ysolde.webp')} alt="" draggable={false} />
            <figcaption key={rested ? 1 : 0} role="status" data-testid={rested ? 'sanct-done' : undefined}>
              {rested
                ? 'There. Everyone is whole again, and Bond treats can be shared once more.'
                : 'Rest here. Everyone heals, and nobody is ever charged for it.'}
            </figcaption>
          </figure>
        }
        right={
          <>
            <ul className="bm-beds" aria-label="Team health">
              {journal.team.map((c, i) => (
                <li key={c.uid} className={c.hp <= 0 ? 'down' : ''} style={{ '--i': i } as CSSProperties}>
                  <CreatureImg id={c.species} rare={c.rare} />
                  <b>{nameOf(c)}</b>
                  <Bar value={c.hp} max={maxHp(c)} kind="hp" label={`${nameOf(c)} health`} />
                  <small>
                    {c.hp}/{maxHp(c)}
                  </small>
                </li>
              ))}
            </ul>
            <div className="act">
              <p>
                {rested
                  ? 'Your whole roster is rested.'
                  : hurt
                    ? `${hurt} ${hurt === 1 ? 'creature needs' : 'creatures need'} healing.`
                    : 'Nobody is hurt. A rest still refreshes Bond treats.'}
              </p>
              <Act
                main
                big
                onClick={() => {
                  edit(restoreTeam);
                  sfx('heal');
                  setRested(true);
                }}
                data-pad-default
                data-testid="sanct-rest"
              >
                {rested ? 'Rest again' : 'Rest everyone'}
              </Act>
            </div>
          </>
        }
      />
    </Visit>
  );
}
