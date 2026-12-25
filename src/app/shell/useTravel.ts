import { type View, type Origin, GAME_CODE, VIEW_OF } from './routes';
import { useEffect, useRef, useState } from 'react';
import { loadSave } from '../../sim/SaveSystem';
import type { NexusDest } from '../ui/NexusHub';
import type { LaunchToken } from '../../nexus/ui/CityRoot';
import { safeShortcut, type GameId, type SpaceId } from '../../nexus/registry';
import { friendlyLaunchError, takeRelaunch, type Relaunch } from '../../nexus/relaunch';
import { newReactions, readStatuses, type DistrictStatus } from '../../nexus/status';
import { loadProfile as loadNexus, saveProfile as saveNexus } from '../../nexus/save/profile';
import { browserKV, isQaRoute, isUnlockAll } from '../../core/profileStore';
import type { Shell } from './useShell';
import type { RushRun } from './useRushRun';
/** Going between the title, the Living Nexus and the six games, and coming back. */
export function useTravel({ shell, rush }: { shell: Shell; rush: RushRun }) {
  const { setHubEntry, setVeil, openSettings, go, setSave, view, setSettingsOpen, hubEntry } = shell;
  const { start, openProgress, setMode } = rush;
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
  const allStatuses = () => readStatuses(browserKV(), nexusOpts());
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
  const newToken = (flag = { v: false }): LaunchToken => ({ id: ++tokenSeq.current, cancelled: () => flag.v });
  /** One launch transaction for every origin: prepare the game's code first (a failed import rejects and nothing changes), one launch at a time, a cancelled token frees the slot at once and its late result is ignored, and a launch that already departed cannot start a second game. */
  const launchGame = async (g: GameId, shortcut: string | null, from: Origin, token: LaunchToken = newToken()) => {
    if (departing.current || (live.current && !live.current.cancelled())) return;
    live.current = token;
    try {
      await GAME_CODE[g]?.();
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
  // biome-ignore lint/correctness/useExhaustiveDependencies: reads the pending relaunch once, on load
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
  }, []);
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
  return {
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
  };
}
export type Travel = ReturnType<typeof useTravel>;
