/** Fracture Legends entry point: its own title, academy, practice lab, rules, options and duel behind one button on the main title. Its own save; never touches Rush or Tactics. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { isUnlockAll } from '../../sim/SaveSystem';
import type { Tier } from '../ai/brain';
import { CARD } from '../content/cards';
import { DECKS, type Deck } from '../content/decks';
import { deployProblem, findDeck, settle } from '../collection/economy';
import { Library } from './Library';
import { DeckChooser } from './DeckChooser';
import { Home, type Door } from './Home';
import { Page, Tabs } from './Kit';
import type { HeroId } from '../core/types';
import { Chain } from './Champions';
import { DuelController, YOU, type Options } from '../presentation/controller';
import { lgMusic, lgSound, lgStop, lgUiSounds, lgVolume } from '../presentation/audio';
import { QA_KEY, VOLUME, activeKey, blankSave, browserKV, loadSave, parseProfile, writeSave, type Lab as LabSave, type LegendsSave, type Settings } from '../save/save';
import { LESSONS, lessonById } from '../tutorial/lessons';
import { finishLesson, graduate } from '../tutorial/rewards';
import { scenarioById } from '../tutorial/scenarios';
import { Academy } from './Academy';
import { Adventure } from './Adventure';
import { Online } from './Online';
import { OnlineSession } from '../net/session';
import { claimBoss, finishRun, noteSeen } from '../adventure/rewards';
import { encounterById } from '../adventure/data';
import { fightSetup, settleFight, type Fight, type Run } from '../adventure/run';
import type { Deck as LegendsDeck } from '../content/decks';
import { DuelScreen } from './DuelScreen';
import { Lab } from './Lab';
import { LegendsOptions, Rules } from './Panels';
import '../legends.css';
import '../academy.css';
import '../lgui.css';

type Panel = 'duel' | 'champions' | 'rules' | 'options' | null;
const seedFrom = () => { const q = Number(new URLSearchParams(window.location.search).get('seed')); return Number.isInteger(q) && q > 0 ? q : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0; };
/** how a duel is set up beyond the deck */
interface Mode { showcase?: boolean; practice?: boolean; tier?: Tier; opponent?: string; setup?: Options['setup']; graduation?: boolean; lab?: boolean; speed?: Settings['speed'] }

/** Export, import and reset of the Legends profile only; Rush and Tactics are never touched. */
function Profile({ save, onSave }: { save: LegendsSave; onSave: (s: LegendsSave) => void }) {
  const [text, setText] = useState(''), [said, setSaid] = useState(''), [sure, setSure] = useState(false);
  return <div className="lg-profile"><h3>Legends profile</h3>
    <textarea rows={3} value={text} onChange={e => setText(e.target.value)} placeholder="Export fills this box. To import, paste a profile here." aria-label="Profile data" data-testid="lg-profile-text"/>
    <div><button type="button" className="lg-btn" onClick={() => { setText(JSON.stringify(save)); setSaid('Select the text and copy it somewhere safe.'); }} data-testid="lg-profile-export">EXPORT</button>
      <button type="button" className="lg-btn" disabled={!text.trim()} onClick={() => { const r = parseProfile(text); if (r.ok) onSave(r.save); setSaid(r.ok ? 'Profile imported.' : r.why); }} data-testid="lg-profile-import">IMPORT</button>
      <button type="button" className="lg-btn danger" onClick={() => { if (!sure) { setSure(true); return; } onSave(blankSave()); setSure(false); setSaid('Legends progress has been reset.'); }} data-testid="lg-profile-reset">{sure ? 'CONFIRM: ERASE LEGENDS PROGRESS' : 'RESET'}</button></div>
    {said && <small role="status" data-testid="lg-profile-said">{said}</small>}</div>;
}

export function LegendsRoot({ onExit }: { onExit: () => void }) {
  const kv = useMemo(() => browserKV(), []), key = useMemo(() => activeKey(), []);
  const [save, setSave] = useState<LegendsSave>(() => loadSave(kv, key)); const saveRef = useRef(save); saveRef.current = save;
  const [optTab, setOptTab] = useState<'settings' | 'profile'>('settings'), [note, setNote] = useState(''), [panel, setPanel] = useState<Panel>(null), [duel, setDuel] = useState<DuelController | null>(null), live = useRef<DuelController | null>(null);
  const [session, setSession] = useState<OnlineSession | null>(null), sessionRef = useRef<OnlineSession | null>(null), [, bump] = useState(0), [screen, setScreen] = useState<'title' | 'academy' | 'lab' | 'preview' | 'library' | 'adventure' | 'online'>('title'), [advNotes, setAdvNotes] = useState<string[]>([]), [advBack, setAdvBack] = useState(false), [lessonEnd, setLessonEnd] = useState<{ rewards: string[] } | null>(null), ended = useRef(new WeakSet<object>());
  const persist = (s: LegendsSave) => { saveRef.current = s; setSave(s); if (!writeSave(kv, s, key)) setNote('Could not write the Legends save (storage blocked or full). You can keep playing.'); };
  const setSettings = (settings: Settings) => {
    const o = live.current?.options, kept = saveRef.current.settings;
    // the graduation duel hides hints and the lab picks its own speed, without changing what you saved
    const saved: Settings = { ...settings, coach: o?.graduation ? kept.coach : settings.coach, speed: o?.lab ? kept.speed : settings.speed };
    persist({ ...saveRef.current, settings: saved }); lgSound(saved.sound); lgVolume(VOLUME[saved.volume]); if (live.current) { live.current.settings = settings; live.current.touch(); }
    const online = sessionRef.current?.ctl; if (online) { online.settings = settings; online.touch(); }
  };
  const end = () => { live.current?.dispose(); live.current = null; lgStop(); setDuel(null); setLessonEnd(null); };
  const [showcase, setShowcase] = useState(false), [practice, setPractice] = useState(false), [hero, setHero] = useState<HeroId>(() => findDeck(saveRef.current, saveRef.current.deck).heroes[0]);
  const everything = isUnlockAll();
  const start = (ctl: DuelController, music: Parameters<typeof lgMusic>[0] = 'gloam') => { live.current = ctl; setDuel(ctl); setLessonEnd(null); lgMusic(music); };
  const prepare = (deck: Deck, mode: Mode) => {
    const why = deployProblem(saveRef.current, deck, { practice: mode.practice, everything }); if (why) { setNote(`${deck.name}: ${why}`); return false; }
    end(); persist({ ...saveRef.current, deck: deck.id }); lgSound(saveRef.current.settings.sound); lgVolume(VOLUME[saveRef.current.settings.volume]); setPanel(null); setNote(''); setScreen('title'); return true;
  };
  const begin = (deck: Deck, mode: Mode = { showcase, practice }) => {
    if (!prepare(deck, mode)) return;
    const foe = mode.opponent ?? (saveRef.current.opponent === 'random' ? undefined : saveRef.current.opponent), saved = saveRef.current.settings;
    const settings: Settings = { ...saved, coach: mode.graduation ? false : saved.coach, speed: mode.speed ?? saved.speed };
    const ctl: DuelController = new DuelController(deck, seedFrom(), settings, { opponent: foe, showcase: mode.showcase, practice: mode.practice, tier: mode.tier ?? saved.tier, setup: mode.setup, graduation: mode.graduation, lab: mode.lab, onOver: s => {
      if (mode.showcase || mode.practice) return;
      const r = { ...saveRef.current.record }, w = s.outcome!.winner; if (w === null) r.draws++; else if (w === YOU) r.wins++; else r.losses++;
      let paid = settle({ ...saveRef.current, record: r }, { matchId: ctl.matchId, won: w === YOU, rounds: s.round, eligible: !everything && key !== QA_KEY, opponent: ctl.opponent, heroes: deck.heroes, topped: [...ctl.topped] });
      if (mode.graduation && s.outcome!.reason !== 'concede') { const g = graduate(paid.save); paid = { save: g.save, rewards: [...paid.rewards, ...g.rewards] }; }
      ctl.rewards = paid.rewards; persist(paid.save);
    } });
    start(ctl);
  };
  const beginLesson = (id: string) => {
    const lesson = lessonById(id); if (!lesson) return; end(); setPanel(null); setNote(''); setScreen('title'); lgSound(saveRef.current.settings.sound); lgVolume(VOLUME[saveRef.current.settings.volume]);
    const saved = saveRef.current.settings, ctl = new DuelController(DECKS[0], seedFrom(), { ...saved, coach: false }, { lesson, opponent: 'ren', tier: 'initiate' });
    const run = ctl.run!; ctl.subscribe(() => {
      if (!run.finished || ended.current.has(run)) return; ended.current.add(run);
      if (run.skipped) { setLessonEnd({ rewards: [] }); return; }
      const r = finishLesson(saveRef.current, lesson.id, lesson.title, run.mistakes); persist(r.save); setLessonEnd({ rewards: r.rewards });
    });
    start(ctl, 'gloam'); setScreen('academy');
  };
  const startLab = (you: Deck, foe: Deck, lab: LabSave) => { const sc = scenarioById(lab.scenario); begin(you, { practice: true, lab: true, tier: lab.tier, opponent: foe.id, speed: lab.speed, setup: sc.build ? () => sc.build!(you, foe) : undefined }); setScreen('lab'); };
  /** One Fractured Paths encounter. It is never a standard duel: its own deck, rules and settlement. `practice` replays the last one without touching the run. */
  const beginFight = (fight: Fight, run: Run, practice: boolean) => {
    const enc = encounterById(fight.enc); end(); setPanel(null); setNote(''); lgSound(saveRef.current.settings.sound); lgVolume(VOLUME[saveRef.current.settings.volume]);
    const counts = new Map<string, number>(); for (const id of fight.deck) counts.set(id, (counts.get(id) ?? 0) + 1);
    const deck: LegendsDeck = { id: `adventure-${run.hero}`, heroes: [run.hero], name: 'The Fractured Path', champion: `${run.hero}_champion`, blurb: 'Your adventure deck.', list: [...counts] };
    const saved = saveRef.current.settings, tier = run.ascension >= 2 && enc.kind !== 'duel' ? 'ascendant' : enc.tier;
    const ctl: DuelController = new DuelController(deck, fight.seed, { ...saved, coach: false }, { tier, adventure: { pve: fightSetup(fight, run.ascension), foe: enc.deck, id: enc.id, name: enc.name }, practice, onOver: s => {
      if (practice) return; const r0 = saveRef.current.adventure.run, won = s.outcome!.winner === YOU; if (!r0) return;
      const r1 = settleFight(r0, fight.id, won, s.players[YOU].core, s.round); if (r1 === r0) return;
      let save: LegendsSave = noteSeen({ ...saveRef.current, adventure: { ...saveRef.current.adventure, run: r1 } }, { relics: r1.relics }); const notes: string[] = [];
      if (won && enc.boss) { const c = claimBoss(save, enc.boss); save = c.save; notes.push(...c.notes); }
      if (r1.result) { const f = finishRun(save, r1); save = f.save; notes.push(...f.notes); }
      setAdvNotes(notes); persist(save);
    } });
    start(ctl, 'gloam'); setScreen('adventure');
  };
  sessionRef.current = session;
  useEffect(() => lgUiSounds(), []);
  useEffect(() => session?.on(() => bump(n => n + 1)), [session]);
  useEffect(() => () => { sessionRef.current?.close(); }, []);
  const onlineCtl = session?.ctl ?? null;
  useEffect(() => { if (onlineCtl) lgMusic('gloam'); else if (!duel) lgMusic('title'); return () => { if (onlineCtl) lgStop(); }; }, [onlineCtl, duel]);
  useEffect(() => () => { live.current?.dispose(); live.current = null; lgStop(); }, []);
  useEffect(() => {
    if (duel || screen !== 'title' || panel) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onExit(); } };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [duel, screen, panel, onExit]);
  const root = useRef<HTMLElement | null>(null);
  useEffect(() => { if (!duel && screen === 'title' && !panel) root.current?.querySelector<HTMLElement>('[data-pad-default]')?.focus(); }, [panel, duel, screen]);

  if (session && onlineCtl) return <DuelScreen key={onlineCtl.matchId} ctl={onlineCtl} onSettings={setSettings} onRematch={() => session.askRematch()} onChangeDeck={() => session.toTable()} onLeave={() => { session.leave(); setScreen('online'); }} online={{ session, onTable: () => session.toTable() }}/>;
  if (duel) {
    const run = duel.run, index = run ? LESSONS.findIndex(l => l.id === run.lesson.id) : -1, comeBack = () => { end(); setPanel(null); setScreen(run ? 'academy' : duel.options.lab ? 'lab' : duel.options.adventure ? 'adventure' : 'title'); if (duel.options.adventure) setAdvBack(true); };
    return <DuelScreen key={duel.seed} ctl={duel} onSettings={setSettings} onRematch={() => begin(duel.deck, { showcase: duel.options.showcase, practice: duel.options.practice, tier: duel.options.tier, setup: duel.options.setup, opponent: duel.options.opponent, graduation: duel.options.graduation, lab: duel.options.lab, speed: duel.options.lab ? duel.settings.speed : undefined })} onLeave={comeBack} onChangeDeck={() => { end(); setPanel('duel'); }}
      adventure={duel.options.adventure ? { onContinue: comeBack, onRetry: null, label: duel.options.practice ? 'BACK TO THE PATHS' : duel.view.outcome?.winner === YOU ? 'CONTINUE' : 'SEE THE END OF THE RUN' } : undefined}
      lesson={run ? { rewards: lessonEnd?.rewards ?? [], next: LESSONS[index + 1] ?? null, onNext: () => beginLesson(LESSONS[index + 1].id), onReplay: () => beginLesson(run.lesson.id), onAcademy: comeBack } : undefined}/>;
  }
  if (screen === 'adventure') return <Adventure key={advBack ? 'back' : 'open'} fromDuel={advBack} save={save} onSave={persist} onFight={beginFight} onBack={() => setScreen('title')} makeSeed={seedFrom} notes={advNotes} onNotes={setAdvNotes} everything={everything}/>;
  if (screen === 'online') return <Online save={save} everything={everything} session={session} onSession={setSession} settings={() => saveRef.current.settings} onBack={() => { setSession(null); setScreen('title'); }}/>;
  if (screen === 'academy') return <Academy save={save} onLesson={beginLesson} onGraduation={() => begin(DECKS[0], { tier: 'initiate', opponent: 'ren', graduation: true })} onCoach={coach => setSettings({ ...saveRef.current.settings, coach })} onBack={() => setScreen('title')}/>;
  if (screen === 'lab') return <Lab save={save} onChange={lab => persist({ ...saveRef.current, lab })} onStart={startLab} onPreview={() => setScreen('preview')} onBack={() => setScreen('title')}/>;
  if (screen === 'preview') return <Library save={save} everything onSave={() => undefined} onBack={() => setScreen('lab')}/>;
  if (screen === 'library') return <Library save={save} everything={everything} onSave={persist} onBack={() => setScreen('title')}/>;
  const open = (d: Door) => { setNote(''); if (d === 'duel' || d === 'champions' || d === 'rules' || d === 'options') setPanel(d); else { if (d === 'adventure') { setAdvNotes([]); setAdvBack(false); } setScreen(d); } };
  const shut = () => setPanel(null);
  if (panel === 'duel') return <DeckChooser save={save} onBack={shut} onStart={d => begin(d)} onSave={persist} practice={practice} onPractice={setPractice} showcase={showcase} onShowcase={setShowcase} note={note}/>;
  if (panel === 'champions') return <Page testId="lg-champions" kicker="Fracture Legends" title="Champions" sub="Four chains: forms, fusion and familiars." onBack={shut} backTestId="lg-panel-x" art="key_title" foot={<button type="button" className="lg-btn primary" onClick={shut} data-testid="lg-panel-done">Done</button>}>
    <Tabs value={hero} onChange={setHero} label="Champions" testPrefix="lg-tab" tabs={DECKS.map(d => ({ id: d.heroes[0], label: CARD[`${d.heroes[0]}_champion`].name.split(',')[0] }))}/>
    <div className="lgp-scroll lg-chain-wrap"><Chain hero={hero}/></div></Page>;
  if (panel === 'rules') return <Page testId="lg-rules-page" kicker="Fracture Legends" title="Rules" sub="How a duel is played." onBack={shut} backTestId="lg-panel-x" art="key_title" foot={<button type="button" className="lg-btn primary" onClick={shut} data-testid="lg-panel-done">Done</button>}><Rules/></Page>;
  if (panel === 'options') return <Page testId="lg-options-page" kicker="Fracture Legends" title="Options" sub="Pace, sound and play. Your changes save at once." onBack={shut} backTestId="lg-panel-x" art="key_title" foot={<button type="button" className="lg-btn primary" onClick={shut} data-testid="lg-panel-done" data-pad-default>Done</button>}>
    <Tabs value={optTab} onChange={setOptTab} label="Options" testPrefix="lg-optab" tabs={[{ id: 'settings', label: 'Settings' }, { id: 'profile', label: 'Profile' }]}/>
    <div className="lgp-scroll">{optTab === 'settings' ? <LegendsOptions settings={save.settings} onSettings={setSettings}/> : <Profile save={save} onSave={persist}/>}</div></Page>;
  return <Home save={save} everything={everything} note={note} onNote={setNote} onOpen={open} onExit={onExit} rootRef={root}/>;
}
