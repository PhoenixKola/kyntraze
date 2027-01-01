/** Single pieces of the run HUD. */
import { ASSET_BASE } from '../assetBase';
import type { AbilityTip } from '../../bridge/abilityTips';
import { createContext, useContext, useState, useRef, useEffect, type CSSProperties } from 'react';
import type { TouchInput } from '../../bridge/GameBridge';
import { useHold } from '../../ui/TouchControls';
import { activeRegistry, portraitPath, crestPath } from '../../characters/resolve';

/** set while the ability tiles are thumb buttons */
export const TouchKeys = createContext<TouchInput | null>(null);
export const SLOT_KEY: Record<string, string> = { sig: 'KeyV', od: 'KeyG', shift: 'ShiftLeft', q: 'KeyQ', e: 'KeyE', r: 'KeyR', f: 'KeyF' };
export const icon = (name: string) => `url(${ASSET_BASE}ui/icons/${name}.png)`;
export const pct = (v: number) => `${Math.max(0, Math.min(100, v))}%`;
export interface SlotProps {
  idp?: string;
  id: string;
  name: string;
  ico: string;
  keyLabel: string;
  padLabel: string;
  pad: boolean;
  seconds: number;
  max: number;
  state?: 'active' | 'locked' | 'ready';
  tone?: string;
  text?: string;
  /** 0..1 Silver Rift charge, drawn as a thin bar inside the tile */ charge?: number;
  tip?: AbilityTip;
  onUse?: (code: string) => void;
  /** a form shift is settling: no ready / cast flourishes on any tile */ quiet?: boolean;
  /** registry accent for the form / signature tiles */ accent?: string;
}
/** One fighter's ability row: dash, Q, E, R, F with real cooldown sweeps, charge / active state and tooltips. Used for the first player and (compact, no click) for the second co-op fighter. */
export const BEAST: Record<string, string> = {
  kai1: 'flare',
  kai2: 'comet',
  kai3: 'still',
  ren1: 'fox',
  ren2: 'ashfox',
  sora1: 'phoenix',
  sora2: 'eventide',
  vex1: 'guard1',
  vex2: 'guard2',
  astra1: 'orvath1',
  astra2: 'orvath2',
};
/** B30.1: the Overdrive mantle. One authored beast per transformed form, split into tail / body / head segments that move on their own clocks, drawn OUTSIDE the ability row and only while Overdrive is actually running (odT > 0). Leaves with a short fade. Pure decoration: no pointer events, no state of its own beyond in / out. */
export function Mantle({ k, on, compact }: { k: string; on: boolean; compact: boolean }) {
  const [vis, setVis] = useState<'off' | 'in' | 'out'>('off'),
    last = useRef(k);
  useEffect(() => {
    if (on) {
      last.current = k;
      setVis('in');
    } else setVis(v => (v === 'in' ? 'out' : 'off'));
  }, [on, k]);
  useEffect(() => {
    if (vis !== 'out') return;
    const t = window.setTimeout(() => setVis('off'), 520);
    return () => window.clearTimeout(t);
  }, [vis]);
  const name = BEAST[last.current];
  if (vis === 'off' || !name) return null;
  const src = `${ASSET_BASE}ui/hud/beast_${name}.webp`;
  return (
    <div className={`mantle ${vis} b-${name} ${compact ? 'compact' : ''}`} aria-hidden="true" data-testid="od-mantle" data-beast={name}>
      {compact ? (
        <img className="seg whole" src={src} alt="" draggable={false} />
      ) : (
        <>
          <img className="seg tail" src={src} alt="" draggable={false} />
          <img className="seg body" src={src} alt="" draggable={false} />
          <img className="seg head" src={src} alt="" draggable={false} />
        </>
      )}
    </div>
  );
}
/** a hero's HUD portrait / crest from the registry (form portraits by stage; the transformed crest is the base crest's -form sibling when one is authored) */
export const heroPortrait = (hero: string, form: number) => {
  const fs = activeRegistry().forms(hero);
  return portraitPath(hero, fs[Math.min(form, fs.length - 1)]?.stage ?? 0);
};
export const heroCrest = (hero: string, formed: boolean) => {
  const c = crestPath(hero);
  return formed && c.includes('-crest-base') ? c.replace('-crest-base', '-crest-form') : c;
};
/** the registry accent of a hero's form (the HUD's material tint follows the form the runner is in or is about to enter) */
export const formAccent = (hero: string, form: number) => {
  const fs = activeRegistry().forms(hero);
  return fs[Math.max(0, Math.min(form, fs.length - 1))]?.accent ?? '#5fd6d0';
};
/** the runner's portrait and crest for a form, as the HUD shows them; Kai has a crest of his own for each form */
export const runnerArt = (hero: string, form: number) => ({
  portrait: heroPortrait(hero, form),
  crest: hero === 'kai' ? `ui/kit/crest-${form ? `f${Math.min(form, 3)}` : 'base'}.webp` : heroCrest(hero, form > 0),
});
/** Pass D3: Stillfire Transcendence. Two feat pips while Apex lasts, the ready emblem (life on its frame only), the run's single use and the last refusal. */
export function TransBadge({ t, pad, touch }: { t: import('../../bridge/ascView').TransView; pad: boolean; touch?: boolean }) {
  const key = pad ? 'B' : 'G';
  if (t.active)
    return (
      <div className="hud-trans active" data-testid="hud-trans" role="status">
        <img className="hud-trans-emblem" src={`${ASSET_BASE}art/fx/kai-trans/emblem.webp`} alt="" draggable={false} />
        <b>TRANSCENDENCE</b>
      </div>
    );
  if (t.spent)
    return (
      <div role="group" className="hud-trans spent" data-testid="hud-trans" aria-label="Transcendence spent this run">
        <b>TRANSCENDED</b>
        {t.deny ? (
          <em data-testid="trans-deny" role="alert">
            {t.deny}
          </em>
        ) : (
          <small>once per run</small>
        )}
      </div>
    );
  return (
    <div
      role="group"
      className={`hud-trans ${t.ready ? 'ready' : ''}`}
      data-testid="hud-trans"
      title={t.hint}
      aria-label={t.ready ? `Transcendence ready, press ${key}` : `Transcendence: ${(t.evade ? 1 : 0) + (t.contact ? 1 : 0)} of 2 feats`}
    >
      {t.ready ? (
        <>
          <img className="hud-trans-emblem" src={`${ASSET_BASE}art/fx/kai-trans/emblem.webp`} alt="" draggable={false} />
          <b>TRANSCENDENCE · {touch ? 'READY' : `PRESS ${key}`}</b>
        </>
      ) : (
        <>
          <i className={t.evade ? 'on' : ''} data-testid="trans-evade" aria-hidden="true" />
          <span>PERFECT EVASION</span>
          <i className={t.contact ? 'on' : ''} data-testid="trans-contact" aria-hidden="true" />
          <span>CHARGED STRIKE</span>
        </>
      )}
      {t.deny && (
        <em data-testid="trans-deny" role="alert">
          {t.deny}
        </em>
      )}
    </div>
  );
}
export function Slot({
  idp,
  id,
  name,
  ico,
  keyLabel,
  padLabel,
  pad,
  seconds,
  max,
  state,
  tone,
  text,
  charge,
  tip,
  onUse,
  quiet = false,
  accent,
}: SlotProps) {
  const cooling = seconds > 0 && state !== 'active',
    left = seconds > 0 && max > 0 ? Math.min(1, seconds / max) : 0;
  const cls = state === 'active' ? 'active' : state === 'locked' ? 'locked' : cooling ? 'cooling' : 'ready';
  const style = { '--ico': icon(ico), '--p': `${left * 360}deg`, '--r': left, ...(accent ? { '--sa': accent } : {}) } as CSSProperties;
  const live = !!onUse,
    code = SLOT_KEY[id];
  const prev = useRef<{ cooling: boolean; seconds: number } | null>(null),
    timer = useRef(0),
    [fx, setFx] = useState('');
  const flash = (k: string, ms: number) => {
    setFx(k);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFx(''), ms);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Cosmetic edges only: unavailable -> ready, and a cooldown that just started (an accepted cast). Nothing fires on first mount or while a form shift is settling.
  // biome-ignore lint/correctness/useExhaustiveDependencies: flash only touches a timer and a setter
  useEffect(() => {
    const p = prev.current;
    prev.current = { cooling, seconds };
    if (!p || quiet) return;
    if (p.cooling && !cooling && state !== 'locked') flash('ready', 320);
    else if (!p.cooling && cooling && seconds > 0.4 && p.seconds <= 0.05) flash('cast', 230);
  }, [cooling, seconds, state, quiet]);
  const touch = useContext(TouchKeys),
    thumbs = touch && live && code;
  const deny = () => {
    if (cls === 'cooling' || cls === 'locked') flash('deny', 210);
  };
  const use = () => {
    if (!live || !code) return;
    deny();
    onUse?.(code);
  };
  const hold = useHold({
    down: () => {
      deny();
      if (thumbs) touch.touchKey(code, true);
    },
    up: aim => {
      if (thumbs) touch.touchKey(code, false, aim);
    },
    aim: aim => touch?.touchAim(aim),
  });
  return (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: the role is chosen at run time and always takes this attribute
    <div
      className={`slot ${cls} ${tone ?? ''} ${ico.startsWith('ren_cf_') || ico.startsWith('ren2_') || ico.startsWith('sora2_') || ico.startsWith('sora_cf_') || ico.startsWith('vex_cf_') || /^astra[12]?_/.test(ico) || /^kai[123]_/.test(ico) ? 'art' : ''} ${fx ? `fx-${fx}` : ''} ${live ? '' : 'passive'}`}
      data-ico={ico}
      data-slot={id}
      style={style}
      data-testid={`cd-${idp ?? ''}${id}`}
      title={`${tip?.name ?? name}`}
      role={live ? 'button' : 'img'}
      tabIndex={live ? 0 : -1}
      aria-label={`${tip?.name ?? name}: ${text ?? (cooling ? `${seconds.toFixed(1)} seconds` : 'ready')}.${live ? ' Click to use.' : ''}`}
      {...(thumbs ? hold : {})}
      onMouseDown={e => e.preventDefault()}
      onClick={e => {
        if (!thumbs) use();
        e.currentTarget.blur();
      }}
      onMouseLeave={e => e.currentTarget.blur()}
      onKeyDown={e => {
        if (e.key === 'Enter') use();
      }}
    >
      <span className="slot-ico" aria-hidden="true" />
      {!!charge && <i className="slot-charge" style={{ width: pct(Math.min(1, charge) * 72) }} aria-hidden="true" />}
      {cooling && <span className="slot-sweep" aria-hidden="true" />}
      <i className="slot-ring" aria-hidden="true" />
      {state === 'locked' && <i className="slot-lock" aria-hidden="true" />}
      {cooling && <b className="slot-num">{seconds >= 10 ? Math.ceil(seconds) : seconds.toFixed(1)}</b>}
      {!cooling && text && <b className="slot-tag">{text}</b>}
      <kbd className={pad ? 'pad-key' : ''}>{pad ? padLabel : keyLabel}</kbd>
      <span className="slot-tip" role="tooltip" data-testid={`tip-${id}`}>
        <span className="tip-head">
          <span className="tip-ico" aria-hidden="true" />
          <span className="tip-title">
            <strong>{tip?.name ?? name}</strong>
            {cooling && <em>READY IN {seconds.toFixed(1)}s</em>}
          </span>
          <kbd className={`tip-key ${pad ? 'pad-key' : ''}`}>{pad ? (tip?.pad ?? padLabel) : (tip?.key ?? keyLabel)}</kbd>
        </span>
        {tip && <span className="tip-blurb">{tip.blurb}</span>}
        {tip && (
          <span className="tip-stats">
            {tip.stats.map(([k, v]) => (
              <span key={k}>
                <b>{k}</b>
                <i>{v}</i>
              </span>
            ))}
          </span>
        )}
        <small>{live ? 'CLICK OR PRESS TO USE' : id === 'evade' ? 'PASSIVE · AUTOMATIC' : 'READ-ONLY'}</small>
      </span>
    </div>
  );
}
