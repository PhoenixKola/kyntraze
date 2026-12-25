import { type View, themeOf, initialSave } from './routes';
import { systemReducedMotion } from '../../core/format';
import { useEffect, useRef, useState } from 'react';
import { loadSave, patchSave, type SaveV1 } from '../../sim/SaveSystem';
import type { NetClient } from '../../net/RemoteSimulation';
import { installFeel } from '../../ui/feel';

/** Which screen is open, how screens change, and the save every menu edits. */
export function useShell() {
  const [view, setView] = useState<View>('title');
  const appRoot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.body.dataset.game = themeOf(view);
  }, [view]);
  useEffect(() => installFeel(appRoot.current!), []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [veil, setVeil] = useState(false);
  const [lobbyNote, setLobbyNote] = useState('');
  const [lobbyNet, setLobbyNet] = useState<NetClient | null>(null);
  /** the screen the player opened from the Fracture Nexus: its BACK returns to the hub instead of its usual parent */
  const [hubEntry, setHubEntry] = useState<View | null>(null);
  /** Menu route change: the current screen eases out (~110 ms) and the next eases in. Input is never blocked after the swap; a second press during the exit is ignored. */
  const go = (to: View) => {
    if (leaving) return;
    if (systemReducedMotion()) {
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
  return {
    save,
    editSave,
    setView,
    view,
    setSave,
    go,
    setHubEntry,
    setSettingsOpen,
    setVeil,
    openSettings,
    hubEntry,
    appRoot,
    leaving,
    lobbyNet,
    lobbyNote,
    setLobbyNet,
    setLobbyNote,
    settingsOpen,
    veil,
  };
}
export type Shell = ReturnType<typeof useShell>;
