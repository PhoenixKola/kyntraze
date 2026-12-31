/** The camp's interface kit: the page every menu stands on, the paintings of heroes, foes and realms, and the picture card of a fight. */
import type { CSSProperties, ReactNode } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { heroPainting } from '../../presentation/forms/heroArt';
import { ENCOUNTERS, ENEMIES } from '../content';
import { FIELDS } from '../content/fields';
import type { FieldId } from '../core/types';
import { art, icon } from './format';

export const TIER = { normal: 'Patrol', elite: 'Elite', mixed: 'Warband', boss: 'Boss' } as const;
const BOSS: Record<string, string> = {
  warden: 'warden',
  seraph: 'seraph',
  castellan: 'castellan',
  regent: 'regent',
  oathkeeper: 'oathkeeper',
  mirror_tyrant: 'tyrant',
  chronophage: 'chrono',
  hollow_choir: 'choir',
  sovereign: 'sovereign',
};
const UNIT: Record<string, string> = { halo_scribe: 'scribe', halo_sigil: 'sigil', sky_lancer: 'lancer' },
  NO_FACE = ['warden', 'seraph', 'hollow_choir', 'sovereign'];
const CHAPTER: Record<string, string> = {
  nexus: 'key_title',
  gloam: 'key_ch1',
  ashen: 'key_ch2',
  aetherfall: 'key_ch3',
  paradox: 'key_ch4',
  seam: 'key_ch5',
};
/** the painting of an adversary, by its art name */
export const foeScene = (a: string) =>
  BOSS[a] ? `${ASSET_BASE}art/legends/ad_boss_${BOSS[a]}.webp` : `${ASSET_BASE}art/convergence/units/${UNIT[a] ?? a}.webp`;
export const realmScene = (realm: string) => art(`story/${CHAPTER[realm] ?? 'key_title'}.webp`);
export const bg = (url: string): CSSProperties => ({ backgroundImage: `url(${url})` });
export const leadOf = (encounter: string) => ENEMIES[ENCOUNTERS[encounter].sizes[2].enemies[0]].art;

export function Face({ foe, className = '' }: { foe: string; className?: string }) {
  const whole = NO_FACE.includes(foe);
  return (
    <span
      className={`tm-face ${whole ? 'whole' : ''} ${className}`}
      style={bg(whole ? foeScene(foe) : `${ASSET_BASE}art/convergence/units/${UNIT[foe] ?? foe}-face.webp`)}
      aria-hidden="true"
    />
  );
}
export function Painting({ hero, form = 0, className = '' }: { hero: string; form?: number; className?: string }) {
  const p = heroPainting(hero, form);
  return p ? <img key={p.src} className={`tm-fig ${p.className} ${className}`} src={p.src} alt="" draggable={false} /> : null;
}
export const Back = ({ onClick, testId, children = 'Back' }: { onClick: () => void; testId: string; children?: ReactNode }) => (
  <button type="button" className="tm-back" onClick={onClick} data-testid={testId} data-pad-cancel>
    <i aria-hidden="true" />
    <span>{children}</span>
  </button>
);

/** The condition of the ground: a tag with its rule in the tooltip, or `long` with the rule written out. */
export function Ground({ field, long = false }: { field?: FieldId; long?: boolean }) {
  if (!field) return null;
  const f = FIELDS[field];
  return (
    <span className={`tx-ground ${field} ${long ? 'long' : ''}`} title={long ? undefined : `${f.text} ${f.tip}`} data-testid="tx-ground">
      <img src={icon(f.icon)} alt="" draggable={false} />
      {long ? (
        <span>
          <b>{f.name}</b>
          {f.text} {f.tip}
        </span>
      ) : (
        f.name
      )}
    </span>
  );
}

interface PageProps {
  testId: string;
  title: string;
  sub?: ReactNode;
  onBack: () => void;
  backTestId: string;
  scene: string;
  right?: ReactNode;
  foot?: ReactNode;
  className?: string;
  children: ReactNode;
  attrs?: Record<string, string>;
}
export function Page({ testId, title, sub, onBack, backTestId, scene, right, foot, className = '', children, attrs }: PageProps) {
  return (
    <main className={`tm tm-page ${className}`} data-testid={testId} {...attrs}>
      <div className="tm-bg" key={scene} aria-hidden="true" style={bg(scene)} />
      <header className="tm-head">
        <Back onClick={onBack} testId={backTestId} />
        <div className="tm-ttl">
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {right && <div className="tm-right">{right}</div>}
      </header>
      <div className="tm-body">{children}</div>
      {foot && <footer className="tm-foot">{foot}</footer>}
    </main>
  );
}

/** One fight as a picture: who leads it, who else stands there, and one line under the name. */
export function Fight({
  id,
  name,
  level,
  line,
  extra,
  on = false,
  onPick,
  onHover,
  testId,
}: {
  id: string;
  name: string;
  level?: string;
  line: ReactNode;
  extra?: ReactNode;
  on?: boolean;
  onPick: () => void;
  onHover?: () => void;
  testId: string;
}) {
  const e = ENCOUNTERS[id],
    lead = leadOf(id),
    rest = [...new Set(e.sizes[2].enemies.map(f => ENEMIES[f].art))].filter(a => a !== lead).slice(0, 3);
  return (
    <button
      type="button"
      className={`tm-fight ${e.tier} ${on ? 'on' : ''}`}
      onClick={onPick}
      onMouseEnter={onHover}
      onFocus={onHover}
      data-testid={testId}
    >
      <span className="pic" style={bg(foeScene(lead))} aria-hidden="true" />
      <span className="top">
        <u>{TIER[e.tier]}</u>
        {level && <em>{level}</em>}
      </span>
      <span className="say">
        <b>{name}</b>
        <Ground field={e.field} />
        <span className="line">{line}</span>
        {extra}
      </span>
      {rest.length > 0 && (
        <span className="with" aria-hidden="true">
          {rest.map(a => (
            <Face key={a} foe={a} />
          ))}
        </span>
      )}
    </button>
  );
}
/** One value out of a few, always visible. */
export function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
  testId,
  className = '',
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: ReactNode; note?: ReactNode; count?: number; off?: boolean }[];
  onChange: (v: T) => void;
  testId: string;
  className?: string;
}) {
  return (
    <div className={`tm-tabs ${className}`} role="tablist" aria-label={label}>
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          className={value === o.value ? 'on' : ''}
          disabled={o.off}
          onClick={() => onChange(o.value)}
          data-testid={`${testId}-${o.value}`}
        >
          <span>
            {o.label}
            {o.note && <small>{o.note}</small>}
          </span>
          {o.count !== undefined && <em>{o.count}</em>}
        </button>
      ))}
    </div>
  );
}
