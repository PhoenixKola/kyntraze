/** Choose one to three heroes and read every form before a practice battle. Formation follows each hero's role. Forms are all open here (practice sandbox); the planned progression unlock is stated next to each. */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { RING_TINT, formKey } from '../../presentation/rush/edgePalette';
import { ABILITIES, ENCOUNTERS, ENEMIES, HEROES, HERO_IDS } from '../content';
import { normalizeParty } from '../core/engine';
import { CONTRACT_BY_ID, DIFFICULTY } from '../content/contracts';
import { blankProfile, hasUltimate, levelOf, milestoneFor, requirementText, unlockedForms, type Profile } from '../progression/profile';
import { RULES } from '../core/rules';
import { HERO_ART, portraitUrl } from '../presentation/views';
import { IDLE_FRAMES, IDLE_SIZE } from './idleSheets';
import { usePad } from './usePad';

const BLANK = blankProfile();
const ico = (n: string) => `${ASSET_BASE}ui/icons/${n}.png`;
const ROW = ['Front', 'Middle', 'Back'];
type Idle = { sheet: string; w: number; h: number };
const IDLE_MAN = new Map<string, Promise<Idle | null>>();
/** a hero without an authored entry in IDLE_SIZE reads its east Idle strip from the manifest of the art folder its registry form declares (fetched once per folder) */
const idleFromManifest = (folder: string) => {
  let p = IDLE_MAN.get(folder);
  if (!p) {
    p = fetch(`${ASSET_BASE}art/${folder}/east/manifest.json`)
      .then(r => r.json())
      .then((m: { frame_width: number; frame_height: number; animations?: Record<string, { sheet: string; frame_width?: number; frame_height?: number }> }) => {
        const a = m.animations?.Idle;
        return a ? { sheet: a.sheet, w: a.frame_width ?? m.frame_width, h: a.frame_height ?? m.frame_height } : null;
      })
      .catch(() => null);
    IDLE_MAN.set(folder, p);
  }
  return p;
};
export function IdleSprite({ hero, form }: { hero: string; form: number }) {
  const folder = HERO_ART[hero][form], size = IDLE_SIZE[hero]?.[form], key = formKey(hero, form);
  const [man, setMan] = useState<Idle | null>(null);
  useEffect(() => { if (size) return; let live = true; void idleFromManifest(folder).then(m => { if (live) setMan(m); }); return () => { live = false; }; }, [folder, size]);
  const idle: Idle | null = size ? { sheet: `sheets/${hero}_east_idle.png`, w: size[0], h: size[1] } : man;
  if (!idle) return <span className="tx-idle" aria-hidden="true"/>;
  return <span className={`tx-idle ${key ? 'aura' : ''}`} style={key ? { '--aura': `#${RING_TINT[key].toString(16).padStart(6, '0')}` } as CSSProperties : undefined} aria-hidden="true"><i style={{ width: idle.w, height: idle.h, backgroundImage: `url(${ASSET_BASE}art/${folder}/east/${idle.sheet})`, '--end': `-${idle.w * IDLE_FRAMES}px` } as CSSProperties}/></span>;
}

/** With a `profile` this is a contract: levels, wounds and awakened forms are the hero's own. Without one it is the practice sandbox. */
export function PartySelect({ encounter, initial, profile, notice, joined = HERO_IDS, required, title, onBack, onBegin }: { encounter: string; initial: string[]; profile?: Profile; notice?: string; /** the heroes who can be picked */ joined?: string[]; /** a hero this fight cannot start without */ required?: string; /** the campaign's own name for the fight */ title?: string; onBack: () => void; onBegin: (party: string[]) => void }) {
  const enc = ENCOUNTERS[encounter], contract = profile ? CONTRACT_BY_ID[encounter] : null;
  const start = () => { const list = initial.filter(h => joined.includes(h)); if (required && !list.includes(required)) list.splice(2, 1, required); if (!list.length) list.push(joined[0]); return normalizeParty(list); };
  const [picks, setPicks] = useState<string[]>(start), [focus, setFocus] = useState(() => joined.indexOf(start()[0])), [formView, setFormView] = useState(0), [note, setNote] = useState('');
  const hero = HEROES[joined[focus] ?? joined[0]], form = hero.forms[Math.min(formView, hero.forms.length - 1)], order = picks.length ? normalizeParty(picks) : [];
  const toggle = (id: string) => setPicks(p => { if (id === required && p.includes(id)) { setNote(`This fight needs ${HEROES[id].name}.`); return p; } if (p.includes(id)) { setNote(''); return p.filter(x => x !== id); } if (p.length >= 3) { setNote('Three heroes at most: remove one first.'); return p; } setNote(''); return [...p, id]; });
  const allDown = !!profile && picks.length > 0 && picks.every(h => profile.heroes[h].ko);
  const down = profile && !allDown ? normalizeParty(picks).filter(h => profile.heroes[h].ko).map(h => HEROES[h].name) : [];
  const downNote = down.length ? `${down.join(' and ')} ${down.length > 1 ? 'are' : 'is'} down and will start the fight fallen: rest at a rest point first.` : '';
  const begin = () => { if (!picks.length) { setNote('Pick at least one hero.'); return; } if (allDown) { setNote('Everyone picked is down: rest at camp first.'); return; } onBegin(normalizeParty(picks)); };
  const open = profile ? unlockedForms(profile, hero.id) : null, locked = !!open && !open.includes(form.id);
  const look = (i: number) => { setFocus(i); setFormView(0); };
  const press = (k: string) => {
    const key = k.toLowerCase();
    if (key === 'escape') onBack(); else if (key === 'arrowleft' || key === 'a') look((focus + joined.length - 1) % joined.length); else if (key === 'arrowright' || key === 'd') look((focus + 1) % joined.length);
    else if (key === 'arrowup' || key === 'w') setFormView(v => (v + hero.forms.length - 1) % hero.forms.length); else if (key === 'arrowdown' || key === 's') setFormView(v => (v + 1) % hero.forms.length);
    else if (key === ' ') toggle(hero.id); else if (key === 'enter') begin(); else return false; return true;
  };
  const handler = useRef(press); handler.current = press;
  useEffect(() => { const h = (e: KeyboardEvent) => { if (handler.current(e.key)) e.preventDefault(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);
  usePad(k => { handler.current(k); }, 'Enter');
  const size = enc.sizes[Math.max(0, order.length - 1)];
  const foes = [...new Set(size.enemies)].map(id => `${size.enemies.filter(x => x === id).length > 1 ? `${size.enemies.filter(x => x === id).length}× ` : ''}${ENEMIES[id].name}`).join(', ');
  return <main className="tx-menu tx-party-screen" data-testid="tx-partyselect" data-pad-self=""><div className="tx-menu-bg" aria-hidden="true" style={{ backgroundImage: `url(${ASSET_BASE}art/tactics/${enc.arena}_bg.webp)` }}/><div className="tx-menu-shade" aria-hidden="true"/>
    <header><button type="button" className="tx-btn quiet" onClick={onBack} data-testid="tx-party-back">← BACK</button><div className="tx-title"><div><p>{title ?? enc.name}</p><h1>CHOOSE YOUR PARTY</h1><small>{contract && profile ? `Recommended level ${contract.level} · ${DIFFICULTY[profile.difficulty].name}${required ? ` · ${HEROES[required].name} must take part` : ''}` : 'Practice · level 1, everything open, no rewards'} · formation follows their roles</small></div></div></header>
    <div className="tx-pick">
      <section className="tx-heroes" aria-label="Heroes">{joined.map((id, i) => { const h = HEROES[id], slot = order.indexOf(id); return (
        <button
          key={id}
          type="button"
          aria-pressed={slot >= 0}
          className={`tx-hero ${focus === i ? 'on' : ''} ${slot >= 0 ? 'picked' : ''}`}
          onClick={() => {
            look(i);
            toggle(id);
          }}
          onMouseEnter={() => {
            if (focus !== i) look(i);
          }}
          data-testid={`tx-hero-${id}`}
        >
          <img src={portraitUrl(id, 0)} alt="" draggable={false} />
          <IdleSprite hero={id} form={focus === i ? Math.min(formView, h.forms.length - 1) : 0} />
          <b>{h.name}</b>
          <small>
            {profile
              ? `Lv ${levelOf(profile, id)} · ${profile.heroes[id].ko ? 'DOWN' : `${Math.max(1, Math.round(profile.heroes[id].hp * 100))}% HP`}${hasUltimate(profile, id) ? ' · Ultimate' : ''}`
              : h.role}
          </small>
          <em>{slot >= 0 ? `✓ ${ROW[slot]}${id === required ? ' · needed' : ''}` : 'Add'}</em>
        </button>
      ); })}</section>
      <section className="tx-forms" aria-label={`${hero.name}'s forms`} data-testid="tx-forms">
        <div className="tx-tabs" role="tablist">{hero.forms.map((f, i) => <button key={f.id} type="button" role="tab" aria-selected={form.id === f.id} className={form.id === f.id ? 'on' : ''} onClick={() => setFormView(i)} data-testid={`tx-formtab-${i}`}><img src={portraitUrl(hero.id, i)} alt="" draggable={false}/><span>{f.name}</span></button>)}</div>
        <header className="tx-fhead" key={`${hero.id}-${form.id}`}><small>{hero.name} · {form.id ? `Form ${form.id}` : 'Base form'}</small><h3>{form.name}</h3></header>
        <div className="tx-callouts"><p className="tx-edge"><b>Strength</b>{form.edge}</p><p className="tx-limit"><b>Cost</b>{form.limit}</p></div>
        {form.id > 0 && <ul className="tx-stats" aria-label="Form numbers"><li><small>Damage</small><b>×{form.dmg.toFixed(2)}</b></li><li><small>Speed</small><b>×{form.spd.toFixed(2)}</b></li><li><small>Needs</small><b>{form.entry} Drive</b></li><li><small>Spends</small><b>{RULES.transform.cost}</b></li><li><small>Drain</small><b>{form.drain}/act</b></li><li><small>Lasts</small><b>{form.maxActs} acts</b></li></ul>}
        <ul className="tx-abil">{form.abilities.map(id => ABILITIES[id]).filter(a => a.kind === 'attack' || a.kind === 'technique' || a.kind === 'signature').map(a => <li key={a.id} className={a.kind}><img src={ico(a.icon)} alt="" draggable={false}/><div><b>{a.name}<span className="tags"><i className={a.kind}>{a.kind === 'signature' ? 'Signature' : a.kind === 'attack' ? 'Attack' : 'Technique'}</i>{a.cost > 0 && <i className="cost">{a.cost} EN</i>}</span></b><small>{a.text}</small></div></li>)}</ul>
        <p className={`tx-unlock ${locked ? 'locked' : ''}`} data-testid="tx-unlock">{!form.id ? <><b>Always available.</b> Transform during battle once Drive is high enough.</> : !profile ? <><b>Practice sandbox: open here.</b> Earned in contracts: {requirementText(milestoneFor(hero.id, form.id)!, BLANK)}</> : locked ? <><b>Locked.</b> {requirementText(milestoneFor(hero.id, form.id)!, profile)}</> : <><b>Awakened.</b> Transform during battle once Drive is high enough.</>}</p>
      </section>
    </div>
    <footer className="tx-begin"><div><b>{order.length ? order.map((id, i) => `${ROW[i]}: ${HEROES[id].name}`).join('  ·  ') : 'No heroes picked'}</b><small>{order.length ? `Foes for ${order.length}: ${foes}` : 'Pick at least one hero to begin.'}</small>{(note || downNote || notice) && <em role="alert" data-testid="tx-party-note">{note || downNote || notice}</em>}</div>
      <p className="tx-hint"><kbd>←→</kbd> hero · <kbd>↑↓</kbd> form · <kbd>Space</kbd> add or remove · <kbd>Enter</kbd> begin</p>
      <button type="button" className="tx-btn primary" onClick={begin} disabled={!picks.length || allDown} data-testid="tx-begin">BEGIN BATTLE</button></footer>
  </main>;
}
