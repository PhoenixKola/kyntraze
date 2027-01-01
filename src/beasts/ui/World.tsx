/** Exploration screen: the zone illustration with a keeper who walks the traced paths (WASD or arrows, or click to walk), interaction prompts, wild patches and zone exits. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTouch } from '../../ui/touch';
import type { Journal } from '../core/progress';
import { ZONE_BY_ID } from '../content/campaign';
import { OPPONENT_BY_ID } from '../content/opponents';
import { MAP_H, MAP_W, buildGrid, depthScale, dist, findPath, inAny, slide, type Pt } from '../world/walk';
import type { Area, Spot } from '../world/areas';
import { AFF_COLOR, CreatureImg, Icon, bArt, creatureUrl } from './kit';
import { fieldOf } from '../world/roam';
import { Roamers, placeRoamers, type RoamEls } from './Roamers';
import type { Roam } from './root/useRoam';
import { exitToward, type Goal } from './goal';
import { zoneOpen } from '../core/session';
import { MOOD_OF } from './battleDisplay';
import { Rng, hash32 } from '../core/rng';
import { maxHp } from '../core/stats';
import { SPECIES_BY_ID } from '../content/species';
import { sfx } from '../presentation/audio';

const SPEED = 330,
  REACH = 78,
  /** a sneaking keeper walks at less than half the pace */ SNEAK = 0.45;
export interface WorldProps {
  journal: Journal;
  area: Area;
  spotVisible: (s: Spot) => boolean;
  spotDone: (s: Spot) => boolean;
  roam: Roam;
  onSpot: (s: Spot) => void;
  onExit: (to: Area['exits'][number]) => void;
  onMove: (p: Pt, steps: number) => void;
  paused: boolean;
  start: Pt;
  goal: Goal;
}
/** the map is drawn a little larger than the screen, so it always fills it and the view travels with the keeper */
const ZOOM = 1.05,
  EDGE = { x: 0.027, top: 0.036, bottom: 0.024 };
type Emblem = 'shop' | 'heart' | 'sign' | 'academy' | 'crest' | 'sigil' | 'parcel' | 'spark';
const EMBLEM: Partial<Record<Spot['kind'], Emblem>> = {
  shop: 'shop',
  sanctuary: 'heart',
  sign: 'sign',
  academy: 'academy',
  guardian: 'crest',
  trial: 'sigil',
  secret: 'spark',
  seal: 'crest',
  quest: 'parcel',
};
/** who stands at a marker: a person's portrait, a guardian or an echo as itself, otherwise a painted emblem */
function faceOf(s: Spot): { url: string; beast?: boolean } | null {
  if (s.kind === 'shop' || s.kind === 'sanctuary' || s.kind === 'academy') return null;
  const o = s.opponent ? OPPONENT_BY_ID[s.opponent] : undefined;
  if (o && (s.kind === 'guardian' || s.kind === 'trial')) return { url: creatureUrl(o.team[o.team.length - 1].species), beast: true };
  return s.portrait ? { url: bArt(`npc/${s.portrait}.webp`) } : null;
}
const FIGHT = new Set(['trainer', 'rival', 'rematch']);
export function World({ journal, area, spotVisible, spotDone, roam, onSpot, onExit, onMove, paused, start, goal }: WorldProps) {
  const [pos, setPos] = useState<Pt>(start),
    [face, setFace] = useState<1 | -1>(1),
    [walking, setWalking] = useState(false),
    [hint, setHint] = useState<Spot | null>(null),
    [msg, setMsg] = useState('');
  const touch = useTouch();
  const keys = useRef(new Set<string>()),
    path = useRef<Pt[]>([]),
    p = useRef<Pt>(start),
    steps = useRef(0),
    pausedRef = useRef(paused),
    exiting = useRef(false),
    els = useRef<RoamEls>(new Map()),
    dir = useRef(0),
    [held, setHeld] = useState(false),
    [quiet, setQuiet] = useState(false),
    [, redraw] = useState(0),
    last = useRef(0);
  pausedRef.current = paused;
  const sneaking = held || quiet,
    sneakRef = useRef(sneaking),
    pace = useRef(1);
  sneakRef.current = sneaking;
  pace.current = fieldOf(journal.team).fleet ? 1.12 : 1;
  const grid = useMemo(() => buildGrid(area.walk), [area]);
  const spots = useMemo(() => area.spots.filter(spotVisible), [area, spotVisible]);
  const reduced = journal.options.reducedMotion;
  const wrapRef = useRef<HTMLDivElement>(null),
    mapEl = useRef<HTMLDivElement>(null),
    cam = useRef<Pt | null>(null),
    [view, setView] = useState({ w: 0, h: 0 });
  const scale = Math.max(view.w / (MAP_W * (1 - 2 * EDGE.x)), view.h / (MAP_H * (1 - EDGE.top - EDGE.bottom))) * ZOOM,
    beacon = useRef<HTMLDivElement>(null),
    target = useRef<Pt | null>(null);
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const read = () => setView({ w: el.clientWidth, h: el.clientHeight });
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const aim = useCallback(
    (k: number) => {
      if (!mapEl.current || !scale) return;
      const w = MAP_W * scale,
        h = MAP_H * scale,
        clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
      const t = {
          x: clamp(p.current.x * scale - view.w / 2, w * EDGE.x, w * (1 - EDGE.x) - view.w),
          y: clamp(p.current.y * scale - view.h * 0.56, h * EDGE.top, h * (1 - EDGE.bottom) - view.h),
        },
        c = cam.current ?? t;
      cam.current = { x: c.x + (t.x - c.x) * k, y: c.y + (t.y - c.y) * k };
      mapEl.current.style.transform = `translate3d(${-cam.current.x}px, ${-cam.current.y}px, 0)`;
      const b = beacon.current,
        g = target.current;
      if (!b) return;
      if (!g) {
        b.style.opacity = '0';
        return;
      }
      const x = g.x * scale - cam.current.x,
        y = g.y * scale - cam.current.y,
        m = view.h * 0.09,
        inside = x > m && x < view.w - m && y > view.h * 0.15 && y < view.h - 4;
      b.style.opacity = inside ? '0' : '1';
      if (inside) return;
      const bx = clamp(x, m, view.w - m),
        by = clamp(y, view.h * 0.2, bx < view.w * 0.32 ? view.h * 0.78 : view.h - m);
      b.style.transform = `translate(${bx}px, ${by}px) rotate(${Math.atan2(y - by, x - bx)}rad)`;
    },
    [scale, view],
  );
  const aimRef = useRef(aim);
  aimRef.current = aim;
  useLayoutEffect(() => {
    cam.current = null;
    aim(1);
  }, [aim, area, start]);
  const nextExit = useMemo(
    () => (goal.zone && goal.zone !== area.zone ? exitToward(journal, area.zone, goal.zone) : null),
    [journal, area, goal.zone],
  );
  target.current =
    (goal.zone === area.zone
      ? spots.find(s => s.opponent !== undefined && s.opponent === goal.opponent)?.at
      : area.exits.find(e => e.id === nextExit)?.at) ?? null;
  const glints = useMemo(() => {
    const g = new Rng(hash32(7, area.zone.length, area.spawn.x)),
      l: Pt[] = [];
    for (const poly of area.grass) {
      const xs = poly.map(q => q.x),
        ys = poly.map(q => q.y),
        x0 = Math.min(...xs),
        y0 = Math.min(...ys);
      let n = 0;
      for (let k = 0; k < 90 && n < 9; k++) {
        const q = { x: x0 + g.next() * (Math.max(...xs) - x0), y: y0 + g.next() * (Math.max(...ys) - y0) };
        if (inAny(q, [poly])) {
          l.push(q);
          n++;
        }
      }
    }
    return l;
  }, [area]);
  const near = useCallback(
    (pt: Pt) => {
      let best: Spot | null = null,
        bd = REACH;
      for (const s of spots) {
        if (spotDone(s) && s.kind !== 'sanctuary' && s.kind !== 'shop') continue;
        const d = dist(pt, s.at);
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
      return best;
    },
    [spots, spotDone],
  );
  useEffect(() => {
    p.current = start;
    setPos(start);
    path.current = [];
    exiting.current = false;
  }, [area, start]);
  useEffect(() => {
    const dn = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
        keys.current.add(k);
        path.current = [];
        if (k.startsWith('arrow')) e.preventDefault();
      }
      if (k === 'shift') setHeld(true);
      if (k === 'c' && !e.repeat && !e.ctrlKey && !e.metaKey && !pausedRef.current) setQuiet(q => !q);
      if ((k === 'e' || k === 'enter' || k === ' ') && !pausedRef.current && !(e.target instanceof HTMLButtonElement && k !== 'e')) {
        const s = near(p.current);
        if (s) {
          e.preventDefault();
          onSpot(s);
        }
      }
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.key.toLowerCase());
      if (e.key === 'Shift') setHeld(false);
    };
    const blur = () => {
      keys.current.clear();
      setHeld(false);
    };
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', dn);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [near, onSpot]);
  useEffect(() => {
    let raf = 0;
    last.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last.current) / 1000);
      last.current = now;
      aimRef.current(reduced ? 1 : 1 - Math.exp(-dt * 6));
      let dx = 0,
        dy = 0;
      const k = keys.current;
      if (!pausedRef.current && !exiting.current) {
        if (k.has('arrowleft') || k.has('a')) dx -= 1;
        if (k.has('arrowright') || k.has('d')) dx += 1;
        if (k.has('arrowup') || k.has('w')) dy -= 1;
        if (k.has('arrowdown') || k.has('s')) dy += 1;
        let following = false;
        if (!dx && !dy && path.current.length) {
          following = true;
          const t = path.current[0],
            d = dist(p.current, t);
          if (d < 7) path.current.shift();
          else {
            dx = (t.x - p.current.x) / d;
            dy = (t.y - p.current.y) / d;
          }
        }
        if (dx || dy) {
          const l = Math.hypot(dx, dy),
            sc = depthScale(p.current.y, 1.1, 0.85);
          const step = SPEED * dt * sc * (sneakRef.current ? SNEAK : pace.current);
          const np = slide(p.current, (dx / l) * step, (dy / l) * step * 0.8, area.walk);
          const moved = dist(np, p.current);
          if (moved > 0.01) {
            dir.current = Math.atan2(np.y - p.current.y, np.x - p.current.x);
            p.current = np;
            steps.current += moved;
            if (dx) setFace(dx > 0 ? 1 : -1);
            setPos(np);
            setWalking(true);
            onMove(np, moved);
            const ex = area.exits.find(e => dist(np, e.at) < 46);
            if (ex) {
              exiting.current = true;
              onExit(ex);
            }
            const s = near(np);
            setHint(h => (h?.id === s?.id ? h : s));
          } else if (following) path.current.shift();
          else if (!dx && !dy) setWalking(false);
          else {
            setWalking(false);
            path.current = [];
          }
        } else setWalking(w => (w ? false : w));
        if (!exiting.current) {
          const fresh = roam.step(dt, { at: p.current, dir: dir.current, sneaking: sneakRef.current, moving: !!(dx || dy) });
          placeRoamers(roam.list(), els.current, p.current, sneakRef.current);
          if (fresh) redraw(n => n + 1);
        }
      } else setWalking(false);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [area, near, onExit, onMove, roam, reduced]);
  useLayoutEffect(() => {
    roam.enter(start);
    redraw(n => n + 1);
  }, [roam, area, start]);
  useLayoutEffect(() => {
    placeRoamers(roam.list(), els.current, p.current, sneakRef.current);
  });
  // the roster panel steps aside while the keeper walks beneath it
  const stripRef = useRef<HTMLElement | null>(null),
    keeperRef = useRef<HTMLDivElement | null>(null),
    [under, setUnder] = useState(false);
  useLayoutEffect(() => {
    const s = stripRef.current?.getBoundingClientRect(),
      k = keeperRef.current?.getBoundingClientRect();
    if (!s || !k) return;
    const hit = k.right > s.left - 8 && k.left < s.right + 8 && k.bottom > s.top - 8 && k.top < s.bottom + 8;
    setUnder(u => (u === hit ? u : hit));
  }, [pos]);
  const click = (e: React.MouseEvent<HTMLDivElement>) => {
    if (pausedRef.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = { x: ((e.clientX - r.left) / r.width) * MAP_W, y: ((e.clientY - r.top) / r.height) * MAP_H };
    const s = spots.find(x => dist(x.at, t) < 54 && !(spotDone(x) && x.kind !== 'sanctuary' && x.kind !== 'shop'));
    if (s) {
      if (dist(p.current, s.at) < REACH + 30) onSpot(s);
      else {
        path.current = findPath(grid, p.current, s.at);
        sfx('ui');
      }
      return;
    }
    if (!inAny(t, area.walk)) {
      setMsg('That way is blocked.');
      setTimeout(() => setMsg(''), 1100);
    }
    path.current = findPath(grid, p.current, t);
    sfx('ui');
  };
  const sc = depthScale(pos.y, 1.1, 0.8),
    z = ZONE_BY_ID[area.zone],
    lead = journal.team.find(c => c.hp > 0) ?? journal.team[0],
    exitAtLeft = area.exits.some(e => e.at.x < MAP_W * 0.35 && e.at.y > MAP_H * 0.85);
  const arrow = (at: Pt) => {
    const l = at.x,
      rr = MAP_W - at.x,
      t = at.y,
      b = MAP_H - at.y,
      m = Math.min(l, rr, t, b);
    return m === b ? 90 : m === t ? -90 : m === l ? 180 : 0;
  };
  return (
    <div className="bs-world-wrap" data-testid="bs-world" data-zone={area.zone} ref={wrapRef}>
      <div
        className="bs-map"
        ref={mapEl}
        onClick={click}
        style={{ width: MAP_W * scale, height: MAP_H * scale }}
        role="application"
        aria-label={`${z.name} map. Walk with WASD or the arrow keys, or click a place to walk there.`}
      >
        <img src={bArt(`zone/${area.zone}.webp`)} alt="" draggable={false} />
        <div className="bs-grass" aria-hidden>
          {glints.map((g, i) => (
            <i key={i} style={{ left: `${(g.x / MAP_W) * 100}%`, top: `${(g.y / MAP_H) * 100}%`, animationDelay: `${-(i * 0.73) % 4}s` }} />
          ))}
        </div>
        <Roamers roam={roam} journal={journal} els={els} />
        {spots.map(s => {
          const done = spotDone(s) && s.kind !== 'sanctuary' && s.kind !== 'shop',
            face = faceOf(s),
            em = EMBLEM[s.kind] ?? 'sign',
            here = goal.opponent !== undefined && s.opponent === goal.opponent;
          return (
            <button
              key={s.id}
              type="button"
              className={`bs-spot k-${s.kind} ${face ? 'face' : 'emblem'} ${done ? 'done' : ''} ${hint?.id === s.id ? 'near' : ''} ${here ? 'goal' : ''}`}
              style={{ left: `${(s.at.x / MAP_W) * 100}%`, top: `${(s.at.y / MAP_H) * 100}%`, zIndex: 10 + Math.round(s.at.y / 20) }}
              aria-label={s.label}
              data-testid={`spot-${s.id}`}
              tabIndex={-1}
              onClick={e => {
                e.stopPropagation();
                if (dist(p.current, s.at) < REACH + 30) onSpot(s);
                else path.current = findPath(grid, p.current, s.at);
              }}
            >
              <span className={`bs-pin ${face?.beast ? 'beast' : ''}`}>
                <img src={face?.url ?? bArt(`ui/mark_${em}.webp`)} alt="" draggable={false} />
              </span>
              {face && !face.beast && (
                <span className="bs-pin-b">
                  {done ? '✓' : FIGHT.has(s.kind) ? <Icon n="swords" size={13} /> : s.kind === 'quest' ? '!' : <Icon n="talk" size={12} />}
                </span>
              )}
              <span className="bs-tip" aria-hidden>
                {s.label}
              </span>
            </button>
          );
        })}
        {area.exits.map(ex => {
          const open = zoneOpen(journal, ex.to).open;
          return (
            <div
              key={ex.id}
              onClick={e => {
                e.stopPropagation();
                if (!pausedRef.current) {
                  path.current = findPath(grid, p.current, ex.at);
                  sfx('ui');
                }
              }}
              className={`bs-exit ${open ? '' : 'shut'} ${ex.id === nextExit ? 'goal' : ''}`}
              style={{
                left: `${Math.max(10, Math.min(90, (ex.at.x / MAP_W) * 100))}%`,
                top: `${Math.max(16, Math.min(93, (ex.at.y / MAP_H) * 100))}%`,
              }}
              aria-hidden
            >
              <i style={{ rotate: `${arrow(ex.at)}deg` }} />
              <span>
                {!open && <Icon n="lock" size={13} />}
                {ex.label}
              </span>
            </div>
          );
        })}
        <div
          ref={keeperRef}
          className={`bs-keeper look-${journal.keeper.look} ${walking ? 'walk' : ''} ${sneaking ? 'sneak' : ''} ${reduced ? 'still' : ''}`}
          style={{
            left: `${(pos.x / MAP_W) * 100}%`,
            top: `${(pos.y / MAP_H) * 100}%`,
            zIndex: 11 + Math.round(pos.y / 20),
            ['--k' as string]: sc,
          }}
          data-testid="bs-keeper"
          data-x={Math.round(pos.x)}
          data-y={Math.round(pos.y)}
        >
          <i className="bs-kshadow" />
          {lead && (
            <CreatureImg
              id={lead.species}
              rare={lead.rare}
              className={`bs-follow ${face === 1 ? '' : 'flip'}`}
              facing={face === 1 ? 'right' : 'left'}
            />
          )}
          <img src={bArt(`npc/keeper${journal.keeper.look}.webp`)} alt="" draggable={false} style={{ transform: `scaleX(${face})` }} />
        </div>
      </div>
      <div className={`bs-air a-${MOOD_OF[area.zone]}`} aria-hidden>
        {Array.from({ length: 16 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 61.8) % 100}%`,
              animationDelay: `${-i * 1.7}s`,
              animationDuration: `${13 + (i % 5) * 3}s`,
              ['--z' as string]: `${0.35 + (i % 4) * 0.16}em`,
            }}
          />
        ))}
      </div>
      <div className="bs-beacon" ref={beacon} aria-hidden>
        <i />
      </div>
      {hint && !paused && (
        <div className="bs-prompt" role="status" data-testid="bs-prompt">
          <kbd>E</kbd>
          {touch ? (
            <button
              type="button"
              onClick={() => {
                const s = near(p.current);
                if (s) onSpot(s);
              }}
            >
              <b>{hint.label}</b>
            </button>
          ) : (
            <span>{hint.label}</span>
          )}
        </div>
      )}
      {!paused && (
        <button
          type="button"
          className={`bs-sneak ${exitAtLeft ? 'right' : ''} ${sneaking ? 'on' : ''}`}
          aria-pressed={quiet}
          onClick={() => setQuiet(q => !q)}
          title="Sneaking is slow and quiet. Come from behind to surprise a creature. Hold Shift, or press C to keep it on."
          data-testid="bs-sneak"
        >
          <b>Sneak</b> <kbd>Shift</kbd>
        </button>
      )}
      {msg && (
        <div className="bs-toast-mini" role="status">
          {msg}
        </div>
      )}
      <aside
        ref={stripRef}
        className={`bs-team-strip ${exitAtLeft ? 'right' : ''} ${under ? 'yield' : ''} ${paused ? 'away' : ''}`}
        aria-label="Team"
        data-testid="bs-team-strip"
      >
        {journal.team.map((c, i) => {
          const mh = maxHp(c),
            k = Math.max(0, c.hp / mh);
          return (
            <div
              role="group"
              key={c.uid}
              className={`${c.hp <= 0 ? 'down' : ''} ${i === 0 ? 'lead' : ''}`}
              style={{
                ['--p' as string]: k,
                ['--hp' as string]: k > 0.5 ? '#6fd24e' : k > 0.2 ? '#f0b03a' : '#e8503a',
                ['--ac' as string]: AFF_COLOR[SPECIES_BY_ID[c.species].aff],
              }}
              aria-label={`${c.nick || SPECIES_BY_ID[c.species].name}, level ${c.level}, ${c.hp} of ${mh} health`}
            >
              <span className="bs-ts-img">
                <CreatureImg id={c.species} rare={c.rare} />
              </span>
              <em>{c.level}</em>
            </div>
          );
        })}
      </aside>
    </div>
  );
}
