import { useCallback, useEffect, useRef, useState } from 'react';
import * as story from '../../content/story';
import { SPECIES_BY_ID } from '../../content/species';
import type { Options } from '../../core/progress';
import { startJourney } from '../../core/session';
import { clearJournal, exportJournal, importJournal, loadFirstOptions, writeFirstOptions } from '../../save/save';
import { useAccess } from '../../../ui/AccessRows';
import { applyOptions, type Journey } from './useJourney';
/** A new journey, export, import and reset. */
export function useSaves({ journey }: { journey: Journey }) {
  const { journal, commit, enterWorld, say, kv, key, jr, setJournal, setOpts, setMenu, setScreen, edit, note, setNote } = journey;
  const [first, setFirst] = useState(() => loadFirstOptions(kv, key)),
    firstRef = useRef(first);
  firstRef.current = first;
  const { largeText } = useAccess();
  useEffect(() => {
    if (!journal) applyOptions(first, largeText);
  }, [journal, first, largeText]);
  const setFirstOptions = (o: Options) => {
    setFirst(o);
    writeFirstOptions(kv, o, key);
  };
  // ---------- new journey and saving
  const begin = useCallback(
    (name: string, look: 0 | 1 | 2, starter: Parameters<typeof startJourney>[2]) => {
      const j = startJourney(name, look, starter, (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0 || 1);
      j.options = { ...firstRef.current };
      commit(j);
      enterWorld(j);
      say(story.INTRO(j.keeper.name, SPECIES_BY_ID[starter].name));
    },
    [commit, enterWorld, say],
  );
  const resetNow = () => {
    clearJournal(kv, key);
    jr.current = null;
    setJournal(null);
    setOpts(false);
    setMenu(false);
    setScreen('home');
  };
  const exportNow = () => {
    const url = URL.createObjectURL(new Blob([exportJournal(jr.current!)], { type: 'application/json' })),
      a = document.createElement('a');
    a.href = url;
    a.download = 'fracture-beasts-journal.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importNow = (t: string) => {
    const j = importJournal(t);
    if (!j) return false;
    commit(j);
    return true;
  };
  const setOptions = (o: Options) =>
    edit(j => {
      j.options = o;
    });

  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(''), 4200);
    return () => window.clearTimeout(t);
  }, [note, setNote]);
  return { first, setFirstOptions, resetNow, setOptions, exportNow, importNow, begin };
}
export type Saves = ReturnType<typeof useSaves>;
