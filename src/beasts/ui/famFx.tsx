import type { CSSProperties, ReactNode } from 'react';
import '../fam.css';

/* Move-family effects for the ordinary techniques: what the move does (rush, hex, ward, guard, drain, energy, miss, recoil, status mark)
   drawn in its affinity's shape language. Pieces sit at the anchor; --sx/--sy reach the other creature, --ang/--dist run anchor -> other. */
export type Family = 'rush' | 'hex' | 'mark' | 'ward' | 'guard' | 'drain' | 'surge' | 'sap' | 'whiff' | 'recoil';
type V = CSSProperties & Record<`--${string}`, string | number>;
const n = <T,>(k: number, f: (i: number) => T) => Array.from({ length: k }, (_, i) => f(i));
const st = (o: Record<string, string | number>) => o as V;
const wave = (len: number, amp: number, k: number) =>
  n(
    k * 4 + 1,
    i => `${((len * i) / (k * 4)).toFixed(1)},${(Math.sin((i * Math.PI) / 2) * amp * Math.sin((i / (k * 4)) * Math.PI)).toFixed(1)}`,
  ).join(' ');

const RUSH: Record<string, (d: number) => ReactNode> = {
  flame: () => (
    <>
      <b className="comet" />
      {n(8, i => (
        <i key={i} className="ember" style={st({ '--t': (i + 1) / 9, '--o': `${(((i * 5) % 7) - 3) * 0.25}em` })} />
      ))}
    </>
  ),
  tide: () => (
    <>
      <b className="arc" />
      <b className="arc a2" />
      {n(7, i => (
        <i key={i} className="drop" style={st({ '--a': `${-150 + i * 22}deg`, '--r': `${3 + (i % 3)}em` })} />
      ))}
    </>
  ),
  verdant: d => (
    <>
      <svg className="vine" width="1" height="1" overflow="visible" aria-hidden>
        <polyline pathLength={100} points={wave(d, 22, 3)} />
      </svg>
      {n(5, i => (
        <i key={i} className="leaf" style={st({ '--t': (i + 1) / 6, '--o': `${i % 2 ? 1.2 : -1.2}em` })} />
      ))}
    </>
  ),
  stone: () => (
    <>
      {n(3, i => (
        <b key={i} className="rock" style={st({ '--d': `${i * 0.07}s`, '--o': `${(i - 1) * 0.9}em`, '--s': 1 - i * 0.2 })}>
          <i />
        </b>
      ))}
      <b className="dust" />
    </>
  ),
  storm: d => (
    <>
      {n(3, k => (
        <svg key={k} className={`zip z${k}`} width="1" height="1" overflow="visible" aria-hidden>
          <polyline
            pathLength={100}
            points={n(9, i => `${((d * i) / 8).toFixed(1)},${(i === 0 || i === 8 ? 0 : (i % 2 ? -7 : 7) + (k - 1) * 9).toFixed(1)}`).join(
              ' ',
            )}
          />
        </svg>
      ))}
    </>
  ),
  umbral: () => (
    <>
      <b className="puff p0" />
      <b className="shade" />
      <b className="puff p1" />
    </>
  ),
  neutral: () => (
    <>
      {n(5, i => (
        <i
          key={i}
          className="line"
          style={st({ '--y': `${(i - 2) * 0.7}em`, '--d': `${(i % 3) * 0.04}s`, '--w': `${0.6 + (i % 2) * 0.3}` })}
        />
      ))}
      <b className="ghost" />
    </>
  ),
};
const MARK: Record<string, () => ReactNode> = {
  scorch: () => (
    <>
      {n(6, i => (
        <b
          key={i}
          className="tongue"
          style={st({ '--x': `${(i - 2.5) * 1.1}em`, '--d': `${(i % 3) * 0.09}s`, '--h': `${2.4 + (i % 3) * 0.8}em` })}
        />
      ))}
      {n(4, i => (
        <i key={i} className="smoke" style={st({ '--x': `${(i - 1.5) * 1.3}em`, '--d': `${0.25 + i * 0.08}s` })} />
      ))}
    </>
  ),
  snare: () => (
    <>
      {n(3, i => (
        <b key={i} className="coil" style={st({ '--y': `${(i - 1) * 1.6}em`, '--d': `${i * 0.1}s`, '--r': `${(i - 1) * 8}deg` })} />
      ))}
      {n(6, i => (
        <i key={i} className="thorn" style={st({ '--a': `${i * 60 + 15}deg`, '--d': `${0.35 + i * 0.04}s` })} />
      ))}
    </>
  ),
  exposed: () => (
    <>
      <b className="reticle" />
      <b className="reticle r2" />
      {n(4, i => (
        <i key={i} className="tick" style={st({ '--a': `${i * 90}deg` })} />
      ))}
      <svg className="crack" width="1" height="1" overflow="visible" aria-hidden>
        <polyline pathLength={100} points="-30,-22 -12,-6 -16,6 4,18 28,26" />
        <polyline pathLength={100} points="-12,-6 6,-14 20,-30" />
      </svg>
    </>
  ),
  daze: () => (
    <>
      <b className="orbit" />
      {n(4, i => (
        <i key={i} className="star" style={st({ '--d': `${-i * 0.32}s` })}>
          ✦
        </i>
      ))}
    </>
  ),
  silence: () => (
    <>
      <b className="seal" />
      <b className="bar" />
      {n(8, i => (
        <i key={i} className="rune" style={st({ '--a': `${i * 45}deg`, '--d': `${i * 0.03}s` })} />
      ))}
    </>
  ),
  mend: () => (
    <>
      <b className="bed" />
      {n(8, i => (
        <i key={i} className="leaf" style={st({ '--a': `${i * 45}deg`, '--d': `${i * 0.06}s` })} />
      ))}
    </>
  ),
  ward: () => <b className="glint" />,
};

export function FamFx({
  kind,
  aff,
  status,
  x,
  y,
  x2,
  y2,
  c,
  u,
}: {
  kind: Family;
  aff: string;
  status?: string;
  x: number;
  y: number;
  x2: number;
  y2: number;
  c: string;
  u: number;
}) {
  const sx = x2 - x,
    sy = y2 - y,
    ang = (Math.atan2(sy, sx) * 180) / Math.PI,
    dist = Math.hypot(sx, sy),
    fy = Math.abs(ang) > 90 ? -1 : 1,
    face = sx < 0 ? -1 : 1;
  const style = st({
    left: x,
    top: y,
    '--sx': `${sx}px`,
    '--sy': `${sy}px`,
    '--fa': `${ang}deg`,
    '--dist': `${dist}px`,
    '--fy': fy,
    '--face': face,
    '--c': c,
    '--u': u,
  });
  let body: ReactNode = null;
  if (kind === 'rush') body = <div className="lane">{(RUSH[aff] ?? RUSH.neutral)(dist)}</div>;
  else if (kind === 'hex')
    body = (
      <>
        <div className="lane">
          <svg className="thread" width="1" height="1" overflow="visible" aria-hidden>
            <polyline pathLength={100} points={wave(dist, 14, 4)} />
            <polyline pathLength={100} className="t2" points={wave(dist, -10, 3)} />
          </svg>
        </div>
        <b className="sigil" />
        {n(6, i => (
          <i key={i} className="glyph" style={st({ '--a': `${i * 60}deg` })} />
        ))}
      </>
    );
  else if (kind === 'mark') body = (MARK[status ?? ''] ?? MARK.ward)();
  else if (kind === 'ward')
    body = (
      <>
        <b className="dome" />
        {n(7, i => (
          <i key={i} className="fam-plate" style={st({ '--a': `${i * 51.4}deg`, '--d': `${i * 0.04}s` })} />
        ))}
        <b className="shine" />
      </>
    );
  else if (kind === 'guard')
    body = (
      <>
        <b className="shield" />
        <b className="shield s2" />
        {n(5, i => (
          <i key={i} className="spark" style={st({ '--y': `${(i - 2) * 1.4}em`, '--d': `${0.2 + i * 0.03}s` })} />
        ))}
      </>
    );
  else if (kind === 'drain' || kind === 'sap')
    body = (
      <>
        {n(9, i => (
          <i key={i} className="mote" style={st({ '--o': `${(((i * 7) % 9) - 4) * 0.5}em`, '--d': `${i * 0.06}s` })} />
        ))}
        <b className="pull" />
      </>
    );
  else if (kind === 'surge')
    body = (
      <>
        <b className="spiral" />
        {n(10, i => (
          <i key={i} className="spark" style={st({ '--a': `${i * 36}deg`, '--d': `${(i % 5) * 0.05}s` })} />
        ))}
        <b className="core" />
      </>
    );
  else if (kind === 'whiff')
    body = (
      <>
        <div className="lane">
          <b className="miss" />
        </div>
        <b className="dodge" />
      </>
    );
  else if (kind === 'recoil')
    body = (
      <>
        <b className="jolt" />
        {n(7, i => (
          <i key={i} className="chip" style={st({ '--a': `${i * 51 + 20}deg` })} />
        ))}
      </>
    );
  return (
    <div className={`fx-fam fam-${kind} a-${aff} ${status ? `s-${status}` : ''}`} style={style}>
      {body}
    </div>
  );
}
