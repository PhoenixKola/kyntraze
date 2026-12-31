/** Small painting helpers for the pitch: soft lights, tapered ribbons and recoloured copies, all made once and reused. */
export interface Brush {
  c: CanvasRenderingContext2D /** field units per screen pixel, so a line never gets thinner than it can be seen */;
  px: number /** height of the camera: 0 over the pitch, 1 in the Sky Arena */;
  up: number;
  now: number;
  dt: number;
  /** reduced motion */ calm: boolean /** reduced effects */;
  plain: boolean;
}
export { TAU, clamp } from '../../core/Math';
const lights = new Map<string, HTMLCanvasElement>();
function lightOf(col: string) {
  let cv = lights.get(col);
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!,
    r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, col);
  r.addColorStop(0.35, `${col}88`);
  r.addColorStop(1, `${col}00`);
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  lights.set(col, cv);
  return cv;
}
/** a soft pool of light; `flat` squashes it onto the floor */
export function light(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, a: number, flat = 1) {
  if (a <= 0.01) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = Math.min(1, a);
  c.drawImage(lightOf(col), x - r, y - r * flat, r * 2, r * 2 * flat);
  c.restore();
}
/** a line with its own soft edge, without the cost of a canvas shadow */
export function glowLine(c: CanvasRenderingContext2D, w: number, col: string, a = 1) {
  const b = c.globalAlpha;
  c.strokeStyle = col;
  c.globalAlpha = b * a * 0.16;
  c.lineWidth = w * 4;
  c.stroke();
  c.globalAlpha = b * a * 0.3;
  c.lineWidth = w * 2.2;
  c.stroke();
  c.globalAlpha = b * a;
  c.lineWidth = w;
  c.stroke();
  c.globalAlpha = b;
}
/** a tapered ribbon through the points, thin at the first and `w` wide at the last */
export function ribbon(c: CanvasRenderingContext2D, pts: readonly { x: number; y: number }[], w: number, col: string, a: number) {
  const n = pts.length;
  if (n < 3 || a <= 0.01) return;
  const L: [number, number][] = [],
    R: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p = pts[Math.max(0, i - 1)],
      q = pts[Math.min(n - 1, i + 1)],
      dx = q.x - p.x,
      dy = q.y - p.y,
      d = Math.hypot(dx, dy) || 1,
      h = (w / 2) * (i / (n - 1)) ** 0.8,
      nx = (-dy / d) * h,
      ny = (dx / d) * h;
    L.push([pts[i].x + nx, pts[i].y + ny]);
    R.push([pts[i].x - nx, pts[i].y - ny]);
  }
  const g = c.createLinearGradient(pts[0].x, pts[0].y, pts[n - 1].x, pts[n - 1].y);
  g.addColorStop(0, `${col}00`);
  g.addColorStop(1, col);
  c.save();
  c.globalAlpha = Math.min(1, a);
  c.fillStyle = g;
  c.beginPath();
  L.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  for (let i = n - 1; i >= 0; i--) c.lineTo(R[i][0], R[i][1]);
  c.closePath();
  c.fill();
  c.restore();
}
/** a copy of a grey picture in a team's colour: the darks keep their depth, the lights take the colour */
export function dyed(img: CanvasImageSource & { width: number; height: number }, col: string, k: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const g = cv.getContext('2d')!;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'color';
  g.globalAlpha = k;
  g.fillStyle = col;
  g.fillRect(0, 0, cv.width, cv.height);
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = k * 0.5;
  g.fillRect(0, 0, cv.width, cv.height);
  g.globalCompositeOperation = 'destination-in';
  g.globalAlpha = 1;
  g.drawImage(img, 0, 0);
  return cv;
}
