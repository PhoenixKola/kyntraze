import { type Family, FamFx } from './famFx';
import { AFF_COLOR } from './kit';
import { SigFx } from './sigFx';

export interface Fx {
  id: number;
  kind:
    | 'proj'
    | 'impact'
    | 'slash'
    | 'aura'
    | 'heal'
    | 'seal'
    | 'sign'
    | 'bloom'
    | 'gather'
    | 'throw'
    | 'bindhold'
    | 'shatter'
    | 'sig'
    | 'fam';
  fam?: Family;
  status?: string;
  move?: string;
  u?: number;
  ground?: boolean;
  aff: string;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  big?: boolean;
  ok?: boolean;
}
export const FX_COLOR = (a: string) => (a in AFF_COLOR ? AFF_COLOR[a as keyof typeof AFF_COLOR] : '#e9d9a0');
export interface Pop {
  id: number;
  side: 0 | 1;
  text: string;
  kind: 'dmg' | 'heal' | 'info' | 'crit';
}
export interface Cut {
  id: number;
  side: 0 | 1;
  species: string;
  title: string;
  sub: string;
}
export const dirs = Array.from({ length: 12 }, (_, i) => i);
export function FxView({ f }: { f: Fx }) {
  const c = FX_COLOR(f.aff),
    base = { left: f.x, top: f.y, ['--c' as string]: c } as React.CSSProperties;
  if (f.kind === 'fam')
    return <FamFx kind={f.fam!} aff={f.aff} status={f.status} x={f.x} y={f.y} x2={f.x2 ?? f.x} y2={f.y2 ?? f.y} c={c} u={f.u ?? 1} />;
  if (f.kind === 'sig') return <SigFx id={f.move!} x={f.x} y={f.y} x2={f.x2 ?? f.x} y2={f.y2 ?? f.y} c={c} u={f.u ?? 1} />;
  if (f.kind === 'proj')
    return (
      <div
        className={`fx-proj a-${f.aff}`}
        style={{ ...base, ['--dx' as string]: `${(f.x2 ?? f.x) - f.x}px`, ['--dy' as string]: `${(f.y2 ?? f.y) - f.y}px` }}
      >
        <i />
        <b />
      </div>
    );
  if (f.kind === 'slash')
    return (
      <div className={`fx-slash ${f.big ? 'big' : ''}`} style={base}>
        <i />
        <i />
        <i />
      </div>
    );
  if (f.kind === 'impact')
    return (
      <div className={`fx-impact a-${f.aff} ${f.big ? 'big' : ''}`} style={base}>
        <span className="ring" />
        <span className="core" />
        {dirs.map(i => (
          <i key={i} style={{ ['--a' as string]: `${i * 30 + (i % 2) * 11}deg`, ['--r' as string]: `${5 + (i % 3) * 2}em` }} />
        ))}
      </div>
    );
  if (f.kind === 'aura')
    return (
      <div className="fx-aura" style={base}>
        <span />
        <span />
        <span />
        {dirs.slice(0, 8).map(i => (
          <i key={i} style={{ ['--x' as string]: `${(i - 4) * 0.9}em`, ['--d' as string]: `${i * 0.08}s` }} />
        ))}
      </div>
    );
  if (f.kind === 'heal')
    return (
      <div className="fx-heal" style={base}>
        {dirs.slice(0, 10).map(i => (
          <i key={i} style={{ ['--x' as string]: `${(i - 5) * 0.8}em`, ['--d' as string]: `${(i % 5) * 0.1}s` }} />
        ))}
        <span />
      </div>
    );
  if (f.kind === 'sign')
    return (
      <div className={`fx-sign a-${f.aff} ${f.big ? 'big' : ''}`} style={base}>
        {dirs.slice(0, 7).map(i => (
          <i key={i} style={{ ['--i' as string]: i, ['--a' as string]: `${i * 51 - 150}deg`, ['--d' as string]: `${i * 0.045}s` }} />
        ))}
        <span />
      </div>
    );
  if (f.kind === 'bloom') return <div className="fx-bloom" style={base} />;
  if (f.kind === 'gather')
    return (
      <div className={`fx-gather a-${f.aff}`} style={base}>
        {dirs.slice(0, 8).map(i => (
          <i key={i} style={{ ['--a' as string]: `${i * 45}deg`, ['--d' as string]: `${(i % 4) * 0.07}s` }} />
        ))}
      </div>
    );
  if (f.kind === 'throw')
    return (
      <div
        className="fx-throw"
        style={{ ...base, ['--dx' as string]: `${(f.x2 ?? f.x) - f.x}px`, ['--dy' as string]: `${(f.y2 ?? f.y) - f.y}px` }}
      >
        <b>
          <i />
        </b>
      </div>
    );
  if (f.kind === 'bindhold')
    return (
      <div className="fx-bindhold" style={base}>
        <span />
        <span />
        <span />
        {dirs.slice(0, 8).map(i => (
          <i key={i} style={{ ['--a' as string]: `${i * 45}deg` }} />
        ))}
      </div>
    );
  if (f.kind === 'shatter')
    return (
      <div className="fx-shatter" style={base}>
        {dirs.map(i => (
          <i
            key={i}
            style={{
              ['--a' as string]: `${i * 30 + (i % 3) * 9}deg`,
              ['--r' as string]: `${6 + (i % 4) * 1.6}em`,
              ['--s' as string]: `${(i % 5) * 40 - 80}deg`,
            }}
          />
        ))}
      </div>
    );
  return (
    <div className={`fx-seal ${f.ok ? 'ok' : 'no'}`} style={base}>
      <span />
      <span />
      <i />
    </div>
  );
}
