/** Movement of players and core, walls and bodies. */
import { hyp, T } from './units';
import { clamp } from '../../core/Math';
import { TUNE } from '../content/kits';
import { CORE_WALLS, PLAYER_WALLS, POSTS, SKY_POSTS, SKY_WALLS, type Seg } from './geometry';
import * as A from './abilities';
import { CORE_MAX, CORE_R, DT, FIELD, PAD, PLAYER_MASS, PLAYER_R, type PlayerS } from './types';
import type { Match } from './sim';
import { ram } from './contact';
import { noteTouch } from './touch';
import { coreDrag, overHead, passes, receive, wallBack } from './flair';
import { isDown, isUp, level, mouth, sendUp } from './levels';
import { endSonic, knock } from './moves';
import { bank, homing } from './tricks';
import { eachCore, special } from './special';
import { scoreGoal } from './flow';

// ------------------------------------------------------------------ movement
export function movePlayers(match: Match) {
  const ps = match.players;
  for (const p of ps) {
    if (!p.active) continue;
    p.x += p.vx * DT;
    p.y += p.vy * DT;
  }
  for (let it = 0; it < 2; it++) {
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i],
          b = ps[j];
        if (!a.active || !b.active || !level(a, b) || a.ko > 0 || b.ko > 0) continue;
        let dx = b.x - a.x,
          dy = b.y - a.y,
          d = hyp(dx, dy);
        const min = PLAYER_R * 2;
        if (d >= min) continue;
        if (d < 1e-6) {
          dx = 1;
          dy = 0;
          d = 1;
        }
        const nx = dx / d,
          ny = dy / d,
          pen = (min - d) / 2;
        if (it === 0) knock(match, a, b, nx, ny);
        a.x -= nx * pen;
        a.y -= ny * pen;
        b.x += nx * pen;
        b.y += ny * pen;
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn < 0) {
          const j2 = (-(1 + 0.35) * vn) / 2;
          a.vx -= nx * j2;
          a.vy -= ny * j2;
          b.vx += nx * j2;
          b.vy += ny * j2;
        }
      }
    for (const p of ps) if (p.active) wallPlayer(p);
  }
}
export function wallPlayer(p: PlayerS) {
  for (const s of PLAYER_WALLS) {
    const r = closest(s, p.x, p.y);
    if (r.d2 >= PLAYER_R * PLAYER_R) continue;
    const { nx, ny, pen } = contactN(s, r, PLAYER_R);
    p.x += nx * pen;
    p.y += ny * pen;
    const vn = p.vx * nx + p.vy * ny;
    if (vn < 0) {
      if (vn < -TUNE.wallHit) {
        p.wallT = T(TUNE.wallWindow);
        p.wallX = nx;
        p.wallY = ny;
      }
      if (vn < -TUNE.sonicWall) endSonic(p);
      p.vx -= vn * nx * 1.1;
      p.vy -= vn * ny * 1.1;
    }
  }
}
export function closest(s: Seg, x: number, y: number) {
  const t = clamp(((x - s.ax) * s.dx + (y - s.ay) * s.dy) / s.len2, 0, 1),
    px = s.ax + s.dx * t,
    py = s.ay + s.dy * t,
    ox = x - px,
    oy = y - py;
  return { t, ox, oy, d2: ox * ox + oy * oy };
}
export function contactN(s: Seg, r: { t: number; ox: number; oy: number; d2: number }, R: number) {
  if (r.t <= 0 || r.t >= 1) {
    const d = Math.sqrt(r.d2);
    if (d > 1e-6) return { nx: r.ox / d, ny: r.oy / d, pen: R - d };
    return { nx: s.nx, ny: s.ny, pen: R };
  }
  const side = r.ox * s.nx + r.oy * s.ny;
  return { nx: s.nx, ny: s.ny, pen: R - side };
}
export function moveCore(match: Match) {
  const c = match.core,
    h = DT / TUNE.subSteps,
    drag = special(match).drag;
  c.lastX = c.x;
  c.lastY = c.y;
  for (let s = 0; s < TUNE.subSteps; s++) {
    const f = Math.exp(-TUNE.coreFriction * coreDrag(c) * drag * (c.deck ? TUNE.skyDrag : 1) * h);
    c.vx *= f;
    c.vy *= f;
    if (c.curve > 0) {
      c.vx += c.curveX * h;
      c.vy += c.curveY * h;
    }
    const sp = hyp(c.vx, c.vy);
    if (sp > CORE_MAX) {
      c.vx *= CORE_MAX / sp;
      c.vy *= CORE_MAX / sp;
    } else if (sp < 1.5) {
      c.vx = c.vy = 0;
    }
    const px = c.x;
    c.x += c.vx * h;
    c.y += c.vy * h;
    collideCore(match);
    for (const fl of match.fields) A.fieldCollide(match, fl);
    const sky = isUp(c),
      [top, bot] = mouth(sky),
      inY = (sky || isDown(c)) && c.y > top && c.y < bot;
    if (inY && px + CORE_R >= 0 && c.x + CORE_R < 0) {
      scoreGoal(match, 1, sky);
      return;
    }
    if (inY && px - CORE_R <= FIELD.w && c.x - CORE_R > FIELD.w) {
      scoreGoal(match, 0, sky);
      return;
    }
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) {
      c.x = FIELD.w / 2;
      c.y = FIELD.h / 2;
      c.vx = c.vy = 0;
    }
  }
  c.spin += (c.vx * 0.004 + c.vy * 0.0015) * DT * 6;
}
export function collideCore(match: Match) {
  const c = match.core,
    { mass, knocks } = special(match),
    coreMass = TUNE.coreMass * mass,
    // between the floors there is no opening to slip through
    walls = isUp(c) ? SKY_WALLS : isDown(c) ? CORE_WALLS : PLAYER_WALLS,
    posts = isUp(c) ? SKY_POSTS : isDown(c) ? POSTS : [];
  for (let pass = 0; pass < 2; pass++) {
    for (const s of walls) {
      const r = closest(s, c.x, c.y);
      if (r.d2 >= CORE_R * CORE_R) continue;
      const { nx, ny, pen } = contactN(s, r, CORE_R);
      c.x += nx * pen;
      c.y += ny * pen;
      const vn = c.vx * nx + c.vy * ny;
      if (vn < 0) {
        const tx = -ny,
          ty = nx,
          before = hyp(c.vx, c.vy),
          vt = c.vx * tx + c.vy * ty;
        c.vx = tx * vt * TUNE.wallTan + nx * -vn * wallBack(c);
        c.vy = ty * vt * TUNE.wallTan + ny * -vn * wallBack(c);
        if (!homing(match)) bank(match, vn, before);
        if (c.deck && vn < -160 && match.touches.length) c.wallBy = match.touches[match.touches.length - 1].p;
        if (-vn > 320) match.emit({ t: 'wall', x: c.x - nx * CORE_R, y: c.y - ny * CORE_R, speed: -vn });
      }
    }
    for (const q of posts) {
      const dx = c.x - q.x,
        dy = c.y - q.y,
        R = CORE_R + FIELD.post,
        d2 = dx * dx + dy * dy;
      if (d2 >= R * R) continue;
      const d = Math.sqrt(d2) || 1e-6,
        nx = dx / d,
        ny = dy / d;
      c.x += nx * (R - d);
      c.y += ny * (R - d);
      const vn = c.vx * nx + c.vy * ny;
      if (vn < 0) {
        c.vx -= (1 + 0.88) * vn * nx;
        c.vy -= (1 + 0.88) * vn * ny;
        match.emit({ t: 'wall', x: q.x, y: q.y, speed: -vn });
      }
    }
    let touched = false;
    const struck = match.touches[match.touches.length - 1],
      through = struck && struck.kind === 1 && match.tick - struck.tick < 14 ? struck.p : -1;
    for (const p of match.players) {
      // a core struck from behind passes its own striker instead of bouncing off them
      if (!p.active || p.idx === through || !level(p, c)) continue;
      const dx = c.x - p.x,
        dy = c.y - p.y,
        min = CORE_R + PLAYER_R;
      let d = hyp(dx, dy);
      if (d >= min) continue;
      if (overHead(c.z)) {
        if (receive(match, p)) return;
        continue;
      }
      if (passes(match, p)) continue;
      // the dive decides itself what happens to the core
      if (p.air === 4) continue;
      let nx: number, ny: number;
      if (d < 1e-6) {
        nx = p.fx;
        ny = p.fy;
        d = 0;
      } else {
        nx = dx / d;
        ny = dy / d;
      }
      const pen = min - d;
      if (pass === 0) {
        c.x += nx * pen;
        c.y += ny * pen;
      } else {
        p.x -= nx * pen * 0.6;
        p.y -= ny * pen * 0.6;
        c.x += nx * pen * 0.4;
        c.y += ny * pen * 0.4;
      }
      const vn = (c.vx - p.vx) * nx + (c.vy - p.vy) * ny;
      if (vn < 0) {
        if (ram(match, p, -vn)) return;
        if (knocks && -vn > 430 && struck?.kind === 1 && struck.team !== p.team) match.stagger(p, 0.45, -nx * 260, -ny * 260);
        const j = (-(1 + TUNE.playerE) * vn) / (1 / coreMass + 1 / PLAYER_MASS);
        c.vx += (nx * j) / coreMass;
        c.vy += (ny * j) / coreMass;
        p.vx -= (nx * j) / PLAYER_MASS;
        p.vy -= (ny * j) / PLAYER_MASS;
        if (-vn > 60 && !touched) {
          touched = true;
          noteBody(match, p, -vn);
        }
      }
    }
  }
}
export function noteBody(match: Match, p: PlayerS, approach: number) {
  const last = match.touches[match.touches.length - 1];
  if (last && last.p === p.idx && last.kind === 0 && match.tick - last.tick < 12) return;
  noteTouch(match, p, 0, approach);
  if (match.pending && match.pending.team === p.team) match.pending = null;
}
export function pads_(match: Match) {
  for (const pd of match.pads) {
    if (pd.t > 0) continue;
    if (pd.kind === PAD.launch) {
      liftOff(match, pd);
      continue;
    }
    const orb = pd.kind === PAD.orb,
      r = pd.big ? TUNE.padBigR : TUNE.padSmallR + (orb ? 10 : 0);
    for (const p of match.players) {
      if (!p.active || p.energy >= TUNE.energyMax || (orb ? !isUp(p) : !isDown(p))) continue;
      if (hyp(p.x - pd.x, p.y - pd.y) < r + PLAYER_R * 0.5) {
        p.energy = Math.min(TUNE.energyMax, p.energy + (orb ? TUNE.orb : pd.big ? TUNE.padBig : TUNE.padSmall));
        pd.t = T(orb ? TUNE.orbCd : pd.big ? TUNE.padBigCd : TUNE.padSmallCd);
        match.emit({ t: 'pad', p: p.idx, pad: pd.id });
        break;
      }
    }
  }
}
/** a core that rolls over a launch pad flies up to the Sky Arena */
function liftOff(match: Match, pd: { id: number; x: number; y: number; t: number }) {
  eachCore(match, () => {
    const c = match.core,
      last = match.touches[match.touches.length - 1];
    if (pd.t > 0 || c.deck || c.alt > 0 || c.z > 12 || hyp(c.x - pd.x, c.y - pd.y) > TUNE.launchR) return;
    pd.t = T(TUNE.launchCd);
    c.holder = -1;
    sendUp(match, TUNE.launchKeep);
    match.emit({ t: 'launchpad', p: last?.p ?? -1, pad: pd.id });
  });
}
