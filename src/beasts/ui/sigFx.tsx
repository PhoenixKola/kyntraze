import type { CSSProperties, ReactNode } from 'react';
import '../css/signatures-day.css';
import '../css/signatures-night.css';
import '../css/signatures-rift.css';

/* Signature techniques each get their own composed effect (shapes, paths and timing), drawn at the target with the user's
   offset in --sx/--sy so pieces can start at the user. --u scales every duration with the battle speed. */
type V = CSSProperties & Record<`--${string}`, string | number>;
const n = <T,>(k: number, f: (i: number) => T) => Array.from({ length: k }, (_, i) => f(i));
const st = (o: Record<string, string | number>) => o as V;
const jag = (x0: number, y0: number, x1: number, y1: number, segs: number, amp: number, seed: number) =>
  n(segs + 1, i => {
    const t = i / segs,
      w = i === 0 || i === segs ? 0 : (((i * 7919 + seed * 104729) % 97) / 97 - 0.5) * 2 * amp;
    const nx = -(y1 - y0),
      ny = x1 - x0,
      l = Math.hypot(nx, ny) || 1;
    return `${(x0 + (x1 - x0) * t + (nx / l) * w).toFixed(1)},${(y0 + (y1 - y0) * t + (ny / l) * w).toFixed(1)}`;
  }).join(' ');

const PARTS: Record<string, (sx: number, sy: number) => ReactNode> = {
  dawnfall_lance: () => (
    <>
      <b className="halo" />
      <b className="lance" />
      <b className="flare" />
      {n(10, i => (
        <i
          key={i}
          className="ember"
          style={st({ '--a': `${i * 36 + 8}deg`, '--r': `${5 + (i % 3) * 1.6}em`, '--d': `${(i % 3) * 0.04}s` })}
        />
      ))}
    </>
  ),
  tidal_bulwark: () => (
    <>
      <b className="wall" />
      <b className="wall w2" />
      <b className="crest" />
      {n(9, i => (
        <i key={i} className="drop" style={st({ '--a': `${-170 + i * 20}deg`, '--r': `${4 + (i % 3) * 1.4}em` })} />
      ))}
    </>
  ),
  crown_of_briars: () => (
    <>
      <b className="crown">
        {n(12, i => (
          <i key={i} style={st({ '--a': `${i * 30}deg` })} />
        ))}
      </b>
      <b className="vine" />
      <b className="leaves">
        {n(6, i => (
          <i key={i} style={st({ '--a': `${i * 60}deg` })} />
        ))}
      </b>
    </>
  ),
  fault_line: (sx, sy) => {
    const g = 92;
    return (
      <>
        <svg className="crack" width="1" height="1" overflow="visible" aria-hidden>
          <polyline points={jag(sx * 0.82, sy + g, 0, g, 9, 16, 3)} />
          <polyline className="c2" points={jag(sx * 0.4, sy * 0.4 + g, 10, g + 6, 5, 12, 8)} />
        </svg>
        {n(6, i => (
          <i
            key={i}
            className="shard"
            style={st({ '--x': `${(i - 2.5) * 1.5}em`, '--h': `${2 + (i % 3)}em`, '--d': `${0.42 + i * 0.03}s` })}
          />
        ))}
        <b className="dust" />
      </>
    );
  },
  basalt_ram: () => (
    <>
      <b className="trail" />
      {n(6, i => (
        <i key={i} className="chunk" style={st({ '--t': i / 6, '--o': `${(i % 2 ? 1 : -1) * (0.6 + (i % 3) * 0.4)}em` })} />
      ))}
      <b className="quake" />
      <b className="quake q2" />
      {n(10, i => (
        <i key={i} className="dust" style={st({ '--a': `${i * 36}deg` })} />
      ))}
      <b className="recoil" />
    </>
  ),
  gale_edge: () => (
    <>
      <b className="blade" />
      <b className="blade b2" />
      {n(6, i => (
        <i key={i} className="streak" style={st({ '--y': `${(i - 2.5) * 1.1}em`, '--d': `${i * 0.03}s` })} />
      ))}
    </>
  ),
  static_storm: () => (
    <>
      <b className="cloud" />
      {n(3, k => (
        <svg key={k} className={`bolt k${k}`} width="1" height="1" overflow="visible" aria-hidden>
          <polyline points={jag((k - 1) * 22, -320, (k - 1) * 8, 0, 8, 22, k + 2)} />
        </svg>
      ))}
      {n(9, i => (
        <i key={i} className="spark" style={st({ '--a': `${i * 40}deg`, '--d': `${0.2 + (i % 3) * 0.25}s` })} />
      ))}
    </>
  ),
  veilmist: () => (
    <>
      {n(3, i => (
        <b key={i} className="mist" style={st({ '--x': `${(i - 1) * 3}em`, '--d': `${i * 0.12}s` })} />
      ))}
      <b className="veil" />
      {n(10, i => (
        <i key={i} className="drop" style={st({ '--x': `${(i - 4.5) * 1}em`, '--d': `${(i % 5) * 0.09}s` })} />
      ))}
    </>
  ),
  thorn_web: () => {
    const R = [38, 70, 100],
      A = n(8, i => (i * Math.PI) / 4 + 0.2);
    return (
      <>
        <svg className="web" width="1" height="1" overflow="visible" aria-hidden>
          {A.map((a, i) => (
            <line key={i} x1="0" y1="0" x2={(Math.cos(a) * 112).toFixed(1)} y2={(Math.sin(a) * 112).toFixed(1)} />
          ))}
          {R.map((r, k) => (
            <polygon
              key={k}
              className={`r${k}`}
              points={A.map(a => `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`).join(' ')}
            />
          ))}
        </svg>
        {A.map((a, i) => (
          <i
            key={i}
            className="thorn"
            style={st({
              '--x': `${(Math.cos(a) * 70).toFixed(1)}px`,
              '--y': `${(Math.sin(a) * 70).toFixed(1)}px`,
              '--a': `${(a * 180) / Math.PI + 90}deg`,
            })}
          />
        ))}
      </>
    );
  },
  ashen_talons: () => (
    <>
      {n(4, k => (
        <b key={k} className="talon" style={st({ '--r': `${[-38, 32, -14, 54][k]}deg`, '--d': `${k * 0.66}s` })}>
          <i />
          <i />
          <i />
        </b>
      ))}
      {n(12, i => (
        <i key={i} className="ash" style={st({ '--x': `${(((i * 37) % 11) - 5) * 0.9}em`, '--d': `${0.3 + (i % 6) * 0.1}s` })} />
      ))}
    </>
  ),
  null_fold: () => (
    <>
      <b className="fold" />
      <b className="fold f2" />
      <b className="rift" />
      {n(6, i => (
        <i key={i} className="mote" style={st({ '--a': `${i * 60}deg`, '--d': `${0.5 + i * 0.05}s` })} />
      ))}
    </>
  ),
  nocturne_lull: () => (
    <>
      <b className="dusk" />
      <b className="moon" />
      {n(7, i => (
        <i key={i} className="note" style={st({ '--x': `${(i - 3) * 1.6}em`, '--d': `${i * 0.1}s` })}>
          {i % 2 ? '♪' : '✦'}
        </i>
      ))}
    </>
  ),
  helion_burst: () => (
    <>
      <b className="sight" />
      <b className="sun" />
      <b className="corona" />
      {n(16, i => (
        <i key={i} className="ray" style={st({ '--a': `${i * 22.5}deg`, '--l': `${i % 2 ? 5 : 8}em` })} />
      ))}
    </>
  ),
  nine_tail_mirage: () => (
    <>
      {n(9, i => (
        <b key={i} className="tail" style={st({ '--a': `${-80 + i * 20}deg`, '--d': `${Math.abs(i - 4) * 0.04}s` })} />
      ))}
      {n(3, i => (
        <i key={i} className="foxfire" style={st({ '--k': i, '--d': `${0.3 + i * 0.1}s` })} />
      ))}
      <b className="shimmer" />
    </>
  ),
  dawnsong: () => (
    <>
      {n(4, i => (
        <b key={i} className="wave" style={st({ '--d': `${0.15 + i * 0.12}s` })} />
      ))}
      {n(6, i => (
        <i key={i} className="feather" style={st({ '--x': `${(i - 2.5) * 1.3}em`, '--d': `${0.4 + i * 0.08}s` })} />
      ))}
    </>
  ),
  wardens_anchor: () => (
    <>
      <svg className="anchor" width="1" height="1" overflow="visible" aria-hidden>
        <line className="chain" x1="0" y1="-400" x2="0" y2="-44" />
        <path d="M0 -44 V40 M-26 -20 H26 M-46 12 Q-40 48 0 52 Q40 48 46 12 M-46 12 l-9 9 M46 12 l9 9" />
        <circle cx="0" cy="-52" r="8" />
      </svg>
      <b className="thud" />
      <b className="dome" />
    </>
  ),
  shared_heartbeat: () => (
    <>
      {n(3, i => (
        <b key={i} className="ring" style={st({ '--d': `${0.1 + i * 0.28}s` })} />
      ))}
      <svg className="heart" width="1" height="1" overflow="visible" aria-hidden>
        <path d="M0 40 C-52 6 -46 -36 -20 -36 C-8 -36 0 -26 0 -16 C0 -26 8 -36 20 -36 C46 -36 52 6 0 40Z" />
      </svg>
      <b className="home" />
      {n(10, i => (
        <i
          key={i}
          className="petal"
          style={st({ '--t': i / 10, '--o': `${(i % 2 ? 1 : -1) * (1 + (i % 3))}em`, '--d': `${0.55 + i * 0.05}s` })}
        />
      ))}
    </>
  ),
  falling_star: () => (
    <>
      <b className="mark" />
      <b className="mark m2" />
      <b className="shell" />
      <b className="blast" />
      <b className="ring" />
      {n(14, i => (
        <i key={i} className="ember" style={st({ '--a': `${i * 25.7}deg`, '--r': `${5 + (i % 4) * 1.5}em` })} />
      ))}
      <b className="smoke" />
    </>
  ),
  brood_burst: () => (
    <>
      {n(5, i => (
        <b key={i} className="cub" style={st({ '--o': `${-3 - (i % 3) * 1.4}em`, '--y': `${(i - 2) * 0.9}em`, '--d': `${i * 0.13}s` })} />
      ))}
      {n(5, i => (
        <b
          key={`c${i}`}
          className="clash"
          style={st({ '--y': `${(i - 2) * 0.9}em`, '--d': `${0.42 + i * 0.13}s`, '--q': `${i * 47}deg` })}
        />
      ))}
      {n(12, i => (
        <i
          key={i}
          className="splinter"
          style={st({ '--a': `${i * 30 + 10}deg`, '--r': `${3.5 + (i % 3) * 1.6}em`, '--d': `${0.5 + (i % 5) * 0.12}s` })}
        />
      ))}
    </>
  ),
  undermine: () => (
    <>
      <b className="furrow" />
      <b className="hole" />
      {n(3, i => (
        <b
          key={i}
          className="claw"
          style={st({ '--x': `${(i - 1) * 1.7}em`, '--q': `${(i - 1) * 16}deg`, '--d': `${0.5 + Math.abs(i - 1) * 0.05}s` })}
        />
      ))}
      {n(12, i => (
        <i
          key={i}
          className="rock"
          style={st({ '--a': `${-160 + i * 12.7}deg`, '--r': `${5 + (i % 4) * 1.6}em`, '--d': `${0.52 + (i % 3) * 0.04}s` })}
        />
      ))}
      <b className="glow" />
    </>
  ),
  drag_to_dark: (sx, sy) => (
    <>
      <svg className="line" width="1" height="1" overflow="visible" aria-hidden>
        <line x1={sx} y1={sy} x2="0" y2="0" />
      </svg>
      <svg className="hook" width="1" height="1" overflow="visible" aria-hidden>
        <path d="M-34 -8 H4 C34 -8 40 34 8 38 C-8 40 -18 30 -16 18" />
      </svg>
      <b className="dark" />
      {n(3, i => (
        <b key={i} className="shackle" style={st({ '--d': `${0.72 + i * 0.09}s`, '--y': `${(i - 1) * 1.7}em` })} />
      ))}
      {n(8, i => (
        <i key={i} className="spark" style={st({ '--a': `${i * 45}deg` })} />
      ))}
    </>
  ),
  last_toll: () => (
    <>
      <b className="hush" />
      <svg className="bell" width="1" height="1" overflow="visible" aria-hidden>
        <path className="dome" d="M-34 24 C-26 14 -26 -4 -22 -18 C-18 -34 -8 -40 0 -40 C8 -40 18 -34 22 -18 C26 -4 26 14 34 24Z" />
        <path className="star" d="M0 -22 L4 -6 L18 -2 L4 2 L0 18 L-4 2 L-18 -2 L-4 -6Z" />
        <circle className="tongue" cx="0" cy="32" r="7" />
      </svg>
      {n(4, i => (
        <b key={i} className="wave" style={st({ '--d': `${0.38 + i * 0.13}s` })} />
      ))}
      {n(8, i => (
        <i
          key={i}
          className="star"
          style={st({ '--a': `${i * 45 + 20}deg`, '--r': `${4.5 + (i % 3) * 1.3}em`, '--d': `${0.4 + i * 0.04}s` })}
        />
      ))}
    </>
  ),
  leviathan_coil: () => {
    const d = n(40, i => {
      const t = i / 39,
        a = t * Math.PI * 4.2,
        r = 96 - t * 50;
      return `${i ? 'L' : 'M'}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r * 0.55).toFixed(1)}`;
    }).join(' ');
    return (
      <>
        <b className="lens" />
        <b className="well" />
        <b className="accretion" />
        {n(12, i => (
          <i
            key={i}
            className="debris"
            style={st({ '--a': `${i * 30}deg`, '--r': `${7 + (i % 3) * 1.8}em`, '--d': `${(i % 4) * 0.05}s` })}
          />
        ))}
        <svg className="coil" width="1" height="1" overflow="visible" aria-hidden>
          <path d={d} />
          <path className="scales-line" d={d} />
        </svg>
        <b className="scales" />
      </>
    );
  },
};
export const SIGNATURE_FX = Object.keys(PARTS);

export function SigFx({ id, x, y, x2, y2, c, u }: { id: string; x: number; y: number; x2: number; y2: number; c: string; u: number }) {
  const parts = PARTS[id];
  if (!parts) return null;
  const sx = x - x2,
    sy = y - y2,
    ang = (Math.atan2(-sy, -sx) * 180) / Math.PI,
    dist = Math.hypot(sx, sy);
  return (
    <div
      className={`fx-sig sig-${id}`}
      style={st({
        left: x2,
        top: y2,
        '--sx': `${sx}px`,
        '--sy': `${sy}px`,
        '--sa': `${ang}deg`,
        '--dist': `${dist}px`,
        '--c': c,
        '--u': u,
      })}
    >
      {parts(sx, sy)}
    </div>
  );
}
