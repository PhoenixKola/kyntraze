import { characters } from '../../characters/catalog';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { HEROES, type HeroId } from '../../content/heroes';
import type { SaveV1 } from '../../sim/SaveSystem';
import { MILESTONES } from '../../b22/mastery';
import { hubAudio } from '../../game/audio/hubAudio';
import { sharedAbilityAudio } from '../../game/audio/abilityAudio';
import { ASSET_BASE } from '../assetBase';
import { HintBar } from './Chrome';
import { nexusLine } from '../../b31/nexusChatter';
import { activeRegistry } from '../../characters/resolve';
import { allArcsDone, arcDone, chronicleDone } from '../../b31/chronicles';
import { Emblem } from '../../ui/emblems';

export type NexusDest = 'deploy' | 'heroes' | 'modes' | 'online' | 'armory' | 'contracts' | 'archives' | 'records' | 'settings' | 'title' | 'chronicles' | 'rivals' | 'dojo';
type Nav = { id: NexusDest; label: string; sub: string; em: string };
/** Destinations grouped by intent: play now, prepare the next run, look back. Settings sits apart as a utility. */
const GROUPS: { name: string; kind: 'rows' | 'tiles'; items: Nav[] }[] = [
  { name: 'Play', kind: 'rows', items: [
    { id: 'chronicles', label: 'CHRONICLES', sub: 'The first four runners, chapter by chapter', em: 'folio' },
    { id: 'heroes', label: 'HEROES', sub: 'Runner, arena and seed', em: 'crest' },
    { id: 'modes', label: 'MODES & CO-OP', sub: 'Run types, couch co-op', em: 'linked' },
    { id: 'online', label: 'ONLINE CO-OP', sub: 'Fracture Alliance', em: 'constellation' },
    { id: 'rivals', label: 'RIVAL HUNT', sub: 'Duel Vaelor, Ilyra or Draeven', em: 'rival' }] },
  { name: 'Prepare', kind: 'tiles', items: [
    { id: 'armory', label: 'ARMORY', sub: 'Unlocks and outfits', em: 'blade' },
    { id: 'contracts', label: 'CONTRACTS', sub: 'Boons and risks', em: 'seal' },
    { id: 'dojo', label: 'DOJO', sub: 'Mastery Dojo: evades, links and chains', em: 'dojo' }] },
  { name: 'Legacy', kind: 'tiles', items: [
    { id: 'archives', label: 'ARCHIVES', sub: 'Mastery and horizons', em: 'tome' },
    { id: 'records', label: 'RECORDS', sub: 'Marks and best runs', em: 'trophy' }] },
];
const NAV = GROUPS.flatMap(g => g.items);
const ACCENT: Record<HeroId, string> = { kai: '#ffab4a', ren: '#ff4a5c', sora: '#5eb6ff', vex: '#a982ff', astra: '#e0b24a' };
const BLURB: Record<HeroId, string> = { kai: 'Kinetic vanguard. Momentum and comet fists.', ren: 'Crimson brawler. Close, heavy, relentless.', sora: 'Azure duelist. Blades from a distance.', vex: 'Fallen vanguard. Riposte and dimensional cuts.', astra: 'Gravity sovereign. Mass, orbit and pressure.' };
/** Real game sprites (transparent south-facing sheets): frame size, Idle (16 f, 10 fps) and BasicPunch (14 f, 16 fps) strips. */
const FRAME: Record<HeroId, [number, number]> = { kai: [152, 167], ren: [160, 170], sora: [152, 167], vex: [166, 170], astra: [97, 154] };
const sheet = (h: HeroId, clip: 'idle' | 'basicpunch') => `${ASSET_BASE}art/${h}/south/sheets/${h}_south_${clip}.png`;
const FX_COUNT = 7;
function forms(save: SaveV1, h: HeroId): [number, number] {   // transformations unlocked / total (base is not counted, for every hero)
  if (h === 'kai') return [1 + Number(!!save.unlocks?.cometheart) + Number(!!save.unlocks?.stillfire), 3];
  if (h === 'vex') { const v = save.b22?.vexForms ?? [false, false]; return [Number(v[0]) + Number(v[1]), 2]; }
  if (h === 'ren') return [Number(!!save.unlocks?.ren) + Number(!!save.b22?.renF2), 2];
  if (h === 'sora') return [Number(!!save.unlocks?.sora) + Number(!!save.b22?.soraF2), 2];
  const reg = characters.get(h); if (reg) { const top = reg.forms.length - 1; return [Math.min(top, save.earned?.[h] ?? 0), top]; }   // a hero registered after B64 keeps her earned stage in save.earned
  return [Number(!!save.unlocks?.[h as 'ren' | 'sora']), 1];
}
/** Sanctuary attunement 0..3 from unlocked forms, mastery milestones, finished story chapters and a recorded run. Drives extra aurora, floor runes and lit beacons. */
function attunement(save: SaveV1): { tier: 0 | 1 | 2 | 3; energy: number; mastery: [number, number]; score: number } {
  const f = HEROES.map(h => forms(save, h.id)), fr = f.reduce((a, [n]) => a + n, 0) / f.reduce((a, [, m]) => a + m, 0);
  const mc = Object.keys(save.b22?.mastery ?? {}).length, mt = Math.max(1, MILESTONES.length), story = (save.b22?.story?.done?.length ?? 0) / 3;
  const score = fr * 0.45 + (mc / mt) * 0.35 + story * 0.12 + (save.best ? 0.08 : 0);
  return { tier: score >= 0.75 ? 3 : score >= 0.45 ? 2 : score >= 0.22 ? 1 : 0, energy: 0.45 + 0.55 * Math.min(1, score + fr * 0.2), mastery: [mc, mt], score: Math.min(1, score) };
}
function Sprite({ id, punch }: { id: HeroId; punch: boolean }) {
  const [w, h] = FRAME[id], n = punch ? 14 : 16;
  return <span className={`nx-spr ${punch ? 'punch' : ''}`} style={{ '--fw': w, '--fh': h, '--n': n, '--sn': n - 1, '--dur': punch ? '.875s' : '1.6s', backgroundImage: `url(${sheet(id, punch ? 'basicpunch' : 'idle')})` } as CSSProperties} aria-hidden="true"/>;
}
interface Props { save: SaveV1; hero: HeroId; arenaName: string; modeName: string; onHero: (h: HeroId) => void; onGo: (d: NexusDest) => void; backLabel?: string }
/** Fracture Nexus: the home hub between runs. Layered drifting sanctuary, a living rift gate that carries the selected runner into the arena, four hero shrines with the real animated sprites, a navigation rail, a synthesized ambience, and an attunement that grows with progression. Presentation over existing screens. */
export function NexusHub({ save, hero, arenaName, modeName, onHero, onGo, backLabel = 'TITLE' }: Props) {
  const root = useRef<HTMLElement | null>(null);
  const reduced = save.settings.reducedEffects || (typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const att = useMemo(() => attunement(save), [save]);
  const [punch, setPunch] = useState<{ id: HeroId; n: number } | null>(null), [diving, setDiving] = useState(false), [near, setNear] = useState<NexusDest>('heroes');
  const nearNav = NAV.find(n => n.id === near);
  const motes = useMemo(() => Array.from({ length: reduced ? 10 : 22 + att.tier * 6 }, (_, i) => ({ l: (i * 37) % 100, d: (i * 13) % 17, t: 11 + (i * 7) % 12, s: 2 + (i % 4), o: 0.25 + ((i * 11) % 6) / 10 })), [reduced, att.tier]);
  const move = (e: React.PointerEvent) => { if (reduced || !root.current) return; const r = root.current.getBoundingClientRect(); root.current.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3)); root.current.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3)); };
  // ambience: starts with the hub, ends when it is left (retries on the first gesture while audio is still locked)
  useEffect(() => {
    const music = sharedAbilityAudio()?.music; music?.setCue(null, 1.2);
    const go = () => { if (hubAudio.start()) { window.removeEventListener('pointerdown', go); window.removeEventListener('keydown', go); } };
    go(); window.addEventListener('pointerdown', go); window.addEventListener('keydown', go);
    return () => { window.removeEventListener('pointerdown', go); window.removeEventListener('keydown', go); hubAudio.stop(0.9); };
  }, []);
  const pick = (id: HeroId) => { if (id !== hero) onHero(id); hubAudio.hero(id); if (reduced) return; setPunch({ id, n: Date.now() }); window.setTimeout(() => setPunch(p => (p && p.id === id ? null : p)), 900); };
  const diveTimer = useRef<number>(0);
  useEffect(() => () => window.clearTimeout(diveTimer.current), []);   // leaving the hub never starts a run late
  const deploy = () => { if (diving) return; hubAudio.deploy(); setDiving(true); diveTimer.current = window.setTimeout(() => onGo('deploy'), reduced ? 220 : 980); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (diving) return;
      if (e.key === 'Escape') { e.preventDefault(); onGo('title'); return; }
      const i = HEROES.findIndex(h => h.id === hero);
      if (e.key === 'ArrowRight') { pick(HEROES[(i + 1) % HEROES.length].id); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { pick(HEROES[(i + HEROES.length - 1) % HEROES.length].id); e.preventDefault(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const items = [...document.querySelectorAll<HTMLElement>('.nx-nav button')], at = items.indexOf(document.activeElement as HTMLElement);
        if (items.length) { items[at < 0 ? 0 : (at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus(); e.preventDefault(); }
      }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  });
  const sel = HEROES.find(h => h.id === hero) ?? HEROES[0], [fn, fm] = forms(save, sel.id), c = ACCENT[hero];
  const progress = useMemo(() => ({ chronicles: save.b22?.chronicles, story: { done: save.b22?.story?.done ?? [] } }), [save.b22]);
  const say = useMemo(() => nexusLine(progress, hero, { done: fn, total: fm }, save.b22?.chronicles?.visits ?? 0), [progress, hero, fn, fm, save.b22?.chronicles?.visits]);
  const arcN = arcDone(progress, hero), tale = allArcsDone(progress) ? (chronicleDone(progress, 'finale') ? 'Line knotted' : 'Finale open') : `${arcN}/3 chronicles`;
  return (
    <main
      ref={root}
      className={`nexus t${att.tier} ${reduced ? 'calm' : ''} ${diving ? 'diving' : ''}`}
      style={{ '--energy': att.energy.toFixed(2), '--acc': c } as CSSProperties}
      onPointerMove={move}
      data-testid="nexus-hub"
    >
      <div className="nx-stage">
        <div className="nx-layer nx-bg" style={{ backgroundImage: `url(${ASSET_BASE}art/nexus/bg.webp)` }} aria-hidden="true" />
        <div className="nx-layer nx-aurora" aria-hidden="true" />
        <div className="nx-layer nx-rays" style={{ backgroundImage: `url(${ASSET_BASE}art/nexus/rays.webp)` }} aria-hidden="true" />
        <div className="nx-layer nx-sweep" aria-hidden="true" />
        <div className="nx-layer nx-mid" style={{ backgroundImage: `url(${ASSET_BASE}art/nexus/mid.webp)` }} aria-hidden="true" />
        <div className="nx-floor" aria-hidden="true">
          <div className="nx-runes">
            {'ᚠᚢᚦᚨᚱᚲᚷᚹ'.split('').map((r, i) => (
              <i key={i} style={{ '--i': i } as CSSProperties}>
                {r}
              </i>
            ))}
          </div>
        </div>
        <div className="nx-beacons" aria-hidden="true">
          <i />
          <i />
        </div>
        <div className="nx-layer nx-motes" aria-hidden="true">
          {motes.map((m, i) => (
            <i key={i} style={{ left: `${m.l}%`, animationDelay: `-${m.d}s`, animationDuration: `${m.t}s`, width: m.s, height: m.s, opacity: m.o }} />
          ))}
        </div>
        <header className="nx-title">
          <div className="nx-util">
            <button className="text-button nx-back" onClick={() => onGo('title')} data-pad-cancel data-testid="nexus-back">
              ← {backLabel}
            </button>
            <button type="button" className="nx-settings" onClick={() => onGo('settings')} data-testid="nexus-settings" aria-label="Settings">
              <i aria-hidden="true">⚙</i>SETTINGS
            </button>
          </div>
          <p className="eyebrow">
            <span className="orange-tick" />
            DIMENSIONAL SANCTUARY
          </p>
          <h1>FRACTURE NEXUS</h1>
          <p className="nx-tag">Between runs, the broken world holds still.</p>
        </header>
        <nav className="nx-nav" aria-label="Fracture Nexus destinations">
          {GROUPS.map((g, gi) => (
            <section key={g.name} className={`nx-group g${gi} rx-${g.kind}`} aria-label={g.name}>
              <h2>{g.name}</h2>
              <div className="rx-set" style={{ '--n': g.items.length } as CSSProperties}>
                {g.items.map(n => (
                  <button
                    key={n.id}
                    type="button"
                    className={`nx-item ${near === n.id ? 'near' : ''}`}
                    onClick={() => onGo(n.id)}
                    onFocus={() => setNear(n.id)}
                    onPointerEnter={() => setNear(n.id)}
                    data-testid={`nexus-${n.id}`}
                  >
                    <span className="rx-medal" aria-hidden="true">
                      <Emblem n={n.em} size={20} />
                    </span>
                    <span className="rx-plate">
                      <b>{n.label}</b>
                      <small className="rx-sr">{n.sub}</small>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
          {nearNav && (
            <p className="rx-detail" aria-hidden="true" key={nearNav.id}>
              <span className="rx-d-em">
                <Emblem n={nearNav.em} size={16} />
              </span>
              <span className="rx-d-t">
                <b>{nearNav.label}</b>
                <span>{nearNav.sub}</span>
              </span>
              <i className="rx-d-go">›</i>
            </p>
          )}
        </nav>
        <section className="nx-gate-wrap" aria-label="Deploy">
          <button
            type="button"
            className="nx-gate"
            onClick={deploy}
            onPointerEnter={() => hubAudio.gate(true)}
            onPointerLeave={() => hubAudio.gate(false)}
            onFocus={() => hubAudio.gate(true)}
            onBlur={() => hubAudio.gate(false)}
            data-testid="nexus-deploy"
            data-pad-default
            data-pad-start
            aria-label={`Deploy ${sel.name} into ${arenaName}`}
          >
            <span className="nx-halo" aria-hidden="true" />
            <span className="nx-orbit back" aria-hidden="true">
              {[0, 1, 2].map(i => (
                <span key={i} className="arm" style={{ '--i': i, '--r': `calc(${92 + i * 14} * var(--u))` } as CSSProperties}>
                  <img src={`${ASSET_BASE}art/nexus/shard-${i}.webp`} alt="" draggable={false} />
                </span>
              ))}
            </span>
            <span className="nx-swirl s1" style={{ backgroundImage: `url(${ASSET_BASE}art/nexus/swirl.webp)` }} aria-hidden="true" />
            <span className="nx-swirl s2" style={{ backgroundImage: `url(${ASSET_BASE}art/nexus/swirl.webp)` }} aria-hidden="true" />
            <span className="nx-swirl s3" style={{ backgroundImage: `url(${ASSET_BASE}art/nexus/swirl.webp)` }} aria-hidden="true" />
            <span className="nx-core" aria-hidden="true" />
            <span className="nx-gate-art" style={{ backgroundImage: `url(${ASSET_BASE}art/nexus/gate.webp)` }} aria-hidden="true" />
            <span className="nx-gate-ring" aria-hidden="true" />
            <span className="nx-gate-ring r2" aria-hidden="true" />
            <span className="nx-orbit front" aria-hidden="true">
              {[3, 4, 5].map((s, i) => (
                <span key={s} className="arm" style={{ '--i': i + 1.5, '--r': `calc(${100 + i * 12} * var(--u))` } as CSSProperties}>
                  <img src={`${ASSET_BASE}art/nexus/shard-${s}.webp`} alt="" draggable={false} />
                </span>
              ))}
            </span>
            <span className="nx-gate-label">
              <span className="nx-gl-top">
                <i className="nx-dot" aria-hidden="true" />
                <b>DEPLOY</b>
              </span>
              <small>
                <em>{sel.name}</em> · {modeName} · {arenaName}
              </small>
            </span>
          </button>
        </section>
        <section className="nx-heroes" aria-label="Runners">
          {HEROES.map((h, i) => {
            const on = h.id === hero,
              [n, m] = forms(save, h.id),
              pn = punch?.id === h.id;
            return (
              <button
                key={h.id}
                type="button"
                className={`nx-hero ${on ? 'on' : ''}`}
                style={{ '--c': ACCENT[h.id], '--i': i } as CSSProperties}
                onClick={() => pick(h.id)}
                aria-pressed={on}
                data-testid={`nexus-hero-${h.id}`}
              >
                <span className="nx-plinth" style={{ backgroundImage: `url(${ASSET_BASE}art/nexus/plinth-${i}.webp)` }} aria-hidden="true" />
                <span className="nx-beam" aria-hidden="true" />
                <span className={`nx-fx fx-${h.id}`} aria-hidden="true">
                  {Array.from({ length: FX_COUNT }, (_, k) => (
                    <i key={k} style={{ '--k': k } as CSSProperties} />
                  ))}
                </span>
                <span className="nx-lift">
                  <Sprite id={h.id} punch={pn && h.id !== 'astra'} />
                </span>
                {pn && <span key={punch!.n} className={`nx-burst b-${h.id}`} aria-hidden="true" />}
                <span className="nx-hero-cap">
                  <b>
                    {on ? '✓ ' : ''}
                    {h.name}
                  </b>
                  <small>
                    {n}/{m} FORMS
                  </small>
                </span>
              </button>
            );
          })}
        </section>
        <aside className="nx-focus" aria-live="polite" key={hero}>
          <header className="nx-f-head">
            <span className="nx-f-eye">Selected runner</span>
            <h2>{sel.name}</h2>
            <em>{sel.title}</em>
            <span className="nx-f-pips" role="img" aria-label={`${fn} of ${fm} transformations unlocked`}>
              {Array.from({ length: fm }, (_, k) => (
                <i key={k} className={k < fn ? 'on' : ''} />
              ))}
              <span>
                {fn}/{fm} forms
              </span>
            </span>
          </header>
          <p className="nx-f-blurb">{BLURB[hero]}</p>
          <dl className="nx-f-facts">
            <div>
              <dt>Weapon</dt>
              <dd>{sel.weapon}</dd>
            </div>
            <div>
              <dt>Familiar</dt>
              <dd>{activeRegistry().companion(hero).name}</dd>
            </div>
            <div>
              <dt>Story</dt>
              <dd>{tale}</dd>
            </div>
          </dl>
          <blockquote className="nx-say" data-testid="nexus-say">
            <b>{say.who}</b>
            <q>{say.text}</q>
          </blockquote>
          <div className="nx-att" title="Grows with unlocked forms, mastery and story progress">
            <div className="nx-att-top">
              <span>Attunement</span>
              <b>{['Dormant', 'Stirring', 'Resonant', 'Ascendant'][att.tier]}</b>
            </div>
            <div
              className="nx-att-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(att.score * 100)}
              aria-label="Attunement"
            >
              <i style={{ width: `${Math.max(3, att.score * 100).toFixed(1)}%` }} />
              {[22, 45, 75].map(m => (
                <em key={m} className={att.score * 100 >= m ? 'on' : ''} style={{ left: `${m}%` }} />
              ))}
            </div>
            <small>
              Grows with forms, mastery and story · {att.mastery[0]}/{att.mastery[1]} mastery
            </small>
          </div>
        </aside>
        <HintBar
          hints={[
            { key: 'ENTER', pad: 'A', label: 'SELECT' },
            { key: 'TAB', pad: 'D-PAD', label: 'NAVIGATE' },
            { key: 'ESC', pad: 'B', label: backLabel },
          ]}
        />
      </div>
      <div className="nx-flash" aria-hidden="true" />
    </main>
  );
}
