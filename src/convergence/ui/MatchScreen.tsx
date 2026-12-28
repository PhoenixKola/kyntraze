/** The match screen for the eight-seat Tournament and for Academy lessons. Everything that decides anything lives in the pure core (match.ts, tournament.ts, ai.ts); this file draws it, routes input (pointer, drag, keyboard), and keeps the clock honest: planning pauses while the tab is hidden or a menu is open, and one Ready or one Next advances exactly one round. */
import { PanelsSheet, LeaveAsk, OutCard, Paused } from './match/Dialogs';
import { Cells } from './match/Cells';
import { BenchAndShop, Economy, GoButtons } from './match/Dock';
import { TopBar } from './match/TopBar';
import { useBoard } from './match/useBoard';
import { useTableState } from './match/useTableState';
import { useActions } from './match/useActions';
import { useTableInput } from './match/useTableInput';
import { useFight } from './match/useFight';
import { useOnlineTable } from './match/useOnlineTable';
import { useTableView } from './match/useTableView';
import { ResultCard, LessonOver, RoundBoard } from './match/Results';
import type { Props, Session, OnlineSession, OnlineCtl } from './match/shared';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { place, traitStates } from '../core/match';
import { UNIT } from '../content/units';
import { RELIC } from '../content/relics';
import type { OnlineNote } from '../save/save';
import { Stage, type StageApi } from './Stage';
import { Btn, Portrait } from './kit';
import { Ascend } from './Ascend';
import { TraitPanel } from './Traits';
import { RelicIcon } from './Items';
import { ChoiceOverlay } from './Choice';
import { OptionsPanel } from './Options';
import { Face } from './Standings';
import type { UiPhase } from '../core/lessons';
import { EndScreen } from './EndScreen';
import { buildReplica, applyOver, applyResult, type Replica } from '../net/replica';
import { LinkNotice } from '../../ui/LinkNotice';
import type { ConvergenceNet } from '../net/client';

export type { UiPhase };
const ALL_DEFS = Object.keys(UNIT);
export function MatchScreen(
  p: Omit<Props, 'session'> & { session: Session | OnlineSession; onNote?: (n: OnlineNote) => boolean; onLobby?: () => void },
) {
  if (p.session.kind === 'online') return <OnlineGate {...(p as Omit<Props, 'session'>)} net={p.session.net} onNote={p.onNote} />;
  const q = p as Props;
  return (
    <Stage art={q.art} defs={ALL_DEFS} settings={q.settings} className="trial tourney">
      {api => <MatchBody api={api} {...q} />}
    </Stage>
  );
}
/** the online table: a read-only picture of the last server frame (my seat first), re-drawn on every message, with my own pending placements laid over it until the server answers */
function OnlineGate(p: Omit<Props, 'session'> & { net: ConvergenceNet; onNote?: (n: OnlineNote) => boolean }) {
  const { net } = p,
    [, bump] = useReducer((n: number) => n + 1, 0),
    [flip, setFlip] = useState(false),
    repRef = useRef<Replica | null>(null);
  useEffect(() => net.on(bump), [net]);
  const rep = useMemo(() => {
    if (!net.view) return null;
    const r = buildReplica(net.view, repRef.current);
    if (net.result) applyResult(r, net.result);
    if (net.over) applyOver(r, net.over);
    for (const b of net.pending.values())
      if (b.type === 'place') place(r.m, 0, b.uid, b.bench !== undefined ? { bench: b.bench } : { cell: b.cell! });
    repRef.current = r;
    return r;
  }, [net, net.seq]);
  if (!rep)
    return (
      <main className="cv-online cv-ol-joining" role="status" data-testid="cv-ol-joining">
        <p>Joining the table…</p>
      </main>
    );
  return (
    <Stage art={p.art} defs={ALL_DEFS} settings={p.settings} flip={flip} online className="trial tourney">
      {api => <MatchBody api={api} {...p} session={{ kind: 'tournament', t: rep.t }} online={{ net, rep, setFlip, onNote: p.onNote }} />}
    </Stage>
  );
}

function MatchBody({ api, ...p }: { api: StageApi } & Props & { online?: OnlineCtl }) {
  const state = useTableState({ p, api });
  const {
    session,
    phase,
    layout,
    toast,
    on,
    net,
    onExit,
    me,
    t,
    setScouting,
    drag,
    rdrag,
    m,
    flyers,
    banner,
    reduced,
    time,
    replay,
    result,
    fightLog,
    nameOf,
    mark,
    setMenu,
    setPhase,
    end,
    acc,
    recRef,
    onAgain,
    menu,
    watchBoard,
    settings,
    onSettings,
    setSpeed,
  } = state;
  const online = useOnlineTable({ state });
  const { away, desync, onlineNote, noteSaved } = online;

  const board = useBoard({ state, api });
  const { scoutSeat, live, onBoard } = board;

  const actions = useActions({ state, online, board });
  const { doPick } = actions;

  const bout = useFight({ state, online, p });
  const { closeReplay, next, playPair, continueWatch } = bout;

  const input = useTableInput({ board, state, actions, bout });

  const shown = useTableView({ state, actions, board, online, input, p, api });
  const { snap, scoutInfo, traits, holdings, meter, sheet, rival, table, pend, clockOn, spotOf } = shown;

  return (
    <main
      className="cv-play"
      data-testid="cv-trial"
      data-mode={session.kind}
      data-coach={p.focus?.(snap) ?? ''}
      data-result={phase === 'result' || phase === 'over' ? '1' : '0'}
      style={{ ['--top' as string]: `${layout.insets.top}px`, ['--bottom' as string]: `${layout.insets.bottom}px` }}
      aria-label={session.kind === 'tournament' ? 'Fracture Convergence tournament' : `Academy lesson: ${session.title}`}
    >
      <div className="cv-sr" role="status" aria-live="polite" data-testid="cv-live">
        {toast?.text ?? ''}
      </div>
      <TopBar state={state} shown={shown} board={board} />
      {on && net && phase !== 'over' && <LinkNotice net={net} onLeave={onExit} />}
      {on && net && phase !== 'over' && net.link !== 'closed' && (net.link !== 'open' || away || desync) && (
        <div
          className={`cv-ol-banner ${net.link !== 'open' ? 'warn' : ''}`}
          role="status"
          data-testid="cv-ol-banner"
          style={{ top: layout.insets.top + 6 }}
        >
          {net.link !== 'open' ? (
            <>
              <i className="cv-spin" aria-hidden="true" />
              <span>
                <b>Connection lost.</b> Reconnecting. Your seat is held for about 90 seconds; a bot plays it if you are away longer.
              </span>
            </>
          ) : desync ? (
            <span>
              <b>This build and the server disagree about this fight.</b> Update the game so every player sees the same battle. The result
              shown is still the server's.
            </span>
          ) : (
            <span>
              <b>A bot is playing your seat.</b> You resume at the start of the next round.
            </span>
          )}
        </div>
      )}

      {!layout.compact && (
        <aside
          className="cv-side left"
          style={{ top: layout.insets.top + 8, width: layout.sideW, bottom: layout.insets.bottom + 8 }}
          aria-label="Traits, doctrines and relics"
        >
          {scoutInfo}
          {traits}
          {!scoutSeat && holdings}
        </aside>
      )}
      {!layout.compact && (
        <aside
          className="cv-side right"
          style={{ top: layout.insets.top + 8, width: layout.sideW, bottom: layout.insets.bottom + 8 }}
          aria-label={meter ? 'Damage meter' : sheet ? 'Unit details' : 'Standings'}
        >
          {meter ?? sheet ?? rival}
        </aside>
      )}

      {layout.compact && phase === 'prep' && (
        <>
          <aside className="cv-rail left" style={{ top: layout.insets.top + 6, bottom: layout.insets.bottom + 4 }} aria-label="Traits">
            <TraitPanel states={traitStates(scoutSeat ?? me)} rail />
          </aside>
          <aside className="cv-rail right" style={{ top: layout.insets.top + 6, bottom: layout.insets.bottom + 4 }} aria-label="Standings">
            {table(true)}
          </aside>
        </>
      )}

      {scoutSeat && t && (
        <div className="cv-scoutbanner" role="status" data-testid="cv-scout-banner">
          <Face id={t.ids[scoutSeat.id]} size={30} />
          <span>
            VIEWING <b>{t.ids[scoutSeat.id].name.toUpperCase()}</b>
            <small>Public board · you cannot act on it</small>
          </span>
          <Btn v="primary" onClick={() => setScouting(null)} data-testid="cv-scout-return">
            BACK TO MY BOARD
          </Btn>
        </div>
      )}

      <Cells board={board} state={state} input={input} />

      {drag?.hud && me.pieces[drag.uid] && (
        <div className="cv-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <Portrait def={me.pieces[drag.uid].def} />
        </div>
      )}
      {rdrag && (
        <div className="cv-ghost relic" style={{ left: rdrag.x, top: rdrag.y }} aria-hidden="true">
          <RelicIcon id={RELIC[m.relics[rdrag.inst]].id} />
        </div>
      )}
      {flyers.map(f => (
        <div
          key={f.id}
          className="cv-fly"
          aria-hidden="true"
          style={{
            left: f.from.left,
            top: f.from.top,
            width: f.from.width,
            height: f.from.height,
            ['--dx' as string]: `${f.to.left + f.to.width / 2 - f.from.left - f.from.width / 2}px`,
            ['--dy' as string]: `${f.to.top + f.to.height / 2 - f.from.top - f.from.height / 2}px`,
          }}
        >
          <Portrait def={f.def} wide />
        </div>
      ))}

      {toast && (
        <div
          className={`cv-toast ${toast.bad ? 'bad' : ''}`}
          style={{ bottom: layout.insets.bottom + 10 }}
          data-testid="cv-toast"
          key={toast.n}
          aria-hidden="true"
        >
          {toast.text}
        </div>
      )}
      {banner && (
        <div className={`cv-banner ${reduced ? 'calm' : ''}`} data-testid="cv-banner" aria-hidden="true">
          <span>{banner}</span>
        </div>
      )}
      {pend && <ChoiceOverlay pending={pend} onPick={doPick} seconds={clockOn ? Math.max(0, time) : null} />}

      <footer className={`cv-dock ${phase !== 'prep' ? 'folded' : ''}`} style={{ height: layout.insets.bottom }}>
        <Economy state={state} shown={shown} actions={actions} />
        <BenchAndShop state={state} input={input} board={board} shown={shown} actions={actions} online={online} />
        <GoButtons state={state} bout={bout} board={board} online={online} shown={shown} />
      </footer>

      {phase === 'replay' && replay && (
        <div className="cv-replaybar" role="status" data-testid="cv-replaybar">
          <span>
            REPLAY · <b>{replay.label}</b>
          </span>
          {replay.done && (
            <Btn v="primary" onClick={closeReplay} data-testid="cv-replay-close">
              BACK TO RESULTS
            </Btn>
          )}
          {!replay.done && (
            <Btn v="quiet" onClick={closeReplay}>
              CLOSE
            </Btn>
          )}
        </div>
      )}
      {phase === 'result' && result && (
        <ResultCard
          m={m}
          r={result}
          seats={fightLog.seats}
          onNext={next}
          nameOf={nameOf}
          tournament={!!t}
          onBoard={() => {
            mark('board');
            setMenu('board');
          }}
          online={on ? { eliminated: me.eliminated, left: time, onContinue: () => setPhase('out') } : undefined}
        />
      )}
      <OutCard state={state} bout={bout} />
      {phase === 'over' && t && end && (
        <EndScreen
          t={t}
          data={end}
          acc={acc.current}
          rec={recRef.current}
          after={p.after}
          onExit={onExit}
          onAgain={onAgain}
          onSetup={p.onSetup}
          online={
            on && onlineNote && net
              ? {
                  note: onlineNote,
                  humans: onlineNote.humans,
                  abandoned: !!net.over?.abandoned,
                  here: net.room ? 1 : 0,
                  saved: noteSaved,
                  onRematch: () => net.rematch(),
                  link: net.link,
                }
              : undefined
          }
        />
      )}
      {phase === 'over' && !t && <LessonOver m={m} onExit={onExit} />}
      {menu === 'board' && t && (
        <RoundBoard
          t={t}
          onWatch={playPair}
          onClose={() => {
            if (!on && (phase === 'watch' || watchBoard)) continueWatch();
            else setMenu(null);
          }}
          spectating={!on && (phase === 'watch' || watchBoard)}
        />
      )}
      <PanelsSheet state={state} shown={shown} />
      <Paused state={state} board={board} />
      {menu === 'options' && (
        <OptionsPanel
          settings={settings}
          onChange={s => {
            onSettings(s);
            setSpeed(s.speed);
          }}
          onClose={() => setMenu('pause')}
          doneTestId="cv-options-back"
        />
      )}
      <LeaveAsk state={state} />
      {live && onBoard.length === 0 && !pend && !p.coach && (
        <p className="cv-coach" role="status">
          {me.bench.some(b => b !== null)
            ? 'Select a unit on your bench, then a cell on your half of the board.'
            : 'Buy a unit from the shop below to begin.'}
        </p>
      )}
      {p.coach && phase !== 'over' && p.coach(snap)}
      <Ascend s={me} spot={spotOf} noMotion={reduced} />
    </main>
  );
}
