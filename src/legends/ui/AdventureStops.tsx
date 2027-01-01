/** The stops between fights: reward, merchant, shrine and rest. */
import {
  type Run,
  mapOf,
  claimReward,
  copiesOf,
  removable,
  upgradable,
  hasRelic,
  leaveNode,
  buyCard,
  buyRelic,
  buyHeal,
  priceOf,
  removePrice,
  buyRemove,
  buyUpgrade,
  bargain,
  bargainProblem,
  needsCard,
  restHeal,
  rest,
} from '../adventure/run';
import type { LegendsSave } from '../save/save';
import type { Settled } from '../adventure/rewards';
import { type ReactNode, useState, type CSSProperties } from 'react';
import { useStaged } from '../../ui/Stages';
import { encounterById, bossById } from '../adventure/encounters';
import { RUN, CHAPTERS, RELIC_MAX, relicById, BARGAINS } from '../adventure/data';
import { Stop, bg, Glints, Painted, Say, Pick } from './adventureParts';
import { BOSS_DOWN } from '../adventure/story';
import { CardFace } from './Card';
import { Ic, lgArt } from './Kit';
import { CARD } from '../content/cards';

export type Commit = (r: Run, extra?: (s: LegendsSave) => Settled) => void;
export type Turn = { ok: true; run: Run } | { ok: false; why: string };
export function RewardView({ run, notes, commit, status }: { run: Run; notes: string[]; commit: Commit; status: ReactNode }) {
  const o = run.offer!,
    [card, setCard] = useState<string | null>(null),
    [relic, setRelic] = useState<string | null>(null),
    staged = useStaged(1000);
  if (o.t !== 'cards') return null;
  const boss = run.fight === null && run.node ? mapOf(run).find(n => n.id === run.node) : null,
    enc = boss?.enc ? encounterById(boss.enc) : null,
    heal = o.from === 'duel' ? RUN.afterglow : o.from === 'elite' ? RUN.afterglowElite : 0;
  return (
    <Stop
      title={enc?.boss ? 'The guardian falls' : 'Spoils'}
      testId="lg-ad-reward"
      className="reward"
      art={bg(enc?.boss ? bossById(enc.boss).art : CHAPTERS[run.chapter - 1].scene)}
      status={status}
      line={
        <>
          {enc?.boss && <>{BOSS_DOWN[enc.boss]} </>}You gain <Glints n={o.glints} />
          {heal ? ` and ${heal} Core` : ''}.{' '}
          {o.cards.length ? 'Take one card, or leave them for 8 more Glints.' : 'Your deck is full, so there is no card to add.'}
        </>
      }
      acts={
        <button
          type="button"
          className="kz-b primary"
          onClick={() => commit(claimReward(run, { card: card ?? undefined, relic: relic ?? undefined }))}
          data-testid="lg-ad-take"
          data-pad-default
        >
          {card ? 'Take the card' : o.cards.length ? 'Leave the cards' : 'Go on'}
          {relic ? ' and the relic' : ''}
        </button>
      }
    >
      {notes.length > 0 && (
        <ul className="won" data-testid="lg-ad-notes">
          {notes.map(n => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {o.cards.length > 0 && (
        <div className="lm-offer" role="radiogroup" aria-label="Card reward" {...staged}>
          {o.cards.map((id, i) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={card === id}
              className={`${card === id ? 'on' : ''} ${card && card !== id ? 'off' : ''}`}
              style={{ '--i': i } as CSSProperties}
              onClick={() => setCard(card === id ? null : id)}
              data-testid={`lg-ad-offer-${id}`}
            >
              <CardFace card={id} />
              <small>{copiesOf(run.deck, id)} in your deck</small>
            </button>
          ))}
        </div>
      )}
      {o.relics.length > 0 && (
        <div className="lm-relics" role="radiogroup" aria-label="Relic reward">
          <p>
            And a relic. You carry {run.relics.length} of {RELIC_MAX}.
          </p>
          {o.relics.map(id => {
            const r = relicById(id)!;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={relic === id}
                className={relic === id ? 'on' : ''}
                onClick={() => setRelic(relic === id ? null : id)}
                data-testid={`lg-ad-relicoffer-${id}`}
              >
                <Painted n={id} />
                <b>{r.name}</b>
                <small>{r.text}</small>
              </button>
            );
          })}
        </div>
      )}
    </Stop>
  );
}
export function MerchantView({ run, commit, status }: { run: Run; commit: Commit; status: ReactNode }) {
  const o = run.offer!,
    [say, setSay] = useState(''),
    [mode, setMode] = useState<null | 'remove' | 'upgrade'>(null);
  if (o.t !== 'merchant') return null;
  const act = (r: Turn) => {
      if (r.ok) {
        setSay('');
        commit(r.run);
      } else setSay(r.why);
    },
    relic = o.relic && relicById(o.relic.id)!,
    trims = removable(run).length,
    tempers = upgradable(run.deck).length;
  const price = (n: number) => (
    <span className={`price ${run.glints < n ? 'short' : ''}`}>
      <Ic n="rs_glint" />
      {n}
    </span>
  );
  return (
    <Stop
      title="The merchant"
      testId="lg-ad-merchant"
      className="shop"
      art={{ backgroundImage: `url(${lgArt('tile_workshop')})` }}
      status={status}
      line={
        hasRelic(run, 'seal_ledger') ? 'The Seal Ledger takes 20% off everything.' : 'Glints are worth nothing beyond this run. Spend them.'
      }
      acts={
        <>
          <Say>{say}</Say>
          <button
            type="button"
            className="kz-b primary"
            onClick={() => commit(leaveNode(run))}
            data-testid="lg-ad-m-leave"
            data-pad-default
          >
            Leave the stall
          </button>
        </>
      }
    >
      <div className="lm-offer">
        {o.cards.map((c, i) => (
          <button
            key={c.id}
            type="button"
            className={c.sold ? 'sold' : ''}
            disabled={c.sold}
            style={{ '--i': i } as CSSProperties}
            onClick={() => act(buyCard(run, i))}
            data-testid={`lg-ad-buy-${c.id}`}
            aria-label={`Buy ${CARD[c.id].name} for ${c.price} Glints`}
          >
            <CardFace card={c.id} />
            {c.sold ? <small>Sold</small> : price(c.price)}
          </button>
        ))}
      </div>
      <div className="lm-services">
        {o.relic && relic && (
          <button type="button" disabled={o.relic.sold} onClick={() => act(buyRelic(run))} data-testid="lg-ad-buy-relic">
            <Painted n={relic.id} />
            <b>{relic.name}</b>
            <small>{relic.text}</small>
            {o.relic.sold ? <span className="price">Sold</span> : price(o.relic.price)}
          </button>
        )}
        <button type="button" disabled={o.healed} onClick={() => act(buyHeal(run))} data-testid="lg-ad-buy-heal">
          <Painted n="potion" />
          <b>Heal {RUN.heal} Core</b>
          <small>
            You stand at {run.core} of {RUN.core}
          </small>
          {o.healed ? <span className="price">Healed</span> : price(priceOf(run, RUN.healPrice))}
        </button>
        <button type="button" onClick={() => setMode('remove')} disabled={!trims} data-testid="lg-ad-remove-open">
          <Painted n="burn" />
          <b>Remove a card</b>
          <small>{trims ? 'A smaller deck finds its best cards sooner' : 'Your deck is at its minimum'}</small>
          {price(removePrice(run))}
        </button>
        <button type="button" onClick={() => setMode('upgrade')} disabled={!tempers} data-testid="lg-ad-upgrade-open">
          <Painted n="temper" />
          <b>Temper a card</b>
          <small>A stronger copy, for this run only</small>
          {price(priceOf(run, RUN.upgradePrice))}
        </button>
      </div>
      {mode && (
        <Pick
          title={
            mode === 'remove'
              ? `Remove a card for ${removePrice(run)} Glints`
              : `Temper a card for ${priceOf(run, RUN.upgradePrice)} Glints`
          }
          note={
            mode === 'remove'
              ? 'It leaves your deck for the rest of this run.'
              : 'The card becomes its upgraded copy for the rest of this run.'
          }
          cards={mode === 'remove' ? removable(run) : upgradable(run.deck)}
          onCancel={() => setMode(null)}
          onPick={id => {
            act(mode === 'remove' ? buyRemove(run, id) : buyUpgrade(run, id));
            setMode(null);
          }}
        />
      )}
    </Stop>
  );
}
/** what a bargain pays in, where it is no work on a card */
const GAIN: Record<string, string> = { lantern: 'sl_relic', gambler: 'rs_glint', pool: 'rs_core' };
export function ShrineView({ run, commit, status }: { run: Run; commit: Commit; status: ReactNode }) {
  const o = run.offer!,
    [say, setSay] = useState(''),
    [pickFor, setPickFor] = useState<string | null>(null);
  if (o.t !== 'shrine') return null;
  const take = (id: string, card?: string) => {
    const r = bargain(run, id, card);
    if (r.ok) {
      setSay('');
      commit(r.run);
    } else setSay(r.why);
  };
  return (
    <Stop
      title="The shrine"
      testId="lg-ad-shrine"
      className="shrine"
      art={bg('ad_story_defeat')}
      status={status}
      line="Something listens here. Take one bargain, or none."
      acts={
        <>
          <Say>{say}</Say>
          <button
            type="button"
            className="kz-b primary"
            onClick={() => commit(leaveNode(run))}
            data-testid="lg-ad-s-leave"
            data-pad-default
          >
            Walk away
          </button>
        </>
      }
    >
      <div className="lm-bargains">
        {o.options.map((id, i) => {
          const b = BARGAINS.find(x => x.id === id)!,
            why = bargainProblem(run, id);
          return (
            <button
              key={id}
              type="button"
              disabled={!!why}
              style={{ '--i': i } as CSSProperties}
              onClick={() => (needsCard(id) ? setPickFor(id) : take(id))}
              data-testid={`lg-ad-bargain-${id}`}
            >
              <Painted n={id} />
              <h2>{b.name}</h2>
              <p>{b.text}</p>
              <span className="give">
                <Ic n={b.cost.includes('Core') ? 'rs_core' : 'rs_glint'} />
                {b.cost}
              </span>
              <span className="get">
                {GAIN[id] ? <Ic n={GAIN[id]} /> : <Painted n={needsCard(id) === 'remove' ? 'burn' : 'temper'} />}
                {b.gain}
              </span>
              {why && <small>{why}</small>}
            </button>
          );
        })}
      </div>
      {pickFor && (
        <Pick
          title={needsCard(pickFor) === 'remove' ? 'Remove a card' : 'Temper a card'}
          note="This is permanent for the rest of the run."
          cards={needsCard(pickFor) === 'remove' ? removable(run) : upgradable(run.deck)}
          onCancel={() => setPickFor(null)}
          onPick={id => {
            setPickFor(null);
            take(pickFor, id);
          }}
        />
      )}
    </Stop>
  );
}
export function RestView({ run, commit, status }: { run: Run; commit: Commit; status: ReactNode }) {
  const [up, setUp] = useState(false),
    [say, setSay] = useState(''),
    heal = Math.min(restHeal(run), RUN.core - run.core),
    act = (r: Turn) => (r.ok ? commit(r.run) : setSay(r.why));
  return (
    <Stop
      title="A quiet fire"
      testId="lg-ad-rest"
      className="fire"
      art={bg('ad_story_end')}
      status={status}
      line="There is time for one thing before the road goes on."
      acts={<Say>{say}</Say>}
    >
      <div className="lm-bargains two">
        <button
          type="button"
          onClick={() => act(rest(run, 'heal'))}
          disabled={run.core >= RUN.core}
          data-testid="lg-ad-rest-heal"
          data-pad-default
        >
          <Painted n="bedroll" />
          <h2>Rest</h2>
          <p>Sleep until the fire burns low.</p>
          <span className="get">
            <Ic n="rs_core" />
            {heal > 0 ? `Heal ${heal} Core` : 'Your Core is whole'}
          </span>
        </button>
        <button type="button" onClick={() => setUp(true)} disabled={!upgradable(run.deck).length} data-testid="lg-ad-rest-upgrade">
          <Painted n="temper" />
          <h2>Temper</h2>
          <p>Hold one card over the flames.</p>
          <span className="get">
            <Painted n="temper" />
            Upgrade a card for this run
          </span>
        </button>
      </div>
      {up && (
        <Pick
          title="Temper a card"
          note="It becomes its upgraded copy for the rest of this run."
          cards={upgradable(run.deck)}
          onCancel={() => setUp(false)}
          onPick={id => {
            setUp(false);
            act(rest(run, 'upgrade', id));
          }}
        />
      )}
    </Stop>
  );
}
