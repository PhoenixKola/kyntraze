import Phaser from 'phaser';

export interface AimLaneOpts { color: number; core: number; charge: number; clock: number; pulse?: number; reduced?: boolean }

/** Targeting lane for held abilities: a soft tapered ribbon, two thin edge rails, chevrons that flow toward the target and a bracketed end reticle. Drawn into a cleared Graphics each frame. */
export function drawAimLane(g: Phaser.GameObjects.Graphics, ox: number, oy: number, dx: number, dy: number, len: number, hw: number, o: AimLaneOpts): void {
  const pl = o.pulse ?? 1, u = Math.max(0, Math.min(1, o.charge)), nx = -dy, ny = dx;
  const x0 = ox + dx * 26, y0 = oy + dy * 26, L = Math.max(30, len - 26), ex = x0 + dx * L, ey = y0 + dy * L;
  const w0 = hw * 0.35, w1 = hw;
  const P = (t: number, side: number, w = w0 + (w1 - w0) * t) => new Phaser.Math.Vector2(x0 + dx * L * t + nx * w * side, y0 + dy * L * t + ny * w * side);
  const steps = 8;
  for (let i = 0; i < steps; i++) {
    const a = i / steps, b = (i + 1) / steps;
    g.fillStyle(o.color, (0.02 + 0.1 * u) * pl * (1 - a * 0.55));
    g.fillPoints([P(a, 1), P(b, 1), P(b, -1), P(a, -1)], true);
  }
  for (const side of [1, -1]) {
    g.lineStyle(1.5, o.color, (0.22 + 0.4 * u) * pl);
    g.beginPath(); const p0 = P(0, side); g.moveTo(p0.x, p0.y); for (let i = 1; i <= steps; i++) { const p = P(i / steps, side); g.lineTo(p.x, p.y); } g.strokePath();
  }
  g.lineStyle(1, o.core, (0.14 + 0.3 * u) * pl);
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(ex, ey); g.strokePath();
  const gap = 46, speed = o.reduced ? 0 : 90, off = (o.clock * speed) % gap;
  for (let d = off; d < L - 14; d += gap) {
    const t = d / L, w = (w0 + (w1 - w0) * t) * 0.5, cx = x0 + dx * d, cy = y0 + dy * d, fade = Math.sin(Math.PI * Math.min(1, t * 1.2)) * (0.3 + 0.55 * u) * pl;
    g.lineStyle(2, o.core, fade);
    g.beginPath(); g.moveTo(cx - dx * 6 + nx * w, cy - dy * 6 + ny * w); g.lineTo(cx + dx * 4, cy + dy * 4); g.lineTo(cx - dx * 6 - nx * w, cy - dy * 6 - ny * w); g.strokePath();
  }
  const r = w1 * 0.85, br = r * 0.45, spin = o.reduced ? 0 : o.clock * 1.4;
  g.lineStyle(2, o.core, (0.35 + 0.5 * u) * pl);
  for (let i = 0; i < 4; i++) {
    const a = spin + i * Math.PI / 2;
    g.beginPath(); g.arc(ex, ey, r, a - br / r, a + br / r); g.strokePath();
  }
  g.lineStyle(1, o.color, (0.25 + 0.4 * u) * pl); g.strokeCircle(ex, ey, r * (0.45 + 0.2 * u));
  g.fillStyle(o.core, (0.35 + 0.5 * u) * pl); g.fillCircle(ex, ey, 2.5);
}
