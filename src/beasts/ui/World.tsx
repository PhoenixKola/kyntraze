/** Exploration screen: the zone illustration with a keeper who walks the traced paths (WASD or arrows, or click to walk), interaction prompts, wild patches and zone exits. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Journal } from '../core/progress';
import { ZONE_BY_ID } from '../content/campaign';
import { MAP_H, MAP_W, buildGrid, depthScale, dist, findPath, inAny, slide, type Pt } from '../world/walk';
import type { Area, Spot } from '../world/areas';
import { Bar, Icon, bArt, creatureUrl, type IconId } from './kit';
import { maxHp } from '../core/stats';
import { SPECIES_BY_ID } from '../content/species';
import { sfx } from '../presentation/audio';

const SPEED = 330, REACH = 78, WILD_STEPS = 56;
export interface WorldProps { journal: Journal; area: Area; spotVisible: (s: Spot) => boolean; spotDone: (s: Spot) => boolean; onWild: () => void; onSpot: (s: Spot) => void; onExit: (to: Area['exits'][number]) => void; onMove: (p: Pt, steps: number) => void; paused: boolean; start: Pt; mapRef?: (e: HTMLElement | null) => void }
const SPOT_ICON: Record<string, IconId> = { trainer: 'swords', guardian: 'sigil', rival: 'swords', trial: 'sigil', rematch: 'swords', talk: 'talk', sanctuary: 'heart', shop: 'bag', academy: 'quill', sign: 'pin', quest: 'bang', secret: 'ask', seal: 'sigil' };

export function World({ journal, area, spotVisible, spotDone, onWild, onSpot, onExit, onMove, paused, start, mapRef }: WorldProps) {
  const [pos, setPos] = useState<Pt>(start), [face, setFace] = useState<1 | -1>(1), [walking, setWalking] = useState(false), [hint, setHint] = useState<Spot | null>(null), [msg, setMsg] = useState('');
  const keys = useRef(new Set<string>()), path = useRef<Pt[]>([]), p = useRef<Pt>(start), steps = useRef(0), sinceWild = useRef(0), pausedRef = useRef(paused), exiting = useRef(false), last = useRef(0);
  pausedRef.current = paused; const grid = useMemo(() => buildGrid(area.walk), [area]); const spots = useMemo(() => area.spots.filter(spotVisible), [area, spotVisible]);
  const reduced = journal.options.reducedMotion; const hasPad = useRef(false);
  const near = useCallback((pt: Pt) => { let best: Spot | null = null, bd = REACH; for (const s of spots) { if (spotDone(s) && s.kind !== 'sanctuary' && s.kind !== 'shop') continue; const d = dist(pt, s.at); if (d < bd) { bd = d; best = s; } } return best; }, [spots, spotDone]);
  useEffect(() => { p.current = start; setPos(start); path.current = []; exiting.current = false; }, [area, start]);
  useEffect(() => {
    const dn = (e: KeyboardEvent) => { if (e.target instanceof HTMLElement && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { keys.current.add(k); path.current = []; if (k.startsWith('arrow')) e.preventDefault(); }
      if ((k === 'e' || k === 'enter' || k === ' ') && !pausedRef.current && !(e.target instanceof HTMLButtonElement && k !== 'e')) { const s = near(p.current); if (s) { e.preventDefault(); onSpot(s); } } };
    const up = (e: KeyboardEvent) => { keys.current.delete(e.key.toLowerCase()); }; const blur = () => keys.current.clear();
    window.addEventListener('keydown', dn); window.addEventListener('keyup', up); window.addEventListener('blur', blur); return () => { window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [near, onSpot]);
  useEffect(() => {
    let raf = 0; last.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last.current) / 1000); last.current = now; let dx = 0, dy = 0; const k = keys.current;
      if (!pausedRef.current && !exiting.current) {
        if (k.has('arrowleft') || k.has('a')) dx -= 1; if (k.has('arrowright') || k.has('d')) dx += 1; if (k.has('arrowup') || k.has('w')) dy -= 1; if (k.has('arrowdown') || k.has('s')) dy += 1;
        let following = false;
        if (!dx && !dy && path.current.length) { following = true; const t = path.current[0], d = dist(p.current, t); if (d < 7) path.current.shift(); else { dx = (t.x - p.current.x) / d; dy = (t.y - p.current.y) / d; } }
        if (dx || dy) {
          const l = Math.hypot(dx, dy), sc = depthScale(p.current.y, 1.1, 0.85); const step = SPEED * dt * sc; const np = slide(p.current, (dx / l) * step, (dy / l) * step * 0.8, area.walk);
          const moved = dist(np, p.current); if (moved > 0.01) {
            p.current = np; steps.current += moved; sinceWild.current += moved; if (dx) setFace(dx > 0 ? 1 : -1); setPos(np); setWalking(true); onMove(np, moved);
            const ex = area.exits.find(e => dist(np, e.at) < 46); if (ex) { exiting.current = true; onExit(ex); }
            if (!ex && sinceWild.current > WILD_STEPS && inAny(np, area.grass)) { sinceWild.current = 0; onWild(); }
            const s = near(np); setHint(h => (h?.id === s?.id ? h : s));
          } else if (following) path.current.shift(); else if (!dx && !dy) setWalking(false); else { setWalking(false); path.current = []; }
        } else setWalking(w => (w ? false : w));
      } else setWalking(false);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [area, near, onExit, onMove, onWild]);
  useEffect(() => { void hasPad; }, []);
  // the roster panel steps aside while the keeper walks beneath it
  const stripRef = useRef<HTMLElement | null>(null), keeperRef = useRef<HTMLDivElement | null>(null), [under, setUnder] = useState(false);
  useLayoutEffect(() => { const s = stripRef.current?.getBoundingClientRect(), k = keeperRef.current?.getBoundingClientRect(); if (!s || !k) return; const hit = k.right > s.left - 8 && k.left < s.right + 8 && k.bottom > s.top - 8 && k.top < s.bottom + 8; setUnder(u => (u === hit ? u : hit)); }, [pos]);
  const click = (e: React.MouseEvent<HTMLDivElement>) => {
    if (pausedRef.current) return; const r = e.currentTarget.getBoundingClientRect(); const t = { x: ((e.clientX - r.left) / r.width) * MAP_W, y: ((e.clientY - r.top) / r.height) * MAP_H };
    const s = spots.find(x => dist(x.at, t) < 54 && !(spotDone(x) && x.kind !== 'sanctuary' && x.kind !== 'shop')); if (s) { if (dist(p.current, s.at) < REACH + 30) onSpot(s); else { path.current = findPath(grid, p.current, s.at); sfx('ui'); } return; }
    if (!inAny(t, area.walk)) { setMsg('That way is blocked.'); setTimeout(() => setMsg(''), 1100); }
    path.current = findPath(grid, p.current, t); sfx('ui');
  };
  const sc = depthScale(pos.y, 1.1, 0.8), z = ZONE_BY_ID[area.zone];
  return <div className="bs-world-wrap" data-testid="bs-world" data-zone={area.zone}>
    <div className="bs-map" ref={mapRef} onClick={click} style={{ ['--mw' as string]: MAP_W, ['--mh' as string]: MAP_H }} role="application" aria-label={`${z.name} map. Walk with WASD or the arrow keys, or click a place to walk there.`}>
      <img src={bArt(`zone/${area.zone}.webp`)} alt="" draggable={false}/>
      {spots.map(s => { const done = spotDone(s) && s.kind !== 'sanctuary' && s.kind !== 'shop'; return (
        <button
          key={s.id}
          type="button"
          className={`bs-spot k-${s.kind} ${done ? 'done' : ''} ${hint?.id === s.id ? 'near' : ''}`}
          style={{ left: `${(s.at.x / MAP_W) * 100}%`, top: `${(s.at.y / MAP_H) * 100}%` }}
          aria-label={s.label}
          data-testid={`spot-${s.id}`}
          tabIndex={-1}
          onClick={e => {
            e.stopPropagation();
            if (dist(p.current, s.at) < REACH + 30) onSpot(s);
            else {
              path.current = findPath(grid, p.current, s.at);
            }
          }}
        >
          <Icon n={SPOT_ICON[s.kind] ?? 'pin'} size={20} />
          <span className="bs-tip" aria-hidden>
            {s.label}
          </span>
        </button>
      ); })}
      {area.exits.map(ex => <div key={ex.id} className="bs-exit" style={{ left: `${(ex.at.x / MAP_W) * 100}%`, top: `${(ex.at.y / MAP_H) * 100}%` }} aria-hidden><span>{ex.label}</span></div>)}
      <div ref={keeperRef} className={`bs-keeper look-${journal.keeper.look} ${walking ? 'walk' : ''} ${reduced ? 'calm' : ''}`} style={{ left: `${(pos.x / MAP_W) * 100}%`, top: `${(pos.y / MAP_H) * 100}%`, ['--k' as string]: sc }} data-testid="bs-keeper" data-x={Math.round(pos.x)} data-y={Math.round(pos.y)}>
        <i className="bs-kshadow"/><img src={bArt(`npc/keeper${journal.keeper.look}.webp`)} alt="" draggable={false} style={{ transform: `scaleX(${face})` }}/>
        {journal.team[0] && <img className="bs-follow" src={creatureUrl(journal.team.find(c => c.hp > 0)?.species ?? journal.team[0].species)} alt="" draggable={false} style={{ transform: `scaleX(${face === 1 ? 1 : -1})` }}/>}
      </div>
    </div>
    {hint && !paused && <div className="bs-prompt" role="status" data-testid="bs-prompt"><kbd>E</kbd><span>{hint.label}</span></div>}
    {msg && <div className="bs-toast-mini" role="status">{msg}</div>}
    <aside ref={stripRef} className={`bs-team-strip ${under ? 'yield' : ''}`} aria-label="Team" data-testid="bs-team-strip"><header><Icon n="party" size={14}/><b>Roster</b><span>{journal.team.length}</span></header>{journal.team.map((c, i) => { const mh = maxHp(c); return (
      <div key={c.uid} className={`${c.hp <= 0 ? 'down' : ''} ${i === 0 ? 'lead' : ''}`} data-aff={SPECIES_BY_ID[c.species].aff}>
        <span className="bs-ts-img">
          <img src={creatureUrl(c.species)} alt="" draggable={false} />
        </span>
        <span className="bs-ts-t">
          <span className="bs-ts-n">
            <b>{c.nick || SPECIES_BY_ID[c.species].name}</b>
            <em>Lv {c.level}</em>
          </span>
          <Bar value={c.hp} max={mh} kind="hp" />
          <small>{c.hp <= 0 ? 'Fainted' : `${c.hp}/${mh} HP`}</small>
        </span>
      </div>
    ); })}</aside>
  </div>;
}
