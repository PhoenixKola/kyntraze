import { u } from './shared';
import type { CSSProperties } from 'react';
import { CARD } from '../../content/cards';
import { comesAs, costOf } from '../../core/board';
import { BACKS, YOU, type DuelController } from '../../presentation/controller';
import { DRAW_AT, HAND, SH, SW, cardAt, deckAt } from '../../presentation/layout';
import { CardArt, CardFace, kindLabel } from '../Card';
import { artUrl, lgArt } from '../Kit';
import { RoundAction, TurnButton } from '../TablePieces';
import { arrow, fan } from '../tableMath';
import type { Duel } from './useDuel';
import type { Choices } from './useChoices';
import type { Reading } from './useReading';
import type { Dragging } from './useDragging';
/** A card on its way from a deck: it rises, turns its face to you, says what drew it, and settles into the gap the hand keeps for it. */
export function DrawnCard({ ctl }: { ctl: DuelController }) {
  const d = ctl.drawn;
  if (!d) return null;
  const hand = ctl.view.players[YOU].hand,
    i = hand.findIndex(c => c.iid === d.iid),
    mine = d.side === YOU,
    w = mine ? HAND.w : 92,
    h = mine ? HAND.h : 129,
    f = mine ? fan(i < 0 ? hand.length : i, Math.max(1, hand.length)) : { x: SW / 2 - w / 2, y: -40, tilt: 0 },
    mid = { x: f.x + w / 2, y: f.y + h / 2 },
    from = deckAt(d.side),
    show = DRAW_AT[d.side],
    face = d.card && comesAs(ctl.view, d.side, i < 0 ? d.card : hand[i].card);
  return (
    <div
      key={d.key}
      className={`lg-drawn ${mine ? 'you' : 'them'} ${d.burned ? 'burned' : ''} ${d.cause ? 'caused' : ''}`}
      style={
        {
          left: u(f.x),
          top: u(f.y),
          width: u(w),
          height: u(h),
          '--t': `${Math.round(d.ms)}ms`,
          '--back': `url(${lgArt(mine ? 'back_you' : 'back_foe')})`,
          '--tilt': `${f.tilt}deg`,
          '--dx': u(from.x - mid.x),
          '--dy': u(from.y - mid.y),
          '--sx': u(show.x - mid.x),
          '--sy': u(show.y - mid.y),
        } as CSSProperties
      }
      aria-hidden="true"
      data-testid="lg-drawn"
      data-side={d.side}
    >
      <i className="glow" />
      <div className="turn">
        <span className="back" />
        {face && <CardFace card={face} cost={costOf(ctl.view, YOU, CARD[d.card!])} className="hand" />}
      </div>
      {d.cause && (
        <p>
          <b>{CARD[d.cause].name}</b> {mine ? 'draws you a card' : 'draws them a card'}
        </p>
      )}
    </div>
  );
}
/** Your hand. */
export function Hand({
  duel,
  choice,
  reading,
  dragging,
  ctl,
}: {
  duel: Duel;
  choice: Choices;
  reading: Reading;
  dragging: Dragging;
  ctl: DuelController;
}) {
  const { view, me, sel, grab, setInspect, act } = duel;
  const { playable, pickCard, whyNot } = choice;
  const { ghostCard, fresh } = reading;
  const { take } = dragging;
  return (
    view.phase !== 'mulligan' && (
      <div
        role="group"
        className="lg-hand"
        aria-label="Your hand"
        style={
          {
            '--back': `url(${lgArt('back_you')})`,
            '--vis': me.hand.length > 1 ? Math.min(1, (fan(1, me.hand.length).x - fan(0, me.hand.length).x) / HAND.w) : 1,
          } as CSSProperties
        }
      >
        {me.hand.map((c, i) => {
          const f = fan(i, me.hand.length),
            on = sel?.kind === 'card' && sel.iid === c.iid,
            face = comesAs(view, YOU, c.card),
            read = () => {
              if (!grab.current?.live) setInspect({ card: face, at: 'hand', x: f.x + HAND.w / 2, iid: c.iid });
            };
          return (
            <button
              key={c.iid}
              type="button"
              className={`lg-held ${playable.has(c.iid) ? 'playable' : act ? 'no' : ''} ${on ? 'on' : ''} ${ghostCard?.iid === c.iid ? 'lifted' : ''} ${CARD[c.card].recall ? 'called' : ''} ${ctl.coming.has(c.iid) ? 'coming' : ctl.flown.has(c.iid) ? 'landed' : fresh.has(c.iid) && ctl.settings.speed !== 'instant' ? 'dealt' : ''}`}
              style={
                {
                  left: u(f.x),
                  top: u(f.y),
                  width: u(HAND.w),
                  height: u(HAND.h),
                  '--tilt': `${f.tilt}deg`,
                  '--dx': u(deckAt(YOU).x - f.x - HAND.w / 2),
                  '--dy': u(deckAt(YOU).y - f.y - HAND.h / 2),
                  '--dl': `${(fresh.get(c.iid) ?? 0) * 110}ms`,
                  zIndex: on ? 30 : 10 + i,
                } as CSSProperties
              }
              onPointerDown={take('card', c.iid)}
              onClick={() => pickCard(c.iid)}
              data-hold
              onContextMenu={e => {
                e.preventDefault();
                duel.setLook({ id: c.card });
              }}
              onMouseEnter={read}
              onMouseLeave={() => setInspect(null)}
              onFocus={read}
              onBlur={() => setInspect(null)}
              aria-pressed={on}
              aria-label={`${CARD[face].name}, ${kindLabel(CARD[face])}, cost ${costOf(view, YOU, CARD[c.card])}. ${CARD[face].text}${playable.has(c.iid) ? '' : ` ${whyNot(c.iid)}`}`}
              data-testid={`lg-hand-${c.card}`}
              data-playable={playable.has(c.iid) ? '1' : '0'}
            >
              <CardFace card={face} cost={costOf(view, YOU, CARD[c.card])} className="hand" />
            </button>
          );
        })}
      </div>
    )
  );
}

/** What waits to resolve. */
export function StackView({ duel, choice, low, foe }: { duel: Duel; choice: Choices; low: boolean; foe: string }) {
  const { shown, sel, setInspect, setLook, units, inspect } = duel;
  const nameOf = (t: string) => {
    const x = units.find(y => t === `u:${y.iid}`);
    return t.startsWith('s:') ? 'a Technique' : x ? `${x.owner === YOU ? 'your' : 'enemy'} ${CARD[x.def].name}` : 'gone';
  };
  const list = [...shown.stack].reverse(),
    row = list.length > 3 ? 38 : 54,
    read = list.findIndex(i => i.id === inspect?.item),
    aimed = list[Math.max(0, read)];
  const { targetChoices, pickStack } = choice;
  return (
    list.length > 0 && (
      <>
        <svg className={`lg-aims ${aimed.side === YOU ? 'you' : 'them'}`} viewBox={`0 0 ${SW} ${SH}`} aria-hidden="true">
          {aimed.targets.map(t => {
            const x = units.find(y => t === `u:${y.iid}`);
            if (!x) return null;
            const to = cardAt(x.owner, x.slot);
            return (
              <path
                key={`${aimed.id}${t}`}
                d={arrow(
                  { x: 1082, y: (low ? 112 : 62) + row * (Math.max(0, read) + 0.45) },
                  { x: to.x + 14, y: to.y - 42 * to.scale },
                  10,
                  0.12,
                )}
              />
            );
          })}
        </svg>
        <ol className={`lg-stack ${list.length > 3 ? 'many' : ''}`} aria-label="Waiting to resolve, newest first" data-testid="lg-stack">
          {list.map(i => (
            <li key={i.id}>
              <button
                type="button"
                className={`${i.side === YOU ? 'you' : 'them'} ${targetChoices.includes(`s:${i.id}`) ? 'targetable' : ''} ${sel?.kind === 'card' && sel.targets.includes(`s:${i.id}`) ? 'targeted' : ''}`}
                onClick={() => {
                  pickStack(i.id);
                  if (sel) setInspect({ card: i.inst.card, at: 'stack', item: i.id });
                  else setLook({ id: i.inst.card });
                }}
                onContextMenu={e => {
                  e.preventDefault();
                  setLook({ id: i.inst.card });
                }}
                data-drop={`s:${i.id}`}
                onMouseEnter={() => setInspect({ card: i.inst.card, at: 'stack', item: i.id })}
                onFocus={() => setInspect({ card: i.inst.card, at: 'stack', item: i.id })}
                onMouseLeave={() => setInspect(null)}
                data-testid={`lg-stack-${i.inst.card}`}
              >
                <CardArt card={i.inst.card} />
                <span>
                  <b>{CARD[i.inst.card].name}</b>
                  <small>
                    {i.side === YOU ? 'You cast it' : `${foe} casts it`}
                    {i.targets.length ? ` on ${i.targets.map(nameOf).join(', ')}` : ''}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </>
    )
  );
}

/** Confirm, pass and what they would do. */
export function ActionButtons({ choice, duel, reading, ctl }: { choice: Choices; duel: Duel; reading: Reading; ctl: DuelController }) {
  const { canAttack, ready, confirm, confirmAction, canPass, pass, cancel, awakening, fusion } = choice;
  const { sel, setSel, act, view, peek, setPeek } = duel;
  const { turn, passing, ahead } = reading;
  return (
    <div className="lg-actions">
      {canAttack && !sel && (
        <RoundAction
          art="tb_attack"
          text="ATTACK"
          hotkey="A"
          tone="attack"
          onClick={() => setSel({ kind: 'attack', ids: ready })}
          testId="lg-attack"
        />
      )}
      {act && turn ? (
        <TurnButton {...turn} onClick={confirm} disabled={!confirmAction} testId="lg-confirm" hotkey="ENTER" />
      ) : canPass && !sel ? (
        <TurnButton {...passing} onClick={pass} testId="lg-pass" label={passing.title} hotkey="P" />
      ) : (
        <TurnButton
          mode="wait"
          title={ctl.over ? 'DUEL OVER' : view.priority === YOU || ctl.busy ? '· · ·' : 'ENEMY TURN'}
          label="Waiting"
          testId="lg-wait"
          disabled
        />
      )}
      <div className="low">
        {act && sel && !(sel.kind === 'block' && !sel.pairs.length) && (
          <RoundAction
            sign="cross"
            text={sel.kind === 'block' ? 'CLEAR' : 'CANCEL'}
            hotkey="Esc"
            tone="cancel"
            onClick={cancel}
            testId="lg-cancel"
            cancel
          />
        )}
        {act && ahead && (
          <RoundAction
            pic={artUrl('ui/preview')}
            text={peek ? 'HIDE' : 'OUTCOME'}
            hotkey="O"
            tone={`peek ${peek ? 'on' : ''}`}
            onClick={() => setPeek(p => !p)}
            testId="lg-outcome"
          />
        )}
        {awakening && !sel && (
          <RoundAction
            art="tb_awaken"
            text="AWAKEN"
            hotkey="W"
            tone="grow"
            onClick={() => setSel({ kind: 'grow', action: awakening })}
            testId="lg-awaken"
          />
        )}
        {fusion && !sel && (
          <RoundAction
            art="tb_fuse"
            text="FUSE"
            hotkey="F"
            tone="grow fuse"
            onClick={() => setSel({ kind: 'grow', action: fusion })}
            testId="lg-fuse"
          />
        )}
        {!sel && ctl.canTakeBack && (
          <RoundAction
            pic={lgArt('ac_cancel')}
            text="TAKE BACK"
            hint={`Undo your last move, and what the opponent did after it. ${ctl.backsLeft} of ${BACKS} left in this duel`}
            count={ctl.backsLeft}
            hotkey="U"
            tone="back"
            onClick={() => ctl.takeBack()}
            testId="lg-take-back"
          />
        )}
        {ctl.busy && !ctl.over && ctl.settings.speed !== 'instant' && (
          <RoundAction text="SKIP" hotkey="S" tone="skip" sign="skip" onClick={() => ctl.skip()} testId="lg-skip" />
        )}
      </div>
    </div>
  );
}
