/** Fracture Beasts entry: home, new journey, the explorable realms, battles, party, journal and the story beats between them. Lazy-loaded; its own versioned journal; unmounting stops audio and listeners and leaves every other mode untouched. */
import { useCalm } from '../../ui/feel';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { acquireRigs, hasRig, prewarm } from '../rig/RigCreature';
import { isUnlockAll } from '../../core/profileStore';
import { OPPONENT_BY_ID, QUESTS, SECRETS, STORY, ZONE_BY_ID, ZONE_INFO as ZONES, type Opponent } from '../content/campaign';
import { QUEST_RULES, progressKey, questProgress } from '../content/questRules';
import * as story from '../content/story';
import { SPECIES, SPECIES_BY_ID } from '../content/species';
import { ITEM } from '../content/items';
import type { BattleState } from '../core/battle';
import { addItem, evolve, type Journal, type Options } from '../core/progress';
import {
  applyBattle,
  availableOpponent,
  chapterOf,
  hasFlag,
  refreshFlags,
  setFlag,
  startJourney,
  trainerBattle,
  wildBattle,
  wildCreature,
  zoneOpen,
  type Outcome,
} from '../core/session';
import { Rng, hash32 } from '../core/rng';
import { browserKV, activeKey, clearJournal, exportJournal, importJournal, loadJournal, writeJournal } from '../save/save';
import { areaOf } from '../world/areaData';
import type { Exit, Spot } from '../world/areas';
import type { Pt } from '../world/walk';
import { playMusic, setMood, setVolumes, sfx, stopAll } from '../presentation/audio';
import { Battle, MOOD_OF } from './Battle';
import { Home } from './Home';
import { NewJourney } from './NewJourney';
import { World } from './World';
import { Party } from './Party';
import { JournalScreen } from './Journal';
import { Records } from './Records';
import { mapOf, pic } from './Page';
import { Sanctuary, Shop } from './Haven';
import { Dialogue, EvolutionScene, OptionsPanel, type Line } from './Misc';
import { BattleResult } from './End';
import { Btn, Coin, CreatureImg, Modal, Icon, bArt, creatureUrl, nameOf } from './kit';
import { maxHp } from '../core/stats';
import { Ask, PauseMenu } from '../../ui/Frame';
import { Duel } from './Duel';
import { goalOf, zoneName } from './goal';
import { mentorOfTrial } from './mentor';
import '../beasts.css';
import '../menus.css';

type Screen = 'home' | 'new' | 'world' | 'battle' | 'party' | 'journal' | 'records' | 'credits' | 'duel';
interface BattleCtx {
  state: BattleState;
  zone: Journal['zone'];
  opponent?: Opponent;
  wildFoe?: ReturnType<typeof wildCreature>;
  title: string;
  seed: number;
}
const clone = <T,>(x: T): T => structuredClone(x);

export default function BeastsRoot({ onExit, entry }: { onExit: () => void; entry?: string }) {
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
  const [result, setResult] = useState<{ o: Outcome; title: string; after: () => void } | null>(null),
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
      if (!writeJournal(kv, j, key)) setNote('Could not save the journal (storage blocked or full). You can keep playing.');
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
  useCalm(!!journal?.options.reducedMotion);
  useEffect(() => {
    if (journal) {
      setVolumes(journal.options.music, journal.options.sfx);
      document.documentElement.dataset.bsText = journal.options.textSize;
      document.documentElement.dataset.bsRm = journal.options.reducedMotion ? '1' : '';
    }
  }, [journal?.options]); // eslint-disable-line react-hooks/exhaustive-deps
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

  // ---------- battles
  const startWild = useCallback(() => {
    const j = jr.current!;
    const rng = new Rng(hash32(j.seed, j.records.battles, Math.floor(j.records.steps)));
    const foe = wildCreature(j, j.zone, rng);
    if (!foe) return;
    const seed = hash32(j.seed, j.records.battles, 7);
    const state = wildBattle(j, foe, seed);
    edit(x => {
      x.seen[foe.species] = 1;
    });
    setBattle({ state, zone: j.zone, wildFoe: foe, title: `a wild ${SPECIES_BY_ID[foe.species].name}`, seed });
    setScreen('battle');
    sfx('switch');
  }, [edit]);
  const startOpponent = useCallback((o: Opponent) => {
    const j = jr.current!;
    const seed = hash32(j.seed, j.records.battles, o.id.length * 31);
    const state = trainerBattle(j, o, seed);
    setBattle({ state, zone: j.zone, opponent: o, title: o.name, seed });
    setScreen('battle');
    sfx('switch');
  }, []);
  // dev-only QA (labelled fixtures): start a real wild battle against a chosen species and level, or a real campaign opponent; the engine plays it out
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __BS_QA__?: unknown };
    w.__BS_QA__ = {
      journal: () => jr.current,
      result: (o: Partial<Outcome>) =>
        setResult({
          o: { won: false, fled: false, coins: 0, xp: 0, growth: [], flags: [], newMilestones: [], blackout: false, levels: {}, ...o },
          title: 'Warden Moss',
          after: () => undefined,
        }),
      show: (what: 'shop' | 'rest' | 'credits') => {
        if (what === 'shop') setShop(true);
        else if (what === 'rest') setSanct(true);
        else setScreen('credits');
      },
      opponent: (id: string) => {
        const o = OPPONENT_BY_ID[id];
        if (o) startOpponent(o);
      },
      wild: async (species: string, level: number) => {
        const j = jr.current;
        if (!j) return;
        const { makeCreature } = await import('../core/progress');
        const foe = makeCreature(j, species, level, j.zone);
        const seed = hash32(j.seed, j.records.battles, 7);
        setBattle({ state: wildBattle(j, foe, seed), zone: j.zone, wildFoe: foe, title: `a wild ${SPECIES_BY_ID[species].name}`, seed });
        setScreen('battle');
      },
      give: (k: string, n: number) => {
        const j = clone(jr.current!);
        addItem(j, k as Parameters<typeof addItem>[1], n);
        commit(j);
      },
      lead: async (species: string, level: number, moves?: string[]) => {
        const { makeCreature } = await import('../core/progress');
        const j = clone(jr.current!);
        j.team[0] = makeCreature(j, species, level, j.team[0].caught);
        if (moves) {
          j.team[0].moves = moves;
          j.team[0].known = [...new Set([...j.team[0].known, ...moves])];
        }
        commit(j);
      },
      evolveLead: () => {
        const j = clone(jr.current!);
        j.team[0].evoReady = true;
        j.team[0].deferred = false;
        commit(j);
        afterChange(j, () => undefined);
      },
    };
    return () => {
      delete w.__BS_QA__;
    };
  }, [startOpponent, commit, afterChange]);
  const winLines = useCallback((o: Opponent): Line[] => {
    const r: Line[] = [{ who: o.name, portrait: o.portrait, text: o.win }];
    if (o.seal) r.push(...(story.SEAL[o.seal] ?? []));
    if (o.id === 'guardian_quarry') r.push(...story.TITAN_WIN);
    if (o.id === 'guardian_rift') r.push(...story.WEAVER_WIN);
    if (o.id === 'rival_4') r.push(...story.RIVAL_END);
    if (o.id === 'heart_avatar') r.push(...story.AVATAR_WIN);
    if (o.id === 'academy_moss') r.push(...story.ACADEMY_POST);
    return r;
  }, []);
  const onBattleDone = useCallback(
    (final: BattleState) => {
      const ctx = battle!;
      const j = clone(jr.current!);
      const out = applyBattle(j, final, { zone: ctx.zone, opponent: ctx.opponent, wildFoe: ctx.wildFoe ?? undefined });
      if (out.won && ctx.opponent) {
        const o = ctx.opponent;
        if (o.id === 'academy_moss') addItem(j, 'lens', 1);
        if (o.seal === 'basin') addItem(j, 'charm', 1);
        if (o.id === 'guardian_canopy') j.items.seal = (j.items.seal ?? 0) + 5;
        if (o.id === 'heart_seraph') setFlag(j, 'game_complete');
      }
      refreshFlags(j);
      commit(j);
      setBattle(null);
      const goWorld = () => {
        const jj = jr.current!;
        enterWorld(jj, out.blackout ? areaOf('haven').spawn : (posRef.current ?? undefined));
        if (out.blackout) announce(jj.zone);
      };
      const afterStory = () => {
        const o = ctx.opponent;
        if (!out.won || !o) {
          afterChange(jr.current!, goWorld);
          return;
        }
        const finale = o.id === 'heart_seraph';
        say(winLines(o), () => {
          if (finale) {
            setScreen('credits');
          } else afterChange(jr.current!, goWorld);
        });
      };
      setResult({ o: out, title: ctx.title, after: afterStory });
      setScreen('world');
      if (out.won) sfx('win');
      if (out.blackout) {
        const jj = clone(jr.current!);
        jj.zone = 'haven';
        commit(jj);
      }
    },
    [battle, commit, enterWorld, afterChange, say, winLines],
  );

  // ---------- world interactions
  const spotVisible = useCallback((s: Spot) => {
    const j = jr.current;
    if (!j) return false;
    if (s.showWhen && !hasFlag(j, s.showWhen)) return false;
    if (s.hideWhen && hasFlag(j, s.hideWhen)) return false;
    if (s.opponent) {
      const o = OPPONENT_BY_ID[s.opponent];
      if (o?.requires && !hasFlag(j, o.requires) && s.kind !== 'academy') return false;
    }
    if (s.kind === 'quest' && s.quest) {
      const q = QUESTS.find(x => x.id === s.quest);
      if (q?.needs && !hasFlag(j, q.needs)) return false;
      if (s.text && j.quests[s.quest] !== 'open') return false;
      if (s.text && hasFlag(j, `got_${s.id}`)) return false;
      if (!s.text && j.quests[s.quest] === 'done') return false;
    }
    return true;
  }, []);
  const spotDone = useCallback((s: Spot) => {
    const j = jr.current!;
    if (s.opponent && s.kind !== 'rematch') return j.beaten.includes(s.opponent) && s.kind !== 'academy';
    if (s.kind === 'secret') return j.secrets.includes(s.secret!);
    return false;
  }, []);
  const hasTalent = (j: Journal, t: string) =>
    t === 'lens' ? (j.items.lens ?? 0) > 0 : j.team.some(c => SPECIES_BY_ID[c.species].talent === t) || (j.items.charm ?? 0) > 0;
  const completeQuest = useCallback(
    (qid: string, giver: string) => {
      const q = QUESTS.find(x => x.id === qid)!;
      edit(j => {
        j.coins += q.reward.coins;
        if (q.reward.item) addItem(j, q.reward.item[0], q.reward.item[1]);
        j.quests[qid] = 'done';
        setFlag(j, q.sets);
      });
      sfx('level');
      say([
        { who: giver, text: `That is exactly what I hoped for. Thank you, ${jr.current!.keeper.name}.` },
        {
          text: `Quest complete: ${q.name}. +${q.reward.coins} coins${q.reward.item ? `, ${q.reward.item[1]} × ${ITEM[q.reward.item[0]].name}` : ''}.`,
        },
      ]);
    },
    [edit, say],
  );
  const onSpot = useCallback(
    (s: Spot) => {
      const j = jr.current!;
      const name = s.label.split(':')[0];
      if (s.kind === 'sign') {
        say((s.text ?? []).map(t => ({ text: t })));
        return;
      }
      if (s.kind === 'shop') {
        say([{ who: 'Brindle', portrait: 'shopkeeper', text: 'Welcome in! Everything a Keeper needs, priced fairly.' }], () =>
          setShop(true),
        );
        return;
      }
      if (s.kind === 'sanctuary') {
        setSanct(true);
        return;
      }
      if (s.kind === 'academy') {
        const o = OPPONENT_BY_ID.academy_moss;
        if (!j.beaten.includes(o.id))
          say([...story.ACADEMY_PRE, { who: 'Moss Golem', portrait: 'academy_master', text: o.intro }], () => startOpponent(o));
        else
          say([
            {
              who: 'Professor Alder',
              portrait: 'academy_master',
              text: 'Remember: switch freely, brace when you are low on energy, and read the wheel.',
            },
          ]);
        return;
      }
      if (s.kind === 'secret') {
        const sec = s.secret!;
        const data = story_secret(sec);
        if (j.secrets.includes(sec)) return;
        if (data.needs && !hasTalent(j, data.needs)) {
          say([
            {
              text: `You sense something here. ${data.needs === 'lens' ? 'A Field Lens might reveal what.' : `A creature with the ${data.needs} talent could help.`}`,
            },
          ]);
          return;
        }
        edit(x => {
          x.secrets.push(sec);
          if (data.reward.coins) x.coins += data.reward.coins;
          if (data.reward.item) addItem(x, data.reward.item[0], data.reward.item[1]);
        });
        sfx('level');
        say(
          [
            { text: data.reward.text },
            {
              text: [
                data.reward.coins ? `+${data.reward.coins} coins` : '',
                data.reward.item ? `${data.reward.item[1]} × ${ITEM[data.reward.item[0]].name}` : '',
              ]
                .filter(Boolean)
                .join(' · '),
            },
          ].filter(l => l.text),
        );
        return;
      }
      if (s.kind === 'quest' && s.quest) {
        const qid = s.quest,
          q = QUESTS.find(x => x.id === qid)!,
          rule = QUEST_RULES[qid],
          st = j.quests[qid];
        if (s.text) {
          // a field object
          if (st !== 'open') return;
          const need = rule.kind === 'collect' ? rule.target : 1;
          const have = (j.flags[progressKey(qid)] ?? 0) + 1;
          edit(x => {
            setFlag(x, `got_${s.id}`);
            x.flags[progressKey(qid)] = have;
          });
          sfx('ui');
          say([
            ...s.text.map(t => ({ text: t })),
            {
              text:
                have >= need
                  ? `That is all of the ${rule.kind === 'collect' ? rule.noun : ''}. Return to ${q.giver}.`
                  : `${have} of ${need}.`,
            },
          ]);
          return;
        }
        if (st === 'done') {
          say([{ who: q.giver, portrait: s.portrait, text: 'Thank you again, Keeper.' }]);
          return;
        }
        if (st !== 'open') {
          edit(x => {
            x.quests[qid] = 'open';
          });
          say([{ who: q.giver, portrait: s.portrait, text: q.blurb }, { text: `New quest: ${q.name}. ${q.goal}` }]);
          return;
        }
        const pr = questProgress(j, qid);
        if (pr.ready) completeQuest(qid, q.giver);
        else
          say([
            { who: q.giver, portrait: s.portrait, text: `Still working on it? ${q.goal}` },
            {
              text:
                rule.kind === 'collect'
                  ? `${pr.have} of ${pr.need} so far.`
                  : `You still need ${rule.kind === 'owns' ? rule.noun : rule.noun}.`,
            },
          ]);
        return;
      }
      if (s.opponent) {
        const o = OPPONENT_BY_ID[s.opponent];
        const av = availableOpponent(j, o);
        if (!av.ok) {
          say([
            {
              who: o.name,
              portrait: o.portrait,
              text:
                av.why === 'Already beaten.'
                  ? 'Good battle earlier. Come back after the story, I may have more to show you.'
                  : 'Not yet. Finish what is ahead of you first.',
            },
          ]);
          return;
        }
        const lines: Line[] = o.id === 'rival_1' ? story.RIVAL_INTRO : [];
        const mentor = o.kind === 'trial' ? (mentorOfTrial(o.id) ?? undefined) : undefined;
        say([...lines, { who: name, portrait: o.portrait, text: o.intro, ...(mentor ? { mentor } : {}) }], () => startOpponent(o));
        return;
      }
      say([{ who: name, portrait: s.portrait, text: 'Good to see you.' }]);
    },
    [edit, say, startOpponent, completeQuest],
  );
  const onExitZone = useCallback(
    (ex: Exit) => {
      const j = jr.current!;
      const o = zoneOpen(j, ex.to);
      if (!o.open) {
        flash(o.why ?? 'The way is closed.');
        const a = areaOf(j.zone);
        const back = { x: ex.at.x + (a.spawn.x - ex.at.x) * 0.2, y: ex.at.y + (a.spawn.y - ex.at.y) * 0.2 };
        setStart({ ...back });
        return;
      }
      edit(x => {
        x.zone = ex.to;
        x.at = ex.arrive;
      });
      sfx('switch');
      posRef.current = { ...ex.arrive };
      setStart({ ...ex.arrive });
      announce(ex.to);
    },
    [edit, flash, announce],
  );
  const onMove = useCallback((p: Pt) => {
    posRef.current = p;
  }, []);
  const backToWorld = useCallback(() => {
    if (posRef.current) setStart({ ...posRef.current });
    setScreen('world');
  }, []);
  const goBack = useCallback(
    (s: Screen) => {
      if (s === 'world') backToWorld();
      else setScreen(s);
    },
    [backToWorld],
  );
  const openJournal = useCallback((tab: 'species' | 'quests' | 'atlas' | 'milestones', from: Screen) => {
    journalBack.current = from;
    setJournalTab(tab);
    setScreen('journal');
  }, []);
  const worldPaused = !!(dlg || battle || result || evo || shop || sanct || opts || menu || chapterCard);

  // ---------- keyboard shortcuts in the world
  useEffect(() => {
    if (screen !== 'world' || worldPaused) return;
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      const c = e.key.toLowerCase();
      if (c === 'p') setScreen('party');
      else if (c === 'j') openJournal('species', 'world');
      else if (c === 'm') openJournal('atlas', 'world');
      else if (c === 'q') openJournal('quests', 'world');
      else if (c === 'escape') setMenu(true);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [screen, worldPaused, openJournal]);

  // ---------- evolution
  // the evolution is saved the moment the player confirms; the ceremony only plays it out, so leaving or reloading mid-scene keeps it
  const evoPair = useMemo(() => {
    const c = evo && journal ? [...journal.team, ...journal.storage].find(x => x.uid === evo) : undefined;
    const to = c && SPECIES_BY_ID[c.species].to;
    return c && to ? { from: c.species, to, level: c.level, name: c.nick } : null;
  }, [evo]); // eslint-disable-line react-hooks/exhaustive-deps
  const onEvoCommit = useCallback(() => {
    const uid = evo,
      from = evoPair?.from;
    edit(j => {
      const c = [...j.team, ...j.storage].find(x => x.uid === uid);
      if (c && c.species === from) evolve(j, c);
    });
  }, [evo, evoPair, edit]);
  const onEvoChoice = useCallback(
    (go: boolean) => {
      const uid = evo!;
      setEvo(null);
      if (!go)
        edit(j => {
          const c = [...j.team, ...j.storage].find(x => x.uid === uid);
          if (c) c.deferred = true;
        });
      const next = evoDone.current;
      window.setTimeout(next, 300);
    },
    [evo, edit],
  );

  // ---------- new journey and saving
  const begin = useCallback(
    (name: string, look: 0 | 1 | 2, starter: Parameters<typeof startJourney>[2]) => {
      const j = startJourney(name, look, starter, (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0 || 1);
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
  }, [note]);
  const wrap = (children: React.ReactNode) => (
    <div
      data-flow=""
      className={`bs-root ${journal?.options.highContrast ? 'hc' : ''} ${journal?.options.reducedMotion ? 'rm' : ''}`}
      data-testid="beasts-root"
    >
      {children}
      {note && (
        <div className="bs-note-bar" role="alert">
          <span>{note}</span>
          <button type="button" onClick={() => setNote('')} aria-label="Dismiss">
            ✕
          </button>
        </div>
      )}
      {toast && (
        <div className="bs-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );

  if (screen === 'home')
    return wrap(
      <>
        <Home
          journal={journal}
          unlockAll={unlockAll}
          onContinue={() => {
            if (journal) {
              enterWorld(journal, journal.at.x ? journal.at : undefined);
              announce(journal.zone);
            }
          }}
          onNew={() => (journal ? setConfirmNew(true) : setScreen('new'))}
          onDuel={() => setScreen('duel')}
          onRecords={() => {
            recordsBack.current = 'home';
            setScreen('records');
          }}
          onOptions={() => setOpts(true)}
          onExit={onExit}
          onAtlas={() => openJournal('atlas', 'home')}
        />
        {confirmNew && (
          <Ask
            title="Start a new journey?"
            yes="Erase and start"
            no="Keep my journal"
            yesTestId="new-confirm"
            onNo={() => setConfirmNew(false)}
            onYes={() => {
              setConfirmNew(false);
              resetNow();
              setScreen('new');
            }}
          >
            The journal of {journal?.keeper.name} is erased, with every creature in it.
          </Ask>
        )}
        {opts && journal && (
          <OptionsPanel
            options={journal.options}
            onChange={setOptions}
            onClose={() => setOpts(false)}
            onExport={exportNow}
            onImport={importNow}
            onReset={resetNow}
            unlockAll={unlockAll}
          />
        )}
        {opts && !journal && (
          <Modal
            title="Options"
            onClose={() => setOpts(false)}
            actions={
              <Btn v="primary" onClick={() => setOpts(false)}>
                Done
              </Btn>
            }
          >
            <p>Begin a journey to change options; they are kept inside each journal.</p>
          </Modal>
        )}
      </>,
    );
  if (screen === 'new') return wrap(<NewJourney onStart={begin} onBack={() => setScreen('home')} />);
  if (screen === 'duel') return wrap(<Duel journal={journal} onExit={() => setScreen('home')} />);
  if (!journal)
    return wrap(
      <Home
        journal={null}
        unlockAll={unlockAll}
        onContinue={() => undefined}
        onNew={() => setScreen('new')}
        onDuel={() => setScreen('duel')}
        onRecords={() => undefined}
        onOptions={() => undefined}
        onExit={onExit}
        onAtlas={() => undefined}
      />,
    );
  if (screen === 'party')
    return wrap(
      <Party
        journal={journal}
        edit={edit}
        onClose={backToWorld}
        onEvolve={uid => {
          backToWorld();
          setEvo(uid);
          evoDone.current = () => setScreen('party');
        }}
      />,
    );
  if (screen === 'journal')
    return wrap(
      <JournalScreen
        journal={journal}
        tab={journalTab}
        onClose={() => goBack(journalBack.current === 'world' && (journal.records.battles || journal.team.length) ? 'world' : 'home')}
      />,
    );
  if (screen === 'records') return wrap(<Records journal={journal} onClose={() => goBack(recordsBack.current)} />);
  if (screen === 'credits')
    return wrap(
      <Credits
        onDone={() => {
          setScreen('world');
          say(story.EPILOGUE, () => afterChange(jr.current!, () => enterWorld(jr.current!)));
        }}
      />,
    );
  if (screen === 'battle' && battle)
    return wrap(
      <Battle
        key={battle.seed}
        start={battle.state}
        mood={MOOD_OF[battle.zone] ?? 'meadow'}
        options={journal.options}
        title={battle.title}
        seed={battle.seed}
        canBind={!battle.opponent}
        onDone={onBattleDone}
        portrait={
          battle.opponent &&
          (SPECIES_BY_ID[battle.opponent.portrait] ? creatureUrl(battle.opponent.portrait) : bArt(`npc/${battle.opponent.portrait}.webp`))
        }
      />,
    );
  const z = ZONE_BY_ID[journal.zone],
    goal = goalOf(journal);
  return wrap(
    <main className={`bs-worldscreen ${dlg ? 'talk' : ''} ${menu ? 'held' : ''}`} data-testid="bs-worldscreen">
      <header className="bs-hud">
        <div className="bs-hud-l">
          <b>{z.name}</b>
          <small>
            Chapter {chapterOf(journal)} · {journal.keeper.name}
          </small>
          <button type="button" className="bs-goal" onClick={() => openJournal('quests', 'world')} data-testid="bs-goal">
            <i aria-hidden />
            <span>{goal.text}</span>
            {goal.zone && goal.zone !== journal.zone && <em>{zoneName(goal.zone)}</em>}
          </button>
        </div>
        <div className="bs-hud-r">
          <span className="bs-hud-coins" title="Coins">
            <Coin n={journal.coins} />
          </span>
          {(
            [
              ['party', 'party', 'Party', 'P', () => setScreen('party')],
              ['journal', 'book', 'Journal', 'J', () => openJournal('species', 'world')],
              ['menu', 'cog', 'Menu', 'Esc', () => setMenu(true)],
            ] as const
          ).map(([id, icon, label, k, go]) => (
            <button
              key={id}
              type="button"
              className="bs-hud-btn"
              onClick={go}
              data-testid={`hud-${id}`}
              aria-label={label}
              {...(id === 'menu' ? { 'data-pad-cancel': true } : {})}
            >
              <span>
                <Icon n={icon} size={22} />
              </span>
              <b>
                {label} <kbd>{k}</kbd>
              </b>
            </button>
          ))}
        </div>
      </header>
      {area && (
        <World
          journal={journal}
          area={area}
          start={start}
          spotVisible={spotVisible}
          spotDone={spotDone}
          onWild={startWild}
          onSpot={onSpot}
          onExit={onExitZone}
          onMove={onMove}
          paused={worldPaused}
          goal={goal}
        />
      )}
      {dlg && (
        <Dialogue
          lines={dlg.lines}
          onDone={() => {
            const t = dlg.then;
            setDlg(null);
            t?.();
          }}
        />
      )}
      {result && (
        <BattleResult
          outcome={result.o}
          title={result.title}
          journal={journal}
          lead={(journal.team.find(c => c.hp > 0) ?? journal.team[0]).species}
          onClose={() => {
            const a = result.after;
            setResult(null);
            a();
          }}
        />
      )}
      {evo && evoPair && (
        <EvolutionScene
          from={evoPair.from}
          to={evoPair.to}
          level={evoPair.level}
          nick={evoPair.name}
          still={journal.options.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches}
          onCommit={onEvoCommit}
          onDone={onEvoChoice}
        />
      )}
      {shop && <Shop journal={journal} edit={edit} onClose={() => setShop(false)} />}
      {sanct && <Sanctuary journal={journal} edit={edit} onClose={() => setSanct(false)} />}
      {opts && (
        <OptionsPanel
          options={journal.options}
          onChange={setOptions}
          onClose={() => setOpts(false)}
          onExport={exportNow}
          onImport={importNow}
          onReset={resetNow}
          unlockAll={unlockAll}
        />
      )}
      {menu && (
        <PauseMenu
          kicker={ZONE_BY_ID[journal.zone].name}
          note={`Chapter ${chapterOf(journal)} · ${journal.keeper.name}`}
          onClose={() => setMenu(false)}
          entries={[
            { id: 'resume', label: 'Resume', hint: 'Back to the adventure.', testId: 'menu-resume', run: () => setMenu(false) },
            {
              id: 'party',
              label: 'Party',
              hint: 'Your team, the storage and their techniques.',
              run: () => {
                setMenu(false);
                setScreen('party');
              },
            },
            {
              id: 'journal',
              label: 'Field Journal',
              hint: 'Species, quests, the atlas and milestones.',
              run: () => {
                setMenu(false);
                openJournal('species', 'world');
              },
            },
            {
              id: 'records',
              label: 'Records',
              hint: 'What you have done on this journey.',
              run: () => {
                setMenu(false);
                recordsBack.current = 'world';
                setScreen('records');
              },
            },
            {
              id: 'options',
              label: 'Options',
              hint: 'Sound, battles, display and backups.',
              testId: 'menu-options',
              run: () => {
                setMenu(false);
                setOpts(true);
              },
            },
            {
              id: 'home',
              label: 'Save and exit',
              hint: 'Your place is kept.',
              testId: 'menu-home',
              run: () => {
                setMenu(false);
                setScreen('home');
              },
            },
          ]}
          art={{ src: bArt(`npc/keeper${journal.keeper.look}.webp`), className: 'bs-pause-keeper' }}
          side={
            <ul className="kz-team" aria-label="Your team">
              {journal.team.map(c => (
                <li key={c.uid} className={c.hp <= 0 ? 'down' : ''}>
                  <span className="pic bs-pausepic">
                    <CreatureImg id={c.species} className="mini" />
                  </span>
                  <b>{nameOf(c)}</b>
                  <em>Lv {c.level}</em>
                  <span className="hp">
                    <u style={{ '--p': c.hp / maxHp(c) } as React.CSSProperties} />
                  </span>
                </li>
              ))}
            </ul>
          }
        />
      )}
      {arrive && !chapterCard && (
        <div key={arrive.n} className="bs-arrive" role="status" data-testid="bs-arrive">
          <small>Creatures Lv {ZONE_BY_ID[arrive.zone as keyof typeof ZONE_BY_ID]?.levels.join('–')}</small>
          <b>{ZONE_BY_ID[arrive.zone as keyof typeof ZONE_BY_ID]?.name}</b>
        </div>
      )}
      {chapterCard && (
        <div className="bs-chapter" role="status" data-testid="bs-chapter">
          <small>Chapter {chapterCard}</small>
          <h2>{story_chapter(chapterCard)}</h2>
        </div>
      )}
    </main>,
  );
}
const story_secret = (id: string) => SECRETS.find(s => s.id === id)!;
const story_chapter = (n: number) => STORY.chapters.find(c => c.n === n)?.name ?? '';

function Credits({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (['Escape', 'Enter', ' '].includes(e.key)) onDone();
    };
    window.addEventListener('keydown', k);
    const t = setTimeout(onDone, 36000);
    return () => {
      window.removeEventListener('keydown', k);
      clearTimeout(t);
    };
  }, [onDone]);
  return (
    <main className="bm bm-credits" data-testid="bs-credits" onClick={onDone}>
      {ZONES.map((z, i) => (
        <i key={z.id} style={{ ...pic(mapOf(z.id)), '--i': i } as React.CSSProperties} aria-hidden="true" />
      ))}
      <div className="roll">
        {story.CREDITS.map(c => (
          <section key={c.head}>
            <h2>{c.head}</h2>
            {c.lines.map(l => (
              <p key={l}>{l}</p>
            ))}
          </section>
        ))}
        <p className="end">The realms are yours to wander.</p>
      </div>
      <button type="button" className="kz-b" onClick={onDone} data-testid="credits-skip">
        Skip
      </button>
    </main>
  );
}
