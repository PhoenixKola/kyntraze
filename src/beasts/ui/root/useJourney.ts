import { type Screen, type BattleCtx, clone } from './shared';
import { useAccess } from '../../../ui/AccessRows';
import { useCalm } from '../../../ui/feel';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { acquireRigs, hasRig, prewarm } from '../../rig/RigCreature';
import { isUnlockAll } from '../../../core/profileStore';
import { SPECIES } from '../../content/species';
import type { Journal, Options } from '../../core/progress';
import { chapterOf, refreshFlags, type Outcome } from '../../core/session';
import { browserKV, activeKey, loadJournal, writeJournal } from '../../save/save';
import { areaOf } from '../../world/areaData';
import type { Pt } from '../../world/walk';
import { playMusic, setMood, setVolumes, stopAll } from '../../presentation/audio';
import { MOOD_OF } from '../battleDisplay';
import type { Line } from '../Misc';
import { creatureUrl } from '../kit';
import { rareUrl } from '../rare';

export function applyOptions(o: Options, largeText: boolean) {
  setVolumes(o.music, o.sfx);
  document.documentElement.dataset.bsText = largeText ? 'large' : o.textSize;
  document.documentElement.dataset.bsRm = o.reducedMotion ? '1' : '';
}

/** The journal in play, what is open on screen, and how both are saved. */
export function useJourney({ entry }: { entry: string | undefined }) {
  const kv = useMemo(() => browserKV(), []),
    key = useMemo(() => activeKey(), []),
    unlockAll = useMemo(() => isUnlockAll(), []);
  const [journal, setJournal] = useState<Journal | null>(() => loadJournal(kv, key)),
    jr = useRef(journal);
  jr.current = journal;
  const recordsBack = useRef<Screen>('home'),
    journalBack = useRef<Screen>('world'),
    posRef = useRef<Pt | null>(null);
  const [screen, setScreen] = useState<Screen>(entry === 'duel' ? 'duel' : 'home'),
    [note, setNote] = useState(''),
    [dlg, setDlg] = useState<{ lines: Line[]; then?: () => void } | null>(null),
    [battle, setBattle] = useState<BattleCtx | null>(null);
  const [result, setResult] = useState<{
      o: Outcome;
      title: string;
      after: () => void /** a lost battle can be fought again as it began */;
      retry?: () => void;
    } | null>(null),
    [evo, setEvo] = useState<string | null>(null),
    [arrive, setArrive] = useState<{ zone: string; n: number } | null>(null),
    [shop, setShop] = useState(false),
    [sanct, setSanct] = useState(false),
    [opts, setOpts] = useState(false),
    [menu, setMenu] = useState(false),
    [confirmNew, setConfirmNew] = useState(false);
  const [start, setStart] = useState<Pt>({ x: 0, y: 0 }),
    [chapterCard, setChapterCard] = useState<number | null>(null),
    [journalTab, setJournalTab] = useState<'species' | 'quests' | 'atlas' | 'milestones'>('species'),
    [toast, setToast] = useState('');
  const lastTick = useRef(Date.now()),
    pending = useRef<string[]>([]);

  const commit = useCallback(
    (j: Journal) => {
      jr.current = j;
      setJournal(j);
      writeJournal(kv, j, key);
    },
    [kv, key],
  );
  const edit = useCallback(
    (fn: (j: Journal) => void) => {
      const j = clone(jr.current!);
      fn(j);
      refreshFlags(j);
      commit(j);
    },
    [commit],
  );
  const say = useCallback((lines: Line[], then?: () => void) => setDlg({ lines, then }), []);
  const announce = useCallback((zone: string) => {
    const n = Date.now();
    setArrive({ zone, n });
    window.setTimeout(() => setArrive(a => (a?.n === n ? null : a)), 2800);
  }, []);
  const flash = useCallback((t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(x => (x === t ? '' : x)), 2600);
  }, []);
  // the pictures of your own rare creatures are made before a battle asks for them
  useEffect(() => {
    for (const c of journal?.team ?? []) if (c.rare) void rareUrl(c.species);
  }, [journal?.team]);
  useCalm(!!journal?.options.reducedMotion);
  const { largeText } = useAccess();
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the options matter here
  useEffect(() => {
    if (journal) applyOptions(journal.options, largeText);
  }, [journal?.options, largeText]);
  useEffect(() => {
    const team = jr.current?.team.map(c => c.species) ?? [],
      first = SPECIES.find(sp => hasRig(sp.id))?.id;
    const release = acquireRigs(),
      cancel = prewarm([...new Set([...team, ...(first ? [first] : [])])].slice(0, 6).map(id => ({ id, url: creatureUrl(id) })));
    return () => {
      cancel();
      release();
      stopAll();
      delete document.documentElement.dataset.bsRm;
    };
  }, []); // the creature renderer's context warms while the player looks at the home screen
  useEffect(() => {
    if (screen === 'world' || screen === 'battle') {
      playMusic(MOOD_OF[jr.current?.zone ?? 'haven'] ?? 'meadow');
      setMood(
        screen === 'battle'
          ? (MOOD_OF[jr.current?.zone ?? 'haven'] ?? 'meadow')
          : jr.current?.zone === 'heart'
            ? 'dawn'
            : (MOOD_OF[jr.current?.zone ?? 'haven'] ?? 'meadow'),
      );
    }
  }, [screen, journal?.zone]);
  useEffect(() => {
    const t = setInterval(() => {
      if (jr.current && (screen === 'world' || screen === 'battle')) {
        const now = Date.now();
        const j = clone(jr.current);
        j.records.playMs += now - lastTick.current;
        lastTick.current = now;
        commit(j);
      } else lastTick.current = Date.now();
    }, 30000);
    return () => clearInterval(t);
  }, [screen, commit]);

  const area = journal ? areaOf(journal.zone) : null;
  const enterWorld = useCallback((j: Journal, at?: Pt) => {
    const a = areaOf(j.zone);
    posRef.current = { ...(at ?? a.spawn) };
    setStart({ ...(at ?? a.spawn) });
    setScreen('world');
    lastTick.current = Date.now();
  }, []);

  // ---------- story beats and progression after something happened
  const afterChange = useCallback(
    (j: Journal, then: () => void) => {
      const ch = chapterOf(j);
      if (ch > j.chapter) {
        j.chapter = ch;
        commit(j);
        setChapterCard(ch);
        window.setTimeout(() => setChapterCard(null), 3600);
      }
      const ready = [...j.team].filter(c => c.evoReady && !c.deferred && c.hp > 0).map(c => c.uid);
      pending.current = ready;
      const step = () => {
        const uid = pending.current.shift();
        if (!uid) {
          then();
          return;
        }
        setEvo(uid);
      };
      evoDone.current = step;
      step();
    },
    [commit],
  );
  const evoDone = useRef<() => void>(() => undefined);
  return {
    jr,
    edit,
    setBattle,
    setScreen,
    setResult,
    setShop,
    setSanct,
    commit,
    afterChange,
    battle,
    enterWorld,
    posRef,
    announce,
    say,
    flash,
    setStart,
    journalBack,
    setJournalTab,
    dlg,
    result,
    evo,
    shop,
    sanct,
    opts,
    menu,
    chapterCard,
    screen,
    setMenu,
    journal,
    setEvo,
    evoDone,
    kv,
    key,
    setJournal,
    setOpts,
    note,
    setNote,
    toast,
    unlockAll,
    setConfirmNew,
    recordsBack,
    confirmNew,
    journalTab,
    area,
    start,
    setDlg,
    arrive,
  };
}
export type Journey = ReturnType<typeof useJourney>;
