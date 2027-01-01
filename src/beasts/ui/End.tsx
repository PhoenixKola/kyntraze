/** How a battle ends: the creature that stood last fills the screen, the word lands, and what was earned is written on the keeper's sheet one line after the other. */
import { useRef, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Num } from '../../ui/Num';
import { sealed, useLayer } from '../../ui/Frame';
import { MILESTONES } from '../content/quests';
import { MOVE } from '../content/moves';
import { CHARM } from '../content/perks';
import { charmPic } from './Nature';
import { SPECIES_BY_ID } from '../content/species';
import type { Journal } from '../core/progress';
import type { Outcome } from '../core/session';
import { LEVEL_CAP, xpToNext } from '../core/stats';
import { WAX } from './Journal';
import { Bar, Coin, CreatureImg, evoSceneUrl, nameOf, paintingUrl } from './kit';
import { Act, affVar, pic } from './Page';

type Tone = 'win' | 'lose' | 'flee' | 'draw';
export function End({
  tone,
  word,
  lead,
  rare,
  onClose,
  say,
  actions,
  children,
}: {
  tone: Tone;
  word: string;
  lead: string;
  /** the one who fills the screen wears its rare colour */ rare?: boolean;
  onClose: () => void;
  say: ReactNode;
  actions: ReactNode;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null),
    art = rare ? null : paintingUrl(lead);
  useLayer(ref, onClose);
  return createPortal(
    <div className="kz-layer bs-layer bm-over" role="dialog" aria-modal="true" aria-label={word} data-pad-root="" ref={ref} {...sealed}>
      <div className={`bm bm-end is-${tone}`} style={affVar(lead)}>
        <div className="bm-bg" style={pic(art ?? evoSceneUrl(SPECIES_BY_ID[lead].aff))} aria-hidden="true" />
        {!art && <CreatureImg id={lead} rare={rare} className="bm-last" />}
        <section>
          <h2>{word}</h2>
          <p className="say">{say}</p>
          {children}
          <div className="acts">{actions}</div>
        </section>
      </div>
    </div>,
    document.body,
  );
}
const at = (i: number) => ({ '--i': i }) as CSSProperties;
export function BattleResult({
  outcome: o,
  title,
  lead,
  journal,
  onClose,
  onRetry,
}: {
  outcome: Outcome;
  title: string;
  lead: string;
  journal: Journal;
  onClose: () => void;
  onRetry?: () => void;
}) {
  const tone: Tone = o.draw ? 'draw' : o.fled ? 'flee' : o.won ? 'win' : 'lose',
    stay = [...journal.team, ...journal.storage],
    learned = o.growth.flatMap(g => (g.k === 'learn' ? [g] : []));
  let i = 0;
  const say = o.draw ? (
    'Neither side could finish it. Nothing is lost: try again, or go back to the Haven and heal.'
  ) : o.blackout ? (
    onRetry ? (
      'Your team was overwhelmed. Try again with your team, items and coins as they were, or be carried back to the Haven and healed.'
    ) : (
      'Your team was overwhelmed. You are carried back to the Haven sanctuary and healed.'
    )
  ) : o.fled ? (
    `You slipped away from ${title}.`
  ) : !o.won ? (
    `${title} proved too strong this time. Heal up and try again.`
  ) : o.bound ? (
    <>
      <b>{nameOf(o.bound)}</b> now walks with you{o.bound.rare ? ', in its rare colour' : ''}.
    </>
  ) : (
    <>
      You won against <b>{title}</b>.
    </>
  );
  return (
    <End
      tone={tone}
      word={o.draw ? 'A draw' : o.blackout ? 'You blacked out' : o.fled ? 'You got away' : o.won ? 'Victory' : 'Defeat'}
      lead={o.bound?.species ?? lead}
      rare={o.bound ? o.bound.rare : (journal.team.find(c => c.hp > 0) ?? journal.team[0]).rare}
      say={say}
      onClose={onClose}
      actions={
        <>
          {onRetry && (
            <Act main big onClick={onRetry} data-pad-default="" data-testid="result-retry">
              Try again
            </Act>
          )}
          <Act main={!onRetry} big onClick={onClose} {...(onRetry ? {} : { 'data-pad-default': '' })} data-testid="result-continue">
            {onRetry ? 'Go to the Haven' : 'Continue'}
          </Act>
        </>
      }
    >
      {o.blackout && o.coins < 0 && (
        <div className="bm-paper bm-spoils">
          <p className="lost">
            <Coin n={-o.coins} from={0} /> coins lost in the scramble
          </p>
        </div>
      )}
      {o.won && (
        <div className="bm-paper bm-spoils">
          <div className="sums">
            <p>
              <b>
                +<Num value={o.xp} from={0} />
              </b>{' '}
              experience
            </p>
            <p>
              <b>
                <Coin n={o.coins} from={0} />
              </b>{' '}
              coins
            </p>
          </div>
          {!!o.rested?.length && <p className="rested">Creatures that stayed in reserve earn 70% of the experience.</p>}
          <ul className="grew">
            {journal.team.map(c => {
              const up = o.levels[c.uid] ?? 0;
              return (
                <li key={c.uid} className={up ? 'up' : ''} style={at(i++)}>
                  <CreatureImg id={c.species} rare={c.rare} />
                  <b>{nameOf(c)}</b>
                  <span>
                    {up > 0 && (
                      <>
                        <s>{c.level - up}</s>{' '}
                      </>
                    )}
                    Level {c.level}
                  </span>
                  <Bar value={c.level < LEVEL_CAP ? c.xp : 1} max={c.level < LEVEL_CAP ? xpToNext(c.level) : 1} kind="xp" />
                </li>
              );
            })}
          </ul>
          {(o.bound || o.charm || learned.length > 0 || o.newMilestones.length > 0) && (
            <ul className="news">
              {o.bound && (
                <li style={at(i++)}>
                  <CreatureImg id={o.bound.species} rare={o.bound.rare} />
                  <span>
                    <b>{nameOf(o.bound)}</b>{' '}
                    {o.boundWhere === 'team'
                      ? 'joined your team.'
                      : o.boundWhere === 'storage'
                        ? 'was sent to storage.'
                        : 'waits for you: team and storage are full. Set a creature free in the Party to make room.'}
                  </span>
                </li>
              )}
              {o.charm && (
                <li style={at(i++)} data-testid="result-charm">
                  <img src={charmPic(o.charm)} alt="" draggable={false} />
                  <span>
                    You found the charm <b>{CHARM[o.charm].name}</b>. {CHARM[o.charm].text}
                  </span>
                </li>
              )}
              {learned.map(g => {
                const c = stay.find(x => x.uid === g.uid);
                return (
                  <li key={g.uid + g.move} style={at(i++)}>
                    {c && <CreatureImg id={c.species} rare={c.rare} />}
                    <span>
                      {c ? nameOf(c) : 'A creature'} learned <b>{MOVE[g.move].name}</b>
                      {g.equipped ? '.' : '. Choose it in the Party.'}
                    </span>
                  </li>
                );
              })}
              {o.newMilestones.map(id => (
                <li key={id} className="wax" style={at(i++)}>
                  <i>
                    <img src={WAX[id]} alt="" draggable={false} />
                  </i>
                  <span>
                    Milestone: <b>{MILESTONES.find(m => m.id === id)?.name}</b>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </End>
  );
}
