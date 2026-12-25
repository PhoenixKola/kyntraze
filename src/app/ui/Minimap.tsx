import { systemReducedMotion } from '../../core/format';
import { UI_FONT } from '../../ui/fonts';
import { useEffect, useRef, useState } from 'react';
import type { MiniMap } from '../../bridge/UiSnapshot';
import { ARENAS, PROP_FOOTPRINTS } from '../../content/arenas';
import { RULES } from '../../core/Rules';

const W = RULES.worldWidth,
  H = RULES.worldHeight,
  TAU = Math.PI * 2,
  DESIGN = { w: 960, h: 540 };
/** Text and tone for the footer under the map: the one-glance read of what the arena is doing. */
export function mapStatus(m: MiniMap, boss: boolean): { text: string; tone: 'calm' | 'warn' | 'danger' | 'boss' | 'hazard' } {
  if (boss) return { text: 'BOSS', tone: 'boss' };
  if (m.hazards.some(h => !h.live && h.warn > 0)) return { text: 'HAZARD', tone: 'hazard' };
  if (m.near >= 16) return { text: 'OVERRUN', tone: 'danger' };
  if (m.near >= 7) return { text: 'SWARM', tone: 'danger' };
  if (m.eliteNear) return { text: 'ELITE', tone: 'warn' };
  if (m.near >= 1) return { text: 'CONTACT', tone: 'warn' };
  return { text: 'CLEAR', tone: 'calm' };
}
/** Per-arena cartography: glass (deep, mid), obstacle body / top plane, hazard lane tint, perimeter ink. Every shipped arena is listed; unknown arenas get the neutral sheet. */
interface Sheet {
  deep: string;
  mid: string;
  body: string;
  top: string;
  lane: string;
  ink: string;
}
const SHEETS: Record<string, Sheet> = {
  gloam: { deep: '#061018', mid: '#0d2230', body: '#2b4655', top: '#5f8796', lane: 'rgba(95,216,220,.10)', ink: 'rgba(120,214,220,.42)' },
  ashen: { deep: '#0d0906', mid: '#22170e', body: '#4a3523', top: '#8c6a47', lane: 'rgba(241,182,111,.09)', ink: 'rgba(232,176,112,.42)' },
  aetherfall: {
    deep: '#0c0b06',
    mid: '#231f12',
    body: '#4a4430',
    top: '#a99a66',
    lane: 'rgba(244,215,138,.10)',
    ink: 'rgba(244,215,138,.40)',
  },
  paradox: {
    deep: '#05030f',
    mid: '#151032',
    body: '#33295f',
    top: '#7466c4',
    lane: 'rgba(111,227,225,.10)',
    ink: 'rgba(130,120,235,.45)',
  },
  seam: { deep: '#05040e', mid: '#17182e', body: '#3a3552', top: '#b89a52', lane: 'rgba(216,180,90,.10)', ink: 'rgba(216,180,90,.42)' },
  archive: {
    deep: '#02050c',
    mid: '#0f1a2c',
    body: '#2a3a55',
    top: '#7fa8d8',
    lane: 'rgba(127,168,216,.10)',
    ink: 'rgba(160,196,236,.40)',
  },
};
const NEUTRAL: Sheet = {
  deep: '#05080c',
  mid: '#121b24',
  body: '#2c3a46',
  top: '#7d93a3',
  lane: 'rgba(180,200,215,.08)',
  ink: 'rgba(180,200,215,.36)',
};
const mapSheet = (arena: string) => SHEETS[arena] ?? NEUTRAL;
const LF_COL = ['#c58bff', '#ff7aa8', '#ffc24a', '#ff6a5a', '#5fe8e0', '#fff0b0'];
type Icons = Record<'boss', HTMLImageElement>;
const loadIcons = (onLoad: () => void): Icons => {
  const im = new Image();
  im.onload = onLoad;
  im.src = `${import.meta.env.BASE_URL}ui/map/boss.png`;
  return { boss: im };
};
const tinted = (src: HTMLImageElement, color: string, size: number) => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.drawImage(src, 0, 0, size, size);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, size, size);
  return c;
};
const ready = (im: HTMLImageElement) => im.complete && im.naturalWidth > 0;
/** world -> canvas: one uniform scale and a centring offset, shared by terrain, actors, hazards, events and the view frame */
export interface Fit {
  k: number;
  ox: number;
  oy: number;
  px: number;
}
export const fitMap = (cw: number, ch: number): Fit => {
  const k = Math.min(cw / W, ch / H);
  return { k, ox: (cw - W * k) / 2, oy: (ch - H * k) / 2, px: Math.max(1.25, Math.min(cw, (ch * W) / H) / 135) };
};

/** Static cartography for one arena at one canvas size: matte glass, perimeter ticks, faint hazard lanes, depth-styled obstacles. Drawn once into a cached canvas. */
function drawTerrain(ctx: CanvasRenderingContext2D, cw: number, ch: number, arena: string) {
  const def = ARENAS[arena as keyof typeof ARENAS] ?? ARENAS.gloam,
    sh = mapSheet(arena),
    { k, ox, oy, px } = fitMap(cw, ch);
  const toX = (x: number) => ox + x * k,
    toY = (y: number) => oy + y * k;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.setLineDash([]);
  ctx.clearRect(0, 0, cw, ch);
  const g = ctx.createRadialGradient(cw * 0.46, ch * 0.42, 0, cw / 2, ch / 2, Math.max(cw, ch) * 0.72);
  g.addColorStop(0, sh.mid);
  g.addColorStop(1, sh.deep);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);
  // playable floor: the inset rectangle a touch lighter than the outer margin, with fine perimeter ticks every 200 world px
  const L = toX(def.inset),
    T = toY(def.inset),
    R = toX(W - def.inset),
    B = toY(H - def.inset);
  ctx.fillStyle = 'rgba(255,255,255,.025)';
  ctx.fillRect(L, T, R - L, B - T);
  ctx.strokeStyle = sh.ink;
  ctx.lineWidth = Math.max(1, px * 0.6);
  ctx.strokeRect(L + 0.5, T + 0.5, R - L - 1, B - T - 1);
  ctx.beginPath();
  const tk = px * 1.8;
  for (let x = 200; x < W; x += 200) {
    ctx.moveTo(toX(x), T);
    ctx.lineTo(toX(x), T + tk);
    ctx.moveTo(toX(x), B);
    ctx.lineTo(toX(x), B - tk);
  }
  for (let y = 200; y < H; y += 200) {
    ctx.moveTo(L, toY(y));
    ctx.lineTo(L + tk, toY(y));
    ctx.moveTo(R, toY(y));
    ctx.lineTo(R - tk, toY(y));
  }
  ctx.stroke();
  // hazard geometry, faint: where it can strike
  const hz = def.hazard as { lanes?: { x: number; y: number; w: number; h: number }[]; radius?: number };
  if (hz.lanes) {
    ctx.fillStyle = sh.lane;
    for (const l of hz.lanes) ctx.fillRect(toX(l.x - l.w / 2), toY(l.y - l.h / 2), l.w * k, l.h * k);
  }
  if (hz.radius) {
    ctx.strokeStyle = sh.lane.replace(/[\d.]+\)$/, '.32)');
    ctx.lineWidth = px * 0.7;
    ctx.setLineDash([px * 2, px * 1.6]);
    for (const s of def.solids)
      if (s.prop === 'pylon') {
        const fp = PROP_FOOTPRINTS.pylon;
        ctx.beginPath();
        ctx.arc(toX(s.x + fp.w / 2), toY(s.y + fp.h / 2), hz.radius * k, 0, TAU);
        ctx.stroke();
      }
    ctx.setLineDash([]);
  }
  // obstacles with depth: a soft drop shadow, the body, then a lighter top plane
  const d = Math.max(1, px * 0.9);
  for (const s of def.solids) {
    const fp = PROP_FOOTPRINTS[s.prop as keyof typeof PROP_FOOTPRINTS];
    if (!fp) continue;
    const x = toX(s.x),
      y = toY(s.y),
      w = Math.max(2, fp.w * k),
      h = Math.max(2, fp.h * k);
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fillRect(x + d * 0.6, y + d, w, h);
    ctx.fillStyle = sh.body;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = sh.top;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x, y, w, Math.max(1, Math.min(h * 0.38, d * 1.4)));
    ctx.globalAlpha = 1;
  }
}

/** The live layer over the cached terrain: hazards, the view vicinity, foes, elites, bosses, Living Fractures events, partner and player.
 *  `still` freezes ornamental pulses (Reduced Effects / reduced motion); live positions always update. */
export function drawMarkers(
  ctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  m: MiniMap,
  t: number,
  icons: Icons,
  cache: Map<string, HTMLCanvasElement>,
  view: { w: number; h: number },
  still = false,
) {
  const { k, ox, oy, px } = fitMap(cw, ch),
    toX = (x: number) => ox + x * k,
    toY = (y: number) => oy + y * k,
    pulse = still ? 0.6 : 0.5 + 0.5 * Math.sin(t * 4);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.setLineDash([]);
  ctx.clearRect(0, 0, cw, ch);
  // live hazards: warning = hatched outline that fills with the charge; live = solid hot fill (shape + fill, never hue alone)
  for (const h of m.hazards) {
    ctx.lineWidth = px * 0.9;
    const path = () => {
      ctx.beginPath();
      if (h.shape === 'rect') ctx.rect(toX(h.x - h.w / 2), toY(h.y - h.h / 2), h.w * k, h.h * k);
      else ctx.arc(toX(h.x), toY(h.y), h.r * k, 0, TAU);
    };
    if (h.live) {
      path();
      ctx.fillStyle = 'rgba(255,112,84,.78)';
      ctx.fill();
      ctx.strokeStyle = '#ffe9d2';
      ctx.stroke();
    } else {
      path();
      ctx.fillStyle = `rgba(255,190,90,${0.1 + 0.32 * h.warn})`;
      ctx.fill();
      ctx.setLineDash([px * 1.6, px * 1.2]);
      ctx.strokeStyle = 'rgba(255,214,130,.9)';
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // the camera's vicinity (the design view fitted to this window's aspect): four corner brackets, not a hard box
  const vw = view.w * k,
    vh = view.h * k,
    vx = Math.min(Math.max(toX(m.px) - vw / 2, ox), ox + W * k - vw),
    vy = Math.min(Math.max(toY(m.py) - vh / 2, oy), oy + H * k - vh),
    c = Math.min(vw, vh) * 0.16;
  ctx.strokeStyle = 'rgba(225,238,245,.34)';
  ctx.lineWidth = Math.max(1, px * 0.7);
  ctx.beginPath();
  for (const [x, y, sx, sy] of [
    [vx, vy, 1, 1],
    [vx + vw, vy, -1, 1],
    [vx, vy + vh, 1, -1],
    [vx + vw, vy + vh, -1, -1],
  ] as const) {
    ctx.moveTo(x + sx * c, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + sy * c);
  }
  ctx.stroke();
  // ordinary foes: small solid dots with a dark outline (crowds stay countable, no bloom merging them); casters violet
  const f = m.foes;
  ctx.lineWidth = Math.max(1, px * 0.5);
  ctx.strokeStyle = 'rgba(10,4,8,.85)';
  for (let i = 0; i < f.length; i += 3) {
    const kind = f[i + 2];
    if (kind >= 2) continue;
    const near = Math.hypot(f[i] - m.px, f[i + 1] - m.py) < 380,
      r = px * (near ? 1.35 : 1.05);
    ctx.fillStyle = kind === 1 ? (near ? '#d49cff' : '#9f6fd0') : near ? '#ff6f7c' : '#c85360';
    ctx.beginPath();
    ctx.arc(toX(f[i]), toY(f[i + 1]), r, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  // elites: amber diamond with a dark keyline
  for (let i = 0; i < f.length; i += 3) {
    if (f[i + 2] !== 2) continue;
    const x = toX(f[i]),
      y = toY(f[i + 1]),
      r = px * 3.1;
    ctx.fillStyle = '#ffcf7a';
    ctx.strokeStyle = '#1e1003';
    ctx.lineWidth = px * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // bosses: a dark disc, a red ring and the skull glyph; one slow outer ring (static when still)
  for (let i = 0; i < f.length; i += 3) {
    if (f[i + 2] !== 3) continue;
    const x = toX(f[i]),
      y = toY(f[i + 1]),
      s = Math.round(px * 10);
    ctx.strokeStyle = `rgba(255,86,96,${0.3 + 0.35 * pulse})`;
    ctx.lineWidth = px;
    ctx.beginPath();
    ctx.arc(x, y, px * 8.2, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(34,5,10,.92)';
    ctx.beginPath();
    ctx.arc(x, y, px * 5.6, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#ff5a64';
    ctx.lineWidth = px * 1.1;
    ctx.stroke();
    const key = `boss${s}`;
    let img = cache.get(key);
    if (!img && ready(icons.boss)) {
      img = tinted(icons.boss, '#ffe9ea', s);
      cache.set(key, img);
    }
    if (img) ctx.drawImage(img, x - s / 2, y - s / 2);
  }
  // Living Fractures: each event a distinct shape; a hidden cache only a vague ping
  for (const e of m.lf ?? []) {
    const x = toX(e.x),
      y = toY(e.y),
      r = px * 3.8,
      col = LF_COL[e.k] ?? '#fff';
    ctx.lineWidth = px * 0.9;
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    if (e.h) {
      ctx.globalAlpha = 0.22 + 0.28 * pulse;
      ctx.beginPath();
      ctx.arc(x, y, px * 8, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
      continue;
    }
    ctx.globalAlpha = e.st === 0 ? 0.75 : 1;
    ctx.beginPath();
    if (e.k === 0) {
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.4, 0, TAU);
      ctx.fill();
    } else if (e.k === 1) {
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4,
          rr = i % 2 ? r * 0.45 : r * 1.1;
        ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    } else if (e.k === 2) {
      ctx.rect(x - r * 0.75, y - r * 0.75, r * 1.5, r * 1.5);
      ctx.fill();
    } else if (e.k === 3) {
      ctx.moveTo(x, y - r * 1.2);
      ctx.lineTo(x + r, y + r * 0.8);
      ctx.lineTo(x - r, y + r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    } else if (e.k === 4) {
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 - Math.PI / 2,
          rr = i % 2 ? r * 0.4 : r * 1.25;
        ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    }
    if (e.st > 0) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = px * 0.8;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.7, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.05, e.p));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // pointers: a sharp arrowhead inside a small ring; the player teal-white, the partner gold with a square keel and a "2"; a downed partner grey with a cross
  const pointer = (x: number, y: number, ax: number, ay: number, size: number, fill: string, ring: string) => {
    ctx.fillStyle = 'rgba(3,8,12,.78)';
    ctx.beginPath();
    ctx.arc(x, y, size * 1.15, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = ring;
    ctx.lineWidth = Math.max(1, px * 0.8);
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(ay, ax));
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(size * 0.95, 0);
    ctx.lineTo(-size * 0.6, size * 0.62);
    ctx.lineTo(-size * 0.28, 0);
    ctx.lineTo(-size * 0.6, -size * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  const a = m.ally;
  if (a) {
    const x = toX(a.x),
      y = toY(a.y),
      s = px * 3.4;
    if (a.down) {
      ctx.fillStyle = 'rgba(3,8,12,.78)';
      ctx.fillRect(x - s, y - s, s * 2, s * 2);
      ctx.strokeStyle = '#9aa0a8';
      ctx.lineWidth = px * 0.8;
      ctx.strokeRect(x - s, y - s, s * 2, s * 2);
      ctx.beginPath();
      ctx.moveTo(x - s * 0.55, y - s * 0.55);
      ctx.lineTo(x + s * 0.55, y + s * 0.55);
      ctx.moveTo(x + s * 0.55, y - s * 0.55);
      ctx.lineTo(x - s * 0.55, y + s * 0.55);
      ctx.stroke();
    } else pointer(x, y, a.ax, a.ay, s, '#ffd488', 'rgba(255,212,136,.85)');
    ctx.fillStyle = a.down ? '#9aa0a8' : '#ffe2a8';
    ctx.font = `700 ${Math.round(px * 5.2)}px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('2', x, y - s * 1.3);
  }
  const ppx = toX(m.px),
    ppy = toY(m.py),
    glow = ctx.createRadialGradient(ppx, ppy, 0, ppx, ppy, px * 8);
  glow.addColorStop(0, 'rgba(130,240,245,.32)');
  glow.addColorStop(1, 'rgba(130,240,245,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(ppx - px * 8, ppy - px * 8, px * 16, px * 16);
  pointer(ppx, ppy, m.ax, m.ay, px * 3.9, '#eaffff', 'rgba(120,236,240,.95)');
}

const viewFor = (w: number, h: number) => {
  const z = Math.min(w / DESIGN.w, h / DESIGN.h);
  return { w: w / z, h: h / z };
};

export function Minimap({ map, boss, reduced = false }: { map: MiniMap; boss: boolean; reduced?: boolean }) {
  const terrainRef = useRef<HTMLCanvasElement>(null),
    liveRef = useRef<HTMLCanvasElement>(null),
    icons = useRef<Icons | null>(null),
    cache = useRef(new Map<string, HTMLCanvasElement>());
  const terrainKey = useRef(''),
    [, setIconTick] = useState(0);
  useEffect(() => {
    icons.current ??= loadIcons(() => setIconTick(n => n + 1));
  }, []);
  useEffect(() => {
    const tc = terrainRef.current,
      lc = liveRef.current;
    if (!tc || !lc || !icons.current) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1),
      cw = Math.round(lc.clientWidth * dpr),
      ch = Math.round(lc.clientHeight * dpr);
    if (cw < 8 || ch < 8) return;
    if (lc.width !== cw || lc.height !== ch) {
      lc.width = tc.width = cw;
      lc.height = tc.height = ch;
      cache.current.clear();
      terrainKey.current = '';
    }
    const tk = `${map.arena}:${cw}x${ch}`;
    if (terrainKey.current !== tk) {
      const g = tc.getContext('2d');
      if (g) {
        drawTerrain(g, cw, ch, map.arena);
        terrainKey.current = tk;
      }
    }
    const g = lc.getContext('2d');
    if (g)
      drawMarkers(
        g,
        cw,
        ch,
        map,
        performance.now() / 1000,
        icons.current,
        cache.current,
        viewFor(window.innerWidth, window.innerHeight),
        reduced || systemReducedMotion(),
      );
  });
  const st = mapStatus(map, boss);
  return (
    <div
      className={`hud-panel hud-map atlas tone-${st.tone} ${reduced ? 'still' : ''}`}
      data-testid="minimap"
      data-arena={map.arena}
      role="img"
      aria-label={`Minimap. Status ${st.text}. ${map.near} enemies nearby.`}
    >
      <div className="atlas-glass">
        <canvas ref={terrainRef} className="map-terrain" aria-hidden="true" />
        <canvas ref={liveRef} className="map-canvas" aria-hidden="true" />
      </div>
      <div className="map-foot">
        <i key={st.text} className="map-led" aria-hidden="true" />
        <b key={`b${st.text}`}>{st.text}</b>
        {map.near > 0 && (
          <span>
            {map.near}
            <small>near</small>
          </span>
        )}
      </div>
    </div>
  );
}
