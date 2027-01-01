import { type ChronicleId, CHRONICLE_BY_ID, nextChronicle } from '../b31/chronicles';
import type { NetClient } from '../net/RemoteSimulation';
import type { StoryBeat } from '../b22/story';
import type { GameBridge } from '../bridge/GameBridge';
import { type ArenaId, ARENAS } from '../content/arenas';
import { useRef, useState, useSyncExternalStore, useEffect } from 'react';
import { TouchStick } from '../ui/TouchControls';
import { useTouch } from '../ui/touch';
import { usePadLost } from '../ui/padLost';
import { warmForms } from '../ui/revealStore';
import { type ChronResult, ResultsScreen, type OnlineResultView } from './ui/ResultsScreen';
import { loadSave } from '../sim/SaveSystem';
import { keyHint } from './keyHint';
import { Hud } from './ui/Hud';
import { FormReveal } from '../ui/FormReveal';
import { MasteryCue, DojoPanel } from './ui/MasteryUi';
import { PracticeMeter, PracticeSetup } from './ui/PracticeRoom';
import { LoadingScreen } from './ui/LoadingScreen';
import { AscensionPicker } from './ui/AscensionPicker';
import { LevelUpScreen } from './ui/LevelUpScreen';
import { HERO_BY_ID } from '../content/heroes';
import { OdysseyOverlay } from './ui/OdysseyUi';
import { PauseMenu } from './ui/PauseMenu';
import { StoryPanel } from './ui/StoryPanel';

export function GameStage({
  bridge,
  seed,
  arena,
  pad,
  modeLabel,
  onHome: leaveToTitle,
  onLobby,
  onRematchLobby,
  onProgress,
  onSettings,
  settingsOpen,
  outro,
  chronId,
  onChronNext,
  onChronMap,
  onOutroSeen,
}: {
  chronId?: ChronicleId | null;
  onChronNext?: (id: ChronicleId) => void;
  onChronMap?: () => void;
  onOutroSeen?: () => void;
  onLobby: (note?: string) => void;
  onRematchLobby: (net: NetClient) => void;
  outro?: StoryBeat;
  bridge: GameBridge;
  seed: number;
  arena: ArenaId;
  pad: boolean;
  modeLabel?: string;
  onHome: () => void;
  onProgress: () => void;
  onSettings: () => void;
  settingsOpen: boolean;
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const snapshot = useSyncExternalStore(
    listener => bridge.subscribe(listener),
    () => bridge.snapshot(),
  );
  const touch = useTouch();
  const [outroSeen, setOutroSeen] = useState(false);
  const [ready, setReady] = useState(false);
  const onHome = () => {
    bridge.getNet()?.close();
    leaveToTitle();
  };
  const [setup, setSetup] = useState(false);
  const openSetup = () => {
    setSetup(true);
    bridge.pause();
  };
  const canSetup = ready && !!snapshot.room && snapshot.phase === 'running';
  useEffect(() => {
    if (!canSetup) return;
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'KeyT' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      setSetup(true);
      bridge.pause();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [canSetup, bridge]);
  const net = bridge.getNet(),
    [, netTick] = useState(0);
  useEffect(() => {
    if (!net) return;
    return net.on(() => {
      netTick(n => n + 1);
      if (net.partnerLeft) {
        net.close();
        onLobby('Your partner left the run. Create or join a room to play again.');
      } else if (net.status === 'connected' && net.room?.state === 'lobby' && net.result) {
        net.result = null;
        onRematchLobby(net);
      }
    });
  }); // a rematch: the same connection and room go back to the lobby
  usePadLost(() => bridge.pause());
  const leaving = useRef(false);
  useEffect(() => {
    const keep = () => {
      if (!leaving.current) bridge.keep();
    };
    const hidden = () => {
      if (document.visibilityState === 'hidden') keep();
    };
    const timer = window.setInterval(keep, 20_000);
    window.addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', keep);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [bridge]);
  // a pick or a pause is the natural place to be put back to
  useEffect(() => {
    if (!leaving.current && (snapshot.phase === 'upgrade' || snapshot.phase === 'paused')) bridge.keep();
  }, [snapshot.phase, bridge]);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (!ready) return;
    const h = bridge.loadingHeroes(),
      t = window.setTimeout(() => {
        warmForms(h.hero);
        if (h.partner) warmForms(h.partner);
      }, 900);
    return () => window.clearTimeout(t);
  }, [ready, bridge]);
  useEffect(() => {
    const load = (e: Event) => setProgress(Math.max(0, Math.min(1, (e as CustomEvent<number>).detail)));
    const done = () => setReady(true);
    window.addEventListener('kyntraze-load', load);
    window.addEventListener('kyntraze-ready', done);
    return () => {
      window.removeEventListener('kyntraze-load', load);
      window.removeEventListener('kyntraze-ready', done);
    };
  }, []);
  useEffect(() => {
    if (!host) return;
    let game: { destroy(removeCanvas: boolean): void } | null = null,
      gone = false;
    void import('../game/createGame').then(m => {
      if (!gone) game = m.createGame(host, bridge, seed, arena);
    });
    return () => {
      gone = true;
      game?.destroy(true);
    };
    // Settings are updated as menu state; effect should NOT recreate active game.
  }, [host, bridge, seed, arena]);
  const chron: ChronResult | undefined =
    chronId && (snapshot.phase === 'victory' || snapshot.phase === 'dead')
      ? (() => {
          const c = CHRONICLE_BY_ID[chronId],
            sv = loadSave(),
            nx =
              snapshot.phase === 'victory'
                ? nextChronicle({ chronicles: sv.b22?.chronicles, story: { done: sv.b22?.story?.done ?? [] } }, chronId)
                : null;
          return {
            kicker: c.kicker,
            name: c.name,
            reward: bridge.firstClearMarks(),
            onNext: nx && onChronNext ? () => onChronNext(nx) : undefined,
            nextLabel: nx === 'finale' ? 'THE FINALE' : 'NEXT CHAPTER',
            onMap: () => onChronMap?.(),
          };
        })()
      : undefined;
  const hint = (slot: Parameters<typeof keyHint>[0]) =>
    keyHint(slot, { pad, chooser: snapshot.party?.chooser ?? 0, coop: !!snapshot.party && !bridge.getNet() });
  return (
    <div data-thumbs={touch ? 1 : 0} className={`game-shell ${snapshot.dojo || snapshot.room ? 'in-dojo' : ''}`} data-testid="game-shell">
      <div role="group" className="arena-viewport" ref={setHost} aria-label="Playable Kyntraze arena" />
      {ready && (
        <Hud
          s={snapshot}
          pad={pad}
          onPause={() => bridge.togglePause()}
          reduced={bridge.calm()}
          onForm={(f, go) => bridge.pickForm(f, go)}
          onKey={code => bridge.pressKey(code)}
          touch={touch && snapshot.phase === 'running' ? bridge : undefined}
        />
      )}
      {ready && touch && snapshot.phase === 'running' && <TouchStick onMove={(x, y) => bridge.touchMove(x, y)} />}
      {ready && <FormReveal />}
      {ready && snapshot.mastery && <MasteryCue m={snapshot.mastery} reduced={bridge.calm()} />}
      {ready && snapshot.dojo && snapshot.phase === 'running' && (
        <DojoPanel d={snapshot.dojo} onCmd={c => bridge.dojo(c)} onExit={onHome} />
      )}
      {ready && snapshot.room && snapshot.phase === 'running' && (
        <PracticeMeter v={snapshot.room} onSetup={openSetup} onReset={() => bridge.room({ do: 'reset' })} onLeave={onHome} />
      )}
      {snapshot.room && setup && snapshot.phase === 'paused' && (
        <PracticeSetup
          v={snapshot.room}
          hero={HERO_BY_ID[snapshot.hero].name}
          send={c => bridge.room(c)}
          onClose={() => {
            setSetup(false);
            bridge.togglePause();
          }}
          onLeave={onHome}
        />
      )}
      {!ready && (
        <LoadingScreen
          objective={chronId ? CHRONICLE_BY_ID[chronId].objective : undefined}
          progress={progress}
          classic={!modeLabel || modeLabel === 'CLASSIC'}
          arena={ARENAS[arena].name}
          arenaId={arena}
          hero={bridge.loadingHeroes().hero}
          boon={snapshot.boon}
          contract={snapshot.contract}
          seed={snapshot.seed}
          partner={bridge.loadingHeroes().partner}
        />
      )}
      {(snapshot.phase === 'upgrade' || snapshot.phase === 'extract') &&
        snapshot.asc &&
        (snapshot.asc.branch || snapshot.asc.relics || snapshot.asc.extract) && (
          <AscensionPicker
            branchKey={snapshot.asc.branch ? hint(snapshot.asc.branch.slot) : null}
            asc={snapshot.asc}
            onBranch={id => bridge.chooseBranch(id)}
            onRelic={id => bridge.chooseRelic(id)}
            onExtract={() => bridge.extract()}
            onPushOn={() => bridge.pushOn()}
          />
        )}
      {snapshot.phase === 'upgrade' &&
        !(snapshot.asc?.branch || snapshot.asc?.relics) &&
        snapshot.cards.length === 0 &&
        !snapshot.asc?.legend && (
          <div className="overlay lu" data-testid="waiting-pick">
            <section className="lu-in" role="status">
              <header className="lu-head">
                <p className="lu-kick">CO-OP</p>
                <h2>YOUR PARTNER IS CHOOSING</h2>
              </header>
            </section>
          </div>
        )}
      {snapshot.phase === 'upgrade' &&
        !(snapshot.asc?.branch || snapshot.asc?.relics) &&
        (snapshot.cards.length > 0 || !!snapshot.asc?.legend) && (
          <LevelUpScreen
            key={`${snapshot.party?.chooser ?? 'solo'}|${snapshot.level}|${snapshot.cards.map(c => c.id).join(',')}`}
            hint={hint}
            legend={snapshot.asc?.legend ?? null}
            onLegend={id => bridge.chooseLegendary(id)}
            level={snapshot.level}
            reward={snapshot.rewardPick}
            beaten={snapshot.run.beaten}
            who={
              snapshot.party && !bridge.getNet()
                ? HERO_BY_ID[(snapshot.party.chooser === 1 && snapshot.partner?.hero) || snapshot.hero]?.name
                : undefined
            }
            cards={snapshot.cards}
            owned={snapshot.owned}
            onChoose={id => bridge.choose(id)}
            rerolls={snapshot.rerolls}
            banishes={snapshot.banishes}
            onReroll={() => bridge.reroll()}
            onBanish={id => bridge.banish(id)}
          />
        )}
      {snapshot.ody &&
        snapshot.phase === 'odyssey' &&
        (() => {
          const net = bridge.getNet(),
            room = net?.room,
            n = snapshot.party || snapshot.partner ? 2 : 1,
            slots = net ? [room?.you ?? 0] : Array.from({ length: n }, (_, i) => i),
            epoch = snapshot.ody!.ix;
          return (
            <OdysseyOverlay
              o={snapshot.ody!}
              slots={slots}
              epoch={epoch}
              online={!!net}
              names={net && room ? room.players.map(p => p.name) : ['P1', 'P2']}
              onDepart={() => bridge.odyDepart()}
              onStay={() => bridge.odyStay()}
              onPick={(sl, id) => bridge.odyPick(sl, id, epoch)}
              onVote={(sl, id) => bridge.odyVote(sl, id, epoch)}
              onAbstain={sl => bridge.odyVote(sl, 'abstain', epoch)}
            />
          );
        })()}
      {snapshot.phase === 'paused' && !settingsOpen && !setup && (
        <PauseMenu
          s={snapshot}
          online={!!bridge.getNet()}
          modeLabel={bridge.getNet() ? undefined : snapshot.dojo ? 'MASTERY DOJO' : snapshot.room ? 'PRACTICE ROOM' : modeLabel}
          onSetup={snapshot.room ? () => setSetup(true) : undefined}
          onResume={() => bridge.togglePause()}
          onLater={
            bridge.keeps()
              ? () => {
                  bridge.keep();
                  leaving.current = true;
                  onHome();
                }
              : undefined
          }
          onHome={() => {
            leaving.current = true;
            bridge.forget();
            onHome();
          }}
          onSettings={onSettings}
        />
      )}
      {outro && !outroSeen && snapshot.phase === 'victory' && snapshot.victoryShown && (
        <StoryPanel
          beat={outro}
          onDone={() => {
            setOutroSeen(true);
            onOutroSeen?.();
          }}
        />
      )}
      {(!outro || outroSeen || snapshot.phase !== 'victory') &&
        ((snapshot.phase === 'dead' && snapshot.deathShown) || (snapshot.phase === 'victory' && snapshot.victoryShown)) && (
          <ResultsScreen
            s={snapshot}
            onRetry={() => window.dispatchEvent(new CustomEvent('kyntraze-retry'))}
            onHome={onHome}
            onProgress={onProgress}
            onEndless={() => bridge.continueEndless()}
            chron={chron}
            online={
              net
                ? onlineResult(net, () => {
                    net.close();
                    onLobby();
                  })
                : undefined
            }
          />
        )}
      {net && (
        <NetStatusOverlay
          net={net}
          onLeave={onHome}
          onLobby={() => {
            net.close();
            onLobby();
          }}
        />
      )}
    </div>
  );
}
/** P02: the authoritative online result plus both seats' rematch state; null until the server's result arrives */
export function onlineResult(net: NetClient, onLobby: () => void): OnlineResultView | undefined {
  const r = net.result,
    room = net.room;
  if (!r || !room) return undefined;
  const me = room.players[room.you],
    them = room.players.find((_, i) => i !== room.you);
  return {
    label: r.label ?? room.label ?? '',
    ranked: !!r.ranked,
    rank: r.rank,
    partnerHere: !!them && them.connected,
    mine: !!me?.rematch,
    theirs: !!them?.rematch,
    onRematch: () => net.rematch(),
    onLobby,
  };
}
/** P02: the online connection's state during a run: a resume in progress (play is frozen, nothing is sent) or a terminal reason with a way out */
export function NetStatusOverlay({ net, onLeave, onLobby }: { net: NetClient; onLeave: () => void; onLobby: () => void }) {
  const [, tick] = useState(0),
    now = Date.now(); /* read at render: a value kept from an earlier render would overstate the time left */
  useEffect(() => {
    if (net.status !== 'reconnecting') return;
    const t = setInterval(() => tick(n => n + 1), 500);
    return () => clearInterval(t);
  }, [net.status]);
  const them = net.room?.players.find((_, i) => i !== net.room?.you);
  if (net.status === 'reconnecting')
    return (
      <div className="overlay lu net-overlay" data-testid="net-reconnecting">
        <section className="lu-in" role="status" aria-live="polite">
          <header className="lu-head">
            <p className="lu-kick">ONLINE</p>
            <h2>CONNECTION LOST · RECONNECTING</h2>
          </header>
          <p className="lu-text">
            Your seat is held for a short time. Play is frozen on this screen until the connection returns (
            {Math.max(0, Math.ceil((net.resumeUntil - now) / 1000))} s).
          </p>
          <div className="lu-acts">
            <button type="button" className="rx-btn ghost" onClick={onLeave} data-testid="net-leave">
              Leave the run
            </button>
          </div>
        </section>
      </div>
    );
  if (net.status === 'failed' && net.room?.state !== 'ended')
    return (
      <div className="overlay lu net-overlay" data-testid="net-failed">
        <section className="lu-in" role="alert">
          <header className="lu-head">
            <p className="lu-kick">ONLINE</p>
            <h2>CONNECTION LOST</h2>
          </header>
          <p className="lu-text" data-testid="net-failure">
            {net.failure ?? 'Disconnected.'}
          </p>
          <div className="lu-acts">
            <button type="button" className="rx-btn gold" onClick={onLobby} data-testid="net-lobby">
              Online lobby
            </button>
            <button type="button" className="rx-btn ghost" onClick={onLeave}>
              Return to title
            </button>
          </div>
        </section>
      </div>
    );
  if (net.status === 'connected' && them && !them.connected && net.room?.state === 'running')
    return (
      <div className="net-partner-away" role="status" data-testid="net-partner-away">
        {them.name} lost the connection · seat held {them.grace ?? 0} s
      </div>
    );
  return null;
}
