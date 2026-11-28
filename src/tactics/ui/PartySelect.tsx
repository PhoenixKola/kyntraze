/** Choose one to three heroes and read every form before a practice battle. Formation follows each hero's role. Forms are all open here (practice sandbox); the planned progression unlock is stated next to each. */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { RING_TINT, formKey } from '../../game/render/edgePalette';
import { ABILITIES, ENCOUNTERS, ENEMIES, HEROES, HERO_IDS } from '../content';
import { normalizeParty } from '../core/engine';
import { RULES } from '../core/rules';
import { HERO_ART, portraitUrl } from '../presentation/views';
import { IDLE_FRAMES, IDLE_SIZE } from './idleSheets';
import { usePad } from './usePad';

const ico = (n: string) => `${ASSET_BASE}ui/icons/${n}.png`;
const ROW = ['Front', 'Middle', 'Back'];
export function IdleSprite({ hero, form }: { hero: string; form: number }) {
  const [w, h] = IDLE_SIZE[hero][form], key = formKey(hero, form);
  return <span className={`tx-idle ${key ? 'aura' : ''}`} style={key ? { '--aura': `#${RING_TINT[key].toString(16).padStart(6, '0')}` } as CSSProperties : undefined} aria-hidden="true"><i style={{ width: w, height: h, backgroundImage: `url(${ASSET_BASE}art/${HERO_ART[hero][form]}/east/sheets/${hero}_east_idle.png)`, '--end': `-${w * IDLE_FRAMES}px` } as CSSProperties}/></span>;
}

export function PartySelect({ encounter, initial, onBack, onBegin }: { encounter: string; initial: string[]; onBack: () => void; onBegin: (party: string[]) => void }) {
  const enc = ENCOUNTERS[encounter];
  const [picks, setPicks] = useState<string[]>(() => normalizeParty(initial)), [focus, setFocus] = useState(() => HERO_IDS.indexOf(normalizeParty(initial)[0])), [formView, setFormView] = useState(0), [note, setNote] = useState('');
  const hero = HEROES[HERO_IDS[focus]], form = hero.forms[Math.min(formView, hero.forms.length - 1)], order = picks.length ? normalizeParty(picks) : [];
  const toggle = (id: string) => setPicks(p => { if (p.includes(id)) { setNote(''); return p.filter(x => x !== id); } if (p.length >= 3) { setNote('Three heroes at most: remove one first.'); return p; } setNote(''); return [...p, id]; });
  const begin = () => { if (!picks.length) { setNote('Pick at least one hero.'); return; } onBegin(normalizeParty(picks)); };
  const look = (i: number) => { setFocus(i); setFormView(0); };
  const press = (k: string) => {
    const key = k.toLowerCase();
    if (key === 'escape') onBack(); else if (key === 'arrowleft' || key === 'a') look((focus + HERO_IDS.length - 1) % HERO_IDS.length); else if (key === 'arrowright' || key === 'd') look((focus + 1) % HERO_IDS.length);
    else if (key === 'arrowup' || key === 'w') setFormView(v => (v + hero.forms.length - 1) % hero.forms.length); else if (key === 'arrowdown' || key === 's') setFormView(v => (v + 1) % hero.forms.length);
    else if (key === ' ') toggle(hero.id); else if (key === 'enter') begin(); else return false; return true;
  };
  const handler = useRef(press); handler.current = press;
  useEffect(() => { const h = (e: KeyboardEvent) => { if (handler.current(e.key)) e.preventDefault(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);
  usePad(k => { handler.current(k); }, 'Enter');
  const size = enc.sizes[Math.max(0, order.length - 1)];
  const foes = [...new Set(size.enemies)].map(id => `${size.enemies.filter(x => x === id).length > 1 ? `${size.enemies.filter(x => x === id).length}× ` : ''}${ENEMIES[id].name}`).join(', ');
  return <main className="tx-menu tx-party-screen" data-testid="tx-partyselect"><div className="tx-menu-bg" aria-hidden="true" style={{ backgroundImage: `url(${ASSET_BASE}art/tactics/${enc.arena}_bg.webp)` }}/><div className="tx-menu-shade" aria-hidden="true"/>
    <header><button type="button" className="tx-btn quiet" onClick={onBack} data-testid="tx-party-back">← BACK</button><div className="tx-title"><div><p>{enc.name}</p><h1>CHOOSE YOUR PARTY</h1><small>One to three heroes · formation follows their roles</small></div></div></header>
    <div className="tx-pick">
      <section className="tx-heroes" aria-label="Heroes">{HERO_IDS.map((id, i) => { const h = HEROES[id], slot = order.indexOf(id); return <button key={id} type="button" aria-pressed={slot >= 0} className={`tx-hero ${focus === i ? 'on' : ''} ${slot >= 0 ? 'picked' : ''}`} onClick={() => { look(i); toggle(id); }} onMouseEnter={() => { if (focus !== i) look(i); }} data-testid={`tx-hero-${id}`}>
        <img src={portraitUrl(id, 0)} alt="" draggable={false}/><IdleSprite hero={id} form={focus === i ? Math.min(formView, h.forms.length - 1) : 0}/><b>{h.name}</b><small>{h.role}</small><em>{slot >= 0 ? `✓ ${ROW[slot]}` : 'Add'}</em></button>; })}</section>
      <section className="tx-forms" aria-label={`${hero.name}'s forms`} data-testid="tx-forms">
        <div className="tx-tabs" role="tablist">{hero.forms.map((f, i) => <button key={f.id} type="button" role="tab" aria-selected={form.id === f.id} className={form.id === f.id ? 'on' : ''} onClick={() => setFormView(i)} data-testid={`tx-formtab-${i}`}><img src={portraitUrl(hero.id, i)} alt="" draggable={false}/><span>{f.name}</span></button>)}</div>
        <p className="tx-edge"><b>Strength</b>{form.edge}</p><p className="tx-limit"><b>Cost</b>{form.limit}</p>
        {form.id > 0 && <p className="tx-stats">Damage ×{form.dmg.toFixed(2)} · Speed ×{form.spd.toFixed(2)} · Needs {form.entry} Drive, spends {RULES.transform.cost} · Drains {form.drain} per action · {form.maxActs} actions at most</p>}
        <ul>{form.abilities.map(id => ABILITIES[id]).filter(a => a.kind === 'attack' || a.kind === 'technique' || a.kind === 'signature').map(a => <li key={a.id}><img src={ico(a.icon)} alt="" draggable={false}/><div><b>{a.name}{a.kind === 'signature' && <i>Signature</i>}</b><small>{a.cost ? `${a.cost} Energy · ` : ''}{a.text}</small></div></li>)}</ul>
        <p className="tx-unlock">{form.id ? <><b>Practice sandbox: open here.</b> Planned progression unlock: {form.unlock}.</> : <><b>Always available.</b> Transform during battle once Drive is high enough.</>}</p>
      </section>
    </div>
    <footer className="tx-begin"><div><b>{order.length ? order.map((id, i) => `${ROW[i]}: ${HEROES[id].name}`).join('  ·  ') : 'No heroes picked'}</b><small>{order.length ? `Foes for ${order.length}: ${foes}` : 'Pick at least one hero to begin.'}</small>{note && <em role="alert">{note}</em>}</div>
      <p className="tx-hint"><kbd>←→</kbd> hero · <kbd>↑↓</kbd> form · <kbd>Space</kbd> add or remove · <kbd>Enter</kbd> begin</p>
      <button type="button" className="tx-btn primary" onClick={begin} disabled={!picks.length} data-testid="tx-begin">BEGIN BATTLE</button></footer>
  </main>;
}
