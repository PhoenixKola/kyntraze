/** The duel: one Phaser canvas for the living cards between two layers of real HTML (the slots on the table below, every control and number above). */
import { Piles } from './duel/Piles';
import { Mulligan, FocusCard, DuelResult, DuelPause } from './duel/Sheets';
import { HistoryPanel } from './duel/Log';
import { Finale, RoundSign } from './duel/Signs';
import { Lanes, Realms, TableSurface } from './duel/Table';
import { StackView, ActionButtons, DrawnCard, Hand } from './duel/Hand';
import { Talk } from './duel/Talk';
import { Outcome } from './duel/Outcome';
import { useDuelKeys } from './duel/useDuelKeys';
import { useDuel } from './duel/useDuel';
import { useDragging } from './duel/useDragging';
import { useChoices } from './duel/useChoices';
import { UnitPlates } from './duel/Units';
import { useReading } from './duel/useReading';
import { u, box } from './duel/shared';
import type { CSSProperties } from 'react';
import { CARD } from '../content/cards';
import { comesAs, costOf } from '../core/board';
import { RULES, type Side } from '../core/types';
import { YOU, THEM, type DuelController } from '../presentation/controller';
import { CARD_H, CARD_W, cardAt, deckAt, fieldAt } from '../presentation/layout';
import type { Settings } from '../save/save';
import { CardFace } from './Card';
import { Tracker } from './Champions';
import { Viewer } from './Viewer';
import { CoachHint, LessonCoach } from './Coach';
import { LessonComplete, type LessonEnd } from './Academy';
import { LegendsOptions, Rules } from './Panels';
import { AdventureResult, BossPanel, CueOverlay, type AdventureEnd } from './AdventureHud';
import { PuzzlePlate, PuzzleResult, type PuzzleEnd } from './Puzzles';
import { LinkNotice } from '../../ui/LinkNotice';
import { OnlineBar, OnlineResult } from './OnlineHud';
import { Dialog, Medal, lgArt } from './Kit';
import { Aim, History, tableArt, tableOf } from './TablePieces';
import { FormReveal } from '../../ui/FormReveal';
import { Ask } from '../../ui/Frame';
import { OptionsScreen } from '../../ui/Options';
import type { OnlineSession } from '../net/session';
/** drifting motes of the table's ambience: fixed positions, sizes and timings so a render never reshuffles them */
const MOTES: CSSProperties[] = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 53 + 11) % 97}%`,
  top: `${(i * 37 + 23) % 90}%`,
  width: `calc(${10 + ((i * 7) % 16)} * var(--u))`,
  animationDuration: `${14 + ((i * 5) % 17)}s`,
  animationDelay: `${-(i * 3) % 19}s`,
  opacity: 0.25 + (i % 4) * 0.12,
}));

export function DuelScreen({
  ctl,
  onSettings,
  onRematch,
  onLeave,
  onChangeDeck,
  lesson,
  adventure,
  online,
  puzzle,
}: {
  /** set during an online friend duel */ online?: { session: OnlineSession; onTable: () => void };
  /** a table to win this round */ puzzle?: PuzzleEnd;
  ctl: DuelController;
  onSettings: (s: Settings) => void;
  onRematch: () => void;
  onLeave: () => void;
  onChangeDeck: () => void;
  /** set while a lesson is being taught */ lesson?: LessonEnd;
  /** set during a Fractured Paths encounter */ adventure?: AdventureEnd;
}) {
  const duel = useDuel({ ctl, online });
  const {
    root,
    view,
    act,
    arena,
    stage,
    risen,
    host,
    shown,
    setInspect,
    sel,
    setSel,
    units,
    setChain,
    setHistory,
    setPiles,
    setDismissed,
    ghost,
    banner,
    setMenu,
    chain,
    menu,
    look,
    setLook,
  } = duel;

  const choice = useChoices({ duel, ctl });
  const { needSlot, slotChoices, confirmAction, confirm } = choice;

  const dragging = useDragging({ duel, choice, ctl });

  useDuelKeys({ duel, choice, ctl, online: !!online });

  const reading = useReading({ duel, choice, ctl, online, adventure });
  const { foeHero, seat, shownHint, aim, ghostCard, prompt, stood } = reading;

  return (
    <main
      ref={root}
      style={{ '--fr-z': 70 } as CSSProperties}
      className={`lg-duel ${ctl.settings.reduced ? 'calm' : ''}`}
      data-testid="lg-duel"
      data-phase={view.phase}
      data-priority={view.priority}
      data-ready={act ? '1' : '0'}
      data-round={view.round}
    >
      <div className="lg-bleed" aria-hidden="true" style={{ backgroundImage: `url(${tableArt(arena)})` }} />
      <div className="lg-clouds" aria-hidden="true" style={{ backgroundImage: `url(${lgArt('ly_clouds')})` }} />
      <div className="lg-stage" ref={stage}>
        <div className="lg-arena" aria-hidden="true" data-arena={arena} style={{ backgroundImage: `url(${tableArt(arena)})` }} />
        {([THEM, YOU] as Side[]).map(side => {
          const hero = risen[side];
          return (
            <div
              key={side}
              className={`lg-arena up ${side === YOU ? 'you' : 'them'} ${hero ? 'on' : ''} ${risen[1 - side] ? 'half' : ''}`}
              aria-hidden="true"
              data-testid={`lg-risen-${side}`}
              data-hero={hero ?? ''}
              style={{
                backgroundImage: `url(${tableArt(`${tableOf(hero ?? (side === YOU ? ctl.deck.heroes[0] : (foeHero ?? 'kai')))}_up`)})`,
              }}
            />
          );
        })}
        <div className="lg-ambient" aria-hidden="true">
          <i className="mist a" />
          <i className="mist b" />
          <i className="shaft a" />
          <i className="shaft b" />
          <i className="runes" style={{ backgroundImage: `url(${lgArt('ly_runes')})` }} />
          {MOTES.map((m, i) => (
            <img key={i} className="mote" src={lgArt(`mote_${i % 8}`)} alt="" draggable={false} style={m} />
          ))}
        </div>
        {/* the table: cards lying in perspective */}
        <Realms duel={duel} />
        <TableSurface duel={duel} />
        <div role="group" className="lg-canvas" ref={host} aria-label="Duel table" />
        {/* everything you can touch or must read */}
        <div className="lg-over">
          {Array.from({ length: shown.players[THEM].handCount }, (_, i) => {
            const n = shown.players[THEM].handCount,
              mid = i - (n - 1) / 2;
            return (
              <span
                key={i}
                className="lg-back opp"
                aria-hidden="true"
                style={{
                  ...box(640 + mid * 38, 14 - Math.abs(mid) * 2.2, 60, 86),
                  transform: `rotate(${mid * -3.4 + 180}deg)`,
                  backgroundImage: `url(${lgArt('back_foe')})`,
                }}
              />
            );
          })}
          {seat(THEM)}
          {seat(YOU)}
          <Lanes reading={reading} duel={duel} />
          {([0, 1] as Side[]).map(side => {
            const at = deckAt(side);
            return (
              <button
                key={`dn${side}`}
                type="button"
                className={`lg-deck-n ${side === YOU ? 'you' : 'them'}`}
                style={{ left: u(at.x), top: u(at.y + 66 * at.scale) }}
                title={side === YOU ? 'What is left in your deck, and the cards used so far (D)' : 'The cards your opponent has used'}
                onClick={() => setPiles(side)}
                data-testid={`lg-deck-${side}`}
              >
                {shown.players[side].deckCount}
              </button>
            );
          })}
          {([0, 1] as Side[]).map(side => {
            const f = shown.players[side].field;
            if (!f) return null;
            const at = fieldAt(side);
            return (
              <button
                key={`fb${side}`}
                type="button"
                className="lg-field-btn"
                style={box(at.x, at.y + 8, CARD_W * at.scale, CARD_H * 0.66 * at.scale)}
                onClick={() => setLook({ id: f.card })}
                onMouseEnter={() => setInspect({ card: f.card, at: 'field' })}
                onFocus={() => setInspect({ card: f.card, at: 'field' })}
                onMouseLeave={() => setInspect(null)}
                aria-label={`${side === YOU ? 'Your' : 'Enemy'} field: ${CARD[f.card].name}. ${CARD[f.card].text}`}
                data-testid={`lg-field-${side}`}
              >
                <span>{CARD[f.card].name}</span>
              </button>
            );
          })}
          {needSlot &&
            sel?.kind === 'card' &&
            Array.from({ length: RULES.slots }, (_, slot) => {
              if (!slotChoices.has(slot)) return null;
              const at = cardAt(YOU, slot);
              return (
                <button
                  key={slot}
                  type="button"
                  className={`lg-slot ${sel.slot === slot ? 'on' : ''}`}
                  style={box(at.x, at.y, CARD_W + 10, CARD_H * 0.84)}
                  onClick={() => (sel.slot === slot && confirmAction ? confirm() : setSel({ ...sel, slot }))}
                  data-drop={`slot:${slot}`}
                  data-testid={`lg-slot-${slot}`}
                  aria-label={`Slot ${slot + 1}`}
                >
                  <span aria-hidden="true">{sel.slot === slot ? '✓' : '+'}</span>
                </button>
              );
            })}
          {([0, 1] as Side[]).map(side => {
            const f = shown.players[side].fused;
            if (!f) return null;
            const at = cardAt(side, f.slot);
            return (
              <button
                key={`held${side}`}
                type="button"
                className="lg-held-slot"
                style={box(at.x, at.y + 6 * at.scale, CARD_W * at.scale, CARD_H * 0.6 * at.scale)}
                onClick={() => setLook({ id: f.card })}
                onMouseEnter={() => setInspect({ card: f.card, at: 'field' })}
                onMouseLeave={() => setInspect(null)}
                onFocus={() => setInspect({ card: f.card, at: 'field' })}
                data-testid={`lg-fused-${side}`}
                aria-label={`${side === YOU ? 'Your' : 'Enemy'} ${CARD[f.card].name} is fused with its champion; slot ${f.slot + 1} is held for it`}
              >
                <span>FUSED</span>
              </button>
            );
          })}
          {view.phase !== 'mulligan' &&
            ([1, 0] as Side[]).flatMap(side =>
              units
                .filter(x => x.owner === side && CARD[x.card].kind === 'champion')
                .map((c, i) => (
                  <Tracker
                    key={`tr${c.iid}`}
                    unit={c}
                    index={i}
                    mine={side === YOU}
                    round={shown.round}
                    waived={view.players[side].showcase}
                    fusedUntil={shown.players[side].fused?.champion === c.iid ? shown.players[side].fused!.until : null}
                    onOpen={() => setChain({ side, hero: CARD[c.card].hero! })}
                  />
                )),
            )}
          <UnitPlates duel={duel} reading={reading} choice={choice} dragging={dragging} />
          {/* your hand */}
          <Hand duel={duel} choice={choice} reading={reading} dragging={dragging} ctl={ctl} />
          <DrawnCard ctl={ctl} />
          <RoundSign shown={shown} />
          <StackView duel={duel} choice={choice} low={!!online} foe={ctl.foeName} />
          <Outcome duel={duel} reading={reading} />
          <div className="lg-left">
            {adventure && (
              <BossPanel ctl={ctl} onInspect={card => setInspect(card ? { card, at: 'field' } : null)} onOpen={id => setLook({ id })} />
            )}
            {puzzle && !ctl.over && <PuzzlePlate end={puzzle} />}
            {!ctl.run && <History feed={ctl.feed} log={ctl.log} onOpen={() => setHistory(true)} />}
          </div>
          {!ctl.run && !adventure && !puzzle && <Talk ctl={ctl} foe={foeHero} />}
          <ActionButtons choice={choice} duel={duel} reading={reading} ctl={ctl} />
          {shownHint && !menu && !sel && (
            <CoachHint
              hint={shownHint}
              onClose={() => setDismissed(d => [...d, shownHint.id])}
              onOff={() => onSettings({ ...ctl.settings, coach: false })}
            />
          )}
          {aim && act && <Aim {...aim} stage={stage} />}
          {ghostCard && (
            <div className="lg-ghost" ref={ghost} aria-hidden="true">
              <CardFace card={comesAs(view, YOU, ghostCard.card)} cost={costOf(view, YOU, CARD[ghostCard.card])} className="hand" />
            </div>
          )}
          {banner && (
            <div key={banner.key} className="lg-announce" role="status" data-testid="lg-announce">
              <b>{banner.title}</b>
              {banner.sub && <small>{banner.sub}</small>}
            </div>
          )}
          <Finale duel={duel} ctl={ctl} />
          <HistoryPanel duel={duel} ctl={ctl} />
          <Piles duel={duel} />
          {online && <OnlineBar ctl={ctl} session={online.session} />}
          {online && !ctl.over && <LinkNotice net={online.session.net} onLeave={onLeave} />}
          {adventure && <CueOverlay ctl={ctl} />}
          <button
            type="button"
            className="lg-menu-btn"
            aria-label="Menu"
            title="Menu (Esc)"
            onClick={() => setMenu('pause')}
            data-testid="lg-menu"
            data-pad-start
          >
            <Medal n="difficulty" size="sm" />
          </button>
          {(prompt || ctl.notice) && (
            <p className={`lg-prompt ${ctl.notice ? 'warn' : ''}`} role="status" data-testid="lg-prompt">
              {ctl.notice || prompt}
            </p>
          )}
          {ctl.run && !ctl.run.finished && (
            <LessonCoach
              ctl={ctl}
              onSkip={() => {
                ctl.run!.skip();
                ctl.touch();
              }}
              onExit={onLeave}
            />
          )}
          {ctl.reveal?.label && (
            <div key={ctl.reveal.key} className="lg-reveal" data-testid="lg-reveal">
              <small>{ctl.reveal.label}</small>
              <CardFace card={ctl.reveal.card} className="big" />
            </div>
          )}
          <FocusCard reading={reading} duel={duel} ctl={ctl} />
          <Mulligan duel={duel} ctl={ctl} />
          {chain && !ctl.over && (
            <Viewer
              id={`${chain.hero}_champion`}
              onClose={() => setChain(null)}
              unit={units.find(x => x.owner === chain.side && CARD[x.card].kind === 'champion' && CARD[x.card].hero === chain.hero)}
              waived={view.players[chain.side].showcase}
              testId="lg-chain-modal"
              closeTestId="lg-chain-x"
            />
          )}
          {look && !ctl.over && (
            <Viewer
              id={look.id}
              list={look.list}
              unit={look.unit && units.find(x => x.iid === look.unit!.iid)}
              waived={!!look.unit && view.players[look.unit.owner].showcase}
              onId={id => setLook({ ...look, id })}
              onClose={() => setLook(null)}
              testId="lg-look"
              closeTestId="lg-look-x"
            />
          )}
          <DuelPause duel={duel} reading={reading} ctl={ctl} adventure={adventure} online={online} puzzle={puzzle} onLeave={onLeave} />
          {puzzle && ctl.over && <PuzzleResult ctl={ctl} end={puzzle} hero={stood(ctl.missed ? null : YOU)} onLeave={onLeave} />}
          {menu === 'concede' && !ctl.over && (
            <Ask
              title="Give up this duel?"
              yes="Give up"
              no="Keep playing"
              yesTestId="lg-concede"
              onNo={() => setMenu('pause')}
              onYes={() => {
                ctl.act({ type: 'concede', side: YOU });
                setMenu(null);
              }}
            >
              {adventure ? 'The duel is lost, and the run ends with it.' : 'It counts as a loss.'}
            </Ask>
          )}
          {menu === 'options' && !ctl.over && (
            <OptionsScreen kicker="Duel paused" doneTestId="lg-menu-back" onClose={() => setMenu('pause')}>
              <LegendsOptions settings={ctl.settings} onSettings={onSettings} />
            </OptionsScreen>
          )}
          {menu === 'rules' && !ctl.over && (
            <Dialog
              title="Rules"
              kicker="Duel paused"
              size="xl"
              className="rules"
              onClose={() => setMenu('pause')}
              closeTestId="lg-menu-back"
            >
              <Rules />
            </Dialog>
          )}
          {ctl.run?.finished && lesson && <LessonComplete run={ctl.run} end={lesson} />}
          {ctl.over && adventure && view.outcome && <AdventureResult ctl={ctl} end={adventure} hero={stood(view.outcome.winner)} />}
          {ctl.over && online && (
            <OnlineResult
              ctl={ctl}
              session={online.session}
              onTable={online.onTable}
              onLeave={onLeave}
              hero={stood(
                ctl.endInfo?.winner === undefined
                  ? (view.outcome?.winner ?? null)
                  : ctl.endInfo.winner === online.session.net.seat
                    ? YOU
                    : ctl.endInfo.winner === null
                      ? null
                      : THEM,
              )}
            />
          )}
          <DuelResult
            duel={duel}
            reading={reading}
            ctl={ctl}
            adventure={adventure}
            online={online}
            onRematch={onRematch}
            onChangeDeck={onChangeDeck}
            onLeave={onLeave}
          />
        </div>
      </div>
      <FormReveal />
    </main>
  );
}
