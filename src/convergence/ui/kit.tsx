/** Scoped Convergence primitives. Each kind of action looks like what it does: primary (the next step), secondary, quiet, danger, a segmented choice, tabs, a stat strip, a unit portrait and a portal tooltip. */
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { portraitUrl, foeUrl, FAM_ART } from '../presentation/art';
import { FOE_ART } from '../../tactics/presentation/foeArt';
import { defOf } from '../content/units';
import { ASSET_BASE } from '../../app/assetBase';

export const cvArt = (p: string) => `${ASSET_BASE}art/convergence/${p}`;
export const Ico = ({ n, className = '', title }: { n: string; className?: string; title?: string }) => (
  <img className={`cv-ico ${className}`} src={cvArt(`ico/${n}.webp`)} alt="" draggable={false} title={title} />
);
type Variant = 'primary' | 'secondary' | 'quiet' | 'danger';
export function Btn({
  v = 'secondary',
  icon,
  children,
  className = '',
  why,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  v?: Variant;
  icon?: ReactNode /** shown (and announced) instead of acting while the button is unavailable */;
  why?: string;
}) {
  return (
    <button
      type="button"
      {...p}
      className={`cv-btn ${v} ${className}`}
      aria-disabled={why ? true : undefined}
      data-why={why || undefined}
      onClick={e => {
        if (why) {
          e.preventDefault();
          return;
        }
        p.onClick?.(e);
      }}
    >
      {icon}
      {children && <span>{children}</span>}
    </button>
  );
}
export function Tabs<T extends string>({
  value,
  tabs,
  onChange,
  label,
}: {
  value: T;
  tabs: { v: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div
      className="cv-tabs"
      role="tablist"
      aria-label={label}
      ref={ref}
      onKeyDown={e => {
        const i = tabs.findIndex(t => t.v === value),
          d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) {
          e.preventDefault();
          const n = tabs[(i + d + tabs.length) % tabs.length].v;
          onChange(n);
          requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
        }
      }}
    >
      {tabs.map(t => (
        <button
          key={t.v}
          type="button"
          role="tab"
          id={`cv-tab-${t.v}`}
          aria-selected={t.v === value}
          tabIndex={t.v === value ? 0 : -1}
          className={t.v === value ? 'on' : ''}
          onClick={() => onChange(t.v)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
export const Stat = ({ k, v, icon }: { k: string; v: ReactNode; icon?: string }) => (
  <div className="cv-stat">
    {icon && <Ico n={icon} />}
    <small>{k}</small>
    <b>{v}</b>
  </div>
);
/** units with a painting under art/convergence/units: `<id>.webp` (16:10) and `<id>-face.webp` (square) */
const PAINTED = new Set(
  `aegis astra bruiser cantor castellan channeler choir_cone choir_line choir_ring chronophage citadel_bulwark flanker fledgling guardian kai kit lancer leviathan mirror_tyrant cinder_mortar
  chain_warden shard_brood shardling rift_burrower pulse_mender null_herald oathkeeper phase_harrier pursuer regent ren rift_mimic scribe sigil singularity_husk sora sov_anchor sov_arm sov_head vex wyrmling`.split(
    /\s+/,
  ),
);
/** a unit's face from its painting, or the whole painting with `wide`; a unit without one falls back to its battle art */
/** the full painting of a unit, 16:10 */
export const unitPainting = (def: string) => (PAINTED.has(def) ? cvArt(`units/${def}.webp`) : foeUrl(defOf(def).foe!));
/** the flag of a unit the player is building toward */
export const PlanMark = () => (
  <svg className="cv-plan" viewBox="0 0 16 20" aria-hidden="true">
    <path d="M2 1h12v18l-6-5-6 5z" />
  </svg>
);
export function Portrait({ def, className = '', wide = false }: { def: string; className?: string; wide?: boolean }) {
  const d = defOf(def),
    look = (kind: string, url: string, ratio?: string) => (
      <span
        className={`cv-face ${kind} ${className}`}
        style={{ backgroundImage: `url(${url})`, aspectRatio: ratio }}
        role="img"
        aria-label={d.name}
      />
    );
  if (PAINTED.has(def)) return look(wide ? 'art wide' : 'art', cvArt(`units/${def}${wide ? '' : '-face'}.webp`));
  if (d.hero) return look('hero', portraitUrl(d));
  const fam = FAM_ART[d.foe!],
    f = fam ?? FOE_ART[d.foe!];
  return look(`foe ${fam ? 'fam' : ''}`, foeUrl(d.foe!), `${f.fw} / ${f.fh}`);
}
/** star pips of a rank, drawn so that they stay crisp at any size */
export const Stars = ({ rank, className = '' }: { rank: number; className?: string }) => (
  <span className={`cv-stars r${rank} ${className}`} aria-hidden="true">
    {Array.from({ length: rank }, (_, i) => (
      <i key={i} />
    ))}
  </span>
);
/** portal tooltip: opens on hover/focus of its trigger, dismisses on Escape or leaving, never changes layout */
export function Tip({ text, children }: { text: ReactNode; children: ReactNode }) {
  const [at, setAt] = useState<DOMRect | null>(null),
    ref = useRef<HTMLSpanElement>(null);
  const show = () => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setAt(r);
  };
  useEffect(() => {
    if (!at) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAt(null);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [at]);
  return (
    <span
      className="cv-tipwrap"
      ref={ref}
      onPointerEnter={show}
      onPointerLeave={() => setAt(null)}
      onFocus={show}
      onBlur={() => setAt(null)}
    >
      {children}
      {at && <TipBox at={at}>{text}</TipBox>}
    </span>
  );
}
/** above its trigger, else below, else beside it: a tall card in a low window still shows whole */
function TipBox({ at, children }: { at: DOMRect; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null),
    [pos, setPos] = useState({ left: at.x, top: at.y });
  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect(),
      W = window.innerWidth,
      H = window.innerHeight,
      above = at.top - r.height - 10,
      below = at.bottom + 10,
      within = (v: number, max: number) => Math.max(8, Math.min(max - 8, v));
    if (above >= 8 || below + r.height <= H - 8)
      setPos({ left: within(at.left + at.width / 2 - r.width / 2, W - r.width), top: above >= 8 ? above : below });
    else
      setPos({
        left: within(at.left > W - at.right ? at.left - r.width - 10 : at.right + 10, W - r.width),
        top: within(at.top + at.height / 2 - r.height / 2, H - r.height),
      });
  }, [at]);
  return createPortal(
    <div ref={ref} className="cv-tip" role="tooltip" style={{ left: pos.left, top: pos.top }}>
      {children}
    </div>,
    document.body,
  );
}
