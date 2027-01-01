/** The Echo Tower: who waits on the next floor, how your team stands, what the next prize is, and the end of each floor. */
import { useState, type CSSProperties } from 'react';
import { Ask } from '../../ui/Frame';
import { ITEM } from '../content/items';
import { SPECIES_BY_ID } from '../content/species';
import type { Journal } from '../core/progress';
import { maxHp } from '../core/stats';
import { PRIZE_EVERY, floorFoe, prizeOf, startClimb, type Climbed } from '../core/tower';
import type { Creature } from '../core/types';
import { End } from './End';
import { AFF_NAME, AffIcon, Bar, Coin, CreatureImg, RareMark, bArt, creatureUrl, nameOf } from './kit';
import { Act, Page, affVar } from './Page';

const Team = ({ team }: { team: readonly Creature[] }) => (
  <ul className="bm-climbers" aria-label="Your team">
    {team.map((c, i) => (
      <li key={c.uid} className={c.hp <= 0 ? 'down' : ''} style={{ '--i': i } as CSSProperties}>
        <CreatureImg id={c.species} rare={c.rare} />
        <b>{nameOf(c)}</b>
        <Bar value={c.hp} max={maxHp(c)} kind="hp" label={`${nameOf(c)} health`} />
        <small>{c.hp <= 0 ? 'Fallen' : `${c.hp}/${maxHp(c)}`}</small>
      </li>
    ))}
  </ul>
);
const Goods = ({ coins, items }: { coins: number; items: readonly [string, number][] }) => (
  <span className="bm-goods">
    <Coin n={coins} />
    {items.map(([id, n]) => (
      <span key={id}>
        <img src={bArt(`ui/item_${id}.webp`)} alt="" draggable={false} />
        {n} × {ITEM[id].name}
      </span>
    ))}
  </span>
);
export function TowerScreen({
  journal: j,
  done,
  onFight,
  onStop,
  onRead,
  onClose,
}: {
  journal: Journal;
  /** the floor just fought, until its page is read */ done: Climbed | null;
  onFight: () => void;
  onStop: () => void;
  onRead: () => void;
  onClose: () => void;
}) {
  const [ask, setAsk] = useState(false),
    under = !!j.tower.run,
    run = j.tower.run ?? startClimb(j),
    foe = floorFoe(run),
    next = Math.ceil(run.floor / PRIZE_EVERY) * PRIZE_EVERY,
    prize = prizeOf(j, next),
    bag = Object.entries(run.items).filter(([, n]) => n > 0),
    guard = SPECIES_BY_ID[foe.portrait];
  return (
    <Page
      testId="bs-tower"
      title="The Echo Tower"
      sub={j.tower.best ? `Best climb: floor ${j.tower.best}` : 'Not climbed yet'}
      scene={bArt('bg/rift.webp')}
      onBack={onClose}
      backId="tower-close"
      className="bm-tower"
    >
      <section className="bm-paper floor" key={run.floor}>
        <header>
          <img src={guard ? creatureUrl(foe.portrait) : bArt(`npc/${foe.portrait}.webp`)} alt="" draggable={false} />
          <div>
            <small>{foe.title}</small>
            <h2>Floor {run.floor}</h2>
            <p>{foe.name} waits.</p>
          </div>
        </header>
        <ul aria-label="Their team">
          {foe.team.map(t => {
            const s = SPECIES_BY_ID[t.species];
            return (
              <li key={t.species} style={affVar(t.species)}>
                <CreatureImg id={t.species} facing="left" />
                <b>{s.name}</b>
                <small>
                  <AffIcon a={s.aff} size={16} title={AFF_NAME[s.aff]} /> Level {t.level}
                </small>
              </li>
            );
          })}
        </ul>
        <Act main big onClick={onFight} data-pad-default data-testid="tower-fight">
          {under ? `Fight floor ${run.floor}` : 'Start the climb'}
        </Act>
      </section>
      <section className="bm-paper camp">
        <h3>{under ? 'Your climbers' : 'Your team climbs'}</h3>
        <Team team={run.team} />
        <p className="bag">
          {bag.map(([id, n]) => (
            <span key={id}>
              <img src={bArt(`ui/item_${id}.webp`)} alt="" draggable={false} />
              {n} × {ITEM[id].name}
            </span>
          ))}
        </p>
        <div className="prize" data-testid="tower-prize">
          <b>Prize on floor {next}</b>
          <Goods coins={prize.coins} items={prize.items} />
          {prize.rare && (
            <span className="rare">
              <RareMark title="" /> A partner in its rare colour
            </span>
          )}
        </div>
        <p className="how">
          Health carries over and half of what is missing returns after each floor; every fifth floor is a full rest. Your own creatures
          stay as they are, whatever happens up here.
        </p>
        {under && (
          <Act onClick={() => setAsk(true)} data-testid="tower-stop">
            End this climb
          </Act>
        )}
      </section>
      {ask && (
        <Ask
          title="End this climb?"
          yes="End it"
          no="Keep climbing"
          yesTestId="tower-stop-yes"
          onNo={() => setAsk(false)}
          onYes={() => {
            setAsk(false);
            onStop();
          }}
        >
          The next climb starts again on floor 1. Prizes and your best floor are kept.
        </Ask>
      )}
      {done && <FloorEnd journal={j} done={done} onNext={onFight} onRead={onRead} />}
    </Page>
  );
}
function FloorEnd({ journal: j, done, onNext, onRead }: { journal: Journal; done: Climbed; onNext: () => void; onRead: () => void }) {
  const { won, floor, prize } = done,
    lead = j.tower.run?.team.find(c => c.hp > 0) ?? j.team[0],
    gift = prize?.gift;
  return (
    <End
      tone={won ? 'win' : 'lose'}
      word={won ? `Floor ${floor} is yours` : 'The climb ends'}
      lead={gift?.creature.species ?? lead.species}
      rare={gift ? true : lead.rare}
      onClose={onRead}
      say={
        won
          ? done.best
            ? 'You have never been this high before.'
            : `Your best climb reached floor ${j.tower.best}.`
          : floor > 1
            ? `You cleared ${floor - 1} ${floor === 2 ? 'floor' : 'floors'}. Your best climb reached floor ${j.tower.best}.`
            : 'The first floor held this time. Your own creatures are unharmed.'
      }
      actions={
        <>
          <Act main big onClick={onNext} data-pad-default="" data-testid="tower-next">
            {won ? `On to floor ${floor + 1}` : 'Climb again'}
          </Act>
          <Act big onClick={onRead} data-testid="tower-read">
            {won ? 'Catch your breath' : 'Back to the tower'}
          </Act>
        </>
      }
    >
      {won && j.tower.run && (
        <div className="bm-paper bm-spoils bm-floorend">
          {prize && (
            <div className="got" data-testid="tower-got">
              <Goods coins={prize.coins} items={prize.items} />
              {gift && (
                <p>
                  <CreatureImg id={gift.creature.species} rare />
                  <span>
                    <b>{nameOf(gift.creature)}</b>{' '}
                    {gift.where === 'team'
                      ? 'joined your team in its rare colour.'
                      : gift.where === 'storage'
                        ? 'waits in your storage, in its rare colour.'
                        : 'waits for you, in its rare colour. Set a creature free in the Party to make room.'}
                  </span>
                </p>
              )}
            </div>
          )}
          <Team team={j.tower.run.team} />
        </div>
      )}
    </End>
  );
}
