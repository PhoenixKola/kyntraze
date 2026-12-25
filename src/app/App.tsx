import { FormReveal } from '../ui/FormReveal';
import { warmForms } from '../ui/revealStore';
import { Suspense, lazy, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { GameBridge } from '../bridge/GameBridge';
import { parseSeed } from '../core/SeededRng';
import { loadSave, patchSave, type GameSettings, type SaveV1 } from '../sim/SaveSystem';
import { HeroSelect } from './ui/HeroSelect';
import { ArenaSelect } from './ui/ArenaSelect';
import type { HeroId } from '../content/heroes';
import { ARENAS, DEFAULT_ARENA, isArenaId, type ArenaId } from '../content/arenas';
import { Hud } from './ui/Hud';
import { LevelUpScreen } from './ui/LevelUpScreen';
import { PauseMenu } from './ui/PauseMenu';
import { AscensionPicker } from './ui/AscensionPicker';
import { ModeSelect, type ModeChoice } from './ui/ModeSelect';
import { OnlineLobby } from './ui/OnlineLobby';
import { ArchivesScreen } from './ui/ArchivesScreen';
import type { NetClient } from '../net/RemoteSimulation';
import { migrateB22 } from '../b22/save';
import { CLASSIC_ARENAS, REALM_ARENAS } from '../content/arenas';
import { DojoPanel, MasteryCue } from './ui/MasteryUi';
import {
  CLASSIC_PLAN,
  planFor,
  rivalHuntPlan,
  withLiving,
  canLive,
  withBondArts,
  canBond,
  canMastery,
  withMastery,
  dojoPlan,
  type RunPlan,
} from '../b22/plan';
import { dailyChallenge, weeklyChallenge } from '../b22/challenges';
import type { RelicId } from '../b22/relics';
import { StoryPanel } from './ui/StoryPanel';
import { chapterStory, type StoryBeat } from '../b22/story';
import { ResultsScreen, type ChronResult, type OnlineResultView } from './ui/ResultsScreen';
import { ChroniclesScreen } from './ui/ChroniclesScreen';
import { CHRONICLE_BY_ID, nextChronicle, type ChronicleId } from '../b31/chronicles';
import { SettingsPanel } from './ui/SettingsPanel';
import { ProgressionScreen, type ProgressTab } from './ui/ProgressionScreen';
import { sharedAbilityAudio } from '../game/audio/abilityAudio';
import { installUiSounds } from './uiSounds';
import { ControllerBadge } from './ui/ControllerBadge';
import { useControllerNav } from './ui/useControllerNav';
import { PadContext } from './ui/Chrome';
import { LoadingScreen } from './ui/LoadingScreen';
import { ModeBoundary } from '../ui/ModeBoundary';
import { installFeel } from '../ui/feel';
import { PortraitNotice } from '../ui/PortraitNotice';
import { OdysseyOverlay } from './ui/OdysseyUi';
import { HERO_BY_ID } from '../content/heroes';
import '../ui/fonts.css';
import '../ui/tokens.css';
import '../ui/themes.css';
import '../ui/kx.css';
import './shared-empty.css';
const TacticsRoot = lazy(() => import('../tactics/ui/TacticsRoot').then(m => ({ default: m.TacticsRoot })));
const LegendsRoot = lazy(() => import('../legends/ui/LegendsRoot').then(m => ({ default: m.LegendsRoot })));
const ConvergenceRoot = lazy(() => import('../convergence/ui/ConvergenceRoot'));
const BeastsRoot = lazy(() => import('../beasts/ui/BeastsRoot'));
const FractureArenaRoot = lazy(() => import('../arena/ui/ArenaRoot'));
import './ui.css';
import { keyHint } from './keyHint';
import { NexusHub, type NexusDest } from './ui/NexusHub';
import { UniversalTitle } from '../nexus/ui/Title';
import { CityRoot, type LaunchToken } from '../nexus/ui/CityRoot';
import { Archives } from '../nexus/ui/Archives';
import { QuickPlay } from '../nexus/ui/QuickPlay';
import { safeShortcut, type GameId, type SpaceId } from '../nexus/registry';
import { friendlyLaunchError, relaunchAfterReload, takeRelaunch, type Relaunch } from '../nexus/relaunch';
import { newReactions, readBeastIds, readEarnedForms, readStatuses, type DistrictStatus } from '../nexus/status';
import { browserKV as nexusKV, loadProfile as loadNexus, saveProfile as saveNexus } from '../nexus/save/profile';
import { isQaRoute, isUnlockAll } from '../sim/SaveSystem';
import '../nexus/ui/nexus63.css';
import './nexus.css';
import './hub.css';
import './b29.css';
import './b29-title.css';
import './b30.css';
import './kit.css';
import './loading.css';
import './b30-1-hud.css';
import './b31b.css';
import './hud.css';
import './hud-live.css';
import './scene.css';
type View =
  | 'title'
  | 'select'
  | 'arena'
  | 'progress'
  | 'game'
  | 'mode'
  | 'online'
  | 'archives'
  | 'nexus'
  | 'chronicles'
  | 'tactics'
  | 'legends'
  | 'convergence'
  | 'beasts'
  | 'fracturearena'
  | 'city';
/** Rush's own screens: one crash screen covers them all, so a failure never blanks the whole app */
const RUSH_VIEWS: ReadonlySet<View> = new Set<View>([
  'nexus',
  'chronicles',
  'mode',
  'archives',
  'online',
  'select',
  'progress',
  'arena',
  'game',
]);
const initialSave = loadSave();
const PORTRAIT_TITLE: Record<string, string> = {
  game: 'Fracture Rush',
  city: 'The Living Nexus',
  tactics: 'Fracture Tactics',
  legends: 'Fracture Legends',
  convergence: 'Fracture Convergence',
  beasts: 'Fracture Beasts',
  fracturearena: 'Fracture Arena',
};
interface RunSetup {
  odyssey?: { entry: 'gloam' | 'ashen' };
  net?: NetClient;
  coop?: HeroId;
  plan: RunPlan | null;
  challengeId?: string;
  startRelic?: RelicId | null;
  hero?: HeroId;
}
function GameStage({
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
  const [outroSeen, setOutroSeen] = useState(false);
  const onHome = () => {
    bridge.getNet()?.close();
    leaveToTitle();
  };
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
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    <div className={`game-shell ${snapshot.dojo ? 'in-dojo' : ''}`} data-testid="game-shell">
      <div className="arena-viewport" ref={setHost} aria-label="Playable Kyntraze arena" />
      {ready && (
        <Hud
          s={snapshot}
          pad={pad}
          onPause={() => bridge.togglePause()}
          reduced={bridge.getSettings().reducedEffects}
          onForm={(f, go) => bridge.pickForm(f, go)}
          onKey={code => bridge.pressKey(code)}
        />
      )}
      {ready && <FormReveal />}
      {ready && snapshot.mastery && <MasteryCue m={snapshot.mastery} reduced={bridge.getSettings().reducedEffects} />}
      {ready && snapshot.dojo && snapshot.phase === 'running' && (
        <DojoPanel d={snapshot.dojo} onCmd={c => bridge.dojo(c)} onExit={onHome} />
      )}
      {!ready && (
        <LoadingScreen
          objective={chronId ? CHRONICLE_BY_ID[chronId].objective : undefined}
          progress={progress}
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
      {snapshot.phase === 'paused' && !settingsOpen && (
        <PauseMenu
          s={snapshot}
          online={!!bridge.getNet()}
          modeLabel={bridge.getNet() ? undefined : snapshot.dojo ? 'MASTERY DOJO' : modeLabel}
          onResume={() => bridge.togglePause()}
          onHome={onHome}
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
function onlineResult(net: NetClient, onLobby: () => void): OnlineResultView | undefined {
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
function NetStatusOverlay({ net, onLeave, onLobby }: { net: NetClient; onLeave: () => void; onLobby: () => void }) {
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
const themeOf = (view: string) =>
  ({
    title: 'hub',
    city: 'hub',
    fracturearena: 'arena',
    tactics: 'tactics',
    legends: 'legends',
    convergence: 'convergence',
    beasts: 'beasts',
  })[view] ?? 'rush';
export default function App() {
  const pad = useControllerNav();
  const [view, setView] = useState<
    | 'title'
    | 'select'
    | 'arena'
    | 'progress'
    | 'game'
    | 'mode'
    | 'online'
    | 'archives'
    | 'nexus'
    | 'chronicles'
    | 'tactics'
    | 'legends'
    | 'convergence'
    | 'beasts'
    | 'fracturearena'
    | 'city'
  >('title');
  const appRoot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.body.dataset.game = themeOf(view);
  }, [view]);
  useEffect(() => installFeel(appRoot.current!), []);
  const [mode, setMode] = useState<ModeChoice>({ id: 'classic' });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [veil, setVeil] = useState(false);
  const [lobbyNote, setLobbyNote] = useState('');
  const [lobbyNet, setLobbyNet] = useState<NetClient | null>(null);
  type Origin = { kind: 'title'; via: 'quick' | 'compat' | 'archives' } | { kind: 'city'; via: 'portal' | 'quick' | 'map' };
  /** the screen the player opened from the Fracture Nexus: its BACK returns to the hub instead of its usual parent */
  const [hubEntry, setHubEntry] = useState<View | null>(null);
  /** Menu route change: the current screen eases out (~110 ms) and the next eases in. Input is never blocked after the swap; a second press during the exit is ignored. */
  const go = (to: View) => {
    if (leaving) return;
    if (to === 'nexus' || to === 'title') {
      /* back at the hub or title: the hub-entry shortcut is spent */
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setView(to);
      return;
    }
    setLeaving(true);
    window.setTimeout(() => {
      setView(to);
      setLeaving(false);
    }, 110);
  };
  const [save, setSave] = useState(initialSave);
  /** every menu edit goes onto the stored save: this component's copy can be older than what a run has written */
  const editSave = (change: (cur: SaveV1) => SaveV1) => setSave(patchSave(change));
  const openSettings = () => {
    setSave(loadSave());
    setSettingsOpen(true);
  };
  const [seedInput, setSeedInput] = useState(new URLSearchParams(window.location.search).get('seed') ?? '');
  const urlArena = new URLSearchParams(window.location.search).get('arena');
  const [arena, setArena] = useState<ArenaId>(isArenaId(urlArena) ? urlArena : (initialSave.arena ?? DEFAULT_ARENA));
  const [run, setRun] = useState<{ seed: number; serial: number; arena: ArenaId; setup: RunSetup }>({
    seed: 0,
    serial: 0,
    arena,
    setup: { plan: null },
  });
  const bridge = useMemo(() => {
    const base = run.serial === 0 ? save : loadSave();
    const b = new GameBridge(base, run.setup.hero);
    if (run.setup.coop) b.setCoop(run.setup.coop);
    if (run.setup.net) b.setNet(run.setup.net);
    if (run.setup.plan)
      b.setMode(run.setup.plan, {
        odyssey: run.setup.odyssey,
        startRelic: run.setup.startRelic,
        challengeId: run.setup.challengeId,
        hero: run.setup.hero,
      });
    return b;
  }, [run.serial]); // intentionally new per run
  const allowedArenas = mode.id === 'classic' ? CLASSIC_ARENAS : mode.id === 'fracture_expedition' ? REALM_ARENAS : undefined;
  const modeName =
    mode.id === 'boss_rush'
      ? `BOSS RUSH · ${mode.track ?? 'initiation'}${mode.practice ? ' (PRACTICE)' : ''}`.toUpperCase().replace(/_/g, ' ')
      : mode.id === 'vex_trial'
        ? `VEX TRIAL · CH ${mode.chapter ?? 1}`
        : mode.id.replace(/_/g, ' ').toUpperCase();
  const lockedHero = mode.id === 'vex_trial' ? ('vex' as HeroId) : null;
  const [story, setStory] = useState<StoryBeat | null>(null);
  const [chronId, setChronId] = useState<ChronicleId | null>(null);
  const [scene, setScene] = useState<{ beat: StoryBeat; after?: () => void } | null>(null);
  const markSeen = (id: ChronicleId, part: 'intro' | 'outro') =>
    editSave(cur => {
      const b = migrateB22(cur.b22),
        sid = `${id}.${part}`;
      return b.chronicles.seen.includes(sid)
        ? cur
        : { ...cur, b22: { ...b, chronicles: { ...b.chronicles, seen: [...b.chronicles.seen, sid] } } };
    });
  const startChronicle = (id: ChronicleId, intro = true) => {
    const c = CHRONICLE_BY_ID[id];
    const launch = () => {
      markSeen(id, 'intro');
      setScene(null);
      setChronId(id);
      setRun(r => ({
        seed: parseSeed(''),
        serial: r.serial + 1,
        arena: c.arena,
        setup: { plan: c.plan, hero: c.plan.heroLock ?? save.hero ?? 'kai' },
      }));
      setView('game');
    };
    if (intro) setScene({ beat: c.intro, after: launch });
    else launch();
  };
  useEffect(() => {
    if (view === 'nexus')
      editSave(cur => {
        const b = migrateB22(cur.b22);
        return { ...cur, b22: { ...b, chronicles: { ...b.chronicles, visits: b.chronicles.visits + 1 } } };
      });
    else if (view !== 'game') setSave(loadSave()); // whatever screen follows a run shows what the run saved
  }, [view]);
  const start = (same = false, skipStory = false) => {
    const ch = mode.id === 'vex_trial' ? chapterStory(mode.chapter ?? 1) : undefined;
    if (ch && !same && !skipStory) {
      setStory(ch.intro);
      return;
    }
    if (same) {
      setRun(s => ({ ...s, serial: s.serial + 1 }));
      setView('game');
      return;
    }
    setChronId(null);
    const now = Date.now();
    let setup: RunSetup = { plan: null },
      nextArena = arena,
      nextSeed = parseSeed(seedInput.trim());
    if (mode.id === 'daily_challenge' || mode.id === 'weekly_challenge') {
      const ch = mode.id === 'daily_challenge' ? dailyChallenge(now) : weeklyChallenge(now);
      setup = { plan: ch.plan, challengeId: ch.id, startRelic: ch.startRelic, hero: ch.hero ?? undefined };
      nextArena = ch.arena;
      nextSeed = ch.seed;
    } else if (mode.id === 'rival_hunt') {
      const r = mode.rival ?? 'vaelor';
      setup = { plan: rivalHuntPlan(r, mode.tier ?? 'standard', !!mode.practice), hero: lockedHero ?? undefined };
      nextArena = setup.plan?.arena ?? arena;
    } else if (mode.id === 'odyssey') {
      const entry = mode.entry ?? 'gloam';
      nextArena = entry;
      setup = { plan: planFor('odyssey', {}), odyssey: { entry } };
    } else if (mode.id !== 'classic') {
      const a = mode.id === 'fracture_expedition' && !REALM_ARENAS.includes(arena) ? REALM_ARENAS[0] : arena;
      nextArena = mode.id === 'vex_trial' ? (planFor('vex_trial', { chapter: mode.chapter ?? 1 }).arena ?? arena) : a;
      setup = {
        plan: planFor(mode.id, { arena: nextArena, track: mode.track, chapter: mode.chapter, practice: mode.practice }),
        hero: lockedHero ?? undefined,
      };
    } else if (!CLASSIC_ARENAS.includes(arena)) nextArena = CLASSIC_ARENAS[0];
    if (mode.dojo && mode.id === 'classic') {
      setRun(s => ({ seed: nextSeed, serial: s.serial + 1, arena: nextArena, setup: { plan: dojoPlan() } }));
      setView('game');
      return;
    } // B69: solo practice, no spawns or rewards
    if (mode.living) {
      const base = setup.plan ?? CLASSIC_PLAN;
      if (canLive(base)) setup = { ...setup, plan: withLiving(base) };
    } // B31B: opt-in world events; a distinct seed contract, unranked
    if (mode.bond) {
      const base = setup.plan ?? CLASSIC_PLAN;
      if (canBond(base)) setup = { ...setup, plan: withBondArts(base) };
    } // B68: opt-in companion techniques; a distinct seed contract, unranked
    if (mode.mastery) {
      const base = setup.plan ?? CLASSIC_PLAN;
      if (canMastery(base)) setup = { ...setup, plan: withMastery(base) };
    } // B69: opt-in advanced combat rules; unranked, own records
    setup = { ...setup, coop: mode.coop };
    setRun(s => ({ seed: nextSeed, serial: s.serial + 1, arena: nextArena, setup }));
    setView('game');
  };
  const outro = mode.id === 'vex_trial' ? chapterStory(mode.chapter ?? 1)?.outro : undefined;
  useEffect(() => {
    const retry = () => start(true);
    window.addEventListener('kyntraze-retry', retry);
    return () => window.removeEventListener('kyntraze-retry', retry);
  });
  const updateSettings = (next: GameSettings) => {
    bridge.setSettings(next);
    editSave(cur => ({ ...cur, settings: next }));
  };
  const chooseHero = (id: HeroId) => editSave(cur => ({ ...cur, hero: id }));
  const chooseArena = (id: ArenaId) => {
    setArena(id);
    editSave(cur => ({ ...cur, arena: id }));
  };
  // B16 audio: unlock on the first real gesture, follow the saved mix, play the title theme outside a run (the arena scene owns the score during one)
  useEffect(() => {
    const a = sharedAbilityAudio();
    const un = () => {
      void a?.unlock();
    };
    window.addEventListener('pointerdown', un);
    window.addEventListener('keydown', un);
    const off = installUiSounds();
    return () => {
      window.removeEventListener('pointerdown', un);
      window.removeEventListener('keydown', un);
      off();
    };
  }, []);
  useEffect(() => {
    const a = sharedAbilityAudio();
    a?.setVolumes(save.settings);
    a?.setMuted(save.settings.mute);
  }, [save.settings]);
  useEffect(() => {
    if (view !== 'game' && view !== 'nexus' && view !== 'city') sharedAbilityAudio()?.setCue('title', 1.2);
  }, [view]);
  const [progTab, setProgTab] = useState<ProgressTab>('armory');
  const [progFrom, setProgFrom] = useState<'title' | 'select' | 'nexus'>('title');
  /** Meta changes (purchase / equip / contract) are saved at once and survive navigation, reload and retries. */
  const updateMeta = (meta: SaveV1['meta']) => editSave(cur => ({ ...cur, meta }));
  const openProgress = (from: 'title' | 'select' | 'nexus', tab: ProgressTab = 'armory') => {
    setProgFrom(from);
    setProgTab(tab);
    setSave(loadSave());
    go('progress');
  };
  const home = () => {
    setHubEntry(null);
    setView('nexus');
    setSettingsOpen(false);
    setSave(loadSave());
  };
  const nexusGo = (d: NexusDest) => {
    if (d === 'title') {
      setHubEntry(null);
      exitGame('rush');
      return;
    }
    if (d === 'deploy') {
      setVeil(true);
      window.setTimeout(() => setVeil(false), 900);
      start();
      return;
    }
    if (d === 'settings') {
      openSettings();
      return;
    }
    if (d === 'armory' || d === 'contracts' || d === 'records') {
      setHubEntry('progress');
      openProgress('nexus', d === 'records' ? 'archives' : d);
      return;
    }
    if (d === 'rivals') {
      setMode(m => ({
        ...m,
        id: 'rival_hunt',
        rival: m.rival ?? 'vaelor',
        tier: m.tier ?? 'standard',
        track: undefined,
        chapter: undefined,
        entry: undefined,
      }));
      setHubEntry('mode');
      go('mode');
      return;
    }
    if (d === 'dojo') {
      setMode({ id: 'classic', dojo: true });
      setHubEntry('mode');
      go('mode');
      return;
    }
    if (d === 'chronicles') {
      setHubEntry('chronicles');
      setSave(loadSave());
      go('chronicles');
      return;
    }
    const to: View = d === 'heroes' ? 'select' : d === 'modes' ? 'mode' : d === 'online' ? 'online' : 'archives';
    setHubEntry(to);
    go(to);
  };
  // ---- B63 Living Nexus: origin matrix, launching and returning ------------------------------------------------------------------------
  const nexusOpts = () => ({ qa: isQaRoute(), preview: isUnlockAll() });
  const allStatuses = () => readStatuses(nexusKV(), nexusOpts());
  const [origin, setOrigin] = useState<Origin | null>(null),
    [entry, setEntry] = useState<string | null>(null),
    [titleQuick, setTitleQuick] = useState<GameId | null>(null),
    [cityEntry, setCityEntry] = useState<{ space: SpaceId; anchor: string } | null>(null),
    [cityQuick, setCityQuick] = useState<GameId | null>(null),
    [cityNotes, setCityNotes] = useState<string[]>([]),
    [cityKey, setCityKey] = useState(0);
  /** the title's pending or failed Quick Play launch: the tile it names shows the state, Retry reopens exactly that game */
  const [titleLaunch, setTitleLaunch] = useState<{ game: GameId; state: 'loading' | 'failed'; error: string; flag: { v: boolean } } | null>(
    null,
  );
  const snapshot = useRef<Record<GameId, DistrictStatus> | null>(null),
    live = useRef<LaunchToken | null>(null),
    departing = useRef(false),
    tokenSeq = useRef(0),
    quickFocus = useRef<GameId>(loadNexus().lastQuick);
  useEffect(() => {
    departing.current = false;
  }, [view]);
  const [cityAuto, setCityAuto] = useState<Relaunch | null>(null),
    [titleArchives, setTitleArchives] = useState<GameId | 'open' | null>(null);
  const VIEW_OF: Record<Exclude<GameId, 'rush'>, View> = {
    tactics: 'tactics',
    legends: 'legends',
    convergence: 'convergence',
    beasts: 'beasts',
    arena: 'fracturearena',
  };
  const LAZY: Partial<Record<GameId, () => Promise<unknown>>> = {
    tactics: () => import('../tactics/ui/TacticsRoot'),
    legends: () => import('../legends/ui/LegendsRoot'),
    convergence: () => import('../convergence/ui/ConvergenceRoot'),
    beasts: () => import('../beasts/ui/BeastsRoot'),
    arena: () => import('../arena/ui/ArenaRoot'),
  };
  const newToken = (flag = { v: false }): LaunchToken => ({ id: ++tokenSeq.current, cancelled: () => flag.v });
  /** One launch transaction for every origin: prepare the game's code first (a failed import rejects and nothing changes), one launch at a time, a cancelled token frees the slot at once and its late result is ignored, and a launch that already departed cannot start a second game. */
  const launchGame = async (g: GameId, shortcut: string | null, from: Origin, token: LaunchToken = newToken()) => {
    if (departing.current || (live.current && !live.current.cancelled())) return;
    live.current = token;
    try {
      await LAZY[g]?.();
    } catch (e) {
      if (live.current === token) live.current = null;
      throw e instanceof Error ? e : new Error('The game files did not load.');
    }
    if (live.current !== token || token.cancelled()) return;
    live.current = null;
    departing.current = true;
    snapshot.current = allStatuses();
    setOrigin(from);
    const sc = safeShortcut(g, shortcut);
    setEntry(sc);
    setTitleLaunch(null);
    const nx = loadNexus();
    if (nx.lastQuick !== g) saveNexus({ ...nx, lastQuick: g });
    if (g === 'rush') {
      setSettingsOpen(false);
      if (sc) nexusGo(sc as NexusDest);
      else {
        setHubEntry(null);
        go('nexus');
      }
    } else go(VIEW_OF[g]);
  };
  /** Title Quick Play: the chosen tile shows "Opening…" until the game's code is ready; closing Quick Play cancels it; a failure names the game and Retry reopens that same game. */
  const titleQuickLaunch = (g: GameId) => {
    if (titleLaunch?.state === 'loading') return;
    const flag = { v: false };
    setTitleLaunch({ game: g, state: 'loading', error: '', flag });
    launchGame(g, null, { kind: 'title', via: 'quick' }, newToken(flag)).catch(e => {
      if (!flag.v) setTitleLaunch({ game: g, state: 'failed', error: friendlyLaunchError(e), flag });
    });
  };
  /** a title launch that did not start from Quick Play (the QA row) and failed to download: show it on that game's Quick Play tile with the same message and Retry */
  const titleLaunchFailed = (g: GameId) => (e: unknown) => {
    setTitleArchives(null);
    setTitleQuick(g);
    quickFocus.current = g;
    setTitleLaunch({ game: g, state: 'failed', error: friendlyLaunchError(e), flag: { v: false } });
  };
  /** "Try again" after a failed Quick Play or portal launch reloads the page (the browser keeps a failed download cached until then) and reopens the same game from the same place */
  useEffect(() => {
    const r = takeRelaunch();
    if (!r) return;
    if (r.from === 'title') {
      setTitleQuick(r.game);
      titleQuickLaunch(r.game);
      return;
    }
    setCityEntry(r.via === 'quick' ? null : { space: r.game, anchor: 'from_game' });
    setCityQuick(r.via === 'quick' ? r.game : null);
    setCityAuto(r);
    setCityKey(k => k + 1);
    go('city');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** Native top-level exit of any game: back to where the player came from (title, quick-play tile, or the city). */
  const exitGame = (g: GameId) => {
    setEntry(null);
    const o = origin,
      fresh = allStatuses(),
      notes = newReactions(snapshot.current, fresh);
    snapshot.current = null;
    if (!o || o.kind === 'title') {
      setTitleQuick(o?.via === 'quick' ? g : null);
      setTitleArchives(o?.via === 'archives' ? g : null);
      go('title');
      return;
    }
    setCityAuto(null);
    setCityNotes(notes);
    setCityQuick(o.via === 'quick' ? g : null);
    setCityEntry(o.via === 'quick' ? null : { space: g, anchor: 'from_game' });
    setCityKey(k => k + 1);
    setSave(loadSave());
    go('city');
  };
  /** where a game's top-level exit returns, in words (the same origin exitGame uses) */
  const backToOrigin = origin?.kind === 'city' ? 'Back to the Living Nexus' : 'Back to the title';
  const back = (view: View, fallback: View) => () => {
    if (hubEntry === view) {
      setHubEntry(null);
      go('nexus');
    } else go(fallback);
  };
  return (
    <PadContext.Provider value={pad.connected}>
      <div className="app" ref={appRoot} data-game={themeOf(view)} data-calm={save.settings.reducedEffects || undefined}>
        {pad.connected && <ControllerBadge />}
        {view === 'title' && (
          <div className={`screen ${leaving ? 'leaving' : ''}`}>
            <UniversalTitle
              best={save.best ? `${save.best.score.toLocaleString()} pts` : 'No recorded runs yet'}
              resume={false}
              onEnter={() => {
                setCityAuto(null);
                setHubEntry(null);
                setCityEntry(null);
                setCityQuick(null);
                setCityNotes([]);
                setSave(loadSave());
                setCityKey(k => k + 1);
                go('city');
              }}
              onQuick={() => {
                setTitleLaunch(null);
                setTitleQuick(quickFocus.current);
              }}
              onSettings={openSettings}
              onArchives={() => setTitleArchives('open')}
              onHorizons={() => go('archives')}
              onLaunch={g => void launchGame(g, null, { kind: 'title', via: 'compat' }).catch(titleLaunchFailed(g))}
            />
            {titleQuick && (
              <QuickPlay
                statuses={allStatuses()}
                focus={titleQuick}
                mode="title"
                busy={titleLaunch?.state === 'loading' ? titleLaunch.game : null}
                error={titleLaunch?.state === 'failed' ? titleLaunch.error : ''}
                failed={titleLaunch?.state === 'failed' ? titleLaunch.game : null}
                onRetry={
                  titleLaunch
                    ? () => relaunchAfterReload({ game: titleLaunch.game, from: 'title', shortcut: null, via: 'quick' })
                    : undefined
                }
                onClose={() => {
                  if (titleLaunch) titleLaunch.flag.v = true;
                  setTitleLaunch(null);
                  quickFocus.current = titleQuick;
                  setTitleQuick(null);
                }}
                onFocus={g => {
                  quickFocus.current = g;
                  setTitleQuick(g);
                }}
                onLaunch={titleQuickLaunch}
              />
            )}
            {titleArchives && (
              <Archives
                statuses={allStatuses()}
                focus={titleArchives === 'open' ? null : titleArchives}
                onClose={() => setTitleArchives(null)}
                onRushVault={() => {
                  setTitleArchives(null);
                  openProgress('title');
                }}
                onRushLibrary={() => {
                  setTitleArchives(null);
                  go('archives');
                }}
                onOpen={g => launchGame(g, null, { kind: 'title', via: 'archives' })}
              />
            )}
          </div>
        )}
        {view === 'city' && (
          <div className={`screen ${leaving ? 'leaving' : ''}`}>
            <CityRoot
              key={cityKey}
              entry={cityEntry}
              openQuick={cityQuick}
              autoLaunch={cityAuto}
              notes={cityNotes}
              reduced={save.settings.reducedEffects || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches}
              readStatuses={allStatuses}
              readForms={() => readEarnedForms(nexusKV(), nexusOpts())}
              readBeasts={() => readBeastIds(nexusKV(), nexusOpts())}
              onQuickFocus={g => {
                quickFocus.current = g;
              }}
              onLaunch={(g, sc, token, via) => launchGame(g, sc, { kind: 'city', via }, token)}
              onTitle={() => {
                setCityAuto(null);
                setTitleQuick(null);
                go('title');
              }}
              onSettings={openSettings}
            />
          </div>
        )}
        {view === 'tactics' && (
          <ModeBoundary title="Fracture Tactics" backLabel={backToOrigin} onExit={() => exitGame('tactics')}>
            <Suspense
              fallback={
                <div className="mode-boot" role="status" aria-label="Loading Fracture Tactics">
                  <div />
                </div>
              }
            >
              <TacticsRoot entry={entry ?? undefined} onExit={() => exitGame('tactics')} />
            </Suspense>
          </ModeBoundary>
        )}
        {view === 'legends' && (
          <ModeBoundary title="Fracture Legends" backLabel={backToOrigin} onExit={() => exitGame('legends')}>
            <Suspense
              fallback={
                <div className="mode-boot" role="status" aria-label="Loading Fracture Legends">
                  <div />
                </div>
              }
            >
              <LegendsRoot entry={entry ?? undefined} onExit={() => exitGame('legends')} />
            </Suspense>
          </ModeBoundary>
        )}
        {view === 'convergence' && (
          <ModeBoundary title="Fracture Convergence" backLabel={backToOrigin} onExit={() => exitGame('convergence')}>
            <Suspense
              fallback={
                <div className="mode-boot" role="status" aria-label="Loading Fracture Convergence">
                  <div />
                </div>
              }
            >
              <ConvergenceRoot entry={entry ?? undefined} onExit={() => exitGame('convergence')} />
            </Suspense>
          </ModeBoundary>
        )}
        {view === 'fracturearena' && (
          <ModeBoundary title="Fracture Arena" backLabel={backToOrigin} onExit={() => exitGame('arena')}>
            <Suspense
              fallback={
                <div className="mode-boot" role="status" aria-label="Loading Fracture Arena">
                  <div />
                </div>
              }
            >
              <FractureArenaRoot entry={entry ?? undefined} onExit={() => exitGame('arena')} />
            </Suspense>
          </ModeBoundary>
        )}
        {view === 'beasts' && (
          <ModeBoundary title="Fracture Beasts" backLabel={backToOrigin} onExit={() => exitGame('beasts')}>
            <Suspense
              fallback={
                <div className="bs-boot" role="status" aria-label="Loading Fracture Beasts">
                  <div className="bs-boot-art" />
                  <div className="bs-boot-card">
                    <small>KYNTRAZE</small>
                    <h1>
                      Fracture <em>Beasts</em>
                    </h1>
                    <div className="bs-boot-bar">
                      <i />
                    </div>
                    <p>Gathering the creatures…</p>
                  </div>
                </div>
              }
            >
              <BeastsRoot entry={entry ?? undefined} onExit={() => exitGame('beasts')} />
            </Suspense>
          </ModeBoundary>
        )}
        {RUSH_VIEWS.has(view) && (
          <ModeBoundary
            key={view}
            title="Fracture Rush"
            backLabel={view === 'nexus' ? backToOrigin : 'Back to the Rush hub'}
            onExit={() => {
              if (view === 'nexus') exitGame('rush');
              else home();
            }}
          >
            {view === 'nexus' && (
              <div className={`screen ${leaving ? 'leaving' : ''}`}>
                <NexusHub
                  save={save}
                  hero={save.hero ?? 'kai'}
                  arenaName={ARENAS[arena].name}
                  modeName={modeName}
                  onHero={chooseHero}
                  onGo={nexusGo}
                  backLabel={backToOrigin}
                />
              </div>
            )}
            {view === 'chronicles' && (
              <div className={`screen ${leaving ? 'leaving' : ''}`}>
                <ChroniclesScreen
                  save={save}
                  onBack={() => {
                    if (scene) return;
                    setHubEntry(null);
                    go('nexus');
                  }}
                  onBegin={id => startChronicle(id)}
                  onScene={(beat, id, part) => {
                    markSeen(id, part);
                    setScene({ beat });
                  }}
                />
              </div>
            )}
            {view === 'mode' && (
              <div className={`screen ${leaving ? 'leaving' : ''}`}>
                <ModeSelect
                  choice={mode}
                  onChoose={c => {
                    setMode(c);
                    if (c.id === 'fracture_expedition' && !REALM_ARENAS.includes(arena)) chooseArena(REALM_ARENAS[0]);
                    if (c.id === 'classic' && !CLASSIC_ARENAS.includes(arena)) chooseArena(CLASSIC_ARENAS[0]);
                  }}
                  onBack={back('mode', 'select')}
                  onOnline={() => go('online')}
                  save={save}
                />
              </div>
            )}
            {view === 'archives' && (
              <div className={`screen ${leaving ? 'leaving' : ''}`}>
                <ArchivesScreen save={save} onBack={back('archives', 'title')} onSave={b => editSave(cur => ({ ...cur, b22: b }))} />
              </div>
            )}
            {view === 'online' && (
              <div className={`screen ${leaving ? 'leaving' : ''}`}>
                <OnlineLobby
                  key={lobbyNet ? `net-${run.serial}` : 'fresh'}
                  initialNet={lobbyNet}
                  notice={lobbyNote}
                  savedUrl={save.b22?.server.url ?? ''}
                  savedName={save.b22?.server.name ?? ''}
                  hero={save.hero ?? 'kai'}
                  onSaveServer={(url, name) => editSave(cur => ({ ...cur, b22: { ...migrateB22(cur.b22), server: { url, name } } }))}
                  onBack={() => {
                    setLobbyNet(null);
                    back('online', 'mode')();
                  }}
                  onStart={net => {
                    setLobbyNet(null);
                    setRun(r => ({
                      seed: 1,
                      serial: r.serial + 1,
                      arena: (net.room?.arena as ArenaId) ?? 'gloam',
                      setup: { plan: null, net },
                    }));
                    setView('game');
                  }}
                />
              </div>
            )}
            {view === 'select' && (
              <div className={`screen ${leaving ? 'leaving' : ''}`}>
                <HeroSelect
                  modeName={modeName}
                  modeId={mode.id}
                  onMode={() => go('mode')}
                  locked={
                    lockedHero
                      ? 'This trial is Vex’s own'
                      : mode.id === 'daily_challenge' || mode.id === 'weekly_challenge'
                        ? 'The challenge sets the arena and the seed'
                        : null
                  }
                  hero={lockedHero ?? save.hero ?? 'kai'}
                  onHero={chooseHero}
                  onBack={back('select', 'nexus')}
                  onStart={() => start()}
                  seed={seedInput}
                  onSeed={setSeedInput}
                  arena={arena}
                  onArena={() => go('arena')}
                  onProgress={tab => openProgress('select', tab)}
                  save={save}
                />
              </div>
            )}
            {view === 'progress' && (
              <div className={`screen ${leaving ? 'leaving' : ''}`}>
                <ProgressionScreen
                  earned={save.earned}
                  vexForms={save.b22?.vexForms ?? [false, false]}
                  renF2={!!save.b22?.renF2}
                  soraF2={!!save.b22?.soraF2}
                  meta={save.meta}
                  unlocks={{
                    cometheart: !!save.unlocks?.cometheart,
                    stillfire: !!save.unlocks?.stillfire,
                    ren: !!save.unlocks?.ren,
                    sora: !!save.unlocks?.sora,
                  }}
                  tab={progTab}
                  onTab={setProgTab}
                  onMeta={updateMeta}
                  onBack={() => {
                    if (progFrom === 'nexus') setHubEntry(null);
                    go(progFrom);
                  }}
                  onDeploy={progFrom === 'select' ? () => start() : undefined}
                />
              </div>
            )}
            {view === 'arena' && (
              <div className={`screen ${leaving ? 'leaving' : ''}`}>
                <ArenaSelect
                  selected={arena}
                  onSelect={chooseArena}
                  onBack={() => go('select')}
                  allowed={allowedArenas}
                  onSwitchMode={(m, a) => {
                    setMode({ id: m });
                    chooseArena(a);
                  }}
                />
              </div>
            )}
            {view === 'game' && (
              <GameStage
                chronId={chronId}
                onChronNext={id => startChronicle(id)}
                onChronMap={() => {
                  setHubEntry('chronicles');
                  setSave(loadSave());
                  setView('chronicles');
                }}
                onOutroSeen={() => chronId && markSeen(chronId, 'outro')}
                outro={chronId ? CHRONICLE_BY_ID[chronId].outro : run.setup.plan?.mode === 'vex_trial' ? outro : undefined}
                key={run.serial}
                bridge={bridge}
                seed={run.seed}
                arena={run.arena}
                pad={pad.connected}
                modeLabel={chronId ? `CHRONICLE · ${CHRONICLE_BY_ID[chronId].name}`.toUpperCase() : modeName}
                onHome={home}
                onLobby={note => {
                  setLobbyNote(note ?? '');
                  setLobbyNet(null);
                  setView('online');
                }}
                onRematchLobby={n => {
                  setLobbyNote('');
                  setLobbyNet(n);
                  setView('online');
                }}
                onProgress={() => {
                  setSave(loadSave());
                  setProgFrom('select');
                  setProgTab('armory');
                  setView('progress');
                }}
                onSettings={openSettings}
                settingsOpen={settingsOpen}
              />
            )}
          </ModeBoundary>
        )}
        {view in PORTRAIT_TITLE && <PortraitNotice key={`portrait-${view}`} scope={view} title={PORTRAIT_TITLE[view]} />}
        {veil && <div className="nx-veil" aria-hidden="true" />}
        {scene && (
          <StoryPanel
            beat={scene.beat}
            doneLabel={scene.after ? 'Begin' : 'Close'}
            onDone={() => {
              if (scene.after) scene.after();
              else setScene(null);
            }}
          />
        )}
        {story && (
          <StoryPanel
            beat={story}
            doneLabel="Begin"
            onDone={() => {
              setStory(null);
              start(false, true);
            }}
          />
        )}
        {settingsOpen && (
          <SettingsPanel
            save={save}
            inRun={view === 'game'}
            settings={save.settings}
            onChange={updateSettings}
            onClose={() => setSettingsOpen(false)}
            context={view === 'title' || view === 'city' ? 'global' : 'rush'}
          />
        )}
      </div>
    </PadContext.Provider>
  );
}
