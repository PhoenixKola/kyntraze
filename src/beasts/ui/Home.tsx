/** Home (continue / new journey / friend duel / records / options) and the new-journey flow: keeper name, look and starter choice. */
import { useState } from 'react';
import type { Journal } from '../core/progress';
import { SPECIES_BY_ID, STARTERS } from '../content/species';
import { completionPct } from '../core/session';
import { ZONE_BY_ID } from '../content/campaign';
import { AffChip, Btn, CreatureImg, Panel, bArt } from './kit';
import { Bar } from './kit';
import { statsFor } from '../core/stats';

export function Home({ journal, unlockAll, onContinue, onNew, onDuel, onRecords, onOptions, onExit, onAtlas }: { journal: Journal | null; unlockAll: boolean; onContinue: () => void; onNew: () => void; onDuel: () => void; onRecords: () => void; onOptions: () => void; onExit: () => void; onAtlas: () => void }) {
  return <main className="bs-home" data-testid="bs-home">
    <img className="bs-home-key" src={bArt('key/title.webp')} alt="" draggable={false}/><div className="bs-home-shade"/>
    <div className="bs-home-card">
      <h1><small>KYNTRAZE</small>Fracture Beasts</h1>
      <p className="bs-tag-line">Discover. Befriend. Train. Evolve. Explore. Master.</p>
      {unlockAll && <p className="bs-unlock" data-testid="bs-unlock">UNLOCK-ALL TEST JOURNAL · isolated save · never your real progress</p>}
      <nav className="bs-menu" aria-label="Fracture Beasts menu">
        {journal ? <Btn v="primary" onClick={onContinue} data-pad-default data-testid="bs-continue">Continue Journey<small>{journal.keeper.name} · {ZONE_BY_ID[journal.zone].name} · {completionPct(journal)}%</small></Btn> : null}
        <Btn v={journal ? 'secondary' : 'primary'} onClick={onNew} data-pad-default={!journal || undefined} data-testid="bs-new">{journal ? 'New Journey' : 'Begin Your Journey'}{journal && <small>Replaces this journal after confirmation</small>}</Btn>
        <Btn onClick={onDuel} data-testid="bs-duel">Friend Duel<small>Private normalised duels</small></Btn>
        <div className="bs-menu-row"><Btn v="quiet" onClick={onAtlas} data-testid="bs-atlas-home">Field Atlas</Btn><Btn v="quiet" onClick={onRecords} data-testid="bs-records">Records</Btn><Btn v="quiet" onClick={onOptions} data-testid="bs-options">Options</Btn></div>
      </nav>
      <Btn v="quiet" className="bs-back" onClick={onExit} data-pad-cancel data-testid="bs-exit">← Back to KYNTRAZE</Btn>
    </div>
    <footer className="bs-home-foot">A creature-collection adventure · single-player · no online required · no purchases</footer>
  </main>;
}

const LOOKS: { v: 0 | 1 | 2; name: string }[] = [{ v: 0, name: 'Wayfarer' }, { v: 1, name: 'Braid' }, { v: 2, name: 'Starlit' }];
export function NewJourney({ onStart, onBack }: { onStart: (name: string, look: 0 | 1 | 2, starter: (typeof STARTERS)[number]) => void; onBack: () => void }) {
  const [name, setName] = useState('Keeper'), [look, setLook] = useState<0 | 1 | 2>(0), [pick, setPick] = useState<(typeof STARTERS)[number]>('cinderling'), [step, setStep] = useState<'who' | 'partner'>('who');
  const sp = SPECIES_BY_ID[pick], st = statsFor(sp, 5);
  return <main className="bs-new" data-testid="bs-newjourney">
    <img className="bs-home-key blur" src={bArt('key/title.webp')} alt="" draggable={false}/><div className="bs-home-shade"/>
    {step === 'who' ? <Panel className="bs-who" title="Who are you, Keeper?">
      <label className="bs-field-l">Name<input value={name} maxLength={14} onChange={e => setName(e.target.value)} data-testid="bs-name" data-pad-default aria-label="Keeper name"/></label>
      <div className="bs-looks" role="radiogroup" aria-label="Keeper look">{LOOKS.map(l => <button key={l.v} type="button" role="radio" aria-checked={look === l.v} className={look === l.v ? 'on' : ''} onClick={() => setLook(l.v)} data-testid={`look-${l.v}`}><img src={bArt(`npc/keeper${l.v}.webp`)} alt="" draggable={false}/><span>{l.name}</span></button>)}</div>
      <div className="bs-row-end"><Btn v="quiet" onClick={onBack} data-pad-cancel>Back</Btn><Btn v="primary" onClick={() => setStep('partner')} data-testid="bs-next" why={name.trim() ? undefined : 'Enter a name.'}>Choose a partner</Btn></div>
    </Panel> : <section className="bs-partner">
      <h2>Choose your first partner</h2>
      <div className="bs-starters" role="radiogroup" aria-label="Starter">{STARTERS.map(id => { const s = SPECIES_BY_ID[id]; return <button key={id} type="button" role="radio" aria-checked={pick === id} className={`bs-starter ${pick === id ? 'on' : ''}`} data-aff={s.aff} onClick={() => setPick(id)} data-testid={`starter-${id}`} data-pad-default={pick === id || undefined}><CreatureImg id={id} className="big"/><b>{s.name}</b><AffChip a={s.aff}/></button>; })}</div>
      <Panel className="bs-starter-info" title={sp.name} right={<AffChip a={sp.aff}/>}>
        <p>{sp.blurb}</p><p className="bs-note">Temperament: {sp.temperament} · Role: {sp.role} · It evolves into {SPECIES_BY_ID[sp.to!].name}, then {SPECIES_BY_ID[SPECIES_BY_ID[sp.to!].to!].name}. The other two starters can be found later in the wild.</p>
        <div className="bs-stats5">{(['hp', 'pow', 'grd', 'spi', 'spd'] as const).map(k => <div key={k}><small>{{ hp: 'Health', pow: 'Power', grd: 'Guard', spi: 'Spirit', spd: 'Speed' }[k]}</small><Bar value={sp.base[k]} max={110} kind="bond" label={k}/><b>{st[k]}</b></div>)}</div>
      </Panel>
      <div className="bs-row-end"><Btn v="quiet" onClick={() => setStep('who')} data-pad-cancel>Back</Btn><Btn v="primary" onClick={() => onStart(name.trim() || 'Keeper', look, pick)} data-testid="bs-start">Begin with {sp.name}</Btn></div>
    </section>}
  </main>;
}
