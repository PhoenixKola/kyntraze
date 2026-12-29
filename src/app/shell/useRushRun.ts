import { initialSave } from './routes';
import { prepareRun, type RunSetup } from '../runSetup';
import { useEffect, useMemo, useState } from 'react';
import { GameBridge } from '../../bridge/GameBridge';
import { parseSeed } from '../../core/random';
import { loadSave, type GameSettings, type SaveV1 } from '../../sim/SaveSystem';
import type { HeroId } from '../../content/heroes';
import { DEFAULT_ARENA, isArenaId, type ArenaId, CLASSIC_ARENAS, REALM_ARENAS } from '../../content/arenas';
import type { ModeChoice } from '../ui/ModeSelect';
import { migrateB22 } from '../../b22/save';
import { roomPlan } from '../../b22/plan';
import { chapterStory, type StoryBeat } from '../../b22/story';
import { CHRONICLE_BY_ID, type ChronicleId } from '../../b31/chronicles';
import type { ProgressTab } from '../ui/ProgressionScreen';
import { sharedAbilityAudio } from '../../game/audio/abilityAudio';
import { installUiSounds } from '../uiSounds';
import { dropKeptRun, loadKeptRun, type KeptRun } from '../../sim/keptRun';
import type { Shell } from './useShell';
/** what the menus need to show a run again after it was left */
interface Menu {
  mode: ModeChoice;
  setup: Pick<RunSetup, 'plan' | 'odyssey' | 'challengeId' | 'startRelic' | 'hero'>;
  chronId: ChronicleId | null;
}
/** What the player chose for Fracture Rush and the run built from it. */
export function useRushRun({ shell }: { shell: Shell }) {
  const { save, editSave, setView, view, setSave, go, setHubEntry, setSettingsOpen } = shell;
  const [mode, setMode] = useState<ModeChoice>({ id: 'classic' });
  const [seedInput, setSeedInput] = useState(new URLSearchParams(window.location.search).get('seed') ?? '');
  const urlArena = new URLSearchParams(window.location.search).get('arena');
  const [arena, setArena] = useState<ArenaId>(isArenaId(urlArena) ? urlArena : (initialSave.arena ?? DEFAULT_ARENA));
  const [run, setRun] = useState<{ seed: number; serial: number; arena: ArenaId; setup: RunSetup; kept?: KeptRun }>({
    seed: 0,
    serial: 0,
    arena,
    setup: { plan: null },
  });
  const [chronId, setChronId] = useState<ChronicleId | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: one bridge per run, built from the setup it started with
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
    if (!run.setup.coop && !run.setup.net && !run.setup.plan?.dojo && !run.setup.plan?.room) {
      const { plan, odyssey, challengeId, startRelic, hero } = run.setup;
      b.setMenu({ mode, setup: { plan, odyssey, challengeId, startRelic, hero }, chronId } satisfies Menu);
    }
    if (run.kept) b.resume(run.kept);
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
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the screen changes, not when the save does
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
      setRun(s => ({ ...s, serial: s.serial + 1, kept: undefined }));
      setView('game');
      return;
    }
    setChronId(null);
    const next = prepareRun(mode, arena, seedInput, Date.now());
    setRun(s => ({ seed: next.seed, serial: s.serial + 1, arena: next.arena, setup: next.setup }));
    setView('game');
  };
  const practise = (hero: HeroId) => {
    setChronId(null);
    setRun(s => ({
      seed: parseSeed(''),
      serial: s.serial + 1,
      arena: CLASSIC_ARENAS.includes(arena) ? arena : CLASSIC_ARENAS[0],
      setup: { plan: roomPlan(), hero },
    }));
    setView('game');
  };
  // read again whenever the player is back on a menu
  const kept = useMemo(() => (view === 'nexus' ? loadKeptRun() : null), [view]);
  const continueRun = () => {
    if (!kept) return;
    const m = kept.menu as Menu;
    if (!m?.mode?.id || !m.setup) {
      dropKeptRun();
      return;
    }
    setMode(m.mode);
    setChronId(m.chronId ?? null);
    setRun(r => ({ seed: kept.seed, serial: r.serial + 1, arena: kept.arena, setup: m.setup, kept }));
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
  return {
    kept,
    practise,
    continueRun,
    start,
    openProgress,
    setMode,
    home,
    arena,
    modeName,
    chooseHero,
    scene,
    startChronicle,
    markSeen,
    setScene,
    mode,
    chooseArena,
    run,
    setRun,
    lockedHero,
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
  };
}
export type RushRun = ReturnType<typeof useRushRun>;
