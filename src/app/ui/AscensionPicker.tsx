import { useEffect, useState, type CSSProperties } from 'react';
import '../evolve.css';
import type { AscCard, AscView } from '../../bridge/ascView';
import { ASSET_BASE } from '../assetBase';
import { branchArt, relicArt } from '../../b22/artIcons';
import { activeRegistry, crestPath } from '../../characters/resolve';

const SCENES = new Set(['seismic_impact', 'pressure_wave', 'prism_conductor', 'burning_wake', 'starfall_bloom', 'twin_nova', 'relentless_chain', 'crimson_guardbreak', 'bloodline_relay', 'meteor_collision', 'red_comet_rain', 'crimson_crater',
  'needle_spiral', 'stormline_array', 'piercing_meridian', 'celestial_prism', 'starfield_array', 'celestial_collapse', 'reversal_guard', 'mirror_counter', 'shadow_riposte', 'eclipse_shift', 'marked_detonation', 'severance_judgment',
  'gravity_lens', 'crushing_pressure', 'binary_orbit', 'tidal_flare', 'deep_well', 'shattering_collapse']);
const heroAccent = (hero: string) => activeRegistry().forms(hero)[0]?.accent ?? '#e9c27a';
const useNumberKeys = (n: number, pick: (i: number) => void) => useEffect(() => {
  const on = (e: KeyboardEvent) => { const k = Number(e.key); if (!e.repeat && k >= 1 && k <= n) { e.preventDefault(); pick(k - 1); } };
  window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on);
}, [n, pick]);

/** Ascension branch choice: one skill splits into two mutually exclusive paths. Each path shows an illustration of its real mechanic,
 *  the gain and the trade-off verbatim from the branch data and, where authored, what it does while transformed. Keys 1 / 2, click or pad. */
function Evolve({ hero, skill, keyLabel, cards, onPick }: { hero: string; skill: string; keyLabel: string | null; cards: AscCard[]; onPick: (id: string) => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const pick = (i: number) => { const c = cards[i]; if (!c || chosen) return; setChosen(c.id); onPick(c.id); };
  useNumberKeys(cards.length, pick);
  return <div className="overlay ap ev" data-testid="asc-picker" data-hero={hero}><section className="ev-modal" role="dialog" aria-modal="true" aria-labelledby="asc-title" style={{ '--c': heroAccent(hero) } as CSSProperties}>
    <header className="ev-head">
      <p className="ev-cat">Ascension Protocol</p>
      <span className="ev-node" aria-hidden="true"><img src={`${ASSET_BASE}${crestPath(hero)}`} alt="" draggable={false} onError={e => { e.currentTarget.style.display = 'none'; }}/></span>
      <h2 id="asc-title">Evolve {skill}{keyLabel && <kbd className="ev-key">{keyLabel}</kbd>}</h2>
      <p className="ev-sub">Choose one path for this run.</p>
    </header>
    <svg className="ev-tracks" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d="M50 0 C50 6 25 4 25 10"/><path pathLength={1} d="M50 0 C50 6 75 4 75 10"/></svg>
    <div className="ev-paths" role="group" aria-label="Paths">{cards.map((c, i) => <button key={c.id} type="button" className={`ev-path ${chosen === c.id ? 'chosen' : chosen ? 'sealed' : ''}`} style={{ '--i': i } as CSSProperties} onClick={() => pick(i)} data-testid={`asc-${c.id}`} data-pad-default={i === 0 ? '' : undefined} aria-label={`${i + 1}: ${c.name}`}>
      <span className="ev-scene" aria-hidden="true">{SCENES.has(c.id) ? <img src={`${ASSET_BASE}ui/branches/${c.id}.webp`} alt="" draggable={false}/> : <img className="ev-icon" src={`${ASSET_BASE}art/b22/${branchArt(c.id)}.png`} alt="" draggable={false} onError={e => { e.currentTarget.style.display = 'none'; }}/>}</span>
      <span className="ev-body">
        <span className="ev-title"><span className="ev-num">{i + 1}</span><strong>{c.name}</strong></span>
        <span className="ev-row gain"><em>Gain</em><span>+ {c.gain}</span></span>
        <span className="ev-row cost"><em>Trade-off</em><span>− {c.cost}</span></span>
        {c.note && <span className="ev-row form"><em>When transformed</em><span>{c.note}</span></span>}
        <span className="ev-cta">Choose path <kbd>{i + 1}</kbd></span>
      </span>
    </button>)}</div>
    <p className="ev-foot">Permanent for this run · unrelated to your saved progress</p>
  </section></div>;
}

/** Realm relics: a single claim (not an exclusive branch); each relic keeps its own accent and art disc. */
function Relics({ cards, onPick }: { cards: AscCard[]; onPick: (id: string) => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const pick = (i: number) => { const c = cards[i]; if (!c || chosen) return; setChosen(c.id); onPick(c.id); };
  useNumberKeys(cards.length, pick);
  return <div className="overlay ap ev" data-testid="asc-picker"><section className="ev-modal relic" role="dialog" aria-modal="true" aria-labelledby="asc-title" style={{ '--c': '#9fe6e0' } as CSSProperties}>
    <header className="ev-head"><p className="ev-cat">Expedition relic</p><h2 id="asc-title">Claim a realm relic</h2><p className="ev-sub">Take one relic for this run.</p></header>
    <div className="ev-paths" role="group" aria-label="Relics">{cards.map((c, i) => <button key={c.id} type="button" className={`ev-path ${chosen === c.id ? 'chosen' : chosen ? 'sealed' : ''}`} style={{ '--i': i, '--c': c.accent ?? '#9fe6e0' } as CSSProperties} onClick={() => pick(i)} data-testid={`asc-${c.id}`} data-pad-default={i === 0 ? '' : undefined} aria-label={`${i + 1}: ${c.name}`}>
      <span className="ev-scene relic" aria-hidden="true"><img className="ev-icon" src={`${ASSET_BASE}art/b22/${relicArt(c.id)}.png`} alt="" draggable={false} onError={e => { e.currentTarget.style.display = 'none'; }}/></span>
      <span className="ev-body">
        <span className="ev-title"><span className="ev-num">{i + 1}</span><strong>{c.name}</strong></span><small className="ev-tag">{c.sub}</small>
        {c.lines.map((l, k) => <span key={k} className="ev-row"><span>{l}</span></span>)}
        <span className="ev-cta">Claim <kbd>{i + 1}</kbd></span>
      </span>
    </button>)}</div>
  </section></div>;
}

interface Props { branchKey?: string | null; asc: AscView; onBranch: (id: string) => void; onRelic: (id: string) => void; onExtract: () => void; onPushOn: () => void }
export function AscensionPicker({ branchKey, asc, onBranch, onRelic, onExtract, onPushOn }: Props) {
  if (asc.branch) return <Evolve hero={asc.branch.hero} skill={asc.branch.skill} keyLabel={branchKey ?? null} cards={asc.branch.cards} onPick={onBranch}/>;
  if (asc.relics) return <Relics cards={asc.relics} onPick={onRelic}/>;
  if (asc.extract) return <div className="overlay ap" data-testid="extract-screen"><section className="ap-modal ap-extract" role="dialog" aria-modal="true" aria-labelledby="ex-title">
    <header className="ap-head"><div><p className="eyebrow">ENDLESS · CYCLE {asc.extract.cycle} SURVIVED</p><h2 id="ex-title">EXTRACT OR PUSH ON?</h2></div></header>
    <p className="ap-note">Extracting ends the run safely and banks it as a success. Pushing on brings a harder cycle: new enemy mixes, faster hazards, a boss from the rotation.</p>
    <div className="stacked-actions"><button type="button" className="kx-btn kx-btn--primary" onClick={onExtract} data-testid="extract-now" data-pad-default>EXTRACT NOW</button><button type="button" className="kx-btn kx-btn--secondary" onClick={onPushOn} data-testid="push-on">PUSH ON</button></div>
  </section></div>;
  return null;
}
