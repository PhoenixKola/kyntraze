/** Fracture Beasts UI primitives: parchment-and-ink field-atlas look. Each action looks like what it does; affinities are drawn emblems, never colour alone. */
import { Sheet, useLayer } from '../../ui/Frame';
import { Meter } from '../../ui/Meter';
import { Num } from '../../ui/Num';
import { useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GD, bArt, creatureUrl } from './creatureUrl';
import { useCreatureUrl } from './rare';
import type { Affinity, Creature, StatusId } from '../core/types';
import { SPECIES_BY_ID } from '../content/species';

export { bArt, creatureUrl };
export const AFF_COLOR: Record<Affinity, string> = {
  flame: '#e0602a',
  tide: '#2c9bb0',
  verdant: '#4f9a3c',
  stone: '#b0842f',
  storm: '#d9b92a',
  umbral: '#7a54b8',
};
export const AFF_NAME: Record<Affinity, string> = {
  flame: 'Flame',
  tide: 'Tide',
  verdant: 'Verdant',
  stone: 'Stone',
  storm: 'Storm',
  umbral: 'Umbral',
};
const GLYPH: Record<Affinity, string> = {
  flame: 'M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z',
  tide: 'M12 2s6 7 6 12a6 6 0 0 1-12 0c0-5 6-12 6-12z',
  verdant: 'M5 19C4 10 9 4 20 4c0 11-6 16-13 15M5 19l8-8',
  stone: 'M12 2l7 6-2 12H7L5 8z',
  storm: 'M13 2L5 13h6l-1 9 9-12h-6z',
  umbral: 'M16 3a9 9 0 1 0 5 15A8 8 0 0 1 16 3z',
};
export function AffIcon({ a, size = 18, title }: { a: Affinity | 'neutral'; size?: number; title?: string }) {
  if (a === 'neutral')
    return (
      <svg className="bs-aff" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={title ?? 'Neutral'}>
        <circle cx="12" cy="12" r="8" fill="none" stroke="#8b7b62" strokeWidth="2" />
        <circle cx="12" cy="12" r="3" fill="#8b7b62" />
      </svg>
    );
  return (
    <svg className="bs-aff" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={title ?? AFF_NAME[a]}>
      <path d={GLYPH[a]} fill={AFF_COLOR[a]} stroke="#2a1c10" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}
export const AffChip = ({ a }: { a: Affinity | 'neutral' }) => (
  <span className="bs-chip" data-aff={a}>
    <AffIcon a={a} size={14} />
    {a === 'neutral' ? 'Neutral' : AFF_NAME[a]}
  </span>
);
export const STATUS_LABEL: Record<StatusId, { name: string; glyph: string; text: string }> = {
  scorch: { name: 'Scorch', glyph: '🔥', text: 'Burns for 6% of max health each turn.' },
  snare: { name: 'Snare', glyph: '🕸', text: 'Speed is cut by 30%.' },
  daze: { name: 'Daze', glyph: '💫', text: 'Acts last this turn.' },
  ward: { name: 'Ward', glyph: '🛡', text: 'Absorbs damage.' },
  exposed: { name: 'Exposed', glyph: '🎯', text: 'Takes 25% more from the next hit.' },
  mend: { name: 'Mend', glyph: '🌿', text: 'Heals 6% of max health each turn.' },
  silence: { name: 'Silence', glyph: '🔇', text: 'Signature techniques are blocked.' },
};

export function Btn({
  v = 'secondary',
  children,
  className = '',
  why,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { v?: 'primary' | 'secondary' | 'quiet' | 'danger'; why?: string }) {
  return (
    <button
      type="button"
      {...p}
      className={`bs-btn ${v} ${className}`}
      aria-disabled={why ? true : undefined}
      aria-describedby={undefined}
      onClick={e => {
        if (why) {
          e.preventDefault();
          return;
        }
        p.onClick?.(e);
      }}
    >
      {children}
    </button>
  );
}
export type IconId =
  | 'book'
  | 'compass'
  | 'swords'
  | 'map'
  | 'scroll'
  | 'cog'
  | 'back'
  | 'shield'
  | 'swap'
  | 'bag'
  | 'seal'
  | 'run'
  | 'party'
  | 'duel'
  | 'bolt'
  | 'sigil'
  | 'talk'
  | 'heart'
  | 'quill'
  | 'pin'
  | 'bang'
  | 'ask'
  | 'box'
  | 'star'
  | 'lock'
  | 'pen'
  | 'leaf'
  | 'trash'
  | 'plus'
  | 'potion';
const ICON: Record<IconId, string> = {
  book: 'M4 4.5C4 3.7 4.7 3 5.5 3H11v16H5.5C4.7 19 4 18.3 4 17.5v-13zM20 4.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5v-13zM6 21h12',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm3.5 5.5L13.4 13.4 8.5 15.5l2.1-4.9 4.9-2.1z',
  swords: 'M4 4l8 8M4 4h4M4 4v4M20 4l-8 8M20 4h-4M20 4v4M10 14l-5 5M14 14l5 5M3 21l3-3M21 21l-3-3',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6zM9 4v14M15 6v14',
  scroll: 'M7 3h11a2 2 0 0 1 2 2v1H9a2 2 0 0 0-2 2v10a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 8h11v9a3 3 0 0 1-3 3H8M12 12h5M12 15h4',
  cog: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10.5 2.5h3l.5 2.4 1.9.8 2.1-1.3 2.1 2.1-1.3 2.1.8 1.9 2.4.5v3l-2.4.5-.8 1.9 1.3 2.1-2.1 2.1-2.1-1.3-1.9.8-.5 2.4h-3l-.5-2.4-1.9-.8-2.1 1.3-2.1-2.1 1.3-2.1-.8-1.9-2.4-.5v-3l2.4-.5.8-1.9-1.3-2.1 2.1-2.1 2.1 1.3 1.9-.8z',
  back: 'M15 5l-7 7 7 7M8 12h12',
  shield: 'M12 2.5l8 3v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10v-6l8-3zM12 6v12',
  swap: 'M5 8h13l-3-3M19 16H6l3 3M18 8l-3 3M6 16l3-3',
  bag: 'M6 8h12l1 12H5L6 8zM9 8V6a3 3 0 0 1 6 0v2M9 13h6',
  seal: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  run: 'M13 4.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM9 20l2.5-5-2-2 1-4.5 3 1.5 2.5 2.5M15 21l-2-5M7 11l-2.5 1M13 9l3-1.5',
  party:
    'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM2.5 20c0-3.2 2.5-5.5 5.5-5.5s5.5 2.3 5.5 5.5M14 15c.6-.3 1.3-.5 2-.5 2.5 0 4.5 1.8 4.5 4.5',
  duel: 'M12 3l2.4 5.4 5.6.6-4.2 3.8 1.3 5.7L12 15.6 6.9 18.5l1.3-5.7L4 9l5.6-.6L12 3z',
  bolt: 'M13 2L5 13h6l-1 9 9-12h-6z',
  sigil: 'M12 3l2.4 5.6 6 .5-4.6 4 1.4 5.900L12 15.800 6.800 19l1.400-5.900-4.600-4 6-.5L12 3z',
  talk: 'M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 3v-3H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 10h8M8 13h5',
  heart: 'M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.300a4.300 4.300 0 0 1 7.500 2.500C19.500 15.400 12 20 12 20z',
  quill: 'M20 4c-8 0-13 4.500-13 12l-2.500 4.500M20 4c.500 8-4.500 13-12 13M9 14.500h6',
  pin: 'M12 21s-6.500-5.600-6.500-10.500a6.500 6.500 0 0 1 13 0C18.500 15.400 12 21 12 21zM12 8a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
  bang: 'M12 4.500v10M12 18.500v1',
  ask: 'M9 9a3 3 0 1 1 4.600 2.500c-1 .700-1.600 1.200-1.600 2.500M12 18.500v1',
  box: 'M3.500 7.500L12 3.500l8.500 4v9L12 20.500l-8.500-4v-9zM3.500 7.500L12 11.500l8.500-4M12 11.500v9',
  star: 'M12 3.500l2.700 5.500 6 .9-4.400 4.200 1 6L12 17.300 6.700 20.100l1-6L3.300 9.900l6-.9L12 3.500z',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 14.500v2.500',
  pen: 'M4 20l1-4L16.500 4.500a2 2 0 0 1 3 0l0 0a2 2 0 0 1 0 3L8 19l-4 1zM14.500 6.500l3 3',
  leaf: 'M5 19C4 10 9 4 20 4c0 11-6 16-13 15M5 19l8-8',
  trash: 'M5 7h14M9 7V4.500h6V7M7 7l1 13h8l1-13M10 11v6M14 11v6',
  plus: 'M12 5v14M5 12h14',
  potion: 'M9.500 3h5M10.500 3v5L5.500 17a2.500 2.500 0 0 0 2.200 3.500h8.600a2.500 2.500 0 0 0 2.200-3.500L13.500 8V3M8 14h8',
};
export const Icon = ({ n, size = 22 }: { n: IconId; size?: number }) => (
  <svg
    className="bs-icon"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d={ICON[n]} />
  </svg>
);
/** Large ornate menu plate with a medallion icon, label, hint and a sheen on hover. */
/** Square battle command tile: round icon on top, label beneath. */
const ACT_TIP: Record<string, string> = {
  Brace: 'Skip your attack, take half damage this turn and recover 25 energy and one point of stance.',
  Switch:
    'Swap this creature for another healthy one on your team. One that resists the attack it walks into gains energy and strikes harder next.',
  Protect: 'Step in front of your partner: attacks meant for it strike this one instead, for a third less. Recovers 10 energy.',
  Bag: 'Use a potion, elixir or other item from your bag instead of attacking.',
  Bind: 'Throw a seal to bind the wild creature to your team. Weaker, hurt or afflicted creatures bind more easily.',
  Flee: 'Run from the wild encounter. Your chance depends on the speed of both creatures.',
};
export function ActBtn({
  icon,
  label,
  sub,
  tone = 'quiet',
  why,
  hot,
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconId;
  label: string;
  sub?: string;
  tone?: 'quiet' | 'gold' | 'danger';
  why?: string;
  hot?: string;
}) {
  return (
    <button
      type="button"
      {...p}
      className={`bs-act ${tone} ${className}`}
      aria-disabled={why ? true : undefined}
      title={why ?? p.title}
      onClick={e => {
        if (why) {
          e.preventDefault();
          return;
        }
        p.onClick?.(e);
      }}
    >
      {hot && <kbd className="bs-key">{hot}</kbd>}
      <span className="bs-act-i">
        <Icon n={icon} size={22} />
      </span>
      <b>{label}</b>
      {sub && <small>{sub}</small>}
      <span className="bs-tip" role="tooltip">
        <b>{label}</b>
        {why ?? ACT_TIP[label] ?? p.title}
      </span>
    </button>
  );
}
export function Bar({
  value,
  max,
  kind,
  label,
  children,
}: {
  value: number;
  max: number;
  kind: 'hp' | 'xp' | 'energy' | 'bond';
  label?: string;
  children?: ReactNode;
}) {
  const p = Math.max(0, Math.min(1, max ? value / max : 0)),
    tone = kind === 'hp' ? (p > 0.5 ? 'ok' : p > 0.2 ? 'mid' : 'low') : kind;
  return (
    <Meter className={`bs-bar ${tone}`} value={value} max={max} label={label ?? kind}>
      {children}
    </Meter>
  );
}
/** The creature illustration. `facing` flips the right-facing art; scale keeps small species smaller than evolved ones. */
export function CreatureImg({
  id,
  facing = 'right',
  className = '',
  scale,
  silhouette,
  rare,
}: {
  id: string;
  facing?: 'left' | 'right';
  className?: string;
  scale?: boolean;
  silhouette?: boolean;
  rare?: boolean;
}) {
  const sp = SPECIES_BY_ID[id],
    url = useCreatureUrl(id, rare);
  return (
    <img
      className={`bs-creature ${className} ${silhouette ? 'sil' : ''}`}
      src={url ?? undefined}
      alt={silhouette ? 'Unknown creature' : (sp?.name ?? id)}
      draggable={false}
      style={{ transform: facing === 'left' ? 'scaleX(-1)' : undefined, ...(scale && sp ? { ['--sc' as string]: sp.scale } : {}) }}
    />
  );
}
/** Full-screen paintings (public/art/beasts/reveal): every evolved form, echo and guardian has one; first forms do not. */
const PAINTED = new Set([
  'hearthmaw',
  'solcrest',
  'rillguard',
  'tidemantle',
  'briarhart',
  'canopy_king',
  'geodeback',
  'basaltusk',
  'stormsail',
  'voltwing',
  'veilray',
  'thornweaver',
  'pyreclaw',
  'nullmantis',
  'nocturne_bloom',
  'shardbrood',
  'pulsemender',
  'cindermortar',
  'riftburrow',
  'chainwarden',
  'nullherald',
  'solar_wyrmling_echo',
  'ember_kit_echo',
  'dawn_fledgling_echo',
  'abyssal_warden_echo',
  'orvath_echo',
  ...GD,
]);
export const paintingUrl = (id: string) => {
  const art = SPECIES_BY_ID[id]?.art ?? id;
  return PAINTED.has(art) ? bArt(`reveal/${art}.webp`) : null;
};
export const evoSceneUrl = (a: Affinity) => bArt(`reveal/evo_${a}.webp`);
const warmed = new Map<string, HTMLImageElement>();
/** A creature's painting, or the creature standing in its element's painted place when it has no painting of its own. */
/** marks a creature in its rare colour */
export const RareMark = ({ title = 'Rare colour' }: { title?: string }) => (
  <i className="bs-rare" role="img" aria-label={title} title={title} />
);
/** what glitters around a creature in its rare colour */
export const Glints = () => (
  <span className="bs-glints" aria-hidden="true">
    {Array.from({ length: 7 }, (_, i) => (
      <i key={i} style={{ left: `${(i * 37 + 8) % 92}%`, top: `${(i * 53 + 6) % 78}%`, animationDelay: `${i * 0.43}s` }} />
    ))}
  </span>
);
export function Painting({ id, hidden, rare }: { id: string; hidden?: boolean; rare?: boolean }) {
  const own = hidden || rare ? null : paintingUrl(id);
  return (
    <div className={`bs-paint ${own ? '' : 'place'}`}>
      <img src={own ?? evoSceneUrl(SPECIES_BY_ID[id].aff)} alt="" draggable={false} />
      {!own && <CreatureImg id={id} silhouette={hidden} rare={rare} />}
    </div>
  );
}
/** Loads and decodes paintings ahead of the moment that shows them. */
export function warmArt(urls: (string | null)[]) {
  for (const u of urls)
    if (u && !warmed.has(u)) {
      const im = new Image();
      im.src = u;
      warmed.set(u, im);
      im.decode?.().catch(() => undefined);
    }
}
export const nameOf = (c: Pick<Creature, 'nick' | 'species'>) => c.nick || SPECIES_BY_ID[c.species]?.name || c.species;
/** A window. The end of a battle and the binding table have a stage of their own; everything else is the shared sheet. */
export function Modal(p: {
  art?: ReactNode;
  title: string;
  children: ReactNode;
  onClose?: () => void;
  wide?: boolean;
  actions?: ReactNode;
  variant?: string;
  kicker?: string;
}) {
  if (p.variant && /^(win|lose|flee|bind)$/.test(p.variant)) return <Stage {...p} />;
  return (
    <Sheet
      title={p.title}
      kicker={p.kicker}
      onClose={p.onClose}
      size={p.wide ? 'l' : 'm'}
      actions={p.actions}
      art={p.art}
      className={`bs-win ${p.variant ? `v-${p.variant}` : ''}`}
      scrimClass="bs-layer"
    >
      {p.children}
    </Sheet>
  );
}
function Stage({ title, children, onClose, wide, actions, variant, kicker, art }: Parameters<typeof Modal>[0]) {
  const ref = useRef<HTMLDivElement>(null);
  useLayer(ref, onClose);
  return createPortal(
    <div
      className="bs-scrim bs-layer"
      role="presentation"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`bs-modal ${wide ? 'wide' : ''} v-${variant} ${art ? 'pictured' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
        data-pad-root
      >
        {art && <div className="bs-modal-art">{art}</div>}
        <header className="bs-modal-h">
          <span className="bs-modal-orn" aria-hidden />
          <div>
            {kicker && <small>{kicker}</small>}
            <h2>{title}</h2>
          </div>
        </header>
        <div className="bs-modal-body">{children}</div>
        {actions && <footer>{actions}</footer>}
      </div>
    </div>,
    document.body,
  );
}
export const Coin = ({ n, from }: { n: number; from?: number }) => (
  <span className="bs-coin" title="Coins">
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="9" fill="#c79a3b" stroke="#2a1c10" strokeWidth="1.5" />
      <path d="M8 12h8M12 8v8" stroke="#2a1c10" strokeWidth="1.5" />
    </svg>
    <Num value={n} from={from} />
  </span>
);
