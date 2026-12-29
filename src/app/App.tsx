import './styles';
import { useShell } from './shell/useShell';
import { useRushRun } from './shell/useRushRun';
import { useTravel } from './shell/useTravel';
import { themeOf, RUSH_VIEWS } from './shell/routes';
import { GameStage } from './GameStage';
import { systemReducedMotion } from '../core/format';
import { Suspense, lazy } from 'react';
import { loadSave } from '../sim/SaveSystem';
import { HeroSelect } from './ui/HeroSelect';
import { ArenaSelect } from './ui/ArenaSelect';
import { ARENAS, type ArenaId, CLASSIC_ARENAS, REALM_ARENAS } from '../content/arenas';
import { ModeSelect } from './ui/ModeSelect';
import { OnlineLobby } from './ui/OnlineLobby';
import { ArchivesScreen } from './ui/ArchivesScreen';
import { migrateB22 } from '../b22/save';
import { StoryPanel } from './ui/StoryPanel';
import { ChroniclesScreen } from './ui/ChroniclesScreen';
import { CHRONICLE_BY_ID } from '../b31/chronicles';
import { SettingsPanel } from './ui/SettingsPanel';
import { ProgressionScreen } from './ui/ProgressionScreen';
import { ControllerBadge } from './ui/ControllerBadge';
import { useControllerNav } from './ui/useControllerNav';
import { PadContext } from './ui/Chrome';
import { PadNotice } from '../ui/PadNotice';
import { SaveNotice } from '../ui/SaveNotice';
import { ModeBoundary } from '../ui/ModeBoundary';
import { PortraitNotice } from '../ui/PortraitNotice';
const TacticsRoot = lazy(() => import('../tactics/ui/TacticsRoot').then(m => ({ default: m.TacticsRoot })));
const LegendsRoot = lazy(() => import('../legends/ui/LegendsRoot').then(m => ({ default: m.LegendsRoot })));
const ConvergenceRoot = lazy(() => import('../convergence/ui/ConvergenceRoot'));
const BeastsRoot = lazy(() => import('../beasts/ui/BeastsRoot'));
const FractureArenaRoot = lazy(() => import('../arena/ui/ArenaRoot'));
import { NexusHub } from './ui/NexusHub';
import { UniversalTitle } from '../nexus/ui/Title';
import { CityRoot } from '../nexus/ui/CityRoot';
import { Archives } from '../nexus/ui/Archives';
import { QuickPlay } from '../nexus/ui/QuickPlay';
import { relaunchAfterReload } from '../nexus/relaunch';
import { readBeastIds, readEarnedForms } from '../nexus/status';
import { browserKV } from '../core/profileStore';
const PORTRAIT_TITLE: Record<string, string> = {
  game: 'Fracture Rush',
  city: 'The Living Nexus',
  tactics: 'Fracture Tactics',
  legends: 'Fracture Legends',
  convergence: 'Fracture Convergence',
  beasts: 'Fracture Beasts',
  fracturearena: 'Fracture Arena',
};

export default function App() {
  const pad = useControllerNav();
  const shell = useShell();
  const {
    appRoot,
    view,
    save,
    leaving,
    setHubEntry,
    setSave,
    go,
    openSettings,
    editSave,
    lobbyNet,
    lobbyNote,
    setLobbyNet,
    setView,
    setLobbyNote,
    settingsOpen,
    veil,
    setSettingsOpen,
  } = shell;
  const rush = useRushRun({ shell });
  const {
    openProgress,
    home,
    arena,
    modeName,
    chooseHero,
    scene,
    startChronicle,
    markSeen,
    setScene,
    mode,
    setMode,
    chooseArena,
    run,
    setRun,
    lockedHero,
    start,
    practise,
    seedInput,
    setSeedInput,
    progTab,
    setProgTab,
    updateMeta,
    progFrom,
    allowedArenas,
    chronId,
    outro,
    bridge,
    setProgFrom,
    story,
    setStory,
    updateSettings,
  } = rush;
  const travel = useTravel({ shell, rush });
  const {
    setCityAuto,
    setCityEntry,
    setCityQuick,
    setCityNotes,
    setCityKey,
    setTitleLaunch,
    setTitleQuick,
    quickFocus,
    setTitleArchives,
    launchGame,
    titleLaunchFailed,
    titleQuick,
    allStatuses,
    titleLaunch,
    titleQuickLaunch,
    titleArchives,
    cityKey,
    cityEntry,
    cityQuick,
    cityAuto,
    cityNotes,
    nexusOpts,
    backToOrigin,
    exitGame,
    entry,
    nexusGo,
    back,
  } = travel;
  return (
    <PadContext.Provider value={pad.connected}>
      <div
        className="app"
        ref={appRoot}
        data-game={themeOf(view)}
        data-calm={save.settings.reducedEffects || save.settings.effects <= 0 || undefined}
      >
        {pad.connected && <ControllerBadge />}
        <SaveNotice />
        <PadNotice connected={pad.connected} />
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
              reduced={save.settings.reducedEffects || systemReducedMotion()}
              readStatuses={allStatuses}
              readForms={() => readEarnedForms(browserKV(), nexusOpts())}
              readBeasts={() => readBeastIds(browserKV(), nexusOpts())}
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
                  kept={rush.kept}
                  onContinue={rush.continueRun}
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
                  onPractise={() => practise(lockedHero ?? save.hero ?? 'kai')}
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
                onHome={run.setup.plan?.room ? () => go('select') : home}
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
