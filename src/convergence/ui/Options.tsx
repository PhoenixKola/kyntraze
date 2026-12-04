/** Convergence options: four tabs, each setting really changes behaviour (volumes and mute drive the audio bus, reduced effects/motion drive the scene, speed drives playback, prep timer drives the clock, hints toggle the key legend). */
import { useState } from 'react';
import { ARENAS, type ArenaId, type Settings } from '../save/save';
import { ARENA_FILE, BASE_URL } from '../presentation/ConvScene';
import { Seg, Tabs } from './kit';

type Tab = 'audio' | 'graphics' | 'controls' | 'access';
const Slider = ({ label, value, onChange, id }: { label: string; value: number; onChange: (v: number) => void; id: string }) =>
  <label className="cv-field" htmlFor={id}><span>{label}</span><input id={id} type="range" min={0} max={100} step={5} value={Math.round(value * 100)} onChange={e => onChange(Number(e.target.value) / 100)} aria-valuetext={`${Math.round(value * 100)} percent`} data-testid={`cv-opt-${id}`}/><b>{Math.round(value * 100)}</b></label>;
const Toggle = ({ label, note, on, onChange, id }: { label: string; note: string; on: boolean; onChange: (b: boolean) => void; id: string }) =>
  <div className="cv-field wide"><div><b id={`${id}-l`}>{label}</b><small>{note}</small></div><button type="button" role="switch" aria-checked={on} aria-labelledby={`${id}-l`} className={`cv-switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} data-testid={`cv-opt-${id}`}><i/></button></div>;

const ARENA_INFO: Record<ArenaId, { name: string; text: string }> = {
  gloam: { name: 'Gloam Circuit', text: 'A sunken circuit-city vault. Teal conduit light drifts through the haze.' },
  ashen: { name: 'Ashen Reliquary', text: 'A burnt cathedral. Ash falls and embers rise from the broken shrines.' },
  aether: { name: 'Aetherfall Citadel', text: 'The celestial war-room open to the sky, lit by brass lanterns.' },
  paradox: { name: 'Paradox Expanse', text: 'A mirror void. Ripples spread across a glassy floor beneath drifting rifts.' },
};
/** cosmetic only: every arena has the same board, hitboxes and rules */
function ArenaPicker({ value, onChange }: { value: ArenaId; onChange: (a: ArenaId) => void }) {
  return <div className="cv-arenas" role="radiogroup" aria-label="Battle arena" data-testid="cv-arenas">
    {ARENAS.map(id => <button key={id} type="button" role="radio" aria-checked={value === id} className={`cv-arena-card ${value === id ? 'on' : ''}`} onClick={() => onChange(id)} data-testid={`cv-arena-${id}`}>
      <span className={`plate ar-${id}`}><img src={BASE_URL(ARENA_FILE[id])} alt="" loading="lazy" draggable={false}/><i className="m1"/><i className="m2"/><i className="m3"/></span>
      <strong>{ARENA_INFO[id].name}</strong><small>{ARENA_INFO[id].text}</small>{value === id && <em>IN USE</em>}
    </button>)}
    <p className="cv-note">Arenas are cosmetic. The board, hitboxes and every rule are identical in all four.</p>
  </div>;
}
const KEYS: { t: string; rows: [string, string][] }[] = [
  { t: 'PLANNING', rows: [['1 2 3 4 5', 'Buy the matching offer'], ['R', 'Reroll the shop'], ['E', 'Train: buy XP'], ['L', 'Lock the shop'], ['G', 'Ready for battle']] },
  { t: 'BOARD AND MENUS', rows: [['Tab', 'Move between controls'], ['← ↑ ↓ →', 'Move over the board'], ['Enter', 'Pick up and place a unit'], ['Esc', 'Deselect, then pause']] },
  { t: 'CONTROLLER', rows: [['D-pad', 'Move'], ['A', 'Select'], ['B', 'Go back']] },
];
export function OptionsPanel({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const [tab, setTab] = useState<Tab>('audio'), set = (p: Partial<Settings>) => onChange({ ...settings, ...p });
  return <div className="cv-options" data-testid="cv-options">
    <Tabs<Tab> label="Option groups" value={tab} onChange={setTab} tabs={[{ v: 'audio', label: 'AUDIO' }, { v: 'graphics', label: 'GRAPHICS' }, { v: 'controls', label: 'CONTROLS' }, { v: 'access', label: 'ACCESSIBILITY' }]}/>
    <div className="cv-tabpanel" role="tabpanel" aria-labelledby={`cv-tab-${tab}`}>
      {tab === 'audio' && <>
        <p className="cv-opt-intro">Balance music and effects, or silence everything with one switch.</p>
        <Slider id="master" label="Master volume" value={settings.master} onChange={v => set({ master: v })}/><Slider id="music" label="Music" value={settings.music} onChange={v => set({ music: v })}/><Slider id="sfx" label="Effects" value={settings.sfx} onChange={v => set({ sfx: v })}/>
        <Toggle id="mute" label="Mute everything" note="Silences music and effects without changing the sliders." on={settings.mute} onChange={b => set({ mute: b })}/></>}
      {tab === 'graphics' && <>
        <ArenaPicker value={settings.arena} onChange={a => set({ arena: a })}/>
        <Toggle id="fx" label="Reduced effects" note="Fewer particles and bolts, simpler hit sparks. Damage numbers and health bars stay." on={settings.reducedEffects} onChange={b => set({ reducedEffects: b })}/>
        <div className="cv-field wide"><div><b>Battle speed</b><small>Offline only. Results never change with speed.</small></div><Seg<1 | 1.5 | 2> label="Battle speed" value={settings.speed} onChange={v => set({ speed: v })} options={[{ v: 1, label: '1×' }, { v: 1.5, label: '1.5×' }, { v: 2, label: '2×' }]}/></div></>}
      {tab === 'controls' && <>
        <Toggle id="hints" label="Show key hints" note="The legend along the bottom of the planning screen." on={settings.hints} onChange={b => set({ hints: b })}/>
        {KEYS.map(g => <section key={g.t} className="cv-keygroup"><h4>{g.t}</h4><ul className="cv-keygrid">{g.rows.map(([k, label]) => <li key={label}><span className="caps">{k.split(' ').map(c => <kbd key={c}>{c}</kbd>)}</span><span className="act">{label}</span></li>)}</ul></section>)}</>}
      {tab === 'access' && <>
        <p className="cv-opt-intro">Make the game comfortable to play. Every setting applies immediately and is saved on this device.</p>
        <Toggle id="motion" label="Reduced motion" note="No bobbing, shaking or drifting scenery. Focus rings and meaning stay." on={settings.reducedMotion} onChange={b => set({ reducedMotion: b })}/>
        <div className="cv-field wide"><div><b>Planning timer</b><small>Standard is {45} s. Long is 90 s. Off never ends planning on its own.</small></div><Seg<'standard' | 'long' | 'off'> label="Planning timer" value={settings.prepTimer} onChange={v => set({ prepTimer: v })} options={[{ v: 'standard', label: 'STANDARD' }, { v: 'long', label: 'LONG' }, { v: 'off', label: 'OFF' }]}/></div></>}
    </div>
  </div>;
}
