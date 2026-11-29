/** Fracture Legends entry point: its own title, rules, options and duel behind one button on the main title. Its own save; never touches Rush or Tactics. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ModalX } from '../../app/ui/Chrome';
import { isUnlockAll } from '../../sim/SaveSystem';
import { CARD } from '../content/cards';
import { ALL_DECKS, DECKS, MIXED, deckById, type Deck } from '../content/decks';
import type { HeroId } from '../core/types';
import { Select } from '../../app/ui/Select';
import { Chain } from './Champions';
import { DuelController, YOU } from '../presentation/controller';
import { lgMusic, lgSound, lgStop, lgVolume } from '../presentation/audio';
import { VOLUME, activeKey, browserKV, loadSave, writeSave, type LegendsSave, type Settings } from '../save/save';
import { CardArt, CardFace, artUrl } from './Card';
import { DuelScreen } from './DuelScreen';
import { LegendsOptions, Rules } from './Panels';
import { ART } from '../content/artList';
import '../legends.css';

type Panel = 'duel' | 'champions' | 'rules' | 'options' | null;
const TITLES = { duel: 'CHOOSE YOUR DECK', champions: 'CHAMPIONS', rules: 'RULES', options: 'OPTIONS' } as const;
const seedFrom = () => { const q = Number(new URLSearchParams(window.location.search).get('seed')); return Number.isInteger(q) && q > 0 ? q : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0; };

export function LegendsRoot({ onExit }: { onExit: () => void }) {
  const kv = useMemo(() => browserKV(), []), key = useMemo(() => activeKey(), []);
  const [save, setSave] = useState<LegendsSave>(() => loadSave(kv, key)); const saveRef = useRef(save); saveRef.current = save;
  const [note, setNote] = useState(''), [panel, setPanel] = useState<Panel>(null), [duel, setDuel] = useState<DuelController | null>(null), live = useRef<DuelController | null>(null);
  const persist = (s: LegendsSave) => { saveRef.current = s; setSave(s); if (!writeSave(kv, s, key)) setNote('Could not write the Legends save (storage blocked or full). You can keep playing.'); };
  const setSettings = (settings: Settings) => { persist({ ...saveRef.current, settings }); lgSound(settings.sound); lgVolume(VOLUME[settings.volume]); if (live.current) { live.current.settings = settings; live.current.touch(); } };
  const end = () => { live.current?.dispose(); live.current = null; lgStop(); setDuel(null); };
  const [showcase, setShowcase] = useState(false), [hero, setHero] = useState<HeroId>(() => deckById(saveRef.current.deck).heroes[0]);
  const begin = (deck: Deck['id'], show = showcase) => {
    end(); persist({ ...saveRef.current, deck }); lgSound(saveRef.current.settings.sound); lgVolume(VOLUME[saveRef.current.settings.volume]); setPanel(null);
    const foe = saveRef.current.opponent;
    const ctl = new DuelController(deck, seedFrom(), saveRef.current.settings, { opponent: foe === 'random' ? undefined : foe, showcase: show, onOver: s => { if (show) return; const r = { ...saveRef.current.record }, w = s.outcome!.winner; if (w === null) r.draws++; else if (w === YOU) r.wins++; else r.losses++; persist({ ...saveRef.current, record: r }); } });
    live.current = ctl; setDuel(ctl); lgMusic('gloam');
  };
  useEffect(() => () => { live.current?.dispose(); live.current = null; lgStop(); }, []);
  useEffect(() => { if (!duel) lgMusic('title'); }, [duel]);
  useEffect(() => {
    if (duel) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); if (panel) setPanel(null); else onExit(); } };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [duel, panel, onExit]);
  const root = useRef<HTMLElement>(null);
  useEffect(() => { if (!duel) root.current?.querySelector<HTMLElement>(panel ? '.lg-modal [data-pad-default]' : '.lg-menu button')?.focus(); }, [panel, duel]);

  if (duel) return <DuelScreen key={duel.seed} ctl={duel} onSettings={setSettings} onRematch={() => begin(duel.deck, !!duel.options.showcase)} onLeave={() => { end(); setPanel(null); }} onChangeDeck={() => { end(); setPanel('duel'); }}/>;
  const r = save.record;
  return <main ref={root} className="lg-title" data-testid="lg-title">
    <div className={`lg-title-bg ${ART.has('key_title') ? '' : 'plain'}`} aria-hidden="true" style={ART.has('key_title') ? { backgroundImage: `url(${artUrl('key_title')})` } : undefined}/>
    {!ART.has('key_title') && <div className="lg-title-heroes" aria-hidden="true"><CardArt card="kai_champion"/><CardArt card="ren_champion"/></div>}
    <div className="lg-title-block"><p>KYNTRAZE</p><h1><span>FRACTURE</span><span>LEGENDS</span></h1><h2>The Holographic Duel</h2>{isUnlockAll() && <p className="unlocked" data-testid="lg-unlocked">EVERYTHING UNLOCKED · SEPARATE SAVE</p>}</div>
    <nav className="lg-menu" aria-label="Fracture Legends">
      <button type="button" className="primary" onClick={() => setPanel('duel')} data-testid="lg-duel-open" data-pad-default data-pad-start><b>DUEL</b><small>{r.wins || r.losses || r.draws ? `${r.wins} won · ${r.losses} lost · ${r.draws} drawn` : 'You against the table'}</small></button>
      <button type="button" onClick={() => setPanel('champions')} data-testid="lg-champions-open"><b>CHAMPIONS</b><small>Four chains: forms, fusion and familiars</small></button>
      <button type="button" onClick={() => setPanel('rules')} data-testid="lg-rules-open"><b>RULES</b><small>How a duel is played</small></button>
      <button type="button" onClick={() => setPanel('options')} data-testid="lg-options-open"><b>OPTIONS</b><small>Speed, effects and sound</small></button>
      <button type="button" className="back" onClick={onExit} data-testid="lg-back" data-pad-cancel>← BACK TO KYNTRAZE</button>
    </nav>
    {note && <p className="lg-note" role="alert">{note}<button type="button" onClick={() => setNote('')} aria-label="Dismiss">×</button></p>}
    {panel && <div className="lg-overlay" data-pad-root=""><section className={`lg-modal ${panel}`} role="dialog" aria-label={TITLES[panel]}>
      <ModalX onClose={() => setPanel(null)} testId="lg-panel-x"/>
      <h2>{TITLES[panel]}</h2>
      {panel === 'duel' ? <>{([['Starter decks', DECKS], ['Mixed decks', MIXED]] as const).map(([title, list]) => <div key={title} className="lg-decks"><h3>{title}</h3>{list.map(d => <button key={d.id} type="button" className={`lg-deck ${d.heroes[0]} ${save.deck === d.id ? 'on' : ''}`} onClick={() => begin(d.id)} data-testid={`lg-deck-${d.id}`} {...(save.deck === d.id ? { 'data-pad-default': true } : {})}>
        <CardFace card={d.champion} className="deck"/><span><b>{d.name}</b><small>{d.blurb}</small><em>PLAY THIS DECK</em></span></button>)}</div>)}
        <div className="lg-setup"><Select label="Opponent" value={save.opponent} onChange={opponent => persist({ ...saveRef.current, opponent })} testId="lg-opponent" choices={[{ value: 'random' as const, label: 'Random', hint: 'One of the other three decks' }, ...ALL_DECKS.map(d => ({ value: d.id, label: d.name, hint: d.heroes.map(h => CARD[`${h}_champion`].name.split(',')[0]).join(' and ') }))]}/>
          {isUnlockAll() && <label className="chk"><input type="checkbox" checked={showcase} onChange={e => setShowcase(e.target.checked)} data-testid="lg-showcase"/>Showcase duel: full energy, champion and familiar in hand, awaken without conditions</label>}</div></>
        : panel === 'champions' ? <><div className="lg-tabs" role="tablist">{DECKS.map(({ heroes: [h] }) => <button key={h} type="button" role="tab" aria-selected={hero === h} className={`lg-btn ${hero === h ? 'primary' : ''}`} onClick={() => setHero(h)} data-testid={`lg-tab-${h}`} {...(hero === h ? { 'data-pad-default': true } : {})}>{h}</button>)}</div><Chain hero={hero}/></>
        : panel === 'rules' ? <Rules/> : <LegendsOptions settings={save.settings} onSettings={setSettings}/>}
      {panel !== 'duel' && <button type="button" className="lg-btn primary" onClick={() => setPanel(null)} {...(panel === 'champions' ? {} : { 'data-pad-default': true })} data-pad-cancel data-testid="lg-panel-done">DONE</button>}
    </section></div>}
  </main>;
}
