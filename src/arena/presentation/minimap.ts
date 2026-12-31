/** The small map in the corner: both teams, the core, and who is on which floor. */
import { LAUNCH_PADS } from '../core/geometry';
import { isUp } from '../core/levels';
import { FIELD, GOAL_BOT, GOAL_TOP } from '../core/types';
import { TAU } from './paint';
import type { RView } from './snapshot';

export function drawMap(cv: HTMLCanvasElement, rv: RView, cols: [string, string], local: number[], now: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1),
    w = cv.clientWidth,
    h = cv.clientHeight;
  if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const c = cv.getContext('2d')!,
    pad = Math.max(5, w * 0.035),
    k = Math.min((w - pad * 2) / FIELD.w, (h - pad * 2) / FIELD.h),
    ox = (w - FIELD.w * k) / 2,
    oy = (h - FIELD.h * k) / 2,
    atX = (x: number) => ox + x * k,
    atY = (y: number) => oy + y * k,
    r = Math.max(3.2, w * 0.021);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  c.lineWidth = 1.2;
  c.strokeStyle = 'rgba(214,228,255,0.5)';
  c.beginPath();
  c.roundRect(ox, oy, FIELD.w * k, FIELD.h * k, FIELD.corner * k);
  c.moveTo(atX(FIELD.w / 2), oy);
  c.lineTo(atX(FIELD.w / 2), atY(FIELD.h));
  c.stroke();
  for (const t of [0, 1] as const) {
    c.strokeStyle = cols[t];
    c.lineWidth = 3.5;
    c.beginPath();
    c.moveTo(atX(t ? FIELD.w : 0), atY(GOAL_TOP));
    c.lineTo(atX(t ? FIELD.w : 0), atY(GOAL_BOT));
    c.stroke();
  }
  c.strokeStyle = 'rgba(160,240,255,0.65)';
  c.lineWidth = 1.2;
  for (const p of LAUNCH_PADS) {
    c.beginPath();
    c.arc(atX(p.x), atY(p.y), r * 0.8, 0, TAU);
    c.stroke();
  }
  if (rv.guest) {
    const x = atX(rv.guest.x),
      y = atY(rv.guest.y);
    c.fillStyle = '#ff8fd0';
    c.strokeStyle = 'rgba(4,8,20,0.9)';
    c.lineWidth = 1.2;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU - TAU / 4,
        q = i % 2 ? r * 0.65 : r * 1.5;
      c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    c.closePath();
    c.fill();
    c.stroke();
  }
  const list = [...rv.players].sort((a, b) => Number(local.includes(a.idx)) - Number(local.includes(b.idx)));
  for (const p of list) {
    if (!p.active) continue;
    const x = atX(p.x),
      y = atY(p.y),
      mine = local.includes(p.idx),
      q = mine ? r * 1.35 : r;
    c.fillStyle = cols[p.team];
    c.strokeStyle = mine ? '#ffffff' : 'rgba(4,8,20,0.9)';
    c.lineWidth = mine ? 2 : 1.2;
    c.beginPath();
    if (p.team === 0) c.arc(x, y, q, 0, TAU);
    else {
      c.moveTo(x, y - q * 1.25);
      c.lineTo(x + q * 1.25, y);
      c.lineTo(x, y + q * 1.25);
      c.lineTo(x - q * 1.25, y);
      c.closePath();
    }
    c.fill();
    c.stroke();
    if (isUp(p)) wing(c, x, y, q);
  }
  for (const q of rv.spare ? [rv.spare, rv.core] : [rv.core]) {
    const x = atX(q.x),
      y = atY(q.y);
    c.fillStyle = '#ffd36a';
    c.strokeStyle = '#3a2500';
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(x, y, r * 1.05, 0, TAU);
    c.fill();
    c.stroke();
    c.strokeStyle = '#fff3c4';
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(x, y, r * (1.7 + 0.35 * Math.sin(now * 5)), 0, TAU);
    c.stroke();
    if (q.alt > 0.5) wing(c, x, y, r * 1.2);
  }
}
/** a small roof over whoever is in the sky */
function wing(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.strokeStyle = '#ffffff';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - r * 1.3, y - r * 1.3);
  c.lineTo(x, y - r * 2.2);
  c.lineTo(x + r * 1.3, y - r * 1.3);
  c.stroke();
}
